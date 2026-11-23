# Parking slot booking — ParkEase P07

A real slot reservation system added on top of the existing parking catalogue: numbered slots per
area, temporary holds, confirmed bookings, one-hour reminders, extensions, early release, automatic
expiry, in-app notifications and an admin console. Everything that decides availability runs in
PostgreSQL; the browser only asks.

Migration `0010_parking_bookings.sql`. Nothing from `0001`–`0009` was modified.

> Nothing here has been deployed. The SQL and UI were verified locally (see §10); applying the
> migration and redeploying is your step.

---

## 1. User journey

1. Open a parking area → **Book a slot**.
2. Pick **Four Wheeler** (C001–C100) or **Two Wheeler** (B001–B150). Counts come from the database.
3. Pick a duration (1 … `max_duration_hours`, default 6).
4. Pick a green slot. It is **held for 3 minutes** with a live countdown while you review.
5. **Confirm booking** → the database re-checks everything, writes the booking and frees the hold.
6. **My bookings** shows the active booking, time left, extend and release. **Notifications** keeps
   the history.

## 2. Architecture

```
Browser (React)
  │  supabase-js (publishable key + user JWT)
  ▼
PostgREST ──► RPC (SECURITY DEFINER)  ← every write and every availability read
  │            get_booking_board · create_booking_hold · confirm_booking
  │            release_booking · extend_booking · process_booking_lifecycle
  │            get_my_bookings · list_my_notifications · mark_notifications_read
  │            admin_update_booking_settings · admin_set_slot_active
  │            admin_list_bookings · admin_cancel_booking
  ▼
Tables: parking_slots · booking_holds · parking_bookings · booking_settings
        user_notifications · booking_audit
```

`pg_cron` runs `process_booking_lifecycle()` every minute when the extension is available. The same
function is called opportunistically by the booking reads, so expiry and reminders stay correct even
if cron is missing — the scheduled job is a convenience, not a single point of failure.

## 3. Database

| Object | Purpose |
| --- | --- |
| `booking_settings` | single row: capacities (100 / 150), min/max duration (1/6 h), max extension (3 h), hold (3 min), reminder (60 min), `booking_enabled` |
| `parking_slots` | `code` (`C###`/`B###`), `vehicle_type`, `is_active`; unique `(parking_location_id, code)`; created idempotently by `booking_sync_slots()` |
| `booking_holds` | one row per user and one per slot, `expires_at`; expired rows are ignored and swept |
| `parking_bookings` | `status` (`active`/`expired`/`released`/`cancelled`), `starts_at`, `expires_at`, `duration_hours`, `extended_count`, `reminder_sent_at`, `idempotency_key` |
| `user_notifications` | per-user in-app notifications (`booking_confirmed`, `booking_reminder`, `booking_expired`, `booking_released`, `booking_extended`, `booking_cancelled`) |
| `booking_audit` | append-only trail: hold, create, extend, release, expire, admin settings, slot changes, admin cancel |

Indexes worth knowing:

- `parking_bookings_one_active_per_user` — partial unique index on `(user_id) where status='active'`
  → **Rule 1**, one active booking per account, enforced by the database.
- `parking_bookings_idempotency` — unique `(user_id, idempotency_key)` → a retried confirmation
  returns the original booking instead of creating a second one.
- `parking_bookings_active_slot_idx`, `parking_bookings_status_expiry_idx` — availability and expiry
  lookups.
- `booking_holds_one_per_slot`, `booking_holds_one_per_user` — one hold each.

**Overlap protection.** `confirm_booking()` and `extend_booking()` take
`pg_advisory_xact_lock(hashtextextended(slot_id, 0))` before checking, so two simultaneous requests
for the same slot are serialised and the second one fails with a clear message. A `BEFORE
INSERT OR UPDATE` trigger re-checks overlaps for any future write path. Direct table writes are not
granted to clients at all.

## 4. Booking rules

| Rule | Where it is enforced |
| --- | --- |
| One active booking per account | partial unique index + explicit check in the RPC |
| One hold per account, one hold per slot | unique indexes + hold RPC |
| No overlapping bookings on a slot | advisory lock + overlap trigger + RPC check |
| Duration between `min` and `max` hours | RPC validation |
| Extension only before expiry, within `max_duration_hours`, not overlapping the next booking | `extend_booking()` |
| Only the owner can extend or release | `auth.uid()` check inside the RPC |
| Time comes from the server | `now()`, stored as `timestamptz` (UTC); the UI renders local device time |

Booking start is `date_trunc('minute', now())` at confirmation, so the expiry preview and the stored
value agree to the minute.

## 5. Expiry, reminders and notifications

`process_booking_lifecycle()` does three things, idempotently:

1. `active` bookings with `expires_at <= now()` become `expired`, get an `ended_reason`, a
   `booking_expired` notification and an audit row.
2. Bookings inside `expires_at - reminder_minutes` (and longer than the reminder window, so a 1-hour
   booking does not notify instantly) get **one** `booking_reminder` notification; `reminder_sent_at`
   prevents duplicates and is reset when an extension pushes the expiry out.
3. Expired holds are deleted.

**In-app only.** Notifications appear in the header bell and on `/app/notifications`, with a history.
Browser push and email are deliberately not implemented — they need infrastructure (VAPID keys, a
mailer) that this project does not have, and claiming otherwise would be false.

**Telegram stays admin-only.** The existing `telegram_events` outbox and both Edge Functions are
untouched; student bookings do not post to the administrator channel. If admin alerts for bookings are
wanted later, they can be queued through the same outbox without changing the student flow.

## 6. Security

- **RLS on all six tables**, `force row level security`, no client write grants.
  `parking_bookings` is readable by its owner or an administrator; `booking_holds` and
  `user_notifications` by their owner only; `booking_audit` by administrators only.
  `user_notifications` grants `UPDATE (read_at)` only, so a user cannot rewrite a notification.
- **Every mutation is a `SECURITY DEFINER` function** with `set search_path = public, pg_temp`,
  validating the caller, the slot, the vehicle type, the duration and the current state.
- **Rate limits** (existing `consume_rate_limit`, per user): holds 12/10 min, confirmations 8/10 min,
  extensions 8/10 min, releases 10/10 min. Limits are server-side rows, not browser counters.
- **No enumeration or bulk reads**: the board is per area and vehicle type (≤150 rows); booking
  history is capped at 50; notifications at 100.
- **Mass assignment is impossible**: the browser cannot write booking status, expiry, ownership or
  slot availability; those columns have no client grants.
- **Idempotency**: each confirmation carries a generated key, so a double submit or a retry after a
  network drop produces one booking.
- **Audit**: holds, creations, extensions, releases, expiry and every admin action are appended to
  `booking_audit`.
- **Not claimed**: application-level limits do not replace a WAF/CDN. Vercel and Supabase provide the
  infrastructure layer; see `SECURITY.md`.

## 7. Admin console

- **`/admin/bookings`** — every booking with student name, email, registration number, slot, area,
  window and status; filter by status; cancel an active booking (notifies the student, frees the slot,
  writes audit).
- **`/admin/booking-settings`** — capacities, min/max duration, max extension, hold minutes, reminder
  minutes and the global on/off switch, plus a per-area slot grid where a slot can be taken out of
  service (refused while it has an active booking).

Changing a capacity only creates missing slots; it never deletes existing ones, so live bookings
survive.

## 8. Deployment

1. **Apply the migration** — Supabase → SQL Editor → paste
   `supabase/migrations/0010_parking_bookings.sql` → Run. It is additive and idempotent.
   `supabase db push` works only if your CLI tracks migration history.
2. **Slots are created for existing areas** by the migration itself. On a brand-new database where
   the seed runs afterwards, run `select public.booking_sync_slots(null);` once.
3. **pg_cron (recommended)** — Database → Extensions → enable `pg_cron`. The migration registers
   `parkease-booking-lifecycle` (`* * * * *`) automatically when the extension is present. Without it
   everything still works: expiry and reminders are applied when a student opens the booking pages.
4. **No new environment variables.** The booking code uses the existing Supabase URL and publishable
   key, and no new Edge Function is needed.
5. **Redeploy the site** (`npm run build` → Vercel). CSP already allows `https://*.supabase.co`.
6. **Verify**: open an area → Book a slot → pick a slot → confirm; the slot turns red for a second
   account; `select * from public.booking_audit order by id desc limit 5;` shows the trail.

## 9. Manual steps required before it is production-ready

| Item | Why |
| --- | --- |
| Apply migration `0010` | Nothing works until the tables and functions exist |
| Enable `pg_cron` | Otherwise reminders only appear when a student opens the app |
| Decide the real capacities | 100/150 are prototype numbers, not campus data |
| Set the maximum duration | 6 hours is a starting point, not a campus rule |
| Review the reminder window | 60 minutes is the requirement; it is configurable |

## 10. What was verified

| Suite | Result |
| --- | --- |
| `npm test` (unit, contract, secrets scan) | 95 passed |
| `npm run test:sql` (security, 0001–0010) | 63 passed |
| `npm run test:telegram` | 89 passed |
| `npm run test:booking` (new) | 101 passed |
| `npm run build` | Production build succeeded |
| `npm run test:ui` (headless Chrome, preview build) | 11 passed |
| Edge Function type check | `tsc --strict` clean |

Not executed: the flow against a live Supabase project (no service key or hosted credentials here),
real `pg_cron` scheduling, and any production deploy. The SQL suites run the real PostgreSQL engine
(PGlite) with the real migrations and simulated `auth.uid()` sessions.

## 11. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| “Slot booking works when ParkEase is connected…” | Preview mode (no `.env`) | Connect the Supabase project |
| Board loads but every slot is red | Slots booked by other test accounts | `select * from public.parking_bookings where status='active';` |
| “You already have an active parking booking” | Rule 1 | Release the booking or wait for expiry |
| “That slot was just booked by someone else” | Race lost to another student | Pick another slot |
| “Your slot hold expired” | More than `hold_minutes` spent on the summary | Pick the slot again |
| No reminder appeared | pg_cron off, and the student has not opened the app | Enable pg_cron |
| Booking still `active` after expiry | Same as above | It flips on the next lifecycle run |
| Admin cannot deactivate a slot | It has an active booking | Cancel the booking first |

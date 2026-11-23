# Database setup — ParkEase P07

Everything the app needs from Supabase: a project, five tables, the seed data, Row Level Security and
one administrator account. Follow the steps in order; nothing here needs a paid plan.

Estimated time: **15–20 minutes**.

---

## 1. Create the Supabase project

1. Sign in at <https://supabase.com> and create a new project.
2. Choose the region closest to Punjab (for example Mumbai or Singapore).
3. Save the database password somewhere safe — the app never needs it, but the dashboard does.
4. Wait until the project finishes provisioning.

### Copy the two public values

Open **Project Settings → API** (or **API Keys**):

| Value | Where it goes |
| --- | --- |
| Project URL (`https://xxxxx.supabase.co`) — for this submission: `https://cwtlelhuqkneinagbwel.supabase.co` | `VITE_SUPABASE_URL` |
| Publishable key (`sb_publishable_...`) | `VITE_SUPABASE_PUBLISHABLE_KEY` |

> If your project only shows the legacy **anon** key, that key works in the same variable. Do **not**
> put the `service_role` key anywhere in this project: it bypasses Row Level Security and must never
> reach a browser.

Put both values in `.env` in the project root:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
```

Restart `npm run dev` after changing `.env`.

---

## 2. Run the migrations

The SQL lives in `supabase/migrations/` and must run **in filename order**.

| File | What it creates |
| --- | --- |
| `0001_enums.sql` | `user_role`, `parking_category`, `vehicle_type`, `access_scope`, `availability_status`, `feedback_category`, `feedback_status`, `building_kind` |
| `0002_core_tables.sql` | `profiles`, `buildings`, `parking_locations`, `parking_status`, `feedback` + constraints, indexes, triggers |
| `0003_functions_triggers.sql` | `is_admin()`, new-user profile trigger, role-escalation guard, timestamp triggers |
| `0004_rls_policies.sql` | Grants, RLS enablement and the read policies |
| `0005_admin_bootstrap.sql` | Commented template for the first administrator |
| `0006_security_hardening.sql` | Validated write functions, server-side rate limiting, audit trail, removal of direct table writes |
| `0007_admin_provisioning.sql` | `grant_admin_role()` / `revoke_admin_role()` with validation and audit |
| `0008_telegram_notifications.sql` | Optional Telegram alerts: `telegram_events` outbox, `notification_settings`, masking, auth triggers, `record_failed_login()` — see [TELEGRAM_NOTIFICATIONS.md](TELEGRAM_NOTIFICATIONS.md) |
| `0009_notification_details.sql` | Opt-in `include_pii` switch: full email, name and registration number in the alerts (masked by default) |
| `0010_parking_bookings.sql` | Slot booking: slots (C001–C100 / B001–B150 per area), holds, bookings, notifications, audit, booking RPCs, optional `pg_cron` job — see [BOOKING_SYSTEM.md](BOOKING_SYSTEM.md) |

### Option A — SQL editor (no tooling)

1. Open **SQL Editor → New query** in the Supabase dashboard.
2. Paste the contents of `0001_enums.sql` and run it.
3. Repeat for `0002` … `0010`, in filename order. `0008` is optional: skip it if you do not want
   Telegram alerts, and the application works exactly as before.
4. If a statement says the object already exists, that file was already applied — skip it rather than
   running it twice. `0006`–`0010` are additive: they create functions and tables (and
   `0006` also removes direct write grants); none of them touches existing rows.

### Option B — Supabase CLI

```bash
npm install -g supabase
supabase login
supabase link --project-ref your-project-ref
supabase db push          # applies supabase/migrations in order
```

`0010` creates the slots for areas that already exist. If you seed **after** the migrations (a fresh
local database), run this once:

```sql
select public.booking_sync_slots(null);   -- returns how many slot rows it created
```

For a fully local database (requires Docker):

```bash
supabase start            # uses supabase/config.toml
supabase db reset         # applies migrations + seed.sql
```

> Migrations use `auth.users`, `auth.uid()` and the `anon` / `authenticated` roles. They are written for
> a Supabase database, not a plain PostgreSQL instance without the Supabase auth schema.

---

## 3. Load the seed data

`supabase/seed.sql` inserts:

- **64 buildings** — the blocks, hostels and landmarks referenced by the parking tables.
- **35 parking areas** — the 33 records in the brochure’s official summary plus 2 supplementary
  route-table entries.
- **35 availability rows**, all `unverified`, source `brochure import`.

Run it in the SQL editor, or with the CLI:

```bash
psql "$DATABASE_URL" -f supabase/seed.sql     # connection string from Project Settings → Database
```

The script wraps everything in a transaction and uses `on conflict do nothing`, so running it twice is
harmless.

Verify:

```sql
select count(*) from public.parking_locations;   -- 35
select count(*) from public.buildings;           -- 64
select status, count(*) from public.parking_status group by status;  -- unverified = 35
select count(*) from public.parking_locations where latitude is not null;  -- 0
```

The last query matters: the seed **must not** invent coordinates.

---

## 4. Create the administrator

There is no “make me admin” button, by design.

1. **Register normally in the app** with the email that should own the console (or add the user in
   **Authentication → Users**). The signup trigger creates a `profiles` row with `role = 'student'`.
2. Confirm the email if email confirmation is enabled.
3. In **SQL Editor**, use the provisioning function (validates the address, requires an existing
   account, and writes an audit row):

```sql
select public.grant_admin_role('kumarhariratan@gmail.com');
-- replace the address with the account you actually registered
```

4. Check it:

```sql
select id, email, full_name, role from public.profiles order by created_at;
select action, actor_email, detail, created_at from public.security_audit order by id desc limit 5;
```

5. Sign out and back in. The header now shows **Admin console**, and `/admin` is reachable.

To revoke:

```sql
select public.revoke_admin_role('kumarhariratan@gmail.com');
```

The function refuses to remove the last administrator. **Keep at least one administrator**; without one,
parking status can only be changed from SQL.

> The owner’s address in the brief is `kumarhariratan@gmail.com`. It is syntactically valid. It could
> not be checked against Supabase Auth from the development environment, so the first step is to make
> sure that exact address is registered and confirmed — then run the statement above. If it is a typo,
> use the real registered address instead; nothing in the app hardcodes it.

Why this is safe:

- `authenticated` has **no** `UPDATE` grant on `profiles` after migration `0006`; students change their
  own profile only through `update_own_profile()`.
- The `prevent_role_escalation` trigger rejects any role change made by a signed-in non-administrator.
- `grant_admin_role` and `revoke_admin_role` are executable only by `service_role` or the database
  owner, and both append to `security_audit`.
- An `auth.uid()` of `null` means a database session (SQL editor, migration), which is already
  privileged; that is how the bootstrap path works.

---

## 5. Authentication settings

**Authentication → Providers → Email**

- Email provider: enabled.
- **Confirm email**: your choice. For a classroom demo, turning it off lets students sign in
  immediately; for a real deployment leave it on.
- Password minimum length: 8 characters or more (the app enforces 8 with a letter and a number).

**Authentication → URL Configuration**

| Setting | Value |
| --- | --- |
| Site URL | `http://localhost:5173` while developing, then your Vercel domain |
| Redirect URLs | `http://localhost:5173/reset-password`, `https://your-app.vercel.app/reset-password` |

Password reset and email confirmation links do not work until these are set — Supabase rejects unknown
redirect targets.

---

## 6. How writes work after 0006

Students and administrators no longer write tables directly. PostgREST calls the functions below; direct
`POST/PATCH/DELETE` on the parking tables returns *permission denied* even for an administrator.

| Function | Who | Validates |
| --- | --- | --- |
| `update_own_profile(full_name, registration_number, vehicle_preference)` | signed-in user | name/registration format, rate limit |
| `submit_feedback(category, subject, message, parking_location_id, contact_ok)` | signed-in user | category, lengths, published area, 5 per 10 min, forces `user_id = auth.uid()` |
| `admin_save_parking(id, payload)` | administrator | allow-listed keys, enums, vehicles, buildings, coordinates, rate limit |
| `admin_delete_parking(id)` | administrator | existence, audit |
| `admin_set_availability(id, status, note)` | administrator | enum, note length, rate limit, audit |
| `admin_update_feedback_status(id, status)` | administrator | enum, audit |
| `grant_admin_role(email)` / `revoke_admin_role(email)` | `service_role` / DB owner | email format, existing account, last-admin guard, audit |

Server-side rate limits: feedback 5/10 min, profile 10/5 min, parking save 60/10 min, delete 30/10 min,
availability 120/10 min. Rate-limit events are deleted after 24 hours automatically.

Check the functions exist:

```sql
select proname from pg_proc
where proname in ('submit_feedback','admin_save_parking','admin_set_availability','grant_admin_role');
```

## 7. Verify Row Level Security

Run these checks in the SQL editor, or use the test suite described in
[`SECURITY.md`](SECURITY.md). `npm run test:sql` reproduces them against a temporary PostgreSQL
engine without touching the hosted project.

```sql
-- 1. Every application table has RLS enabled and forced
select relname, relrowsecurity, relforcerowsecurity
from pg_class
where relname in ('profiles','buildings','parking_locations','parking_status','feedback');
-- expect t / t for all five
```

```sql
-- 2. A student cannot read another student's profile.
--    (Run while signed in through the app, or with the REST API and a student JWT.)
select * from public.profiles;   -- returns only your own row
```

```sql
-- 3. A student cannot write parking data, even with a valid JWT.
--    PATCH /rest/v1/parking_locations?id=eq.<id>  { "name": "hacked" }
--    expect 403 (no UPDATE grant), and no changed row.
--    Calling select public.admin_save_parking(...) as a student raises 42501.
```

```sql
-- 4. An anonymous visitor can read published parking but not profiles.
--    GET /rest/v1/parking_locations?select=code   -> 35 rows
--    GET /rest/v1/profiles?select=email           -> permission denied
```

```sql
-- 5. Feedback is private.
select user_id, subject from public.feedback;
-- as a student: only rows where user_id = auth.uid()
-- as an administrator: every row
```

The repository’s SQL test harness runs these checks plus constraint and trigger tests against a real
PostgreSQL engine; see `docs/SECURITY.md` for how it was verified.

---

## 8. Data maintenance notes

- **Publishing:** `parking_locations.is_published = false` hides an area from students while keeping
  the record, its status and any feedback references.
- **Availability:** every save writes `updated_at` and `updated_by` through a trigger. “Unverified”
  means “imported, never confirmed”; “Unknown” means “no current observation”.
- **Coordinates:** leave `latitude`/`longitude` empty unless the parking team confirms them. The
  database enforces that the pair is either both present or both empty, and that
  `coordinates_verified` is only true when a pair exists.
- **Deleting an area** cascades to its availability row and sets `feedback.parking_location_id` to
  `null` (the feedback text is kept).
- **Adding a building:** insert into `buildings` and reference its `code` from
  `parking_locations.serves_building_codes`. Codes are stable strings such as `B25`, `GH1`, `SBRM`.

---

## 9. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| App still shows “Preview mode” | `.env` missing or not restarted | Fill both variables, restart Vite |
| `permission denied for table parking_locations` when reading | Migrations partially applied | Re-run `0004_rls_policies.sql`; check the `select` grants |
| `permission denied` when saving from the admin screen | `0006` not applied, or account is not an administrator | Apply `0006`, confirm `role = 'admin'` |
| “Too many requests. Please wait…” | Server-side rate limit | Wait for the window (10 minutes for feedback) or raise the limit in `consume_rate_limit` calls deliberately |
| Signup succeeds but no profile | `on_auth_user_created` trigger missing | Re-run `0003_functions_triggers.sql` |
| Admin console shows “Administrator access required” | Profile role is still `student` | Run the `update … set role = 'admin'` statement |
| Password reset link opens a blank page | Redirect URL not allow-listed | Add `<site>/reset-password` in Authentication → URL Configuration |
| Every area shows “Unverified” | That is correct after seeding | Record a status in **Admin → Availability** |
| Map shows a grid of dashed pins | No verified coordinates yet | Set them per area in the admin edit screen |

---

## 10. Backups and reset

- **Before a demo:** take a database backup from **Project Settings → Database → Backups**
  (paid plans) or export the five tables with `pg_dump`.
- **Reset to the seeded state:** truncate the transactional tables and re-run the seed.

```sql
truncate table public.feedback, public.parking_status, public.parking_locations, public.buildings restart identity cascade;
-- then run supabase/seed.sql again
```

Profiles and auth users are not touched by that statement. Delete test users from
**Authentication → Users** instead.

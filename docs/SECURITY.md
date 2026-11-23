# Security — ParkEase P07

How the application protects student data, parking records and administrator actions, and what was
actually verified. The audit that produced these changes is in
[`SECURITY_AUDIT.md`](SECURITY_AUDIT.md).

---

## 1. Architecture in one line

A static React SPA talks to **Supabase** (PostgreSQL + Auth). There is no custom backend server: the
trusted server-side layer is **PostgreSQL itself** — Row Level Security for reads, `SECURITY DEFINER`
functions for every write. The browser holds only the publishable key, which is designed to be public.

```
Browser (React)
  │  publishable key + user JWT
  ▼
Supabase PostgREST ──► RLS policies (reads)
  │
  └── RPC ──► SECURITY DEFINER functions
                ├─ validate every argument
                ├─ check auth.uid() / is_admin()
                ├─ apply rate limits
                ├─ write the row
                └─ append to security_audit
```

Direct table writes are not granted to `authenticated` at all, so PostgREST cannot be used to skip the
validation functions.

---

## 2. Authentication and password storage

- Supabase Auth handles registration, sign-in, sessions and password resets. The app never sees,
  hashes or stores a password.
- Passwords are hashed by Supabase with **bcrypt** inside the `auth` schema. No password ever reaches
  `public.profiles`, logs, `localStorage` or the browser bundle.
- Sessions are JWTs, refreshed automatically; `detectSessionInUrl` supports the password-recovery
  link. On expiry or sign-out, `onAuthStateChange` clears the profile and the protected routes redirect
  to `/login`.
- Password policy: minimum 8 characters, at least one letter and one number — enforced in the form, in
  Zod, and by the Supabase project setting (set the dashboard minimum to 8 as well).
- Reset links are single-use and scoped to the account. Redirect targets must be allow-listed in
  Supabase, which prevents the reset flow from being used as an open redirect.
- Sign-in errors are generic: the same message for a wrong password and an unknown email.

### Preview mode

Without Supabase configuration the app runs a browser-only demo. Demo passwords are hashed with
PBKDF2-SHA256 (150,000 iterations, per-user salt) via Web Crypto, so a shared laptop does not expose
them in `localStorage`. This is still **not** a production auth system, it does **not** enforce the
server-side rate limits, and it disappears as soon as both Supabase variables exist; the yellow banner
says so.

---

## 3. Authorisation and Row Level Security

RLS is enabled **and forced** on every table, including the two new security tables.

| Table | anon | student | administrator |
| --- | --- | --- | --- |
| `buildings` | read | read | read (writes via SQL only) |
| `parking_locations` | read published | read published | read all |
| `parking_status` | read | read | read |
| `profiles` | — | read/insert/update own (see below) | read all |
| `feedback` | — | insert + read own via RPC | read all |
| `security_audit` | — | — | read |
| `rate_limit_events` | — | — | — (functions only) |

Writes:

| Action | Path | Guard |
| --- | --- | --- |
| Update own profile | `update_own_profile()` | `auth.uid()`, rate limit, field validation |
| Submit feedback | `submit_feedback()` | `auth.uid()`, rate limit, category/length/area validation, `user_id` forced to the caller |
| Create/update parking | `admin_save_parking()` | `is_admin()`, payload allow-list, rate limit, audit |
| Delete parking | `admin_delete_parking()` | `is_admin()`, rate limit, audit |
| Record availability | `admin_set_availability()` | `is_admin()`, enum + note validation, rate limit, audit |
| Review feedback | `admin_update_feedback_status()` | `is_admin()`, enum validation, audit |
| Grant/revoke admin | `grant_admin_role()` / `revoke_admin_role()` | executable only by `service_role` or DB owner; audit |

**Why students cannot promote themselves.** `authenticated` has no `UPDATE` privilege on
`profiles.role`; the only writable columns were revoked in `0006`, and the
`prevent_role_escalation` trigger raises if a signed-in non-administrator changes a role.

**Why a hidden button is not the control.** A student calling
`POST /rest/v1/parking_locations` gets *permission denied* — the grant is gone. Calling
`admin_save_parking` as a student raises `42501`. Both are exercised in the SQL test suite.

---

## 4. Server-side validation

Two layers, with the database as the authority.

**Client (`src/lib/schemas.js`, Zod)** — immediate feedback, consistent messages, defensive parsing of
URL parameters, and rejection of unknown fields on the sensitive payloads. It is *not* trusted.

**Database (`0006_security_hardening.sql`)** —

- Text is trimmed, control characters removed, repeated whitespace collapsed.
- Length limits for every field (name 2–80, subject 5–100, message 20–1000, note ≤ 240, rules ≤ 2000…).
- Allow-lists for category, access scope, vehicle types, feedback category/status, availability.
- Registration number must be 6–12 digits.
- Coordinates: both or neither, latitude ±90, longitude ±180, verified flag requires values.
- Building codes must exist in `buildings`; at most 200 per area.
- Parking code pattern `[A-Za-z0-9][A-Za-z0-9 _-]*`.
- Unknown fields in the admin payload are rejected by name.
- The feedback area must exist and be published.
- Names containing `<` or `>` are rejected (defence in depth against markup).

Errors raised by these functions are written for people (“Select at least one vehicle type.”) and are
mapped through `src/lib/errors.js`; database text, SQLSTATE details, table names and stack traces never
reach the screen.

---

## 5. Rate limiting

Implemented in PostgreSQL (`consume_rate_limit`), so it is shared across serverless instances and
cannot be reset by clearing browser storage.

| Bucket | Limit | Subject |
| --- | --- | --- |
| Feedback submission | 5 per 10 minutes | user id |
| Profile update | 10 per 5 minutes | user id |
| Parking create/update | 60 per 10 minutes | admin id |
| Parking delete | 30 per 10 minutes | admin id |
| Availability update | 120 per 10 minutes | admin id |

The limiter inserts an event, counts the window, and raises SQLSTATE `PT429` with the message “Too many
requests. Please wait a moment and try again.” The UI maps that to the same friendly sentence and keeps
the form usable.

**Authentication throttling** is enforced by Supabase Auth, not by this table, because the app never
handles the password grant. Recommended project settings (Authentication → Rate Limits):

| Setting | Recommendation |
| --- | --- |
| Email sign-in | 10 per 5 minutes per IP |
| Sign-ups | 5 per hour per IP |
| Password reset / OTP | 3 per hour per email |
| Token refresh | default |

CAPTCHA (hCaptcha/Turnstile) can be enabled in Supabase Auth for sign-up and sign-in; the client needs
no change unless the project enables it, in which case add the widget to the auth forms.

**What this is not:** a dedicated edge limiter. For a public, high-traffic deployment, move the counter
to Redis/Upstash; the function signature stays the same. This limitation is stated in the audit.

---

## 6. Administrator account

The owner’s administrator address is **configuration**, not a constant in the app:
`kumarhariratan@gmail.com` (syntactically valid; existence in Supabase Auth could not be verified from
this environment because no live credentials were available).

Provisioning is a one-time database operation:

```sql
-- SQL editor (database owner) or from a trusted server with the service_role key
select public.grant_admin_role('kumarhariratan@gmail.com');
```

The function:

1. validates the email format,
2. requires an existing registered account,
3. is idempotent (already-admin returns a message),
4. writes a `security_audit` row,
5. is not executable by `anon` or `authenticated` (only `service_role` / DB owner).

Revoking uses `select public.revoke_admin_role('…')`, which refuses to remove the last administrator.
No administrator password exists anywhere in this project, and the app cannot change roles.

---

## 7. Error handling

`src/lib/errors.js` is the only place that decides what a user may see.

- Known SQLSTATEs map to fixed messages: `42501` → permission, `PT429` → rate limit, `P0002` → not
  found, `23505` → duplicate code, `22023/23514/22P02` → validation.
- Validation messages produced by our own functions are shown **only if** they contain no SQL, schema,
  policy or stack vocabulary.
- Network failures get “Something went wrong while connecting. Please try again.”
- Everything else gets “We’re experiencing a temporary issue. Please try again later.”
- Diagnostics are development-only and contain a name/code, never a payload or token.
- Server logs (Supabase) retain the full detail for the operator.

---

## 8. Security headers and browser protections

`vercel.json` applies, on every response:

```
Content-Security-Policy: default-src 'self'; base-uri 'self'; object-src 'none';
  frame-ancestors 'none'; frame-src 'none'; form-action 'self'; script-src 'self';
  style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:
  https://*.tile.openstreetmap.org https://tile.openstreetmap.org;
  font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co;
  worker-src 'self' blob:; upgrade-insecure-requests
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Cross-Origin-Opener-Policy: same-origin
Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=(), interest-cohort=()
```

Notes:

- `style-src 'unsafe-inline'` is required by Leaflet, which positions panes with inline styles. Scripts
  remain `'self'` only, so an injected `<script>` still cannot run.
- `connect-src` is limited to this origin and the Supabase project (`https` and `wss`).
- Images are limited to self, data/blob and OpenStreetMap tiles.
- `frame-ancestors 'none'` blocks click-jacking; `X-Frame-Options` is kept for older browsers.
- HSTS is safe on Vercel’s HTTPS domains; do not enable it if you serve the app over plain HTTP on a
  private network.
- Permissions-Policy allows geolocation for this origin only (the map’s “show my position” feature); no
  other sensors.

The header set was applied to a local production build through a static server and every flow
(including tiles and the map) ran with **no CSP violations**.

---

## 9. Secrets and environment

| Variable | Scope | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Public | Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public | `sb_publishable_…`; RLS is the boundary |
| `VITE_CAMPUS_CENTER_LAT/LNG`, `VITE_CAMPUS_MAP_ZOOM` | Public | Map defaults only |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_DISPATCH_SECRET`, `PARK_EASE_IP_SALT`, `PARK_EASE_ALLOWED_ORIGINS` | Edge Function secrets | Added by migration `0008`; never in the browser, the repository or the ZIP |

- No secret ever uses a `VITE_` prefix: those values are compiled into the bundle.
- `.env` is git-ignored and excluded from the delivered ZIP; `.env.example` contains placeholders.
- The `service_role` key is not used by the browser at all. Only the two Edge Functions added by
  `0008` use the copy Supabase injects into their own environment; a unit test scans every shipped
  file for credential shapes and fails the suite if one appears.
- The built bundle was searched for key material and long tokens: none found. The only occurrence of
  `sb_secret` is Supabase’s own prefix check inside the SDK — not a credential.
- **Rotation:** the publishable key can be rotated in Supabase at any time (redeploy afterwards). If a
  `service_role` key is ever exposed, rotate it immediately and review `security_audit` and the Auth
  logs.

---

## 10. Data handling

| Data | Where | Retention |
| --- | --- | --- |
| Name, email, registration number, vehicle preference | `profiles` | Until the account is deleted |
| Feedback text and status | `feedback` | Until resolved and pruned by the parking team |
| Availability and audit records | `parking_status`, `security_audit` | Operational history |
| Rate-limit events | `rate_limit_events` | Auto-deleted after 24 hours |
| Notification outbox (masked email, hashed IP, browser family) | `telegram_events` | 90 days, pruned on the next event |
| Parking bookings (slot, area, window, status) | `parking_bookings` | Kept as booking history |
| In-app notifications | `user_notifications` | Kept until the account is deleted |
| Booking audit trail | `booking_audit` | Append-only operational history |
| Recently viewed areas | Browser `localStorage` | Until cleared by the student |
| Geolocation | Browser memory (map screen) | Never stored or transmitted |

No analytics, no third-party scripts, no font CDN (Inter is bundled), no tracking pixels.

Booking writes are `SECURITY DEFINER` functions only: clients have no insert/update/delete grants on
the six booking tables, availability reads go through a function that always uses `now()` on the
server, and one-active-booking plus no-overlap are enforced by a partial unique index, an advisory
lock and a trigger. Full detail: [BOOKING_SYSTEM.md](BOOKING_SYSTEM.md).

Telegram notifications are optional. By default messages carry only a masked email (`ha•••@gmail.com`),
a timestamp, a coarse browser family and a truncated salted IP hash — no password, no full address, no
user id. An administrator can opt in to richer alerts with
`update public.notification_settings set include_pii = true where id;`, which adds the full address,
name and registration number to the message; that is a deliberate privacy trade-off, off unless set. See
[TELEGRAM_NOTIFICATIONS.md](TELEGRAM_NOTIFICATIONS.md) for the full data table and the threat model.

---

## 11. Verification

Executed in this environment:

- **63 SQL checks** against a real PostgreSQL engine: migrations apply cleanly; RLS is on and forced;
  students cannot read other profiles, write parking data, change availability, promote themselves or
  submit feedback as someone else; direct table writes fail even for administrators; RPC validation
  rejects unknown fields, invalid enums, bad coordinates, unknown buildings and oversized text; the
  feedback rate limit trips on the sixth submission; the audit trail records privileged actions; anon
  can read published parking only.
- **95 unit tests**: filters, availability logic, form validation, Zod schemas, error mapping, redirect
  safety, Telegram message templates, the failed-login reporter and a credentials scan of every
  shipped file.
- **89 Telegram SQL checks** and **101 booking SQL checks**: outbox triggers, masking, rate limits, dedupe, RLS, grants, attempt cap,
  retention and recovery.
- **Browser run** of every flow with the CSP applied: zero console errors, zero CSP violations.
- **Responsive matrix** across nine viewports: no horizontal overflow.
- `npm audit`: 0 vulnerabilities.

Not verified: the live Supabase project, real email delivery, and Auth rate-limit behaviour (dashboard
settings). Follow the checklist in `DEPLOYMENT.md`.

---

## 12. Incident checklist

1. **Suspected key exposure** — rotate the key in Supabase → API Keys; redeploy. If it was a
   `service_role` key, audit `security_audit`, `auth.audit_log_entries` and recent row changes.
2. **Suspicious availability changes** — check `security_audit` (`action = 'availability.set'`) and
   `parking_status.updated_by`.
3. **Feedback abuse** — the rate limit is per account; suspend or delete the account in Supabase Auth,
   then remove its feedback rows (`delete from feedback where user_id = …`).
4. **Compromised administrator** — `select public.revoke_admin_role('…')`, rotate that user’s password
   from the Supabase dashboard, then review the audit trail.
5. **XSS report** — the CSP blocks inline script; still treat it as real: inspect the input path, add a
   regression test to the schema suite, and redeploy.
6. **Telegram alert flood** — `update public.notification_settings set enabled = false where id;` then
   inspect `telegram_events` for the source. If the bot token is exposed, revoke it in @BotFather,
   set a new secret, and keep the dispatch secret unchanged.

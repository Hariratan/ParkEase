# Telegram notifications — ParkEase P07

Administrator notifications for **registration**, **sign-in** and **failed sign-in**, added as
migration `0008` on top of the existing project. Nothing in the existing schema, RLS, write functions,
authentication flow or email-confirmation settings was changed.

> Nothing in this document has been deployed or executed against a live project. Every value below is
> a placeholder you fill in at deployment time.

---

## 1. What is sent, and how much it can be trusted

| Event | Source | Trust label in Telegram |
| --- | --- | --- |
| `student_registered` | PostgreSQL trigger on `auth.users` INSERT | “verified by Supabase Auth” |
| `student_login` | PostgreSQL trigger on `auth.users.last_sign_in_at` | “verified by Supabase Auth” |
| `failed_login` | Browser report after `signInWithPassword()` rejects the password | **“Unverified client-reported attempt”** |
| `system_test` | `select public.enqueue_telegram_test();` | deployment check |

Supabase Auth exposes no server-side hook for a rejected password, so a failed attempt cannot be
confirmed by the authentication server. It is reported by the browser, stored as unverified, and
rendered with that label in both the message and the event payload (`verified: false`). Treat it as a
signal, never as proof of an attack.

## 2. Architecture

```
sign-up / sign-in
  auth.users  ──trigger──►  public.telegram_events (outbox, status, attempts)
                              │
                              └─trigger─► pg_net ─► Edge Function "telegram-notify"
                                                      │  verifies x-parkease-dispatch
                                                      │  claims the row (max 3 attempts)
                                                      └─► api.telegram.org (bot token)

rejected password (browser)
  authService.js ──POST {email}──► Edge Function "auth-event"
                                     │  origin allow-list, hashes the IP
                                     └─► public.record_failed_login()
                                           rate limits, dedupe, masked payload
                                             └─► public.telegram_events (as above)
```

Every step is asynchronous and best-effort. A trigger wraps its own work in an exception handler, so a
notification problem can never block a sign-up or a sign-in, and the failure is recorded in
`last_error` instead.

## 3. Data minimisation and privacy

| Data | Stored in Postgres | Sent to Telegram | Retention |
| --- | --- | --- | --- |
| Email | masked: `ha•••@gmail.com` (full address only when `include_pii` is on) | same value | 90 days |
| Name, registration number | only when `include_pii` is on | same | 90 days |
| Full email address | **never** | **never** | — |
| Password | **never accepted** | **never** | — |
| User id | only inside an opaque SHA-256 dedupe key | **never** | 90 days |
| Client IP | truncated salted hash (16 hex chars), only if `PARK_EASE_IP_SALT` is set | the same hash | 90 days |
| Raw client IP | only in the Edge Function's memory, for the hash | **never** | none |
| Browser / OS | coarse family (`Chrome`) | same | 90 days |
| Name, registration number, vehicle | **never** | **never** | — |

`include_pii` is the one switch that changes this table. It defaults to **false**: the masked behaviour
above. With

```sql
update public.notification_settings set include_pii = true where id;
```

new alerts also carry the full email address, the student's name and their registration number. Nothing
else changes — no password, no user id, the failed-login label and the 90-day retention stay identical —
but more personal data then leaves the deployment for Telegram, so turn it on only if your administrators
need it and your Telegram group is private. Existing rows keep whatever they were written with.

Why the trade-offs were made:

- **The email local part is masked**, because an administrator only needs to recognise the account and
  can look the full address up in Supabase Auth when an alert matters. Keeping the domain helps triage
  (`@lpu.in` student vs a random domain).
- **The IP is hashed with a secret salt and truncated.** It supports “same client, many addresses”
  without storing an address that could identify a student or a shared campus NAT.
- **Events expire after 90 days.** Pruning runs when a new event is queued, so no cron job is needed.
- **Telegram is a third party.** Messages leave your infrastructure and are retained under Telegram's
  own policy. Use a private administrators-only group, and keep the bot out of public chats. The
  messages contain no password, no full address and no user id, so a leaked message log exposes very
  little.
- **No account enumeration.** `record_failed_login` never reads `auth.users`; it records the attempt
  even for an address with no account, and the endpoint always answers `202`.

## 4. Secrets and configuration

Nothing below is committed. The migration contains **no secret value**: the dispatch secret is
generated inside PostgreSQL by `gen_random_uuid()` when the settings row is created.

### Edge Function secrets (`supabase secrets set`)

| Secret | Purpose |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | Bot token from BotFather |
| `TELEGRAM_CHAT_ID` | Administrators' group/channel id (negative for groups) |
| `TELEGRAM_DISPATCH_SECRET` | Shared secret; must equal `notification_settings.dispatch_secret` |
| `PARK_EASE_ALLOWED_ORIGINS` | Comma-separated site origins allowed to report failed logins |
| `PARK_EASE_IP_SALT` | Random string used to hash client IPs |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected into every Edge Function by Supabase.
They are never copied into a migration, the browser, the documentation or the ZIP.

### Database settings (`public.notification_settings`, one row)

| Column | Meaning |
| --- | --- |
| `enabled` | Master switch for queueing and sending |
| `notify_signups`, `notify_logins`, `notify_failed_logins` | Per-event switches |
| `functions_base_url` | `https://<project-ref>.supabase.co/functions/v1` (https only; `http://localhost` allowed for local work) |
| `dispatch_secret` | Generated value; read it once and copy it into the function secret |
| `include_pii` | `false` (default) = masked email, no name; `true` = full email, name, registration number (migration `0009`) |

No client role has any privilege on this table, so the secret cannot be read from the browser. Manage
it from the SQL editor.

## 5. Deployment — step by step

Do this in order. Steps 1–4 touch the database, 5–6 the functions, 7 the site.

### 5.1 Prerequisites

- Supabase CLI installed and the project linked: `supabase link --project-ref <project-ref>`.
- **pg_net** enabled: Dashboard → Database → Extensions → `pg_net`. Without it, events stay `pending`
  with `last_error = 'pg_net is not installed'` and can be re-sent later; nothing else breaks.
- Email confirmation stays exactly as it is in the hosted project. This feature never changes an Auth
  setting.

### 5.2 Create the bot and the administrators' chat

1. In Telegram, talk to **@BotFather** → `/newbot` → choose a name and username.
2. Copy the token. **Do not** paste it into a chat, an issue, a document or the repository.
3. Create a private group for administrators, add the bot, and promote it if you want it to post in a
   channel.
4. Get the chat id: send a message in the group, open
   `https://api.telegram.org/bot<token>/getUpdates` in a private window, and read
   `result[0].message.chat.id` (a negative number for groups). Close the tab afterwards.

### 5.3 Apply migrations 0008 and 0009

The existing `0001`–`0007` were applied by hand in this project, so apply `0008` and `0009` the same way:

1. Supabase Dashboard → SQL Editor → New query.
2. Paste the whole of `supabase/migrations/0008_telegram_notifications.sql`.
3. Run it once. It is additive and idempotent for its own objects (`create table if not exists`,
   `create or replace`, `drop trigger if exists`).
4. Repeat with `0009_notification_details.sql` (the opt-in `include_pii` switch). It only replaces
   functions and adds one column, so it is safe to run after `0008` at any time.

`supabase db push` also works **only** if this project's migration history is tracked by the CLI
(`supabase_migrations.schema_migrations`). If it is not, `db push` will try to re-apply `0001`–`0007`
and fail; use the SQL editor.

### 5.4 Configure and read the dispatch secret

```sql
update public.notification_settings
   set functions_base_url = 'https://<project-ref>.supabase.co/functions/v1',
       enabled = true
 where id;

select dispatch_secret from public.notification_settings;
```

Copy that value into step 5.5 and then close the tab. It is a shared secret between the database and the
function; do not regenerate it unless you update both sides.

### 5.5 Set the function secrets

```bash
supabase secrets set TELEGRAM_BOT_TOKEN="<bot token>"
supabase secrets set TELEGRAM_CHAT_ID="<chat id>"
supabase secrets set TELEGRAM_DISPATCH_SECRET="<value from step 5.4>"
supabase secrets set PARK_EASE_ALLOWED_ORIGINS="https://parkease-theta.vercel.app,http://localhost:5173"
supabase secrets set PARK_EASE_IP_SALT="$(openssl rand -hex 32)"
```

Use your real deployed origin. `PARK_EASE_IP_SALT` is only needed to record a hashed client IP; without
it, no address is recorded at all.

### 5.6 Deploy the two functions

```bash
supabase functions deploy telegram-notify
supabase functions deploy auth-event
```

`supabase/config.toml` already sets `verify_jwt = false` for both, which the CLI applies. If you deploy
from the dashboard instead, switch **Verify JWT** off for both — they authenticate their callers
themselves (shared secret, origin allow-list plus database rate limits). Do not switch it off for any
other function.

### 5.7 Verify the channel

```sql
select public.enqueue_telegram_test();
```

A “ParkEase notification test” message should arrive within a few seconds. Inspect the outbox:

```sql
select event_type, status, attempts, last_error, created_at
  from public.telegram_events
 order by created_at desc
 limit 10;
```

`status = 'sent'` means the full path works. `pending` with `pg_net is not installed` means the
extension is off: enable it, then run `select public.retry_telegram_dispatch();`.

### 5.8 Verify end to end

1. Register a new account → one “New student registered” message.
2. Sign in with it → one “Student signed in” message.
3. Sign in with the right email and a wrong password → one “Failed sign-in attempt” message carrying
   the unverified label. Repeat within a minute: no second message (dedupe).
4. Confirm an account that never signs in produces no message, and that nothing arrives while
   `enabled = false`.

### 5.9 Redeploy the site

The frontend change is small and needs no new environment variable: the reporting URL is derived from
`VITE_SUPABASE_URL`. Rebuild and redeploy Vercel as usual (`npm run build` → deploy). The existing CSP
already allows `https://*.supabase.co` in `connect-src`, so no header change is required.

## 6. Operating it

```sql
-- Pause everything (no new rows are queued, nothing is sent)
update public.notification_settings set enabled = false where id;

-- Silence one class of event
update public.notification_settings set notify_failed_logins = false where id;

-- Health check
select status, count(*) from public.telegram_events group by status;

-- Re-send pending rows (after enabling pg_net or fixing the base URL)
select public.retry_telegram_dispatch();
```

- **Retries:** the function claims a row at most three times. Each accepted row is marked `sent`;
  a rejection is marked `failed` with a short reason in `last_error`.
- **Retention:** rows older than 90 days are deleted when the next event is queued.
- **Administrators** can read the outbox through RLS (`public.is_admin()`), which is the basis for a
  future notifications page; there is no UI for it in this release.

## 7. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| No rows in `telegram_events` after a sign-up | `enabled` off, or `notify_signups` off, or `0008` not applied | Check the row, apply the migration |
| Row is `pending`, `last_error = 'pg_net is not installed'` | Extension disabled | Enable `pg_net`, then `select public.retry_telegram_dispatch();` |
| Row is `pending`, `last_error = 'dispatch not configured'` | Base URL or secret missing | Set `functions_base_url`; keep the secret in sync |
| Rows sit at `attempts = 1..3`, `failed` | Telegram rejected the message (bot token, chat id, bot removed from the group) | Fix the secret, then re-queue is not automatic — the row is exhausted; fix and verify with a new test event |
| Function returns `401` | `TELEGRAM_DISPATCH_SECRET` ≠ `notification_settings.dispatch_secret` | Copy the database value into the function secret |
| Failed-login alerts never arrive, other alerts do | Origin not in `PARK_EASE_ALLOWED_ORIGINS`, or a browser extension blocked the request | Add the deployed origin, redeploy nothing (secrets are live), retry |
| Message says “Unverified client-reported attempt” | Working as intended | — |
| Every failed login in a minute produces one alert | Per-minute dedupe | Intended |

## 8. Security notes

- **No secret in the repository.** A unit test (`src/lib/secretsContract.test.js`) scans every shipped
  file for bot-token, JWT, secret-key and hard-coded-secret shapes and fails the suite if one appears.
- **Least privilege.** `anon` and `authenticated` have no write privilege on the outbox, no privilege
  at all on the settings table, and cannot execute `record_failed_login`, `claim_telegram_event`,
  `enqueue_telegram_test`, `telegram_post_event` or `retry_telegram_dispatch`. There is no increment
  primitive exposed to clients either — every write goes through a `SECURITY DEFINER` function.
- **The dispatch endpoint is not public.** `telegram-notify` verifies a shared secret in constant time
  before touching the outbox; a mismatch returns `401` and no message is sent.
- **The reporting endpoint cannot be used as an oracle.** It always answers `202`, validates the body
  shape, fixes the email format, caps the body at 512 bytes, refuses unlisted origins, and applies
  three server-side rate limits plus a one-minute dedupe. It cannot confirm whether an account exists.
- **The service-role key stays in the function environment**, injected by Supabase. It is never in the
  browser bundle, a migration, a document or the ZIP.
- **Failure isolation.** Every trigger body is wrapped in an exception handler, so notification
  bookkeeping can never turn a successful registration or sign-in into an error.

## 9. What was verified in this workspace

| Check | Result |
| --- | --- |
| `npm test` (unit + contract + secrets scan) | 81 passed |
| `npm run test:sql` (existing 0001–0008 suite) | 63 passed |
| `npm run test:telegram` (0008 + 0009 suite) | 89 passed |
| `npm run build` | Production build succeeded |
| Edge Function TypeScript | Type-checked with `tsc --strict` using a Deno/`esm.sh` declaration shim |
| Real Telegram delivery, live deploy, hosted Auth | **Not run** — no token, no service key, and deployment was explicitly out of scope |

## 10. Rollback

Disable first — it stops all new rows and all sending, and keeps the audit trail:

```sql
update public.notification_settings set enabled = false where id;
```

To remove the feature completely (destroys the notification audit trail):

```sql
drop trigger if exists on_auth_user_signup_notify on auth.users;
drop trigger if exists on_auth_user_login_notify on auth.users;
drop function if exists public.notify_auth_signup();
drop function if exists public.notify_auth_login();
drop function if exists public.record_failed_login(text, text, text);
drop function if exists public.enqueue_telegram_test();
drop function if exists public.retry_telegram_dispatch(integer);
drop function if exists public.claim_telegram_event(uuid);
drop function if exists public.notification_identity(uuid, jsonb);
drop function if exists public.enqueue_telegram_event(text, text, jsonb);
drop function if exists public.mask_email(text);
drop table if exists public.telegram_events;
drop table if exists public.notification_settings;
```

Then delete the two functions (`supabase functions delete telegram-notify`, `supabase functions delete
auth-event`) and revert the frontend change in `src/services/authService.js`. No existing table, policy
or Auth setting is affected either way.

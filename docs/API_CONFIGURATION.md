# API and configuration reference — ParkEase P07

The app has no custom backend. Its “API” is the Supabase client library talking to PostgREST, with Row
Level Security as the authorisation layer. This document lists the configuration surface and the
queries each screen performs.

---

## 1. Environment variables

| Variable | Required | Example | Purpose |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes (for live mode) | `https://abcd.supabase.co` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes (for live mode) | `sb_publishable_xxx` | Public client key; RLS enforces access |
| `VITE_CAMPUS_CENTER_LAT` | No | `31.2530` | Approximate map centre latitude |
| `VITE_CAMPUS_CENTER_LNG` | No | `75.7030` | Approximate map centre longitude |
| `VITE_CAMPUS_MAP_ZOOM` | No | `15` | Initial zoom level (1–19) |

Notes:

- `VITE_` values are inlined at build time. Changing one requires a rebuild/redeploy.
- `VITE_SUPABASE_ANON_KEY` is accepted as a fallback for the publishable key, so projects created
  before publishable keys existed still work.
- If both Supabase variables are absent, `src/lib/config.js` sets `isSupabaseConfigured = false` and
  every service falls back to the browser preview store. The UI shows a yellow notice.
- The map centre is **not** a campus coordinate; it is a visual anchor for placeholder pins. Verified
  coordinates live in the database, not in environment variables.
- Telegram notification secrets (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_DISPATCH_SECRET`,
  `PARK_EASE_IP_SALT`) are **not** frontend variables. They live in Edge Function secrets only; the
  browser derives the reporting URL from `VITE_SUPABASE_URL`. See
  [TELEGRAM_NOTIFICATIONS.md](TELEGRAM_NOTIFICATIONS.md).

---

## 2. Supabase client

`src/services/supabaseClient.js`

```js
createClient(supabaseUrl, supabasePublishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
```

- `detectSessionInUrl` is what makes the password-recovery link work: Supabase returns to
  `/reset-password` with a session in the URL fragment.
- The session is stored under the `parkease-auth` key so it does not collide with other apps on the same
  domain.
- No service-role client exists in this repository.

---

## 3. Service layer

| Module | Responsibility | Main calls |
| --- | --- | --- |
| `authService.js` | Session, profile bootstrap, password flows | `auth.signInWithPassword`, `auth.signUp`, `auth.signOut`, `auth.resetPasswordForEmail`, `auth.updateUser`; `update_own_profile` RPC |
| `parkingService.js` | Catalogue and admin writes | `parking_locations` select (+ nested `parking_status`), `admin_save_parking` / `admin_delete_parking` / `admin_set_availability` RPCs, stats |
| `feedbackService.js` | Submissions and review | `feedback` select, `submit_feedback` / `admin_update_feedback_status` RPCs |
| `mappers.js` | DB row ⇄ UI shape | plain functions, no network |
| `demo/demoStore.js` | Preview mode only | `localStorage`, no network |

### Query shapes

**List parking (student)**

```js
supabase
  .from('parking_locations')
  .select('*, parking_status(status, note, source, updated_at, updated_by)')
  .eq('is_published', true)
  .order('code');
```

**Single area**

```js
supabase.from('parking_locations').select(/* same select */).eq('id', id).maybeSingle();
```

**Record availability (admin)**

```js
supabase.rpc('admin_set_availability', {
  p_parking_location_id: id,
  p_status: status,
  p_note: note || null,
});
```

**Submit feedback**

```js
supabase.rpc('submit_feedback', {
  p_category: category,
  p_subject: subject,
  p_message: message,
  p_parking_location_id: id || null,
  p_contact_ok: contactOk,
});
```

**Admin feedback queue**

```js
supabase.from('feedback')
  .select('*, profiles(full_name, email), parking_locations(name)')
  .order('created_at', { ascending: false });
```

The nested profile join only returns data for administrators, because RLS on `profiles` limits a
student to their own row.

---

## 3a. Validated write functions (RPC)

Direct `INSERT/UPDATE/DELETE` on the application tables is not granted to `authenticated`. Every write
is a Postgres function that validates its arguments, checks the caller and applies a rate limit.

| RPC | Arguments | Who | Server-side checks | Rate limit |
| --- | --- | --- | --- | --- |
| `update_own_profile` | `p_full_name`, `p_registration_number`, `p_vehicle_preference` | signed-in user | name/registration format, no markup, own row only | 10 / 5 min |
| `submit_feedback` | `p_category`, `p_subject`, `p_message`, `p_parking_location_id`, `p_contact_ok` | signed-in user | category enum, 5–100 subject, 20–1000 message, published area, `user_id = auth.uid()` | 5 / 10 min |
| `admin_save_parking` | `p_id` (null to create), `p_payload` (jsonb) | administrator | payload key allow-list, enums, ≥1 vehicle, buildings exist, coordinate pair + ranges, code pattern | 60 / 10 min |
| `admin_delete_parking` | `p_id` | administrator | existence | 30 / 10 min |
| `admin_set_availability` | `p_parking_location_id`, `p_status`, `p_note` | administrator | status enum, note ≤ 240, area exists | 120 / 10 min |
| `admin_update_feedback_status` | `p_id`, `p_status` | administrator | status enum, existence | — |
| `grant_admin_role` / `revoke_admin_role` | `p_email` | `service_role` / DB owner | email format, existing account, last-admin guard | — |

`p_payload` accepts exactly these keys (anything else is rejected by name):
`name, code, parkingCode, category, accessScope, location, primaryBuildingCode, servesBuildingCodes,
vehicleTypes, rules, timings, authorisedUsers, specialConditions, latitude, longitude,
coordinatesVerified, isPublished, sourcePage, sourceNote`.

Errors follow PostgREST conventions: `42501` permission (mapped to a friendly message),
`PT429` rate limit, `22023` validation with a human-readable message, `P0002` not found, `23505`
duplicate code. `src/lib/errors.js` turns them into safe UI text.

## 4. Filtering: client or server?

The catalogue is small (35 areas, 64 buildings), so the finder loads the catalogue once and filters in
the browser. This keeps every filter instantaneous, keeps URLs shareable and avoids a round trip per
keystroke.

If the dataset grows past a few hundred areas, move the predicates to PostgREST:

```
GET /rest/v1/parking_locations
  ?is_published=eq.true
  &serves_building_codes=cs.{B25}
  &vehicle_types=cs.{two-wheeler}
  &category=eq.day
  &order=code
```

`serves_building_codes` and `vehicle_types` are GIN-indexed for exactly this.

---

## 5. Adding verified parking coordinates

1. Sign in as an administrator.
2. **Admin → Parking areas → Edit** the area.
3. Either click the map to place the pin or type the numbers.
4. Tick **These coordinates are verified by the campus parking team**.
5. Save.

What changes:

- The student map pin becomes solid (not dashed) and stops saying “approximate”.
- The detail page shows the coordinates and enables **Open walking directions**
  (`https://www.openstreetmap.org/directions?...`).
- `coordinates_verified = true` in the database; the constraint requires a complete coordinate pair.

To find coordinates responsibly: open the location in OpenStreetMap, right-click the exact spot, and
copy the numbers. Confirm the spot with campus security before marking it verified; a mis-placed pin is
worse than an honest placeholder.

---

## 6. Map configuration

- Tile source: OpenStreetMap standard tiles (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`).
- Attribution is required and shown by Leaflet’s attribution control.
- The app uses `divIcon` HTML pins instead of image markers, so no marker assets are bundled and status
  colours come from CSS classes.
- Placeholder pins are laid out deterministically (grid around the configured centre) so the same area
  always appears in the same spot between reloads.
- Leaflet calls `invalidateSize()` on mount and on container resize, which is required because the map
  lives inside a CSS grid.

Production note: the public OSM tile servers have a usage policy. For anything beyond a course project,
use a paid tile provider or self-hosted tiles and update `campusMapConfig.tileUrl` in
`src/lib/config.js`.

---

## 7. Generated data files

`src/data/parkingDataset.js` is **generated**, not hand-edited. It is produced from
`supabase/seed/source-brochure-extract.json` by a script that normalises categories, vehicle types,
access scopes, building codes and display names.

To change the dataset:

1. Update the source extract (or replace it with a newer confirmed brochure).
2. Regenerate the JS module and `supabase/seed.sql` with the same rules.
3. Run `npm test` — the filter tests assert the shape and behaviour.
4. Re-run the seed against a fresh database.

Do not add capacities, occupancy or coordinates to the dataset. Those belong in the database, entered by
an administrator.

---

## 8. Error handling conventions

- Every service wraps its call in `toAppError()` (`src/lib/errors.js`), which maps SQLSTATE/HTTP status
  to a fixed message. Raw database text is never shown.
- Validation messages raised by our own functions are shown only if they contain no SQL/schema/policy
  vocabulary; otherwise the generic “Please check the information you entered.” is used.
- Supabase auth errors are translated in `authService.js` (`Invalid login credentials` → “Unable to sign
  in. Please check your details and try again.”; 429 → rate-limit message).
- Network failures leave the previous data on screen and offer **Try again** via the page’s reload
  handler.
- A render error is caught by `ErrorBoundary`, which shows a reload action instead of a blank page and
  logs only a development diagnostic.
- `logDiagnostic()` writes a scope and error code in development only — never payloads or tokens.

---

## 9. Limits and quotas

| Resource | Practical limit in this design |
| --- | --- |
| Parking areas | Comfortable to a few hundred with client filtering; beyond that, server-side filters |
| Feedback | Unbounded; the admin page loads all rows — add pagination before it reaches thousands |
| Map markers | 35 now; above ~500 pins, add clustering |
| Supabase free tier | 500 MB database, 50k monthly active users, projects pause after 7 days idle |
| Feedback rate limit | 5 submissions per account per 10 minutes (server-side) |
| Profile updates | 10 per account per 5 minutes |
| Admin writes | 60 parking saves, 30 deletes, 120 status updates per 10 minutes |
| OSM tiles | Public usage policy; suitable for a course project, not for high traffic |

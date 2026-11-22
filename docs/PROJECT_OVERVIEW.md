# Project overview — ParkEase P07

**ParkEase — Where Did I Park?**
Lovely Professional University · INT335 Design Thinking · Section K2P25PS · Session 2026–27
Faculty mentor: Dr. Anuj Sharma · Team lead & web builder: Hari Ratan Kumar (12509973)

---

## 1. Problem

LPU publishes its parking arrangements in a security brochure: VIP areas, reserved areas, designated
official parking, day parking and hostel parking, each with authorised users and timing windows. That
information is accurate but hard to use in the moment. A student arriving for a class in Block 25 has
to find the brochure, work out which of the 35 rows applies to a two-wheeler, and then remember which
gate it is near — while already walking.

Three problems follow:

1. **Search cost.** The rules are organised by parking category, not by the building a student is
   going to.
2. **Access confusion.** Many areas look like student parking but are reserved for officials, vendors,
   visitors or hostellers. Students discover this after walking over.
3. **Status blindness.** Even a correct area may be full. Nothing currently tells a student what the
   area was like ten minutes ago.

## 2. Objective

Build a small, honest, student-facing product that:

- answers “where can I park near my next class?” in a few taps;
- reproduces the campus rules faithfully, including access restrictions;
- shows availability **only** when a human has recorded it;
- gives the parking team a simple way to maintain records and read student feedback;
- never pretends to know something the source does not publish.

## 3. Scope

### In scope (MVP)

| Area | Delivered |
| --- | --- |
| Authentication | Email/password registration, login, logout, forgot/reset password, protected routes |
| Discovery | Search, vehicle filter, building filter, category, access, status, sort, reset |
| Information | Parking details with rules, timings, authorised users, buildings served, source page |
| Map | Leaflet + OpenStreetMap, labelled pins, legend, selection panel, geolocation dot |
| Availability | Manual status per area: available / occupied / unknown / unverified, with time and source |
| Administration | Area CRUD, publish toggle, coordinate picker, status updates, feedback queue, statistics |
| Feedback | Categorised submissions linked to an area, with the student’s own history and status |
| Account | Profile editing, vehicle preference, registration number |
| Quality | Validation, loading skeletons, empty and error states, responsive layouts, keyboard focus, tests |
| Security | Validated RPC writes, RLS, server-side rate limits, audit trail, CSP/HSTS, safe errors, dependency audit |

### Out of scope (deliberately)

- Parking space reservation or booking.
- Payments, subscriptions or permits.
- IoT sensors, ANPR cameras, gate counters or any claim of live detection.
- AI prediction of occupancy.
- Turn-by-turn navigation inside the app (OpenStreetMap directions are linked once coordinates are
  verified).
- Native mobile apps.
- Notifications, chat or social features.

Each of these is excluded because it either needs hardware the campus has not deployed, creates a
commercial obligation the project cannot meet, or would tempt the app into inventing data.

## 4. Users and jobs

| User | Job to be done | Success looks like |
| --- | --- | --- |
| Day scholar (two-wheeler) | “Park near Block 25 before my 9 am class” | Two taps, sees the relevant area, its rules and whether anyone recorded it as free |
| Day scholar (four-wheeler) | “Is the Western Gate area open to me?” | Access label and authorised-user wording are visible before leaving |
| Hostel student | “Where do visitors park near GH-3?” | Hostel parking categories are searchable and clearly marked as visitor parking |
| Parking administrator | “Mark Block 25 full; read today’s complaints” | One screen for status, one queue for feedback, no spreadsheet |
| Project evaluator | “Does this solve a real problem honestly?” | A working product with traceable data and explicit limitations |

## 5. Product principles

1. **Traceable data over impressive data.** Every seeded record carries its printed page number; the
   extract is in `supabase/seed/`.
2. **Say “unknown” out loud.** Four availability states exist so the UI never has to fake a fifth.
3. **Rules before routes.** Access restrictions are shown as prominently as location, because a
   correct area you may not use is not an answer.
4. **Administrators are the source of truth.** Students cannot write parking data at all.
5. **Works before the database exists.** A labelled preview store lets the interface be reviewed
   without a Supabase project; nothing about it pretends to be production.

## 6. Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│ Browser (React 18 + Vite)                                           │
│                                                                     │
│  Pages ──► hooks ──► services ──► Supabase JS client ──┐            │
│    │                     │            │                 │            │
│    │                     │            └─ reads: PostgREST (RLS)      │
│    │                     │            └─ writes: RPC ──┐            │
│    │                     └── preview store (no env)     │            │
│    └── components / context (auth, toast)               │            │
└─────────────────────────────────────────────────────────┼───────────┘
                                                          │ HTTPS
                                            ┌─────────────▼───────────┐
                                            │ Supabase                │
                                            │  Auth (JWT, bcrypt)     │
                                            │  PostgreSQL + RLS       │
                                            │  validated RPC functions│
                                            │  rate limits + audit    │
                                            │  profiles / buildings / │
                                            │  parking_locations /    │
                                            │  parking_status /       │
                                            │  feedback               │
                                            └─────────────────────────┘
        Leaflet + OpenStreetMap tiles (read-only, public)
```

**Layers**

- `pages/` — route-level screens, no direct database calls.
- `hooks/` — data loading (`useParkingData`), debouncing, recent views, document title.
- `services/` — every query and mutation, with a single switch between Supabase and the preview store.
- `lib/` — pure functions: filtering/ranking, availability resolution, validation, geo maths, config.
- `components/` — UI primitives, shared patterns, layout, map.
- `context/` — session and toast state.

This separation is what makes the pure logic testable without a browser or a database.

### Data model

```
auth.users 1───1 profiles
                  │
                  │ 1
                  ▼
              feedback ──► parking_locations ◄── buildings (code)
                                 │ 1
                                 ▼
                           parking_status (unique per area)
```

- `parking_locations.serves_building_codes` is a text array (GIN-indexed) listing every block an area
  serves, so the building filter is one indexed predicate instead of a join table.
- `parking_status` is a single current-state row per area. A future history table or sensor feed can be
  added without changing the student-facing payload.
- Enums constrain category, vehicle type, access scope and status so a typo cannot become a new state.

### Availability model

| State | Set by | Timestamp shown | Meaning |
| --- | --- | --- | --- |
| `available` | Administrator | Yes | Spaces were free when checked |
| `occupied` | Administrator | Yes | Area was full when checked |
| `unknown` | Administrator (cleared) or none | Yes if deliberately cleared | No current observation |
| `unverified` | Seed import | No | Record exists, nobody has confirmed it |

The UI shows the source (“Manual administrator update” / “Brochure import”) and flags a recorded status
older than 24 hours as stale. No counts of spaces exist anywhere.

### Coordinate strategy

No parking coordinates are published, so:

1. The seed stores `latitude = null`, `longitude = null`, `coordinates_verified = false`.
2. The map places such areas on a deterministic, clearly labelled placeholder grid around an
   approximate map centre (configurable through `VITE_CAMPUS_CENTER_*`).
3. Pins for placeholders are dashed, popups say “Approximate position — coordinates not verified”, and
   directions are disabled.
4. An administrator sets real coordinates with a click on the map and marks them verified; the pin
   becomes solid and OpenStreetMap directions become available.

This satisfies “do not invent coordinates” while still delivering a usable map.

## 7. Security posture

- Supabase Auth issues the session and hashes passwords; the app never handles them.
- RLS is enabled **and forced** on every table, including the audit and rate-limit tables.
- Students read published parking, their own profile and their own feedback. They cannot write tables at
  all: profile edits, feedback and every administrator action go through validated `SECURITY DEFINER`
  functions that check `auth.uid()` / `is_admin()`.
- Direct `INSERT/UPDATE/DELETE` is not granted to `authenticated`, so PostgREST cannot be used to bypass
  the validation functions — even by an administrator.
- Role escalation is blocked by the absence of an `UPDATE` grant on `profiles.role`, a trigger, and a
  provisioning function executable only by `service_role` / the database owner.
- Input is validated twice: Zod schemas in the client for feedback and consistency, PostgreSQL
  functions for authority (lengths, allow-lists, coordinate pairs, building existence, unknown-field
  rejection).
- Server-side rate limits: feedback 5/10 min, profile 10/5 min, admin writes 30–120/10 min.
- Privileged actions are appended to `security_audit` with actor, action, entity and time.
- Errors are translated centrally; SQL, policy names and stack traces never reach the UI.
- Security headers: CSP (no inline script), HSTS, frame-ancestors, Permissions-Policy, COOP.
- No secret keys in the frontend, ever. Only the publishable key is used.

Details and verification: [`SECURITY.md`](SECURITY.md); audit findings:
[`SECURITY_AUDIT.md`](SECURITY_AUDIT.md).

## 8. Design direction

- Deep navy as the primary surface, white cards, mustard accents, light grey canvas.
- Inter (bundled variable font, no external request), generous spacing, 14–18 px radii, soft shadows.
- Status colour is semantic and never the only signal: every badge carries a label and a timestamp.
- Responsive from 360 px phones (bottom navigation, stacked cards, collapsible filters) to wide
  dashboards (sticky filter rail, two-column detail layout, dark admin sidebar).
- Motion limited to a short fade/slide on load and hover elevation; respects
  `prefers-reduced-motion`.

## 9. Evaluation mapping

| INT335 design-thinking stage | Evidence in the project |
| --- | --- |
| Empathise | Jobs table above; feedback loop built into the product |
| Define | Three problem statements, explicit out-of-scope list |
| Ideate | Filter model, availability states, map placeholder strategy |
| Prototype | Working React app, real database schema, seeded from the campus source |
| Test | Unit tests for filters/validation/availability, SQL tests for constraints and RLS, browser smoke run of every flow |

## 10. Limitations

1. **Data freshness.** Records describe the brochure as recompiled in 2021; parking arrangements change.
2. **No live occupancy.** Manual only; a status can be stale within minutes.
3. **No verified coordinates.** Every pin is a placeholder until an administrator sets real ones.
4. **Building names are block numbers.** The source does not give official names.
5. **No capacities.** The source publishes none, and none are shown.
6. **Single campus.** The schema assumes one campus; multi-campus would need a `campus` table.
7. **No automated email.** Feedback replies happen outside the app.
8. **No real-time subscription.** Status refreshes on load or action, not by push.
9. **Accessibility is reviewed, not certified.** Focus states, labels, contrast and keyboard paths are
   implemented and manually checked; no formal WCAG audit was performed.
10. **Rate limiting runs in PostgreSQL**, shared but database-bound; login throttling depends on Supabase
    Auth settings.
11. **Sessions live in browser storage** (static SPA); HttpOnly cookies would need an SSR backend.

## 11. Roadmap

**Next (small, high value)**

- Status history table + “last three observations” on the detail page.
- Bulk status entry for a morning sweep.
- QR codes on parking boards linking straight to an area.
- Export feedback to CSV for the security office.

**Later (needs institutional buy-in)**

- Verified coordinate survey by campus security.
- Realtime status via Supabase Realtime once updates are frequent enough to matter.
- Integration with an official gate or ANPR system — only if the university deploys one, and only with
  a documented data agreement.
- Multi-campus and academic-calendar awareness (event days, exam weeks).

**Never in this project**

- Invented capacity numbers or “predicted” occupancy presented as fact.
- Booking or paid reservations.

## 12. Deliverables

- Complete React application source with build configuration and lockfile.
- Seven SQL migrations (schema, RLS, security hardening, admin provisioning), seed data, and the
  brochure extract used to generate it.
- Documentation: README, database setup, deployment, user guide, this overview, API/security notes.
- Automated checks: 43 unit tests, a 63-check SQL/RLS/RPC harness (`npm run test:sql`), browser smoke
  and responsive scripts.
- A single ZIP archive for submission: `ParkEase_P07_Complete_Project.zip`.

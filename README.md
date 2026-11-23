# ParkEase — P07: Where Did I Park?

A campus parking finder for **Lovely Professional University**, built as the INT335 Design Thinking
project for section K2P25PS (academic session 2026–27).

ParkEase turns the university’s printed parking rules into a searchable, honest interface: choose your
vehicle and your academic block, see the areas that accept you, read the rules and timings from the
campus source, and check the availability an administrator last recorded.

> **What this app does not do.** There are no sensors, cameras or gate counters. Capacities, live
> occupancy and geographic coordinates are not published in the campus source, so ParkEase does not
> invent them. Availability is a **manual record** and map pins are **labelled placeholders** until an
> administrator enters verified coordinates.

**Project identity**

| Field | Value |
| --- | --- |
| Project | ParkEase — P07 “Where Did I Park?” |
| University | Lovely Professional University (LPU) |
| Course | INT335 — Design Thinking |
| Section | K2P25PS |
| Session | 2026–27 |
| Faculty mentor | Dr. Anuj Sharma |
| Team lead & web builder | Hari Ratan Kumar (12509973) |

---

## Feature summary

**Students**

- Register, sign in, sign out, request a password reset and set a new password.
- **Book a parking slot**: pick a numbered car (C001–C100) or bike (B001–B150) slot in any area, hold
  it for three minutes, confirm a 1–6 hour booking, then extend or release it from My bookings.
  Availability, the one-booking-per-account rule and conflicts are enforced by the database; a
  reminder arrives an hour before expiry and the slot frees itself automatically.
- Dashboard with a vehicle-first search, building picker, status summary and recently viewed areas.
- Parking finder with search, vehicle type, academic building, category, access-permission and status
  filters, sort options, active-filter chips, reset, empty states and shareable URLs.
- Parking details: rules, authorised users, timings, access scope, buildings served, coordinates,
  recorded availability with its last-updated time and source.
- Campus map (Leaflet + OpenStreetMap) with labelled pins, selection panel, legend, and “show my
  position” (browser geolocation, never stored).
- Profile editing, personal feedback history, and a feedback form tied to a parking area.

**Administrators** (role granted in Supabase, never from the UI)

- Dashboard statistics: areas, published areas, recorded availability split and unverified
  coordinates.
- Create, edit, publish/unpublish and delete parking areas, including vehicle types, buildings served,
  rules, timings and a click-to-place coordinate picker.
- Manual availability updates with a note, stored with the time and the administrator account.
- Feedback queue with status management (new → in review → resolved).
- Booking console: every booking with the student's name, email and registration number, cancellation,
  slot activation and the booking rules (capacities, durations, hold, reminder).
- Optional Telegram alerts for registrations, sign-ins and failed sign-ins, delivered by an Edge
  Function with secrets kept out of the browser and the repository. Failed sign-ins are labelled
  unverified client-reported attempts. Off by default; see
  [`docs/TELEGRAM_NOTIFICATIONS.md`](docs/TELEGRAM_NOTIFICATIONS.md).

**Security**

- Supabase Auth for passwords and sessions; no password ever touches application code.
- Row Level Security on every table, plus validated `SECURITY DEFINER` functions for every write — direct
  table writes are not granted to clients, so the API cannot bypass validation.
- Server-side rate limiting (feedback, profile updates, admin actions) stored in PostgreSQL, not in the
  browser.
- Administrator role granted only through an audited SQL function; self-promotion blocked by both
  column grants and a trigger.
- Audit trail for privileged actions, safe error messages (no SQL or stack traces), strict CSP/HSTS
  headers, same-origin redirect allow-list.
- 95 unit tests, a 63-check SQL security suite (`npm run test:sql`), an 89-check Telegram suite
  (`npm run test:telegram`), a 101-check booking suite (`npm run test:booking`), an 11-check headless
  browser smoke test (`npm run test:ui`) and a static scan that fails the build if a credential shape
  ever appears in a shipped file; `npm audit` reports 0 vulnerabilities.

**Engineering**

- React 18 + Vite 7, React Router 7, Tailwind CSS 3, Lucide icons, Zod schemas.
- Supabase (PostgreSQL, Auth, Row Level Security) with ten migrations, two Edge Functions and a seed
  file. Booking writes are validated `SECURITY DEFINER` functions with advisory locks, partial unique
  indexes and an audit trail.
- Service layer isolating every database call; a browser-only preview store lets the UI run before a
  Supabase project is connected.
- Pure filter, validation and availability logic covered by unit tests; migrations, constraints, RLS
  and RPC validation verified against a real PostgreSQL engine.

---

## Technology stack

| Layer | Choice |
| --- | --- |
| UI | React 18, Vite 7, Tailwind CSS 3, Lucide React |
| Validation | Zod 4 (shared client schemas) + PostgreSQL functions (authority) |
| Routing | React Router 7 |
| Maps | Leaflet 1.9, React Leaflet 4, OpenStreetMap tiles |
| Backend | Supabase (PostgreSQL 15, Supabase Auth) |
| Security | Row Level Security, column-level grants, role trigger |
| Tests | Vitest (unit), PGlite SQL security harness, Puppeteer smoke/responsive scripts |
| Deployment | Vercel (static build) + GitHub |

No paid APIs, no service_role key in the browser, no extra backend service.

---

## Quick start

```bash
npm install
cp .env.example .env      # then paste your Supabase URL and publishable key
npm run dev               # http://localhost:5173
```

If `.env` is still empty the app starts in **preview mode**: the brochure dataset is loaded from the
browser, and two local accounts are available (see below). Preview mode is labelled in the UI and is
not the production data path.

```bash
npm run build     # production build in dist/
npm run preview   # serve the production build on http://localhost:4173
npm test          # 43 unit tests: filters, validation, schemas, errors, geo
npm run test:sql  # 63 checks: migrations, RLS, RPC validation, rate limits (local PostgreSQL)
```

### Preview accounts (no database)

| Role | Email | Password |
| --- | --- | --- |
| Student | `student@parkease.demo` | `ParkEase@123` |
| Administrator | `admin@parkease.demo` | `ParkEase@123` |

These exist only inside the browser preview store. They are not part of the Supabase schema and are
never created in a real project.

---

## Environment configuration

Copy `.env.example` to `.env` and fill in:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Optional map settings:

```dotenv
VITE_CAMPUS_CENTER_LAT=31.2530
VITE_CAMPUS_CENTER_LNG=75.7030
VITE_CAMPUS_MAP_ZOOM=15
```

- `VITE_SUPABASE_PUBLISHABLE_KEY` is the modern publishable key (Project Settings → API Keys). The
  legacy anon key also works in the same variable.
- **Never** put a `service_role` key, database password or JWT secret in this file. Values prefixed
  with `VITE_` are compiled into the browser bundle.
- `.env` is git-ignored; only `.env.example` is committed.

`src/lib/config.js` validates the values and decides whether the app talks to Supabase or runs in
preview mode.

---

## Project structure

```
ParkEase/
├── public/                     favicon, robots.txt
├── src/
│   ├── components/
│   │   ├── layout/             header, footer, logo, bottom navigation
│   │   ├── map/                Leaflet map, pin icons
│   │   ├── shared/             route guards, page header, parking card, badges
│   │   └── ui/                 button, card, fields, modal, toast, states
│   ├── context/                AuthContext, ToastContext
│   ├── data/                   generated brochure dataset (buildings + areas)
│   ├── hooks/                  parking data, debounce, recent views, title
│   ├── layouts/                public, student app, admin shells
│   ├── lib/                    config, constants, format, validation, filters, geo
│   ├── pages/                  landing, auth, dashboard, finder, map, details,
│   │   └── admin/              profile, feedback + admin pages
│   ├── services/               Supabase client, API services, preview store
│   ├── styles/                 Tailwind entry + Leaflet overrides
│   ├── App.jsx                 route table
│   └── main.jsx                entry point
├── supabase/
│   ├── migrations/             0001–0005 SQL migrations
│   ├── seed.sql                parking areas, buildings, unverified statuses
│   ├── seed/                   brochure extract used to generate the seed (CSV + JSON)
│   └── config.toml             optional local CLI configuration
├── scripts/                    sql-security-test.mjs (npm run test:sql)
├── docs/                       setup, deployment, user guide, overview, API, security
├── .env.example
├── index.html
├── package.json / package-lock.json
├── tailwind.config.js
├── vite.config.js
└── vercel.json
```

---

## Database in one paragraph

Five tables — `profiles`, `buildings`, `parking_locations`, `parking_status`, `feedback` — with enums,
foreign keys, check constraints, GIN indexes for array filters and `updated_at` triggers. RLS is
enabled and forced on every table: published parking is readable by anyone; a student reads only their
own profile and feedback; only an administrator can write parking data, status or feedback reviews;
and role changes are blocked at both the column-grant and trigger level. The seed imports **35 parking
records** (33 in the brochure’s official summary plus 2 supplementary route-table entries) and **64
buildings**, all with `unverified` availability and no coordinates.

Writes do not go to tables directly: `submit_feedback`, `update_own_profile` and the `admin_*`
functions validate every field, check the caller and apply rate limits. Direct `INSERT/UPDATE/DELETE` is
not granted to `authenticated`, so the REST API cannot skip those checks.

Full instructions: [`docs/DATABASE_SETUP.md`](docs/DATABASE_SETUP.md). Security model:
[`docs/SECURITY.md`](docs/SECURITY.md). Audit findings: [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md).

---

## Documentation

| Document | Contents |
| --- | --- |
| [docs/DATABASE_SETUP.md](docs/DATABASE_SETUP.md) | Create the Supabase project, run migrations, seed, grant the admin role, verify RLS |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | GitHub, Vercel, environment variables, auth redirect URLs, post-deploy checks |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | Student and administrator walkthroughs |
| [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) | Objectives, scope, architecture, MVP, roadmap |
| [docs/API_CONFIGURATION.md](docs/API_CONFIGURATION.md) | Environment variables, keys, map configuration, adding verified coordinates |
| [docs/SECURITY.md](docs/SECURITY.md) | Threat model, RLS, validated RPCs, rate limits, headers, incident checklist |
| [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) | What was audited, what was found, what was fixed, residual risks |
| [docs/TELEGRAM_NOTIFICATIONS.md](docs/TELEGRAM_NOTIFICATIONS.md) | Telegram alerts: architecture, privacy, secrets, step-by-step deployment, rollback |
| [docs/BOOKING_SYSTEM.md](docs/BOOKING_SYSTEM.md) | Slot booking: schema, rules, holds, expiry, reminders, admin, deployment, troubleshooting |

---

## Screenshots

Selected screens are in [`docs/screenshots/`](docs/screenshots) — landing page, sign-in, student
dashboard, finder, parking details, campus map, feedback, admin overview, parking list, edit form,
availability, feedback queue, and the mobile layouts.

## Administrator access

Roles are never granted from the browser. After registering the administrator account:

```sql
select public.grant_admin_role('kumarhariratan@gmail.com');  -- replace with the registered address
```

The function validates the address, requires an existing account, writes an audit row, and is executable
only by `service_role` or the database owner. Revoke with `public.revoke_admin_role(...)`; the last
administrator cannot be removed.

## Data provenance and limitations

- Parking records are transcribed from the **LPU Division of Security and Safety brochure, Chapter 4:
  Traffic and Parking Management Within Campus** (recompiled 2021). Every record keeps its printed
  page number, and the extract used is included in `supabase/seed/`.
- The brochure publishes no capacities, no live occupancy and no coordinates. ParkEase therefore shows
  **no capacity numbers**, records availability manually, and labels every unverified map pin as
  approximate.
- Building names beyond block numbers are not in the source; the seed uses “Block 14”, “GH-1” and so
  on, with a note asking an administrator to rename them once campus records confirm the names.
- Parking rules change during events and exams. The app is advisory; campus signage and security
  instructions always win.
- Password reset emails, email confirmation and session management come from Supabase Auth and require
  the redirect URLs in `docs/DEPLOYMENT.md` to be configured for the deployed domain.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serves the built app locally |
| `npm test` | Runs the Vitest unit suite (81 tests, including the secrets scan) |
| `npm run test:sql` | Boots PostgreSQL in-process and runs the 63-check security suite |
| `npm run test:telegram` | Boots PostgreSQL in-process and runs the 89-check Telegram notification suite |
| `npm run test:booking` | Boots PostgreSQL in-process and runs the 101-check slot booking suite |
| `npm run test:ui` | Headless-Chrome smoke test of the built app (needs Chrome and `puppeteer-core`) |
| `npm run test:watch` | Vitest in watch mode |

---

## Licence and academic use

Built for the INT335 Design Thinking course at LPU. Map data © OpenStreetMap contributors, used under
the Open Database Licence. Parking information remains the property of the university; this project
only reorganises what the campus source publishes.

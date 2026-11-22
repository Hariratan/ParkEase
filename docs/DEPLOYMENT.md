# Deployment — ParkEase P07

Target setup: GitHub for source, Vercel for hosting, Supabase for database and authentication. The app
is a static single-page build, so any static host works; Vercel is described because the project
brief names it.

---

## 1. Prepare the repository

```bash
cd ParkEase
git init
git add .
git commit -m "ParkEase P07: complete campus parking finder"
git branch -M main
git remote add origin https://github.com/<your-username>/parkease-p07.git
git push -u origin main
```

Before the first push, confirm:

- `.env` is **not** staged (`git status` should show only `.env.example`).
- `node_modules/` and `dist/` are ignored.
- `package-lock.json` **is** committed — Vercel uses it for reproducible installs.

```bash
git status --short
git check-ignore -v .env
```

---

## 2. Import into Vercel

1. Go to <https://vercel.com/new> and import the GitHub repository.
2. Framework preset: **Vite** (auto-detected). Confirm:
   - Build command: `npm run build`
   - Output directory: `dist`
   - Install command: `npm install`
   - Node.js version: 18.x or 20.x
3. Do not deploy yet — add the environment variables first.

### Environment variables

**Project → Settings → Environment Variables**, for Production, Preview and Development:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` |

Optional:

| Name | Example |
| --- | --- |
| `VITE_CAMPUS_CENTER_LAT` | `31.2530` |
| `VITE_CAMPUS_CENTER_LNG` | `75.7030` |
| `VITE_CAMPUS_MAP_ZOOM` | `15` |

Vite only exposes variables prefixed with `VITE_`, and it inlines them at **build** time. After
changing a value you must **redeploy**; editing an environment variable alone does not update a
running build.

Never add `SUPABASE_SERVICE_ROLE_KEY`, a database password or a JWT secret here. Nothing in this
project reads them, and any `VITE_`-prefixed secret would be published to every visitor.

---

## 3. Single-page routing

`vercel.json` is already included:

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }],
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "X-Frame-Options", "value": "SAMEORIGIN" }
      ]
    }
  ]
}
```

Without the rewrite, a direct visit to `/app/find` would return a 404 from the CDN instead of the app.

The same file sets the security headers: a strict Content-Security-Policy (self-hosted scripts, Supabase
and OpenStreetMap allowed, no framing), HSTS, `X-Content-Type-Options`, `Referrer-Policy`,
`Cross-Origin-Opener-Policy` and a `Permissions-Policy` that allows geolocation only for this origin.
`style-src` allows inline styles because Leaflet positions panes that way; scripts stay `'self'` only.
Full detail: [`SECURITY.md`](SECURITY.md) §8.

If you change the Supabase project, update `connect-src` in that CSP to the new host — otherwise the app
loads but cannot reach the database.

For Netlify, the equivalent is a `public/_redirects` file containing `/* /index.html 200`. For GitHub
Pages, use a hash router or a 404 fallback; Vercel is simpler.

---

## 4. Point Supabase at the deployed domain

In Supabase → **Authentication → URL Configuration**:

| Setting | Value |
| --- | --- |
| Site URL | `https://your-app.vercel.app` |
| Redirect URLs | `https://your-app.vercel.app/reset-password`, `https://your-app.vercel.app/login` |

Keep the localhost entries while you still develop:

```
http://localhost:5173
http://localhost:5173/reset-password
```

If a custom domain is added later, update both lists and redeploy (the reset link is built from
`window.location.origin`).

### CORS

Supabase allows browser requests from any origin by default; no allow-list entry is needed for a new
Vercel domain. If requests fail with a CORS error, check that the project URL in Vercel matches the
project exactly (no trailing slash, no `/rest/v1`).

---

## 5. Deploy

Click **Deploy**. A successful build log ends with:

```
✓ built in …s
```

Then verify the deployment:

1. **Landing page** loads and the yellow “Preview mode” banner is **absent** — if it is present, the
   environment variables did not reach the build.
2. **Register** a student account; confirm the row appears in `profiles`.
3. **Sign in**, filter by building, open a parking area, open the map.
4. **Reset password**: request it, open the emailed link, set a new password.
5. **Admin**: promote the account in SQL, sign in again, open `/admin`, change an area’s status, and
   check the student view shows the new status with a fresh timestamp.
6. **Feedback**: submit from the student account and resolve it in the admin queue.
7. **Deep link**: open `https://your-app.vercel.app/app/map` directly in a new tab.
8. **Mobile**: check 390 px width — bottom navigation, filter panel and map gestures.
9. **Headers**: `curl -I https://your-app.vercel.app` and confirm `Content-Security-Policy`,
   `Strict-Transport-Security` and `X-Frame-Options: DENY` are present.
10. **CSP**: open DevTools → Console on each main page; there must be no “Refused to …” messages.
11. **Rate limit**: submit feedback six times quickly from one account; the sixth should show “Too many
    requests. Please wait a moment and try again.”
12. **Admin guard**: with a student account, call `PATCH /rest/v1/parking_locations?id=eq.<id>` with
    `{ "name": "test" }` and the student JWT — expect 403.

---

## 6. Promoting the production administrator

After the administrator has registered on the live site (and confirmed the email, if confirmation is
on), run in the SQL editor:

```sql
select public.grant_admin_role('kumarhariratan@gmail.com');
```

The function validates the address, requires a registered account, writes an audit row, and cannot be
executed by a signed-in student. Replace the address if the registered one differs — the brief’s address
is `kumarhariratan@gmail.com`, which is syntactically valid but was not verifiable from the development
environment.

Then sign out and in again. Roles are read on session load, so an existing tab keeps the old role until
it refreshes. `select public.revoke_admin_role('…')` removes it, refusing to remove the last
administrator.

### Auth rate limits and bot protection

Authentication attempts never reach the app’s own limiter (Supabase handles the password grant). In
**Authentication → Rate Limits** set:

| Setting | Recommended |
| --- | --- |
| Email sign-in | 10 per 5 minutes per IP |
| Sign-ups | 5 per hour per IP |
| Password reset / OTP | 3 per hour per email |

Optionally enable hCaptcha or Cloudflare Turnstile for sign-up/sign-in in **Authentication → Attack
Protection**. The app maps Supabase’s 429 response to “Too many attempts. Please wait a moment before
trying again.”

Application-level limits (feedback, profile edits, admin writes) are enforced in PostgreSQL by
`0006_security_hardening.sql` and need no dashboard configuration.

---

## 7. Continuous deployment

- Pushes to `main` deploy to production.
- Pull requests get preview deployments. Their URLs differ from production, so password-reset links
  from a preview will only work if that preview URL is allow-listed in Supabase — add one temporarily if
  you need to test auth there, and remove it afterwards.
- Every preview shares the same Supabase database. For a classroom demo that is acceptable; for real
  use, create a separate Supabase project for staging.

### Build checks in CI (optional)

```yaml
# .github/workflows/ci.yml
name: ci
on: [push, pull_request]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run build
```

`npm ci` requires the committed `package-lock.json`.

---

## 8. Rolling back

- **Vercel:** Deployments → pick the last good deployment → **Promote to Production**. Instant, no
  rebuild.
- **Database:** schema changes live in `supabase/migrations`. To undo one, add a new migration that
  reverses it — never edit an applied migration, because the hosted database has no record of the
  change beyond the SQL you ran.
- **Data:** keep a `pg_dump` before demos or schema changes.

---

## 9. Operational checklist for the parking team

- [ ] At least two administrator accounts, both with confirmed email.
- [ ] All 35 areas reviewed against the current campus brochure; outdated rows unpublished rather than
      deleted.
- [ ] Building names replaced with the official names where they are known.
- [ ] Coordinates added only where security has confirmed them; `coordinates_verified` left false
      otherwise.
- [ ] Availability reviewed during the first week of term; “Unverified” cleared area by area.
- [ ] Feedback queue checked weekly; responses sent from an official mailbox, never from the app.

---

## 10. Known deployment limitations

- **No server-side rendering.** The app is a client-rendered SPA; the first paint needs JavaScript.
- **Map tiles** come from OpenStreetMap’s public tile servers. They are fine for an academic project;
  a high-traffic deployment should use a paid tile provider or self-hosted tiles, as the OSM tile usage
  policy requires.
- **No email service inside the app.** Replies to feedback are sent from the administrator’s own
  mailbox.
- **No real-time availability.** `parking_status` is read on page load and after an action. Realtime
  subscriptions were deliberately not enabled for this MVP; the schema supports adding them later.
- **Rate limiting lives in PostgreSQL.** It is shared across serverless instances (not an in-memory
  counter), but for very high traffic move the counter to Redis/Upstash. Login throttling depends on the
  Supabase Auth limits above.
- **Sessions use browser storage.** A static SPA using `supabase-js` keeps the JWT in `localStorage`;
  HttpOnly cookies would require an SSR/backend layer. The CSP and lack of inline scripts are the
  compensating controls.
- **Free-tier Supabase projects pause** after a week of inactivity. Wake the project before a demo.

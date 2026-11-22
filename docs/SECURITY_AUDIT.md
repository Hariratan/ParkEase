# Security audit — ParkEase P07

Audit of the delivered ParkEase application, performed before the hardening changes, with evidence
from the codebase and the outcome of each finding. Scope: the React client, the Supabase schema and
policies in `supabase/migrations`, the local preview store, build configuration and delivery ZIP.

Method: manual code review of every service, page and SQL policy; `npm audit`; bundle inspection for
secrets; attempts to bypass the UI against a real PostgreSQL engine with simulated `anon` /
`authenticated` / `service_role` sessions (`npm run test:sql`).

---

## 1. Findings

| # | Finding | Severity | Evidence | Status |
| --- | --- | --- | --- | --- |
| 1 | **Raw database errors could reach the UI.** Services threw `error.message` from Supabase, which can contain table names, policy text or constraint names. | Medium | `src/services/*` before the change: `fail(error)` → `throw new Error(error.message)`; pages rendered `err.message` in alerts and toasts. | **Fixed** — `src/lib/errors.js` maps every failure to a safe message; database text is never displayed. |
| 2 | **Privileged writes went straight to tables.** `authenticated` held `INSERT/UPDATE/DELETE` on `parking_locations`, `parking_status`, `buildings` and `feedback`, relying on RLS policies plus column checks. A valid administrator session could send arbitrary columns, and validation lived only in client code + table constraints. | High | `0004_rls_policies.sql` grants; `parkingService` used `from('parking_locations').update(...)`. | **Fixed** — writes now go through validated `SECURITY DEFINER` functions; direct table grants revoked and write policies dropped (`0006_security_hardening.sql`). |
| 3 | **No application-level rate limiting.** Feedback, profile updates and admin writes could be repeated without limit. | Medium | No counters or throttles anywhere in `src/`; no DB limit. | **Fixed** — server-side limiter in Postgres, per user, per action (see §4). |
| 4 | **No Content-Security-Policy or HSTS.** `vercel.json` only set `X-Content-Type-Options`, `Referrer-Policy` and `X-Frame-Options`. | Medium | `vercel.json` before the change. | **Fixed** — full CSP, HSTS, frame-ancestors, Permissions-Policy, COOP (`vercel.json`). |
| 5 | **Post-login redirect taken from navigation state without validation.** A crafted history entry could point at an external origin. | Low | `LoginPage.jsx`: `navigate(location.state?.from)`. | **Fixed** — `safeRedirectPath()` accepts only same-origin absolute paths. |
| 6 | **Preview mode stored demo passwords in plain text** in `localStorage`. Non-production, but a bad pattern on a shared laptop. | Low | `demoStore.js`: `password: 'ParkEase@123'`. | **Fixed** — PBKDF2-SHA256 (150k iterations) with per-user salt via Web Crypto; preview state version bumped. |
| 7 | **Vulnerable dependencies.** `react-router` 6 advisory (SSR hydration), `zod` < 4.6.6 (memory exhaustion on oversized collections), plus dev-only advisories in `vite`/`vitest`/`esbuild`/`tinypool`. | Medium | `npm audit`. | **Fixed** — React Router 7.18.6, Zod 4.6.7, Vite 7.3.8, Vitest 5.1.1. `npm audit` now reports **0 vulnerabilities**. |
| 8 | **Administrator provisioning had no guard rails.** Role changes required hand-written SQL; nothing prevented removing the last administrator, and there was no record of who granted a role. | Low | `0005_admin_bootstrap.sql` (commented statements only). | **Fixed** — `grant_admin_role` / `revoke_admin_role` validate the email and account, refuse to remove the last administrator, and write an audit row (`0007_admin_provisioning.sql`). |
| 9 | **No audit trail for privileged actions.** Availability changes and parking edits stored `updated_by` only. | Medium | `parking_status.updated_by` was the only trace. | **Fixed** — `security_audit` table written by every privileged function; readable by administrators only. |
| 10 | **Render-error diagnostics logged the full error object.** Could expose internals in a production console. | Low | `ErrorBoundary.componentDidCatch` → `console.error(error, info)`. | **Fixed** — development-only, name-only diagnostic. |
| 11 | **Profile names were not validated server-side** for markup or control characters; only length checks existed. | Low | `0002_core_tables.sql` check constraint on length only. | **Fixed** — `validate_profile_row` trigger + `update_own_profile` RPC reject markup/control characters. |
| 12 | **Session token stored in `localStorage`.** Inherent to a static SPA using `supabase-js` (no server to set an HttpOnly cookie). | Informational | `supabaseClient.js` default persistence. | **Accepted and documented** — mitigated by CSP (no inline script), no `dangerouslySetInnerHTML`, short JWT lifetime configurable in Supabase, and no third-party scripts. HttpOnly cookies would require an SSR/backend-for-frontend architecture, which is outside this project’s stack. |

## 2. Checks that found no issue

| Check | Result |
| --- | --- |
| Hardcoded secrets / API keys in source | None. Only the publishable key is read from `import.meta.env`. |
| `service_role` usage in the client | None; the string appears only in documentation warnings. |
| Secrets in the production bundle | Searched the built assets for key material, `service_role` and JWT prefixes. The only match is Supabase’s own key-prefix constant (`sb_publishable_` / `sb_secret_`) inside the SDK; no key, token or secret is embedded. |
| SQL injection | All access uses PostgREST builders or parameterised RPC arguments; no string-built SQL in the client. |
| XSS | No `dangerouslySetInnerHTML`, no `innerHTML` writes; React escapes all rendered values. |
| Unsafe file upload | No upload endpoints or file inputs. |
| CSRF | No cookie-authenticated state-changing endpoints; bearer tokens are not sent automatically by third-party sites. |
| IDOR on parking details | Read-only, public-by-design data; no write path keyed by a client-supplied id without an ownership or admin check. |
| Mass assignment | Previously possible on direct table writes (finding 2); now impossible — RPC allow-lists payload keys and rejects unknown ones. |
| Open CORS | No custom API; Supabase applies its own CORS and RLS. |
| Debug output in production | No `console.log` of tokens or payloads; diagnostics are development-only. |

## 3. Remediation summary

| Control | Implementation |
| --- | --- |
| Safe error surface | `src/lib/errors.js` — code-based mapping, SQL-text filter, generic fallbacks |
| Server-side validation | Postgres functions: `submit_feedback`, `update_own_profile`, `admin_save_parking`, `admin_delete_parking`, `admin_set_availability`, `admin_update_feedback_status` |
| Authorisation | `is_admin()` inside every privileged function; RLS on all tables; column grants removed |
| Rate limiting | `consume_rate_limit()` + `rate_limit_events` table |
| Audit | `security_audit` + `log_security_event()` |
| Role management | `grant_admin_role` / `revoke_admin_role`, executable only by `service_role` or the database owner |
| Transport/browser | CSP, HSTS, frame-ancestors, Permissions-Policy, COOP in `vercel.json` |
| Client hardening | Redirect allow-list, schema validation on every input, HTML sanitisation of URLs |

## 4. Verification performed

| Test | Result |
| --- | --- |
| Unit tests (filters, validation, schemas, error mapping, redirects, RPC contract) | 43 passed |
| SQL harness — migrations, seed, constraints, RLS, RPC validation, rate limiting, audit | 63 checks passed |
| Browser flows (landing → register/login → dashboard → finder → details → map → feedback → profile → admin → availability → feedback review → 404) | Passed, zero console errors |
| Responsive matrix (320×640, 360×800, 390×844, 430×932, 768×1024, 1024×768, 1280×800, 1440×900, 1920×1080) | No horizontal overflow, no missing headings |
| CSP applied to a local production build | No CSP violations in any flow, including the map and tiles |
| `npm audit` | 0 vulnerabilities |

**Not verified:** behaviour against the live Supabase project (no credentials were available in this
environment), email delivery for confirmation/reset, and the Supabase Auth rate-limit settings, which
live in the dashboard. See `docs/DEPLOYMENT.md` §11 for the live checklist.

## 5. Residual risks

1. **Distributed rate limiting.** The limiter uses PostgreSQL, which is shared across all serverless
   instances, so it is not an in-memory counter — but it is bounded by database throughput, not by a
   dedicated edge limiter. For a public deployment at scale, move the counter to Redis/Upstash and keep
   the same function signature.
2. **Login throttling depends on Supabase Auth.** The app cannot intercept password grant requests, so
   brute-force protection is whatever the project’s Auth rate limits allow. Values are recommended in
   `docs/SECURITY.md` §6.
3. **Administrator trust.** An administrator can publish incorrect parking information. The audit trail
   records who changed what, but the app cannot verify the truth of a record.
4. **Client-side validation can be bypassed** — by design it is duplicated in Postgres, which is the
   authority. There is no custom backend that could do more.
5. **Static SPA session storage** (finding 12) remains the architecture’s main trade-off.
6. **Preview mode** is still a browser-only demo. It is clearly labelled and disappears as soon as both
   Supabase variables are present, but it must never be presented as production.

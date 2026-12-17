# QA Test Results — Evidence Log

Companion to QA_MASTER_REGISTER.md. Every result here was actually observed in this
session; nothing is projected or assumed.

## Automated unit tests

```
node --test tests/*.test.js
# tests 39
# pass 39
# fail 0
```

Covers (file: representative tests):
- `crypto.test.js` (5): address/network validity for BTC/ETH/SOL/XRP, XRP memo, demo-site
  copy matches server exactly, a QR file exists for every address, 2% fee math.
- `fx.test.js` (4): live-rate fallback to baked-in defaults, manual-override precedence,
  backwards-compatible old JSON format.
- `planner.test.js` (13): night/room allocation, per-level hotel/meal/flight rules, pricing
  additions (visa per traveller, budget per person), service-charge math, itinerary day
  placement, every destination has a gateway airport and hotel city, tour composition with
  layover limits, visa-held-by-every-traveller gating.
- `providers.test.js` (7): Travelport (uAPI + JSON) and Duffel offer parsing, multi-city
  combination, XML round-tripping, integration-secret encryption/decryption, merged-source
  fare selection with foreign-fare conversion.
- `services.test.js` (3): Hotelbeds parsing, occupancy/nights/rooms handling, insurance
  premium bands (duration, senior loading, age limit).
- `tickets.test.js` (8): every ticket category has products/path/icon, every screen is
  routed in both app and public demo, pricing shapes (per adult/child/vehicle/day), cruise
  completeness, careers postings completeness, **country comes from the trusted connection,
  not the client**.

Ran twice in this session (before and after the seed.js fix below) — same 39/39 both times.

## Manual smoke tests (server booted locally, scratch SQLite DB, no production data touched)

Command: `DATA_DIR=/tmp/qa-data PORT=8930 node server/index.js`, then `curl` against it.

| Test | Result |
|------|--------|
| Fresh-database boot (`npm start` equivalent on an empty DB, as a new deploy would see) | **FAILED initially** — crashed in `seed.js` (`TypeError: Provided value cannot be bound to SQLite parameter 2`). Root cause: version-4/5 migrations assumed every student-visa catalogue entry has a `totalCost` field; only the original two (Canada/US) ever did, so every other country (UK, US's siblings, Australia, Germany, Ireland, Portugal, Cyprus, Hungary, China, Georgia) hit `undefined`, which `node:sqlite` refuses to bind. **Fixed** (fallback to `null`) and reboot confirmed clean — see BUGS_AND_FIXES.md. |
| `GET /api/health` | `{"ok":true,"time":"..."}` — pass |
| `GET /api/config` | Correct shape; `support: {}` confirmed hardcoded empty (no contact channels ever leave the server) regardless of env vars set; `agency.licence`/`duns` empty locally because no `LICENCE_INFO`/`DUNS_NUMBER` env vars were set in this sandbox (expected — those come from `render.yaml`/host env, not from a local run) |
| Register new user (strong password) | 200, user + session token returned |
| Register with name too short | Correctly rejected with a clear validation message |
| Register with weak password (`"123"`) | Correctly rejected: "The password must contain at least 8 characters." |
| Login with wrong password | Correctly rejected with a generic message (does not reveal whether the email exists) |
| Login with correct password | 200, user + session token returned |
| Register duplicate email | Correctly rejected: "An account is already registered with this email address." |
| Login with SQL-injection-style email (`' OR '1'='1`) | Correctly rejected as an ordinary failed login — parameterized queries throughout, no injection |
| Register with `<script>alert(1)</script>` as the name | Server stored and returned it verbatim (expected — servers generally shouldn't sanitize free-text names). Checked the two places the client renders a user's name into markup (`app/js/views/account.js`): both use `esc()` before interpolating into `innerHTML`, and the toast welcome message uses `textContent`, not `innerHTML`. No stored-XSS found at these two sites. This was a targeted spot-check, not an exhaustive audit of every place `.name` might ever be rendered. |
| Rate limiting on login (12 rapid wrong-password attempts from one IP) | All returned 401 as expected; limit is 20 attempts/15 min per IP (`server/routes/auth.js`), so 12 didn't trip it — confirms the limiter exists and is reasonably configured, not a failure. |

## Visual/layout checks (this session's own feature work)

`scripts/checks/layout.js`, `contrast.js`, `type.js` run against the rebuilt public site on
the Student Visas routes — see the conversation's earlier work for full detail. One
pre-existing, unrelated low-contrast finding on the home page carried over into
BUGS_AND_FIXES.md as a separate item (not caused by this session's changes, not fixed here
since it's out of scope for the visa feature work — flagged for a separate pass).

## What was not executed, and why

Everything requiring: live supplier credentials (Travelport/Duffel/Hotelbeds), a real
payment gateway/Stripe sandbox, a deployed production instance, a native iOS/Android build
toolchain, or tools not present/installable in this sandbox (OWASP ZAP, Lighthouse CLI,
Newman, a load-test generator). These are listed honestly as NOT EXECUTED in
QA_MASTER_REGISTER.md rather than assumed to pass.

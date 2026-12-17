# MyTravelPass — Master Test Register

Status: first pass, started 2026-12-17. This is a living document — most sections are
scaffolding with real findings filled in where testing has actually been run, and
honest BLOCKED/NOT EXECUTED markers everywhere it has not. **No test here is marked
PASS unless it was actually executed and its result observed.** See `QA_TEST_RESULTS.md`
for the detailed evidence behind every PASS below, and `BUGS_AND_FIXES.md` for defects
found and fixed.

## How this repo actually works (read this before testing)

- One Node codebase (`server/` + `app/`), zero runtime npm dependencies — uses Node's
  built-in `node:sqlite`, `node:http`, `node:test`. `npm test` runs 39 unit tests
  (`node --test tests/*.test.js`) against business logic (pricing, fares, FX, crypto
  addresses, ticket catalogues, country detection). These are **unit tests of pure
  functions**, not HTTP/integration tests — no existing test boots the server and
  drives it through `fetch`/`curl`.
- The **public website** (mytravelpasss.com) is a static build (`scripts/build-demo.js`
  → GitHub Pages), running in "preview/enquiry mode": sample flight/hotel/visa data,
  no login, no real booking, no admin. This is **not** the dynamic server below.
- The **dynamic server** (`server/index.js`, SQLite-backed, real auth/booking/payment
  routes) is not yet deployed anywhere — `render.yaml` is a checked-in blueprint for a
  future Render deployment, not a live instance. Everything in sections F onward that
  needs the real server was tested by running it **locally in this sandbox** against
  a scratch database, not against production (there is no production yet).
- iOS/Android are Capacitor wrappers around the same web app (`package.json`
  `mobile:setup` script). No `ios/` or `android/` native project exists in the repo
  yet — `npx cap add ios/android` has never been run. There is nothing to build or
  install on a device until that step happens.
- This sandbox has no outbound network access except GitHub/npm registries (proxied),
  so: no live supplier (Travelport/Duffel/Hotelbeds) credentials or sandboxes, no real
  payment gateway/Stripe sandbox, no package installs beyond what's already present
  (Playwright is available; OWASP ZAP, Lighthouse CLI, Newman are not, and can't be
  installed here). Every section below says plainly which of these it hit.

| ID | Section | Status | Notes |
|----|---------|--------|-------|
| A | Website functionality (routing, nav, static build) | PARTIAL | Public build (`npm run site`) succeeds; `scripts/checks/*.js` (layout/contrast/type/align/icons) run clean against the known pre-existing baseline. No full link-crawl done yet. |
| B | Visual design and consistency | PARTIAL | Automated layout/contrast/type checks run on a sample of routes. One pre-existing low-contrast issue found (home page "Hotels" band, white-on-near-white) — see BUGS_AND_FIXES.md. Not every route checked. |
| C | Responsive design | PARTIAL | Checks run at 390/820/1440px on sampled routes only. |
| D | Browser compatibility | NOT EXECUTED | Only Chromium (via Playwright) available in this sandbox. No Safari/Firefox/Edge engines to test against. |
| E | Country detection and localization | PASS (unit) | `tests/tickets.test.js`: "Visitor country comes from the trusted address, not from what the client sends" — confirms server derives country from the connection, not client input. VPN/real-IP edge cases not independently verified (would need live traffic from varied IPs). |
| F | Customer registration and authentication | PARTIAL (manual smoke test) | Register, duplicate-email rejection, wrong-password rejection, weak-password rejection, SQLi-attempt rejection, rate limiting present (20/15min per IP on login) — all verified live against a running local instance. See QA_TEST_RESULTS.md. Email verification flow, password reset, session expiry not yet exercised. |
| G | Customer dashboard | NOT EXECUTED | Needs browser-level UI testing, not yet run. |
| H | Flight search | NOT EXECUTED (demo provider only) | Flight provider is in demo/mock mode (`flightProvider: "mock"` confirmed live) — no live Travelport/Duffel credentials in this environment. Parsing logic is unit-tested (`tests/providers.test.js`). |
| I | Flight booking and ticket issuance | NOT EXECUTED | No supplier sandbox available; per instructions, no real ticket purchases attempted regardless. |
| J | Flight cancellations and refunds | NOT EXECUTED | Same constraint as I. |
| K | Hotel search and reservations | NOT EXECUTED (demo provider only) | `hotelProvider: "mock"` confirmed live. Hotelbeds parsing unit-tested (`tests/services.test.js`). |
| L | Visa applications | PARTIAL | Catalogue/pricing logic covered by this session's own work (student-visa additions, 39/39 tests). Full submission→document-upload→payment flow not driven end-to-end via HTTP. |
| M | Student visa applications | PARTIAL | Same as L; this session's own feature work (undergraduate sub-section, Hungary/China/Georgia) visually verified. End-to-end application submission not driven via HTTP. |
| N | Immigration services | NOT EXECUTED | Not exercised this pass. |
| O | Tours and excursions | PARTIAL (unit) | Planner/pricing logic extensively unit-tested (`tests/planner.test.js`, 13 tests: itinerary, pricing, visa-gating, layovers). Booking submission not driven via HTTP. |
| P | Transfers and car rentals | NOT EXECUTED | Not exercised this pass. |
| Q | Travel insurance | PARTIAL (unit) | Premium calculation unit-tested (`tests/services.test.js`). Issuance flow not driven via HTTP. |
| R | eSIM | NOT EXECUTED | Not exercised this pass. |
| S | Cruises | PARTIAL (unit) | `tests/tickets.test.js`: ports/nights/cabin types/visa notice completeness checked. |
| T | Rail | NOT EXECUTED | Not exercised this pass. |
| U | Buses | NOT EXECUTED | Not exercised this pass. |
| V | Payments and checkout | PARTIAL | Server-side amount/ownership integrity reviewed by code inspection (amounts always re-derived from the DB row by `ref`+`user_id`, never trusted from the client) — see PAYMENT_AUDIT.md. No live gateway test. |
| W | Cryptocurrency payments | PASS (unit) | `tests/crypto.test.js`: address/network validity, demo-site copy matches server, QR file exists for every address, 2% fee calculation — all 5 tests pass. Blockchain verification step is manual (staff-approved in Admin) and wasn't exercised. |
| X | Coupons and discounts | NOT EXECUTED | No coupon system found in this codebase at all — likely not yet built. Flagging as absent, not failing. |
| Y | Emails and notifications | NOT EXECUTED | `server/lib/notify.js`, `reminders.js`, `news.js` exist; no outbound email/SMS provider reachable in this sandbox to verify delivery. |
| Z | Staff and administrative permissions | PARTIAL (code review) | `requireStaff`/`requireAdmin` guards reviewed in `server/lib/auth.js` — look correct (role check after auth check). Not exercised via HTTP with a real admin account. |
| AA | Supplier API integrations | PARTIAL (unit + mock live) | Parser unit tests pass for Travelport/Duffel/Hotelbeds; live calls impossible here (no credentials/network). Confirmed server correctly falls back to mock/demo mode rather than failing when unconfigured. |
| AB | Security and privacy | PARTIAL | See SECURITY_AUDIT.md — spot checks on SQLi, XSS, password hashing, rate limiting, secret handling. Not a full pentest. |
| AC | Performance and load testing | NOT EXECUTED | No load-testing tool available/installable in this sandbox (no network for npm installs beyond what's present). See PERFORMANCE_AUDIT.md for what could be checked. |
| AD | SEO | NOT EXECUTED | Not run this pass; CLAUDE.md confirms per-route/per-country meta/sitemap/robots/structured-data generation exists in `build-demo.js` by design. |
| AE | Accessibility | NOT EXECUTED | No Lighthouse/axe available in this sandbox. |
| AF | Database integrity | PARTIAL | Schema reviewed (`server/db.js`); found and fixed a fresh-install crash (undefined bound to SQLite param) — see BUGS_AND_FIXES.md. Foreign keys enabled (`PRAGMA foreign_keys = ON`). Backup/restore procedure not tested (no production disk to test against). |
| AG | Deployment and infrastructure | PARTIAL | `render.yaml`/`Dockerfile`/`docker-compose.yml` reviewed. Found and fixed a compliance leak (NTN in `LICENCE_INFO`) — see BUGS_AND_FIXES.md. Cannot test an actual Render deploy from here. |
| AH | iOS integration | NOT APPLICABLE YET | No native iOS project exists in the repo (`npx cap add ios` never run). Nothing to test. |
| AI | Android integration | NOT APPLICABLE YET | Same as AH, for Android. |
| AJ | Complete end-to-end customer journeys | NOT EXECUTED | Needs a running server + browser automation driving a full journey (search → book → pay); not yet built or run. Logical next step once this register is reviewed. |

**Bottom line on this register**: real, substantive progress on architecture understanding,
business-logic test coverage (pre-existing, good), and two genuine bugs found and fixed by
actually running the server rather than trusting the unit-test suite. Everything that needs
a live supplier/payment sandbox, a production deployment, a native mobile build, or tools not
installable in this sandbox (ZAP, Lighthouse, load generators) is honestly marked blocked
rather than faked. See LAUNCH_READINESS.md for what that means for launch timing.

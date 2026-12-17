# Bugs Found and Fixed — 2026-12-17 QA Pass

## 0. Every core booking-creation endpoint broken (CRITICAL — launch blocker, fixed)

**Found during**: a document-upload security review (find every upload/download
endpoint, test ownership checks live). Creating a test visa application to attach a
document to failed outright.

**Symptom**: `POST /api/visa/applications` (and, it turned out, the equivalent create
endpoints for flights, hotels, insurance, packages and transport) returned a generic
500 error. The server log showed:
```
[POST /api/visa/applications] ReferenceError: sjson is not defined
    at server/routes/visa.js:87:27
```

**Root cause**: the concurrent security-hardening commit (`#38`, "encrypt personal data
and documents...") introduced `sjson()` (sealed/encrypted JSON storage, in
`server/db.js`) and added `sjson(...)` calls to every route that stores traveller or
contact details — but the destructured import (`const { one, all, run, json, parse } =
require('../db')`) was only updated in some files, not all. **Six route files called a
function they never imported**: `server/routes/visa.js`, `flights.js`, `hotels.js`,
`insurance.js`, `packages.js`, `transport.js`. Every one of them would throw
`ReferenceError: sjson is not defined` the instant a customer tried to create a
booking/application that stores applicant/traveller/contact data — which is to say,
essentially every booking flow on the entire site.

**Why the test suite missed it**: same root cause as item 1 below — `tests/*.test.js`
call business-logic functions directly; none of them drive these routes over HTTP. Only
found by actually registering a test user and submitting a real visa application through
the running server.

**Fix**: added `sjson` to the destructured `require('../db')` import in all six files.
**Verified live**: re-ran the exact same visa-application request that had failed — it
now succeeds, the sealed `applicant`/`travel` fields round-trip correctly (encrypted on
write via `sjson()`, decrypted and returned correctly via `parse()`). Full regression:
50/50 unit tests pass, public build succeeds.

**Severity**: Critical — this was live on `main` at the time of this pass, meaning every
one of these six booking flows was completely broken for any real user, not just a
theoretical risk.

## 1. Fresh-database boot crash (CRITICAL — launch blocker, fixed)

**Symptom**: starting the server against a brand-new, empty database (exactly what a
first-ever deployment, or any new environment, would see) crashed immediately:
```
TypeError: Provided value cannot be bound to SQLite parameter 2.
    at run (server/db.js:397)
    at seed (server/seed.js:85)
```
**Root cause**: `server/seed.js`'s version-4 and version-5 migrations assumed every
student-visa catalogue entry in `server/lib/visa-catalogue.js` defines a `totalCost`
field. Only the two original entries (Canada, US) ever did — every country added since
(UK, Australia, Germany, Ireland, Portugal, Cyprus, Hungary, China, Georgia) has
`v.totalCost === undefined`. `node:sqlite` throws when asked to bind `undefined` (as
opposed to `null`, which it accepts fine), so the migration crashed the moment it reached
any of those rows.

**Why the existing test suite missed it**: `tests/*.test.js` call the pricing/planner
functions directly — none of them boot `server/index.js` against a genuinely empty,
on-disk database and run the full migration chain. This bug was only found by actually
starting the server from scratch, which is exactly the gap a "run it, don't just unit
test it" QA pass is for.

**Fix**: both unguarded call sites now fall back to `null` instead of passing `undefined`:
```js
// server/seed.js, versions 4 and 5
keepTotal ? p.total_cost : (v.totalCost || null)
```
**Verified**: deleted the scratch database, rebooted the server from nothing — clean
start, `/api/health` and `/api/config` both respond correctly. `npm test` still passing
after the fix.

**Severity**: Critical. This would have crashed the very first deploy to Render (or any
new environment) on boot, with no workaround short of this exact code fix.

**Note**: while pushing this fix, a concurrent commit from another session (`#38`,
"Security: encrypt personal data and documents...") landed on `main` first and had
independently fixed the identical two lines (using `v.totalCost ?? null` instead of
`v.totalCost || null` — functionally equivalent for this field, which is always either a
positive number or absent). Rebased onto their fix rather than keeping a duplicate;
re-verified the fresh-boot fix holds in the merged codebase (50/50 tests, clean boot from
an empty database).

## 2. `render.yaml` exposed the NTN in the public licence field (fixed)

**Symptom**: `render.yaml`'s `LICENCE_INFO` env var was `SECP CUIN 0371040 · NTN
K785743`. This value reaches the public `/api/config` response via `server/index.js`
(`agency: { name, licence, duns }`). The project's own standing rule (CLAUDE.md) is
explicit: `agency.licence` = the SECP CUIN only, never the NTN.

**Scope**: the live public website (mytravelpasss.com, GitHub Pages) was **not**
affected — it's fed by `demo/site.json`, which already had the correct CUIN-only value.
The leak was isolated to the not-yet-deployed Render blueprint for the real dynamic
server.

**Fix**: removed the NTN from `render.yaml`'s `LICENCE_INFO`, now `SECP CUIN 0371040`,
matching `demo/site.json`.

**Severity**: High (compliance/privacy — would have published the NTN the moment a real
Render deployment went live), but caught before any real deployment exists, so no actual
exposure occurred.

## Observations logged, not changed (see SECURITY_AUDIT.md for full detail)

- Unused `SUPPORT_PHONE`/`SUPPORT_WHATSAPP`/`SUPPORT_EMAIL` real values sit in
  `render.yaml` for a code path that's currently hardcoded off (`support: {}` always).
  Not a live leak; a judgment call on whether to keep or remove for a future feature.
- Login rate limiting (20/15min/IP) is real but per-IP only, not per-account.

## Everything else in this pass

See QA_MASTER_REGISTER.md and QA_TEST_RESULTS.md for the full register of what was
executed, what passed, and what remains blocked by missing supplier/payment sandboxes,
missing native mobile toolchain, or tools not installable in this sandbox.

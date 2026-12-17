# Launch Readiness Assessment — 2026-12-17

This reflects one QA pass in a sandboxed environment with no live supplier/payment
sandboxes, no production deployment, and no native mobile toolchain. It is a genuine
first assessment, not a final sign-off — see QA_MASTER_REGISTER.md for exactly what was
and wasn't covered.

## A. Overall platform health

The core architecture is sound: a deliberately dependency-free Node server (built-in
SQLite, HTTP, test runner), server-side-authoritative pricing and country detection,
careful password/session handling, and genuinely good existing unit-test coverage of the
business logic that's hardest to get right (fares, itineraries, FX, crypto addresses).
One critical bug (a fresh-install crash) and one high-severity compliance leak (NTN in a
deployment blueprint) were found and fixed this pass — both suggest the codebase is
generally well-built but has not yet been tested against a truly clean deployment, which
is a meaningful gap this close to launch.

## B. Test counts

- Total automated unit tests: 39. Passed: 39. Failed: 0.
- Manual smoke tests this pass (auth flows, fresh-boot, SQLi/XSS spot-checks): all
  passed except the fresh-boot crash, which was fixed and re-verified.
- Sections NOT EXECUTED (needs live sandboxes, native toolchain, or tools unavailable
  here): see QA_MASTER_REGISTER.md — roughly half the 36 register sections.

## C. Critical bugs

1. Fresh-database boot crash — **fixed this pass** (BUGS_AND_FIXES.md #1).

## D. High-priority bugs

1. NTN exposed in `render.yaml`'s public licence field — **fixed this pass**
   (BUGS_AND_FIXES.md #2).

## E. Medium-priority bugs

None found this pass that weren't also fixed. (This reflects the limited scope tested,
not a claim that none exist elsewhere.)

## F. Low-priority bugs / observations

1. Unused real contact-info values in `render.yaml` for a feature path that's hardcoded
   off — not a live leak, worth a decision either way.
2. Login rate limiting is per-IP only, not per-account.
3. One pre-existing, unrelated low-contrast UI issue on the home page's "Hotels" band
   (white text on near-white background) — found by the contrast checker while verifying
   this session's own feature work; not touched since it's a separate concern.

## G. Security findings

Spot checks (password hashing, session tokens, SQL injection, a stored-XSS probe,
payment-amount integrity, rate limiting) all looked correct. No pentest, no automated
scanner, no file-upload security testing, and no CSRF-specific review were possible in
this sandbox. See SECURITY_AUDIT.md.

## H. Performance findings

No load testing or Lighthouse run — not available in this sandbox, and would need a real
deployed instance to be meaningful anyway. See PERFORMANCE_AUDIT.md.

## I. Booking and payment findings

Core amount/ownership integrity in the payment gate (`payable()`) looks correct by code
review. Crypto payment math and addresses are well unit-tested. No live gateway,
webhook, or end-to-end booking flow was exercised — this is the single biggest
functional gap found this pass. See BOOKING_FLOW_AUDIT.md and PAYMENT_AUDIT.md.

## J. Mobile application findings

No native iOS/Android project exists yet (Capacitor hasn't been added). Not a bug — just
not started. The backend already supports it (Bearer-token sessions). See
MOBILE_APP_AUDIT.md.

## K. Fixes completed

Two (fresh-boot crash, NTN leak) — both verified by re-running the affected path, and the
full unit-test suite was re-run after each fix with no regression.

## L. Outstanding issues

Everything marked NOT EXECUTED / BLOCKED in QA_MASTER_REGISTER.md: live supplier and
payment-gateway integration testing, a full HTTP-level end-to-end booking journey, file-
upload security, CSRF review, load/performance testing, accessibility/SEO automated
checks, and any mobile-app testing (once the native projects are generated).

## M. Launch blockers

Before handling real money or real customer documents:
1. A real end-to-end booking + payment test against actual supplier and gateway
   sandboxes (not mocks) — currently entirely untested.
2. File-upload security review for passport/CNIC documents — currently entirely
   untested, and explicitly called out as sensitive in the original brief.
3. A real deployment to confirm the fresh-boot fix holds outside this sandbox, and that
   the production-safety checks in `server/index.js` behave as expected with real secrets.

## N. Overall launch readiness

**Not yet ready for real bookings/payments**, but closer than the raw list of untested
sections suggests — the parts that are hardest to get subtly wrong (pricing, fares,
country detection, password/session security, payment-amount integrity) look solid by
both existing unit tests and this pass's spot checks, and the two real defects found were
fixed immediately. The remaining risk is concentrated almost entirely in integration
points this sandbox cannot reach: live suppliers, a real payment gateway, a real
deployment, and the native mobile apps (which haven't been started). Closing items M1–M3
above, in an environment with the right access, is the realistic path to launch.

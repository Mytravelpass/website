# Security Audit — First Pass

This is a spot-check pass by one engineer in a sandboxed environment, not a professional
penetration test. Treat it as a useful first filter, not a clearance. See
QA_TEST_RESULTS.md for exact commands/outputs behind each item below.

## Checked, and looked sound

- **Password storage**: `server/lib/auth.js` uses async `scrypt` (never the blocking
  `*Sync` form — the code comments explain why: a sync hash would freeze the entire
  single-threaded server for every other user while one password is checked), random
  16-byte salt per user, `crypto.timingSafeEqual` for comparison.
- **Session tokens**: HMAC-SHA256 signed, timing-safe signature comparison, expiry
  embedded and checked, and a password-hash fingerprint embedded so changing a password
  invalidates old sessions. Works as both cookie and Bearer token (for the mobile apps).
- **SQL injection**: every query seen uses parameterized placeholders (`?`), including in
  `auth.js`, `payments.js`, `visa.js`. A SQL-injection-style login attempt was tried live
  and failed safely (treated as an ordinary wrong password).
- **Payment amount integrity**: `server/routes/payments.js` never trusts a client-supplied
  amount or currency — `payable()` always re-derives the amount from the booking/application
  row looked up by `ref` **and** `user_id` together, which also prevents one customer paying
  for (or seeing) another customer's booking by guessing a reference.
- **Rate limiting**: present on registration, login, email verification and resend-verify,
  keyed by IP (login/register) or user id (verify), with sensible windows (e.g. 20
  login attempts / 15 min / IP). Confirmed live.
- **Production boot safety**: `server/index.js` refuses to start in `NODE_ENV=production`
  if `ADMIN_PASSWORD` is unset/default, `SESSION_SECRET` is unset, or `APP_URL` isn't
  `https://` — a good guard against the most common "forgot to configure it" launch
  mistakes.
- **Generic auth error messages**: wrong email and wrong password both return the same
  message, so the login endpoint doesn't let an attacker enumerate registered emails.
- **No contact-info leak**: `support: {}` is hardcoded in the `/api/config` response
  regardless of `SUPPORT_PHONE`/`SUPPORT_EMAIL`/`SUPPORT_WHATSAPP` env values, matching
  the project's "no contact channels anywhere in the app" requirement. See below for a
  related observation.

## Found and fixed this session

1. **`render.yaml` exposed the NTN in the public `agency.licence` field** (the project's
   own standing rule is CUIN only, never NTN). `demo/site.json` — which feeds the live
   public site — was already correct; only the not-yet-deployed Render blueprint had the
   leak. Fixed by removing the NTN from `LICENCE_INFO`. See BUGS_AND_FIXES.md.

## Observations (not fixed — need a judgment call, not obviously broken)

1. **Unused `SUPPORT_PHONE`/`SUPPORT_WHATSAPP`/`SUPPORT_EMAIL` real values committed in
   `render.yaml`.** They're defined in `config.js` but never read anywhere else in the
   codebase — `/api/config` hardcodes `support: {}` regardless. So there's no live leak
   today, but real contact details (a phone number, an email) sit in a deployment
   blueprint for a feature path that doesn't exist. Low severity; worth a decision on
   whether to keep them (for some future internal/admin use) or remove them now.
2. **Login rate limit is 20 attempts / 15 minutes per IP.** That's a real limit, not
   nothing, but on the generous side if you want to resist a patient distributed brute
   force (it only limits per-IP, not per-account, so an attacker with many IPs could
   still hammer one account quickly). Whether to add a per-account counter too is a
   product decision, not an obvious bug.
3. **Stored-XSS spot check, not a full audit.** Submitted `<script>alert(1)</script>` as
   a registration name; confirmed the two places `app/js/views/account.js` renders a
   user's name both escape it correctly (`esc()` into `innerHTML`, or `textContent`).
   Did not check every other place a user-supplied free-text field (name, booking
   contact details, passenger names, admin's view of a customer) might ever be rendered.
   A full XSS sweep would need either a dedicated review of every `innerHTML =` call
   that includes user data, or a real scanner (not available in this sandbox).

## Not done — needs tools or access this sandbox doesn't have

- No OWASP ZAP or comparable automated scanner (not installed, and no network access to
  install it here).
- No CSRF-specific testing (the app uses Bearer tokens for the mobile API path and
  cookies for the web path — whether the cookie path has CSRF protection, e.g.
  `SameSite`, needs a dedicated look that wasn't done this pass).
- No dependency-vulnerability scan — moot in one sense (zero runtime npm dependencies),
  but worth re-confirming before launch that this is still true and that dev
  dependencies used for the build aren't shipped.
- No check of exposed environment variables/secrets in actual production logs — there is
  no production deployment yet to check.
- No file-upload security testing (`server/lib/files.js`, used for document uploads —
  passport scans, CNIC) — not exercised this pass; given these are exactly the
  "special attention" documents called out in the original brief, this should be a
  priority for the next pass.
- No git-history secret scan (e.g. a leaked key committed and later removed) — not run.

## Priority for next pass

File upload security (passport/CNIC documents) and a proper CSRF review are the two
gaps here most worth closing before handling real customer documents.

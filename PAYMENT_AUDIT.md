# Payment Audit — First Pass

## Cryptocurrency (most thoroughly covered)

`tests/crypto.test.js` (5/5 pass, re-run this session):
- Exact addresses, networks and the XRP memo (504834965) match what's documented.
- Addresses are valid for their stated networks.
- The demo site's copy of the crypto config matches the server's exactly (so the public
  preview site can't drift from what the real server would actually accept).
- A QR code image exists for every address.
- The 2% crypto fee calculation is correct.

Matches the documented design: crypto only appears as a payment method at the payment
step (never advertised on the home page, footer, or Help Centre), the customer submits a
transaction hash, and staff verify it on the blockchain and approve it manually in Admin
— i.e. the system does not and should not auto-trust an unconfirmed blockchain
transaction. That manual verification step itself wasn't exercised (it needs a staff
Admin session and a real/testnet transaction, neither available here).

## General payment integrity (reviewed by code, not live-tested)

`server/routes/payments.js`'s `payable()` function is the single gate for "how much is
owed and by whom": for every item type (booking, visa, hotel, insurance, package,
transport) it re-derives the amount and currency from the database row, looked up by
reference **and** the authenticated user's id — never from anything the client sends.
This is the correct pattern and defeats the most common amount-tampering attack (editing
a hidden form field or API payload to pay less). It was read carefully, not fuzzed live.

## Not executed

- No live gateway/Stripe call (sandbox credentials not available here).
- No webhook-authenticity test (verifying a payment-gateway webhook signature) — would
  need a real or test webhook secret.
- No duplicate-payment or duplicate-refund race test.
- No test of a payment that times out or a customer closing checkout mid-payment.
- No partial-refund test.

## Recommendation

Same as BOOKING_FLOW_AUDIT.md: the gap here is live/integration testing against a real
sandbox gateway, which this environment cannot provide. The code-level review found
nothing alarming in how amounts are determined; the main unverified area is the
webhook/callback path, which is exactly where "never trust frontend payment status or
unverified callbacks" (the task's own instruction) matters most, and exactly what wasn't
reachable to test here.

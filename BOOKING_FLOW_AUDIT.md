# Booking Flow Audit — First Pass

## What was actually exercised

Only the registration/authentication part of the customer journey was driven live
end-to-end this pass (see QA_TEST_RESULTS.md) — a booking was not created and paid for
through the running server in this session. Planner/pricing logic (tours, itineraries,
visa-gating, insurance, fares) is extensively unit-tested (`tests/planner.test.js`,
`tests/services.test.js`) but that's calling the pricing/itinerary functions directly in
Node, not driving the HTTP API or a browser through search → select → review → pay.

## Reviewed by reading the code (not yet exercised live)

- **Price holds**: `payByOf()` gives 30 minutes from booking for tours/hotels, and the
  booking row's `time_limit` is checked server-side before allowing payment
  (`released()` in `payments.js`) — the server, not just the UI countdown, enforces the
  expiry. This is the right place to enforce it (a client-side-only countdown would be
  trivially bypassable).
- **One payment per booking**: `payable()` requires the item's status to still be the
  "payment due" status for its type (`pending_payment`, `awaiting_payment`, etc.) before
  accepting a payment, which should prevent double-paying the same booking — this
  wasn't tested by actually trying to pay twice in a race, only read in the code.
- **Visa-before-tour gating**: a unit test already confirms "a tour abroad needs a visa
  held by every traveller, except where none is needed in advance" — matches the
  documented business rule in CLAUDE.md.
- **Tour payment in two stages when a visa is involved**: `payable()`'s `package` branch
  correctly switches between `visa_payment_pending` (visa + insurance first) and
  `visa_approved` (balance) — matches the documented "visas applied for and paid
  separately" rule.

## Not executed

- No full HTTP-driven journey (search → results → select → traveller details → review →
  pay → confirmation) for flights, hotels, visas, tours, insurance, transfers, eSIM,
  cruises, rail or buses.
- No test of what happens on a failed/declined/timed-out payment partway through a
  booking (does the held inventory release correctly, does the booking move to a
  sensible failed state, can the customer retry).
- No concurrent-booking race test (two customers trying to pay for/claim the same
  held fare or room at once).
- No cancellation/refund flow driven live.

## Recommendation

The single highest-value next step for this section specifically: write a handful of
real HTTP-level integration tests (register → search → book → pay with the mock
provider → confirm) using Node's own `http` client or a lightweight test harness, so this
stops depending on manually re-deriving confidence from reading the code. This is
currently the biggest gap between "the unit tests are green" and "the booking flow
actually works end to end."

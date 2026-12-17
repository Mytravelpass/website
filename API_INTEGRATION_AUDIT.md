# API / Supplier Integration Audit — First Pass

## Confirmed live in this sandbox

`GET /api/config` on a freshly-booted local server reports:
```
flightProvider: "mock", demoMode: true
hotelProvider: "mock", hotelDemo: true
paymentMethods: [mock (test), bank_transfer]
```
No supplier credentials are configured in this environment, and the server correctly
falls back to demo/mock providers rather than failing to boot — that fallback behaviour
itself is a good sign (an unconfigured supplier degrades gracefully instead of crashing).

## Integrations present in code (`server/providers/`)

- **Flights**: Travelport (uAPI and newer JSON API), Duffel. Parsing logic for both is
  unit-tested (`tests/providers.test.js`) including multi-city combination, XML
  round-tripping, and merging two sources for the same flight (keeping the cheaper fare,
  converting a foreign-currency fare at admin-configured rates).
- **Hotels**: Hotelbeds. Parsing unit-tested (`tests/services.test.js`) — availability,
  occupancy/room/night handling.
- **Payments**: mock, bank_transfer, crypto, gateway (generic), stripe. Crypto is the
  most thoroughly covered (see PAYMENT_AUDIT.md).
- **Integration secrets**: `tests/providers.test.js` confirms stored integration secrets
  are encrypted and decrypt back correctly — a real, if narrow, security-relevant test
  already in place.

## Not executed

No live call to any of these suppliers was made or attempted — there are no credentials
in this sandbox, and per the task's own instruction, no real ticket purchases or live
charges should be attempted regardless of whether credentials existed. Everything above
is "the parsing logic is correct for the response shapes the tests feed it" — it is not
confirmation that the live API still returns those shapes today, that authentication
against the real supplier works, or that error handling behaves correctly against a real
supplier's actual failure modes (timeouts, partial responses, rate limits). That requires
supplier sandbox access this environment doesn't have.

## Recommendation

Before launch: a dedicated pass against each supplier's own sandbox/test credentials
(Travelport/Duffel test environment, Hotelbeds test environment, a payment gateway test
mode), run from wherever those credentials can safely live — not this general-purpose
sandbox.

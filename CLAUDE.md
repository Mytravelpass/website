# My Travel Pass: notes for anyone working on this repository

- One codebase: `app/` (screens) and `server/` serve the website, the iPhone app and the Android app.
- **The website updates itself.** Every push to `main` runs `.github/workflows/pages.yml`, which builds
  `node scripts/build-demo.js --public dist-site` from `app/` and publishes it to https://mytravelpasss.com.
  So any change to the app reaches the website automatically within about a minute. Do not commit a
  built copy of the site.
- **The public website runs in preview mode** (`enquiryMode()` in `scripts/build-demo.js`): same screens as the app with
  sample data, so searches, results, fare/room review and traveller forms look exactly as they will with live supplier
  APIs. Only the final step (creating a booking or paying) is held with an "online booking is opening soon" notice; a
  guest visitor replaces login. Login, My Bookings, Admin and payment pages are removed. No email, WhatsApp, phone numbers, contact
  links or office address anywhere on the website or in the app. Keep it that way until real booking runs on a server. If you rename a route or a
  home-page text it patches, update `enquiryMode()` too; the build fails loudly if a required piece is missing.
- `index.html` must not contain inline `<script>` blocks (the public site's security policy blocks them).
- Company details for the website: `demo/site.json`. Never commit `.env`, API keys or passwords.
- Before pushing: `npm test` and `node scripts/build-demo.js --public dist-site` must both succeed.
- Make Your Tour (`app/js/views/tour-builder.js`): no ready-made tours. Steps: destination → visa (required unless
  every traveller already holds one) → flights (every fare, connections under 8 hours, `pkLayoverOk`) → hotels (every
  hotel in each city, room-only rates) → excursions and a private guide → getting around (`pkConveyance`) → review
  (required travel insurance for international tours, optional vaccination help). `POST /api/packages/plan` gives the
  steps; `POST /api/packages/compose` prices the choices with `pkCompose` (planner-core.js, shared with the website)
  and returns an option id for the tour page (`/package/:id`: price, day-by-day itinerary, travellers).
  Meals are never included. Every country and territory has a destination (`server/lib/world.js`, keys `country-xx`).
- Payment: every tour is paid in full when it is booked (`pkPayPlan` always returns one stage). As soon as the
  payment is received the team books flights, hotel, excursions and transport at the prices shown, so prices cannot
  rise while the visa is processed. The visa is applied for straight away.
- No email, WhatsApp, SMS, phone, contact links or message threads with customers anywhere in the app or on the website.
- Price holds: fares, rooms and composed tours are held for 30 minutes. Search and review responses include
  `heldUntil`; the screens show a reverse clock (`countdown()` in ui.js) and block booking when it reaches zero.
  The builder clears an expired flight or room choice. Flight bookings awaiting payment count down to the airline time limit.
- Design: the final layer of `app/css/styles.css` ("SLEEK FINISH") sets the look. Add new styles there
  rather than in the older layers above it.

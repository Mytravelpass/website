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
- Price holds: the clock starts only once a tour or hotel is booked and unpaid. `payByOf()` (planner-core) gives
  30 minutes from booking (`payBy` in the booking views); the booking pages and My Bookings count down, and payment
  is refused after it (prices released). Flight bookings count down to the airline time limit. Search results and
  composed tours are still held for 30 minutes on the server (`heldUntil`), but no clock is shown while browsing.
- Pictures (`app/js/art.js`): airline logos from the supplier (Duffel `logo_symbol_url` → `logoUrl`) or from a licensed
  logo service set in Admin › Integrations › Flights (`airlineLogoUrl`, `{code}` pattern; website: `demo/site.json`;
  for testing both use the public pics.avs.io service — replace with the supplier's logos or a signed-up service before launch),
  otherwise coloured airline badges (a logo that fails to load falls back to the badge), hotel photos from the supplier
  (Hotelbeds Content API, `hotel.images`) or original illustrations marked "Illustration", excursion scenes; country pictures
  (visas, Make Your Tour, tour page) show a real landmark photograph from Wikipedia (`app/js/landmarks.js`: free-licensed lead
  image only, photographer and licence credited, cached 30 days, the illustration stays if it fails). Never draw real airline or company logos.
- Design: the last layers of `app/css/styles.css` ("COLOUR FINISH" and "EDGES") set the look: logo navy #0A2342 and coral #E5472A,
  with sky (routes, info), lagoon (confirmed) and sunrise (notices); continuous squircle corners, edges drawn by light (`--edge`),
  concentric radii, cards never share borders. The same stylesheet serves the website and both apps. Add new styles there
  rather than in the older layers above it.

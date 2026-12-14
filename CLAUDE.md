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
- Make Your Tour (`app/js/views/tour-builder.js`): the customer builds the tour step by step: flights (every fare,
  connections under 8 hours, `pkLayoverOk`), hotels (every hotel in each city, room-only rates), excursions and a
  private guide, getting around (`pkConveyance`), then visa choice, required travel insurance (not optional for
  international tours) and optional vaccination help. `POST /api/packages/plan` gives the steps; `POST
  /api/packages/compose` prices the choices with `pkCompose` (planner-core.js, shared with the website) and returns
  an option id that the existing tour page (`/package/:id`: price, day-by-day itinerary, travellers) uses.
  Meals are never included. Every country has a destination (`server/lib/world.js`, keys `country-xx`).
- Design: the final layer of `app/css/styles.css` ("SLEEK FINISH") sets the look. Add new styles there
  rather than in the older layers above it.

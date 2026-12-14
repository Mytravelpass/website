# My Travel Pass: notes for anyone working on this repository

- One codebase: `app/` (screens) and `server/` serve the website, the iPhone app and the Android app.
- **The website updates itself.** Every push to `main` runs `.github/workflows/pages.yml`, which builds
  `node scripts/build-demo.js --public dist-site` from `app/` and publishes it to https://mytravelpasss.com.
  So any change to the app reaches the website automatically within about a minute. Do not commit a
  built copy of the site.
- **The public website runs in enquiry mode** (`enquiryMode()` in `scripts/build-demo.js`, view in
  `demo/enquiry.js`): same screens as the app, but booking steps end in a WhatsApp/email quotation request,
  and login, My Bookings, Admin, test payments and sample bookings are removed. Keep it that way until
  real booking runs on a server. If you rename a route, a home-page text or a file it patches, update
  `enquiryMode()` too; the build fails loudly if a required piece is missing.
- `index.html` must not contain inline `<script>` blocks (the public site's security policy blocks them).
- Company details for the website: `demo/site.json`. Never commit `.env`, API keys or passwords.
- Before pushing: `npm test` and `node scripts/build-demo.js --public dist-site` must both succeed.
- Tour Packages: every country has a destination (`server/lib/world.js`, keys `country-xx`). "All featured
  destinations" searches only the hand-made destinations; a country is searched when the customer picks it,
  so a search never fans out to 200 suppliers. Server searches are time-limited, run four at a time and are
  cached for three minutes. Package types: Complete Package and Flight + Visa + Hotel (`PK_SCOPES`).
- Design: the final layer of `app/css/styles.css` ("SLEEK FINISH") sets the look. Add new styles there
  rather than in the older layers above it.

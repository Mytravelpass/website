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
- Company details for the website: `demo/site.json` (`agency.name`, `agency.licence` = the SECP CUIN only, never the NTN, and `agency.duns` = the D-U-N-S number, shown in
  the footer as "D-U-N-S Number …" once it is filled in; on the server these are COMPANY_NAME, LICENCE_INFO and DUNS_NUMBER). Never commit `.env`, API keys or passwords.
- Before pushing: `npm test` and `node scripts/build-demo.js --public dist-site` must both succeed.
- Make Your Tour (`app/js/views/tour-builder.js`): no ready-made tours. Steps: destination → visa (a tour abroad is booked
  only once every traveller already holds the visa; otherwise they are sent to the Visa section to apply first; `pkVisaNeeded`,
  compose refuses without it; visas are never priced inside a tour) → flights (every fare, connections under 8 hours, `pkLayoverOk`) → hotels (every
  hotel in each city, room-only rates) → excursions and a private guide → getting around (`pkConveyance`) → review
  (required travel insurance for international tours, optional vaccination help). `POST /api/packages/plan` gives the
  steps; `POST /api/packages/compose` prices the choices with `pkCompose` (planner-core.js, shared with the website)
  and returns an option id for the tour page (`/package/:id`: price, day-by-day itinerary, travellers).
  Meals are never included. Every country and territory has a destination (`server/lib/world.js`, keys `country-xx`).
- Payment: every tour is paid in full when it is booked (`pkPayPlan` always returns one stage). As soon as the
  payment is received the team books flights, hotel, excursions and transport at the prices shown, so prices cannot
  rise. Visas are applied for and paid separately in the Visa section, before a tour is made.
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
  (visas, Make Your Tour, tour page) show a hand-picked Unsplash photograph for every country and territory (`app/js/landmarks.js`,
  `COUNTRY_PHOTO`; Unsplash License: free commercial use, no credit shown or required; never Unsplash+), with the illustration
  as fallback if a photo fails. Before launch, consider hosting copies on our own server instead of linking to Unsplash. Never draw real airline or company logos.
- Help Centre (`app/js/views/help.js`, `/help`): self-service answers only, no contact of any kind.
- Ways to pay (home page): Visa, Mastercard, debit and credit cards, bank transfer. Brand is global: no Urdu, no local-wallet branding.
- Crypto payments: a payment method at the payment step only (`crypto` in PAYMENT_METHODS / Admin › Integrations ›
  Payment methods). Never advertised: not on the home page, footer, Help Centre or anywhere before payment. Adds a 2% crypto
  fee to the amount due (server, `server/providers/payments/crypto.js`; the payment records the full amount). The customer
  picks BTC (Bitcoin), ETH (Ethereum ERC20), SOL (Solana) or XRP (XRP Ledger, memo 504834965), sees the address, network,
  QR code and warning (`cryptoSheet` in pay.js), then submits the transaction hash; staff verify it on the blockchain and
  approve it in Admin › Payments. Addresses live in crypto.js and `CRYPTO_COINS` in demo/demo-server.js; QR codes in
  `app/img/pay/`. `tests/crypto.test.js` checks checksums, that both copies match and that every QR file exists.
- Currency selector (header): prices are charged in PKR; USD, GBP, EUR, AED and SAR are shown as approximations ("≈") at the
  rates in `fx` (website: `demo/site.json`; server: `server/lib/settings-fx.js` or the FX_RATES variable). Payment pages use
  `money(..., { exact: true })`. Update the rates regularly.
- Flight results: "Compare fares on nearby dates" runs ±3-day searches only when tapped (each is a supplier search).
- Flight bookings show a trip timeline (`timeline()` in ui.js).
- Search engines and AI assistants: the public build writes a page per section and per visa country (`/visa/turkey/` etc.)
  with its own title, description, share preview and structured data, plus sitemap.xml, robots.txt and llms.txt.
  `js/boot.js` opens the matching screen from the page's `data-route`.
- Look (Dec 2026, the final "STORE STYLE" layer of `app/css/styles.css`, written after comparing with apple.com/shop): the page is light grey (#F5F5F7)
  and every card is plain white with 18px corners, no outline and no drop shadow (only floating bars and hover keep a shadow). The page title is large navy text
  directly on the page (56px desktop, 44px tablet, 34px phone) on the same left edge as the cards; there is no navy band and cards do not overlap the title.
  Section headings are a bold phrase plus a quiet grey one inside the h2 (`<span class="h2-more">`), e.g. "More for Your Trip. Add what you need.".
  One flat coral button per block; other buttons, tabs and filters are quiet (white on the page, grey inside a card; the selected one is navy).
  Fields inside cards are soft grey boxes without outlines. Sections are 56px apart (40px on phones). Logo, navy, coral and Inter are unchanged.
  Where older notes below mention the navy title band, "edges drawn by light" or card overlap, this layer replaces them. Add new styles after it.
- Section colours in force (the "SECTION COLOURS, second pass" block; it replaces the colour names in the next note): colours people already associate with each kind
  of travel, and no pink, peach or coral anywhere. Flights sky blue, Visa passport green, Hotels star gold, Immigration seal violet, Tours lagoon turquoise, Insurance
  safety teal, Transfers taxi yellow, Excursions leaf green, eSIM signal indigo, Cruises nautical navy, Rail steel, Buses road-sign green. Home tiles and highlight
  cards take the same colours.
- Visa has three sub-sections in its title tabs: Visit Visas (`#/visa`), Student Visas (`#/visa?tab=student`, any listing whose type names a student visa or study
  permit: United Kingdom, United States, Canada, Australia, Germany, in `STUDENT_CATALOGUE` at the END of `server/lib/visa-catalogue.js` so earlier ids never change)
  and Immigration. Government fees and funds to show in the student listings were checked in December 2026 and change yearly; service fees are placeholders.
- Visiting Pakistan (`INBOUND_CATALOGUE`, the very END of `server/lib/visa-catalogue.js`, code `PK`): the one visa listing for international travellers coming INTO Pakistan; every other listing is for
  travel out of Pakistan. It hides the general notes (`generalNotesFor`), and its form asks for the nationality instead of defaulting to Pakistan. The government fee depends on nationality and is never quoted.
  Documents were checked in December 2026 against Pakistani embassy pages; the group invitation letter assumes the DTS tour-operator licence is held at launch.
- Icons: every icon alone in a tile, badge or round button must sit in the middle of it. `scripts/checks/icons.js` measures the drawn shape, not just the SVG box;
  when artwork is off centre inside its 24x24 box, shift it in `app/js/icons.js` with a `<g transform>` (as for `sparkle` and `cruise`). Run it with the other checks.
- Colour (Dec 2026, the "COLOUR" layer after "STORE STYLE"): every section has its own colour, set as `--tone` (light tint), `--tone-ink` (icons, menu underline)
  and `--tone-deep` (page title) on `body` from the open menu item (`body:has(.subnav a.active[data-sub=...])`). The tint washes down behind the page title and
  fades into the grey page; home-page tile icons use the same colours (`.service[href=...]`). Flights blue, Visa green, Hotels peach, Immigration violet, Tours amber,
  Insurance teal, Transfers indigo, Excursions coral, eSIM lime, Cruises aqua, Rail rose, Buses green. A new section needs its three values and its tile colour.
  The colour runs down the whole page ("FULL COLOUR" layer): `html` carries `--tone-page` (the tint at 72%) as the page background, `main` adds the full tint behind the
  title, the footer sits on the same tint, and `--tone-soft` fills fields and quiet boxes inside white cards. Headings, the selected filter, step numbers and country
  codes use `--tone-deep`. On the home page two sections are full-width colour bands (`.band.band-visa` green, `.band.band-pay` peach). The automatic contrast check
  cannot read gradients, so when a tint or a text colour changes, work out the contrast against the full `--tone` by hand (small grey text must stay at 4.5:1 or more).
  The home page shows "Popular Visas" photo cards (`.pv-grid`, filled from `/api/visa/products` with `countryPicture`). Buttons stay coral; body text stays navy.
- Current look, set by the owner on 16 Dec 2026 (the "WHITE GROUND" and "SHARP EDGES" layers, the last two in `app/css/styles.css`; they replace the tinted page
  and rounded corners described in the notes just above and below): the page, the header (logo and menu) and the footer are white. The section colour appears only as
  light, see-through tints: a wash behind the page title that fades into white, cards filled with `--tone-soft`, and one light green band on the home page
  ("Popular Visas"). A card that already stands on colour (the search box, cards inside the band, floating bars) is white; inside a tinted card the inner boxes are
  white, and inside the white search box they are tinted. No peach or pink band. Every box, field, button, tab, tag and picture has square corners
  (`border-radius: 0`, forced for everything); only true circles stay round (number badges, dots, swap/back/close buttons, airline badges, radio buttons).
  Do not reintroduce rounded corners or a tinted page background. Add new styles after these layers.
  Colour strength ("HINT OF COLOUR" layer, owner's request): tints are only a hint. `--tone-soft` is the section tint at 22% on white, the title wash starts at 50%
  and is gone by 420px, home tiles and highlight cards use 22% of their own colour, and the home band is a breath of green (#F4FBF8). Because the tints are so
  light, every tinted box and field also has a 1px inside line in its colour (`--hair-tone`). Do not make the tints stronger. The owner likes the square corners.
- Home page sections, in order: centred title (`.hero-home`), search box, recent searches, four service tiles, "Popular Visas" photo cards, "More for Your Trip" tiles,
  "More Than Flights" service highlights (`.hl-grid`: Hotels, Make Your Tour, Visa, Immigration, Travel Insurance, Transfers; two highlights and a link each),
  "Why My Travel Pass" (`.why-grid`, six promises: Prices Locked In, Full Price Up Front, One Place for the Whole Trip, Visas Prepared Properly, Tours Made Your Way,
  Every Rule Shown First) and "Ways to Pay" (the method chips only). Removed at the owner's request on 16 Dec 2026 and not to be brought back: the "Frequently Searched
  Routes" list, the three flight feature cards, and the "Secure Payment Page" and "A Registered Company" cards. Keep every claim true to what the section really offers.
- Header: on desktop (1101px and wider) the logo, the twelve section links and the currency picker share one slim 52px bar, as on apple.com (the menu row is pulled
  up over the logo row with a negative margin and lets clicks through outside its links). Tablets keep two rows; phones use the bottom tab bar. Section pages keep a
  left-aligned title; only the home page title is centred.
- Design: the last layers of `app/css/styles.css` ("COLOUR FINISH" and "EDGES") set the look: logo navy #0A2342 and coral #E5472A, The final layer, "READABILITY AND ALIGNMENT", sets the type and the grid: Inter everywhere (Google Fonts), 16px reading text,
  supporting text `--ink-2` #44546C, lines capped at about 75 characters; the logo, menu, title band, cards and footer share one left and
  right edge at every width (16px on phones, 24px on tablets, the 1040px column on desktops); in search forms every field is one box with
  its label inside, and boxes in a row share one height. Add new styles after that layer.
  with sky (routes, info), lagoon (confirmed) and sunrise (notices); continuous squircle corners, edges drawn by light (`--edge`),
  concentric radii, cards never share borders. The same stylesheet serves the website and both apps. Add new styles there
  rather than in the older layers above it.
- Checking visual work (do this before reporting any change to a page, without being asked):
  1. Build the public site, serve `dist-site` on port 8911, and run `scripts/checks/layout.js`, `contrast.js`, `type.js`, `fit.js`, `modes.js` and `align.js`. All must come back clean (`align.js` lists where text starts inside each kind of box: read it for stray values).
  2. Look at close-up screenshots (not thumbnails) of every block you touched and its neighbours at 360, 390, 820, 1100 and 1440px wide:
     the header, the title band, the search form, each card type and the footer.
     Text against boxes: the page title starts on the same left edge as the cards below it; every card has a 20px
     inside edge; a heading never touches the card or field below it; right-hand values (prices, arrival times) share one right edge.
     On desktop, detail pages (a visa, the visa form, a role, a partner category) use the whole 1040px column in two columns, not a narrow centred one.
  3. In each block compare neighbours: same left edge, same height in a row, same label position, same corner shape, text sizes in
     proportion to each other (a value beside a large value must not look small), nothing clipped, nothing touching an icon, no decorative line across text.
  4. Check every state of a control, not only the one shown first: Return, One-Way and Multi-City; each filter chip; open sheets and
     pickers; empty, filled and error states of a form.
  5. After publishing, open the live page and confirm the same things there, at desktop width and at phone width.
  6. Report what was checked and what was not.


- Home page, Apple-style (16 Dec 2026, "APPLE-STYLE HOME" layer at the END of styles.css; it replaces the home-page section list above): centred hero title (80px) and
  search box, then full-width panels (`.ap-band`, one headline, one line, `.pill` buttons, one big country photograph): Hotels, Make Your Tour, Visa (Popular Visas grid),
  Immigration, Insurance, Transfers; then "More to book." text links (`.ap-more`), "Why My Travel Pass." (`.why-grid`, flat text, no boxes) and "Ways to pay.".
  One solid coral `.pill-main` per panel, other buttons `.pill-alt`. Panels alternate white and a hint of the section colour. Square corners stay. The 12 small tiles,
  the highlight cards and the four tiles under the search box were removed on purpose: do not bring back boxes of small text. `index.html` preloads every JS module
  (`modulepreload`) for a faster first paint: add new modules there.

- Security (Dec 2026; details and pending items in `SECURITY-PENDING.md`): traveller and contact details are stored sealed. Write those columns with `sjson()` and read with
  `parse()` (both in `server/db.js`); never `json()` for passports, CNICs or contacts, and never search them with SQL `LIKE` (filter after `parse()`; `tests/security.test.js` checks the writes).
  Uploaded files go through `saveUpload`/`sendUpload` (encrypted). `ENCRYPTION_KEY` is required in production and must be backed up. Staff routes call `requireStaff`, which also writes the audit log.
  Staff and admin need two-step verification in production. Backups, retention and the weekly restore test run from `server/lib/maintenance.js`.
- Protection behind the scenes (Dec 2026, Admin › Integrations › Security; all three are off until their keys are entered): bot protection (`server/lib/botcheck.js`; call `await botcheck.check(ctx)` first in any new public POST route,
  and `botcheck.mount(form)` / `token(form)` / `reset(form)` from `app/js/botcheck.js` in its form; the server adds Cloudflare to the security policy only while it is on), off-server copies of the daily backup
  (`server/lib/offsite.js`, S3-compatible), and error reporting (`server/lib/monitor.js`: error and route only, never request bodies or customer details). `tests/protection.test.js` covers all three.
- Accounts (Admin › Accounts, `app/js/views/admin.js`, administrators and staff given the Accounts area): calculations for the owner, nothing is paid or filed from it. `GET /api/admin/accounts`
  returns sales rows (flights, hotels, tours), the hand-recorded payments (`account_payments` table) and the tax setting (`salesTax`: rate and whether it applies to the service charge
  or the whole price); all the arithmetic is in `app/js/accounts-calc.js` (tested in `tests/accounts.test.js`, tax is worked out from inside the price because the site shows one all-in price).
  Rate and basis are placeholders until confirmed with the Sindh Revenue Board or an accountant. The public build removes the page and `accounts-calc.js` with the rest of Admin.
- Departments and vendors (Dec 2026): staff see only the areas an administrator ticks for them in Admin › Users (`AREAS` / `canUse` / `requirePerm` in `server/lib/auth.js`; no area means no access; administrators keep everything).
  Areas: Flights, Hotels, Tours, Visit visas, Student visas (a visa file belongs to whichever its listing is: `visa_products.universities` non-empty = student), Immigration (reserved, no cases yet), Insurance, Payments, Accounts, Partnerships and careers.
  Setup pages (visa products, insurance plans, package setup, partner categories, settings, integrations, users, system) are administrators only. Everything happens on the website: no customer chat, agents use fixed actions.
  Vendor portal (`app/js/views/vendor.js`, `server/routes/vendors.js`, role `vendor`, ID `V-0001` from the account id): a vendor sees only their own invoices and uploads scans (encrypted by `saveUpload`);
  accountants (Accounts area) approve, reject with a reason, or mark paid in Admin › Vendor invoices. Supplier accounts: each paid ticket or hotel adds its cost to its supplier (`bookings.provider`, or a name set in `sale_suppliers`,
  e.g. a consolidator such as Jas Travel); payments to a supplier are `account_payments` kind `supplier_head`; approved vendor invoices add to the vendor's own account and marking one paid records the payment; each account has a printable statement with a running balance (`statementCsv`). `vendor.js` is removed from the public build with Admin.
- Legal pages: `app/js/views/legal.js` holds all 14 (routes `/legal`, `/legal/:slug`; the test and `legalPages()` in the build both expect 14). Keep them true to how the business really works, with no contact details, and keep the retention figures in step with `RETENTION` in `server/lib/maintenance.js` (a test checks it).
  Register (19 Dec 2026, owner's request): formal drafting, as in an official document: defined terms (Company, Customer, Platform, Service, Supplier; defined once in the Terms), "shall", numbered clauses (the numbers and "Document No. MTP-POL-01" to "-14" are added when the page is drawn).
  Each page states under its summary that it is issued by the company and is not a government document: keep that line. The wording has not been reviewed by a lawyer. To undo, revert the single commit titled "Policies in a formal register".
  Owner's rules (19 Dec 2026), which the policies and the product must both follow: tours, flights and rail follow the rules of the airlines, hotels and operators, and the booking is to show the refund payable by time before departure
  (for example a week before, 24 hours before) and what a no-show costs (NOT BUILT YET: tours and flights do not show this schedule; build it before bookings open); a missed bus ticket is not refundable; car rental can be cancelled only on the
  day it was booked; for visit visas, student visas and immigration the consulate or university decides, and neither the service fee nor anything paid to an embassy, university or other platform is refundable in any case; agent partners are
  individuals who register and book, are not employees, get 2.5% off every airline ticket and a further 1% cashback once their sales reach Rs 3 million (Agent Partner Terms, `agent-partner-terms`).
- Speed (Dec 2026): the build stamps every `modulepreload` link with the same `?v=` as the imports (without it each module was downloaded twice; the build now fails if one is missed),
  preloads the sample-data modules, and minifies scripts and styles with esbuild when it is installed (the publishing workflow installs a pinned version; without it the build still works, unminified).
  The catalogue fingerprints (`VISAS_VERSION`, `TOURS_VERSION`) are written by `scripts/demo-gen.js`, not hashed in the browser. Nothing may move after the first paint: the preview banner is in the
  page from the start, `main#view` is at least one screen tall, and `renderChrome` leaves the banner alone until the settings have arrived. The Inter stylesheet is only preloaded in `index.html`
  and applied by `js/boot.js`, so the font host cannot hold back the first paint. Measure with a gzip server and "Slow 4G" throttling before and after any change to loading.
- Home and Flights are two pages (18 Dec 2026, owner's decision): `/` is the home page (`flights.home`: search box plus the panels, tab `home`, no menu item lit) and `#/flights` without a search is the
  Flights section (`flights.landing`: the same search box under a left-aligned "Flights" title, no panels; the public build writes it as `/flights/`). Both come from `searchPage()` in `app/js/views/flights.js`.
  The Flights menu links, "Modify Search" and the flight breadcrumbs go to `#/flights`; the logo goes home. To undo, revert the single commit titled "Home and Flights as two pages".
- Quiet luxury look (18 Dec 2026, owner's choice; the "QUIET LUXURY" layer at the END of `app/css/styles.css`, which replaces the colour and spacing figures in the notes above where they differ):
  the layout is unchanged. Every title, selected filter, step number and country code is navy (`--tone-deep` is #0A2342 for all sections); the section colour stays only in the faint title wash (30%, gone by 360px),
  the icons and the menu line. Large titles are weight 500 (tracking unchanged). Home panels alternate white and one neutral (#F6F7F9), not a tint per section. Hairlines are lighter (`--hair-tone` 10%).
  More air: taller title areas, sections 80px apart on desktop (64 tablet, 48 phone), home panels 136px (96, 64). Coral buttons, square corners, white ground and Inter are unchanged.
  To undo, revert the single commit titled "Quiet luxury look". Add new styles after this layer.
- Home page redesign (18 Dec 2026, owner's request; the "HOME REDESIGN" layer at the END of `app/css/styles.css`; it replaces the home-page panel list in the "Apple-style" note above):
  photo hero (`.hero-photo`: one destination photograph under a navy veil, white title, the search box overlapping its lower edge), a facts strip (`trustStrip()`, `.trust`: registered company with the SECP CUIN
  from `agency`, full price before booking, visa checklists with the country count taken from the catalogue; only facts that are true today, no reviews, partner logos or awards until they are real),
  one services grid (`SERVICE_CARDS`, `.svc-grid`: two large photo cards and four smaller ones, the whole card is the link), Popular Visas, the agent partner band, "More to book." links (Immigration lives here now),
  "Why My Travel Pass." with three promises (`.why-three`) and "Ways to pay.". The full-width service panels (`band()`) are gone on purpose. Sections are white, divided by space.
  Photographs: every photo box is filled with that photo's own average colour while it loads (`PHOTO_TINT` in `app/js/landmarks.js`; a new photo needs an entry), and `cardPicture()` in `art.js` gives `sizes` so small cards do not download full-width files.
  The preview notice sits above the footer in the public build (`demo-banner-foot`, moved by `enquiryMode()`), not across the top; flight and hotel results say the fares are samples.
  To undo, revert the single commit titled "Home page redesign".
- Type system and finish (18 Dec 2026, owner's request; the "TYPE SYSTEM AND FINISH" layer at the END of `app/css/styles.css`): two faces from one family. Titles, names on photo cards, promise and step headings and footer headings
  use Inter Tight (`--font-head` / `--display`, weights 500 and 600, loaded with Inter in the one Google Fonts link in `index.html`); everything read at text size stays Inter. Inter Tight is used only at 32px and larger with almost no extra tracking; smaller headings and names are Inter 600 (the tight face crowds its letters at those sizes). No weight above 600 in new work; the largest titles are 500.
  Scale on the home page: 80 / 56 / 32 / 24 / 22 / 20 / 17 / 16 / 15 / 14; nothing in the footer under 14px. Desktop menu (1101px and wider): six links plus a "More" menu (`#nav-more`: Excursions, eSIM, Cruises, Rail, Buses;
  opened by click or keyboard, closed on Escape, outside click and every navigation in `app.js`); narrower screens show all links in the row as before. Home page adds "How it works." (`.how-three`, a real three-step sequence;
  step three says "opening soon" in preview mode). The home hero photograph is the Swiss night sky (`CH`), chosen because the title sits on calm dark sky. Footer: company name first, 15px links, ways to pay on the base line.
  To undo, revert the single commit titled "Type system and finish".
- Home hero photograph (19 Dec 2026, owner's choices; supersedes "the Swiss night sky" above): `PANEL_PHOTO.hero` in `app/js/landmarks.js` is North Cape, Norway, framed for the ground and the water, not the sky.
  The picture is placed by hand (`pan`: width, left and top per breakpoint; `.is-pan` in the last layers of styles.css) so the cliff and sea fill the hero, the globe monument stands at the upper right and only a strip of sky remains.
  With `textLeft` the title is left-aligned over the water on desktop and tablet (`.hero-left`) and centred below the monument on phones. The hero is tall enough to show the picture; the search box overlaps only its foot.
  When changing the photo, re-measure with a stand-in image at 360 to 1920 wide: no gap at any edge, the subject never behind the title. Remove `PANEL_PHOTO.hero` to fall back to the Swiss night sky (`CH`), centred.
  Service card photos (`SERVICE_CARDS`): small cards are 3:2 so photographs are not cut; Hotels, Visa and Cruises photos were chosen on 18 and 19 Dec (the Visa photo by the owner).
- Desktop layout starts at 961px (19 Dec 2026, owner's request; the "Desktop layout from 961px" layer at the END of `app/css/styles.css`): a phone set to "desktop site" lays the page out about 980px wide
  and must look like the computer version, so every rule that used to switch at 1100/1101px now switches at 960/961px (where the notes above say "1101px and wider", read 961px). 641 to 960px is the tablet layout,
  640px and under the phone layout. At 961 to 1279px the home search box is three fields in a row with the Search button full width beneath, the four small service cards sit two to a row (961 to 1199px) and the
  home title is 60px. Three versions are checked together for every change: phone (360, 390), phone in desktop mode (980) and computer (1440); `fit.js` and `modes.js` include 960, 961 and 980.
- One typeface (19 Dec 2026, owner's decision; the "One typeface" layer near the END of `app/css/styles.css`; supersedes the Inter Tight parts of "Type system and finish" above): titles are Inter too.
  Inter Tight is no longer loaded (`index.html` asks Google Fonts for Inter only). Large titles carry tighter tracking (80px -0.024em, 56/44px -0.02em, 32px -0.015em); sizes and weights are unchanged
  (500 for the largest titles, 600 below; `.stat strong`, `.price`, `.paybar strong`, `.field-btn strong` and the footer notice label are 600). To undo, revert the single commit titled "One typeface: titles in Inter".
- Inspection fixes (19 Dec 2026, the "INSPECTION FIXES" layer at the END of `app/css/styles.css`, numbered blocks, each naming the fault it fixed). What it establishes, so later work keeps it:
  review and booking pages on computers (flight review, hotel page, reservation review, insurance application, ticket booking: any `.page.narrow` with a form holding the pay bar, or a hotel gallery) use the whole
  column, summary on the left (floated, 41.67%) and the form or rooms on the right; the home hero has a navy shade under the text only (left on wide screens, whole picture on phones) so the title passes contrast
  on any clip; in the home search box the date label sits where "From" sits and never touches the date; `.kv` rows let the name take the room the amount leaves, and total rows move the amount to its own line
  instead of breaking the name; on phones plan cards put the price beside the name and the price note on its own line; everything tapped on a phone is at least 44px; the Make Your Tour step strip shows numbers
  only on phones (names hidden for sighted users, kept for screen readers) and the current step is navy with white text at every width; tour option cards on phones keep name and description in the wide column.
  A new `.tb-steps` child or card type listed in the "WHITE GROUND" background rule needs its own `!important` background if it must be dark. To undo, revert the single commit titled "Inspection fixes: spacing, alignment and text".
- Home trailer (19 Dec 2026, owner's request): the home clip is a 15-second trailer cut from five clips the owner supplied, in two files chosen by the browser
  (`app/js/videos.js`: `SERVICE_VIDEOS.hero` = `video/hero-trailer.mp4`, 1600x486 for the wide frame; `PHONE_VIDEOS.hero` = `video/hero-trailer-phone.mp4`, 864x432,
  used at 480px and under through the `media` of its `<source>`). Both have the same scenes and the same first frame as the poster (`app/img/hero-trailer-poster.jpg`,
  2.42:1 so its bottom part is the wide frame and its middle is the phone frame). No captions and no sound. When replacing a clip: keep each scene's subject inside
  both frames, keep wording on signs out of the picture or blurred, keep the first and last frames the same picture (the loop), keep each file under 6 MB, and give the
  files new names so browsers do not show a cached old clip. To undo, revert the single commit titled "Home hero trailer".
- Nothing is written on the home clip (19 Dec 2026, owner's request; the "Hero trailer, clean frame" layer at the END of `app/css/styles.css`; it replaces the notes above
  about the title over the hero picture, the navy shade and `textLeft`): the title and its line sit under the picture on the white page, on the left edge of the search box,
  at the page-title sizes (56 / 44 / 34px). The picture box is `figure.hero-bg` (1280/388.8; 216px minimum on phones). To undo, revert the single commit titled "Hero title under the trailer".
- Voice (19 Dec 2026, owner's decision): the slogan is "Bring your passport." with the second line "The rest is ours." It is the home page title and the theme of every text on the site:
  the customer brings one small thing (a passport, documents, a choice) and we do the work. Write in that voice: "you" for the customer, "we" for the company, the customer's part first and
  short, then what we do, in plain confident sentences ("Choose the room. We show the full price and confirm it with the hotel."). No exclamation marks, no "dreams", "seamless" or
  "hassle-free", and no list of adjectives. Promise our work (we check, prepare, submit, book, follow through), never a result that someone else decides: a visa, an admission or an
  immigration case is decided by the authority or university, so never write that we get, secure or guarantee one. Every sentence must be true of what the section really does today.
  The legal pages keep their formal register and are not written in this voice. Texts changed for it: home page (title, cards, "How it works.", visa band, "Why My Travel Pass."),
  the intro lines of Flights, Hotels, Visa, Student Visas, Immigration, Travel Insurance and Make Your Tour, the footer line, the page descriptions and the app description.
  To undo, revert the single commit titled "Bring your passport: slogan and voice".


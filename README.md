# Travel Pass

**Start with START-HERE.md** (complete guide from A to Z).

Flight booking (through your Travelport account), hotel reservations, **tour packages planned to the customer's budget**, visa applications, travel insurance and an official travel requirements check. One codebase runs as a **website**, an **iPhone app** and an **Android app**.

```
travel-pass/
├── server/            Backend API: holds Travelport + payment keys, database, admin
│   ├── providers/flights/    mock.js · travelport-json.js · travelport-uapi.js · duffel.js
│   ├── providers/hotels/     mock.js · hotelbeds.js
│   ├── providers/payments/   mock.js · stripe.js · bank-transfer.js
│   ├── routes/               auth · flights · hotels · packages · visa · insurance · payments · admin · admin-services
│   └── lib/planner-core.js   Tour Packages: builds Economy → Premium packages within the budget
├── app/               The app UI (HTML/CSS/JS). Served as the website AND packaged into iOS/Android
├── tests/             Supplier parser and premium tests (npm test)
├── capacitor.config.json   iOS/Android packaging settings
└── .env.example       All settings – copy to .env
```

## Website on GitHub

Pushing to `main` runs the checks and publishes the website to GitHub Pages (**mytravelpasss.com**) in demonstration mode, built from the same `app/` code (`.github/workflows/pages.yml`, `scripts/build-demo.js`, `demo/`). GitHub Pages cannot run the server, so real bookings need the server hosted elsewhere: `render.yaml` deploys this repository to Render with a persistent disk, updating on every push. See START-HERE.md, section I.

## What's in it

**Customers:** flight search (one-way, return and **multi-city up to 6 flights**, passengers, cabin), sort and filter, fare re-check with the airline, passenger and passport details, reserve (PNR on hold), pay, My trips with PNR and e-ticket numbers. **Hotels:** search by city, dates, rooms and guests (children with ages), sort by price, star rating or distance, filter by stars and free cancellation, room and meal-plan options with cancellation policy, rate re-check, lead guest per room, special requests, pay, hotel confirmation number and voucher in My Bookings. A **Hotel Reservation Request** form covers any hotel not listed (e.g. a specific Makkah/Madinah hotel): your staff send a quotation and the customer pays online. **Travel insurance:** instant premiums for every plan by trip dates and travellers, traveller details, declaration, pay, policy number and certificate in My Bookings. **Tour Packages:** the customer enters a budget per person, departure city, dates, travellers (and optionally the region and type of trip); complete packages with flights, hotel, visa, local tours and transfers (and insurance where the visa requires it) are listed from Economy to Premium within the budget, with the closest options above the budget, a price breakdown and a day-by-day programme. Payment places the order; a visa application is opened for each traveller for document upload; staff confirm everything. **Travel Requirements:** a tab linking to the official IATA Travel Centre (powered by IATA Timatic). Visa: browse by country, required documents, application form, document upload (phone photos are shrunk automatically), pay, status timeline, chat with your team, download the issued visa. Account: profile, password, **delete account** (Apple and Google require this).

**Your staff (Admin panel, in the same app for users with staff/admin role):** dashboard, flight bookings (issue tickets via Travelport or type ticket numbers, cancel, notes), hotel bookings (issue quotations for requests, confirm with the supplier in one click or enter the hotel's confirmation number, attach vouchers, cancel), insurance policies (enter the policy number, attach the certificate), insurance plans (premium bands per trip length, senior loading, age limit, benefits), visa files (status changes notify the customer, messages, attach the issued visa), verify bank transfers, edit visa services (country, fee, processing time, document list), flight and hotel markup (% and/or fixed), and user roles.

## 1. Run it on your computer

Needs **Node.js 22.13 or newer**. There are no packages to install for the server.

```bash
cp .env.example .env      # then edit .env
npm start                 # http://localhost:3000
```

It starts in **demo mode** with sample flights and test payments, so you can try every screen.
Sign in to the admin panel with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env` (default `admin@travelpass.local` / `ChangeMe123!`).

## 2. Connect your Travelport ID (and everything else) — Admin › Integrations

Sign in as admin and open **Admin › Integrations**. Every outside service is connected there, with no code and no restart:

| Area | What you can connect |
|---|---|
| **Flights** | Travelport JSON API, Travelport Universal API and **Duffel**. Switch on several at once: every search goes to all of them, results are merged, and the cheapest copy of each flight is shown. Exchange rates convert foreign-currency fares to rupees. |
| **Payments** | Stripe cards, your bank/wallet gateway, bank transfer, test payments |
| **Messaging** | Email (Resend or SendGrid) and SMS/WhatsApp (Twilio) for booking and visa updates |
| **Developers** | Webhooks: every booking, payment and visa event sent as signed JSON to your CRM, accounting software, Zapier, etc. |

Keys and passwords are encrypted (AES-256-GCM) in the database and never shown again after saving. The same settings can also be put in `.env` (useful for automated server setups); values saved in the admin panel take priority.

The table below shows which Travelport credentials each API needs:

| Your Travelport access | Setting | Credentials |
|---|---|---|
| JSON API (TripServices / Travelport+) | `FLIGHT_PROVIDER=travelport_json` | `TP_JSON_USERNAME`, `TP_JSON_PASSWORD`, `TP_JSON_CLIENT_ID`, `TP_JSON_CLIENT_SECRET`, `TP_JSON_ACCESS_GROUP` (+ `TP_JSON_PCC`) |
| Universal API (uAPI, SOAP) | `FLIGHT_PROVIDER=travelport_uapi` | `TP_UAPI_USERNAME`, `TP_UAPI_PASSWORD`, `TP_UAPI_TARGET_BRANCH`, `TP_UAPI_ENDPOINT` |

How a booking works:
1. **Search** → **re-price** the chosen fare → customer enters passengers → **PNR created on hold**.
2. Customer pays → booking shows **Paid · ticket pending** in Admin.
3. Staff press **Issue tickets** (uAPI does this through `AirTicketingReq`; for the JSON API, issue in Smartpoint and paste the ticket numbers) → customer sees **Ticketed** with ticket numbers.

Important:
- **Start with `TP_JSON_ENV=preprod`** (or a pre-production uAPI endpoint). Travelport normally requires you to pass certification before production access.
- Endpoint paths for the JSON API are all in one place (`PATHS` in `server/providers/flights/travelport-json.js`). If Travelport has provisioned you on a different version, change them there.
- The hold time limit set by the airline is stored on the booking. Payments are refused after it expires.
- The adapters were written against Travelport's documentation and tested against sample responses (`npm test`), not live credentials. Run a few test bookings in pre-production and check the PNRs in Smartpoint before going live.

## 2b. Getting as many airlines as possible

| Source | What it adds |
|---|---|
| **Travelport** (your account) | The main source: full-service airlines worldwide, including PIA. Ask your account manager which NDC airlines to register for (e.g. Emirates, Qatar, Saudia) and to confirm any airline you need, e.g. Thai Airways. |
| **Duffel** | Low-cost and NDC airlines that Travelport may not carry. Create an account at duffel.com, test with a `duffel_test_` token, then switch to a live token. Paid from your Duffel balance. |

How Duffel bookings work in the app:
- **Airlines that allow holds:** a PNR is created on hold when the customer books. It's paid from your Duffel balance when staff press *Issue tickets*.
- **Airlines that need instant payment** (many low-cost carriers): the booking is saved and the customer pays you first. The airline booking and ticket are created together when staff press *Issue tickets*. If the fare expires before then, the app says so and you rebook.
- **Currency:** Duffel often prices in USD. Set your rates in **Admin › Integrations › Exchange rates** (e.g. `USD=280`). Customers see and pay rupees; Duffel is paid in its currency. Keep your rates and markup high enough to cover currency movement.

Adding another source later (another aggregator, or a direct airline API): copy `server/providers/flights/duffel.js`, implement `search / price / book / ticket / cancel / ping`, and register it in `server/providers/flights/index.js`. It then appears in Admin › Integrations and is merged into every search automatically.

## 3. Payments

Choose methods with `PAYMENT_METHODS` in `.env` (shown in that order):

- `mock`: test payments. **Remove before going live.**
- `bank_transfer`: the customer sees your account and IBAN, then submits the transaction ID and an optional receipt. Staff approve it under Admin › Payments.
- `crypto`: offered only at the payment step. Adds a 2% crypto fee; the customer chooses BTC, ETH, SOL or XRP, sees the address, network, QR code (and the XRP memo), then submits the transaction hash. Staff approve it under Admin › Payments. Addresses: `server/providers/payments/crypto.js`.
- `stripe`: hosted card checkout. Add `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, and set the webhook URL to `{APP_URL}/api/payments/webhook/stripe`. *Stripe accepts businesses only in supported countries. Check that your company is eligible.*
- **A local gateway** (a bank's hosted card page, or a wallet): copy `server/providers/payments/stripe.js`, replace the two calls with your gateway's "create checkout" and "check status" calls, register it in `providers/payments/index.js`, and add it to `PAYMENT_METHODS`. The app needs no changes.

App store rule: flights and visa services are real-world services, so Apple and Google let you take card payments directly. You don't use in-app purchase, and they take no commission.

## 4. Put the server online (cloud or physical server)

See **DEPLOY.md** for step-by-step guides: cloud server (AWS, Azure, Google Cloud, DigitalOcean…), container platforms, or a physical server in your office (Docker + Cloudflare Tunnel, no open ports needed). The **Admin › System** page shows server health and lets you download a database backup.

Quick version:

Any host that runs Node 22 works (a VPS such as DigitalOcean or Hetzner, Railway, Render, or AWS Lightsail):

1. Copy the project, create `.env` with production values, and set `APP_URL=https://api.yourdomain.com`.
2. Run `npm start` behind HTTPS. HTTPS is **required** by both app stores, and Nginx + Let's Encrypt works well. Keep it running with `pm2` or systemd.
3. **Back up the `data/` folder daily.** It holds the database and the uploaded passport and visa documents.

The website is the same server, so open `APP_URL` in a browser.

## 5. Build the iPhone and Android apps

You need a Mac with **Xcode** for iOS and **Android Studio** for Android, plus an Apple Developer account (99 USD a year) and a Google Play Console account (25 USD one-time).

1. In `app/js/config.js`, set `API_BASE` to your live server, e.g. `'https://api.yourdomain.com'`.
2. In `capacitor.config.json`, set `appId` to your own reverse domain (e.g. `pk.travelpass.app`). It can't be changed after you publish.
3. In `.env`, keep `CORS_ORIGINS=capacitor://localhost,https://localhost,http://localhost` so the apps can reach the server.
4. Then:
   ```bash
   npm run mobile:setup     # installs Capacitor + adds the ios/ and android/ projects (one time)
   npm run mobile:sync      # copy the latest app/ files into both projects (after every change)
   npm run ios              # opens Xcode → set Team & icons → Product › Archive → upload
   npm run android          # opens Android Studio → Build › Generate Signed App Bundle → upload .aab
   ```
5. App icons and splash screens: the sources are `assets/icon-only.png` (the wordmark on white; the logo has no icon) and `assets/logo-full.png`; run `npx @capacitor/assets generate`.

### Store checklist
- [ ] Privacy policy URL. A template is at `/privacy.html`. Fill in your company details and get it reviewed.
- [ ] Account deletion inside the app (already built: Account › Delete my account).
- [ ] Demo login for Apple's reviewers. Create a normal customer account and put it in the "App Review Information" notes.
- [ ] Data safety (Google) and privacy labels (Apple): declare name, email, phone, passport and ID documents, and payment info, used for app functionality.
- [ ] Remove `mock` from `PAYMENT_METHODS`, and make sure demo flights are off (`FLIGHT_PROVIDER` is a Travelport one) on the production server.
- [ ] Screenshots: 6.7" iPhone, plus phone screenshots for Play.

## Reliability (built in)

The app is built to never leave a customer stuck on a frozen screen:

- **App:** every request has a time limit (20 s, or 60 s for airline searches and bookings). Safe requests retry once automatically, and a new search cancels the old one. The app shows an offline banner, a "Try again" button when something fails, and a safety net that turns unexpected errors into a message instead of a frozen screen.
- **Server:** every Travelport and payment call has a hard time limit (15–45 s) with a clear message if it's exceeded. Identical searches within 90 seconds share one airline request, and searches are rate-limited per user. Slow or stuck connections are cut off, files are compressed and cached in memory, unexpected errors are logged without crashing, and the server shuts down gracefully during deploys.

For production, also:
- Run with **pm2** so the server restarts automatically if the machine reboots or the process ever stops: `npm i -g pm2 && pm2 start server/index.js --name mytravelpass && pm2 save && pm2 startup`.
- Put it behind **Nginx or Cloudflare** for HTTPS and protection from traffic spikes.
- Use a server with at least 1 GB RAM, and monitor `/api/health` with a free uptime monitor (e.g. UptimeRobot) so you're alerted if it ever goes down.

## Visa services

The app comes with **sample visa listings** (UAE, Saudi, Qatar, Azerbaijan, Turkey, Malaysia, Thailand, UK, Schengen, Canada). Their fees, processing times and document lists are placeholders. **Review every listing under Admin › Visa services before going live.** You can add, edit or hide any service there.

## Tour Packages

Destinations (13 to start: Dubai, Istanbul, Baku, Kuala Lumpur, Bangkok, Umrah, Doha, Maldives, Paris, Murree, Swat, Hunza, Skardu) and their local tours are edited under **Admin › Package setup**: hotel cities and the split of nights, gateway airport, cities from which travel is by road, visa service, insurance requirement, months offered, minimum and maximum nights, days needed before departure, and each tour's price per adult and child and the package level it belongs to. The four levels are Economy (2–3 star, lowest fares, transfers), Standard (3-star, breakfast, principal sightseeing), Superior (4-star, fewest stops, more excursions) and Premium (5-star, full programme). Flights and hotels are priced live from the active sources with your markups; a package service charge (% and fixed per traveller) can be added. Package prices are held for 30 minutes. Paid orders appear under **Admin › Tour packages** for manual confirmation (PNR, hotel confirmation, documents, messages). All sample tour prices are placeholders.

## Hotels and travel insurance

- **Hotels** start with sample hotels (Admin › Integrations › Hotel content sources = Demo). To show live hotels, open an account with **Hotelbeds** (developer.hotelbeds.com), enter the API key and secret in Admin › Integrations › Hotelbeds, tick Hotelbeds and untick Demo. Rooms are confirmed with Hotelbeds by your staff after the customer has paid (Admin › Hotels › Confirm with hotelbeds). Set the EUR/USD exchange rate under Exchange rates. Hotel Reservation Requests work with no supplier at all.
- **Travel insurance** comes with four **sample plans** whose premiums and benefits are placeholders. Replace them under Admin › Insurance plans with your partner insurer's real figures. Policies are issued in the insurer's portal; staff then enter the policy number and attach the certificate.

## Next steps (when you're ready)

- **Notifications:** every status change goes through `server/lib/notify.js`. Plug in email (SMTP), SMS or WhatsApp, or push (Firebase) there.
- **Scale:** search results are cached in memory (`providers/flights/index.js`). Use Redis if you run more than one server. The SQLite tables map directly to PostgreSQL if you outgrow one machine.
- **More Travelport features:** seat maps and ancillaries (extra bags) use the same token and workbench pattern as the JSON adapter.
- **Agents / B2B:** the role system (`customer`, `staff`, `admin`) is where you would add a `subagent` role with its own markup.

## Fonts

Headings use **Frutiger** and everything else uses **Poppins**. Frutiger is a licensed typeface, so it can't be shipped without a web licence. Add your licensed files to `app/fonts/` (see `app/fonts/README.txt`) and they're used automatically. Until then, headings show Frutiger on devices that have it installed, and otherwise **Hind**, a free font with a very similar shape.

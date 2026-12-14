# My Travel Pass: Complete Guide from A to Z

This folder is the complete, working website and mobile app: the customer website, the iPhone and Android app (same code), the staff Admin panel and the server with its database. Nothing else has to be bought or installed to run it, apart from Node.js.

It starts in **demonstration mode** (sample flights, sample hotels, test payments), so every screen can be tried before any supplier account is connected.

**One codebase.** The website, the iPhone app and the Android app are the same code (`app/` and `server/`). A change to one is a change to all of them. The code lives on GitHub at **github.com/Mytravelpass/website**.

---

## A. What the website does

| Section | For customers | For your staff (Admin) |
|---|---|---|
| **Flights** | One-way, return and multi-city search, fare check, passenger and passport details, PNR on hold, online payment, e-ticket numbers | Issue tickets (Travelport) or enter ticket numbers, cancel, notes |
| **Hotels** | Search by city, dates, rooms and guests; rooms, meal plans and cancellation terms; online payment; a request form for any hotel not listed | Confirm with the supplier, enter confirmation numbers, attach vouchers, send quotations for requests |
| **Tour Packages** | Enter a **budget per person**, departure city, dates and travellers. Complete packages (flights + hotel + visa + local tours, plus insurance where the visa requires it) are listed **from Economy to Premium**, within the budget, with a day-by-day programme. Pay online, then upload the visa documents for each traveller | Every paid order is **confirmed manually**: book the flights and hotel, arrange the tours, process the visa files, record the PNR and hotel confirmation, attach e-tickets and vouchers, set the status to Confirmed. Destinations, local tours, seasons and the service charge are edited under **Package setup** |
| **Visa Services** | Detailed document checklist for every visa, application form, document upload, payment, status and correspondence | Visa files: status changes, messages, attach the issued visa |
| **Travel Insurance** | Instant premiums, traveller details, payment, policy certificate | Enter the policy number, attach the certificate, edit plans |
| **Travel Requirements** | Link to the official IATA Travel Centre (Timatic) | — |
| **My Bookings** | All flights, hotels, tour packages and policies in one place | Dashboard, payment verification (bank transfers), pricing, users, integrations, backups |

A payment **never** means a confirmed package or an issued visa. The customer is told this on every screen; your team confirms each order.

---

## B. Try it on your own computer (10 minutes)

1. Install **Node.js 22 LTS** from <https://nodejs.org> (Windows or Mac installer, accept the defaults).
2. Unzip `Travel-Pass-App.zip`. You get a folder called `travel-pass`.
3. Open a terminal in that folder:
   - **Windows:** open the folder, click the address bar, type `cmd` and press Enter.
   - **Mac:** right-click the folder › *New Terminal at Folder*.
4. Create the settings file and start the server:
   ```bash
   cp .env.example .env        # on Windows: copy .env.example .env
   npm start
   ```
5. Open <http://localhost:3000> in your browser.
6. Sign in with **admin@travelpass.local / ChangeMe123!** (from `.env`). The **Admin** link appears in the menu.

To stop the server, press `Ctrl + C` in the terminal. Your data is kept in the `data/` folder.

Run the automatic checks at any time with `npm test`.

---

## C. First settings (before showing it to anyone)

1. **Change the administrator password:** `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` (before the first start), or Account › Change Password.
2. **Company details for the footer** in `.env`: `COMPANY_NAME`, `COMPANY_ADDRESS`, `OFFICE_HOURS`, `LICENCE_INFO` (your DTS licence number and IATA code exactly as on the certificates), `SUPPORT_PHONE`, `SUPPORT_WHATSAPP`, `SUPPORT_EMAIL`. Restart after editing `.env`.
3. **Prices.** Every sample price in the system is a placeholder. Replace them all:
   - Admin › **Visa services**: fees, processing times and document lists.
   - Admin › **Insurance plans**: premiums and benefits from your insurer.
   - Admin › **Package setup**: local tour and transfer prices, seasons, minimum and maximum nights, days needed before departure, the package service charge.
   - Admin › **Pricing**: markup on flights and hotels (percentage and/or fixed).
4. **Privacy Policy:** complete `app/privacy.html` with your company details and have it reviewed.

---

## D. Connect your real suppliers (Admin › Integrations, no programming)

| What | Where to get it | Then |
|---|---|---|
| **Flights: Travelport** | Your Travelport agreement (through Travel Solutions Pakistan). Ask for **JSON API** or **Universal API** credentials, PCC and target branch | Enter them under Integrations › Travelport, press *Test connection*, tick Travelport and untick Demo under Flight content sources |
| **Flights: Duffel** (optional extra airlines, e.g. NDC) | duffel.com account | Enter the access token, tick Duffel |
| **Hotels: Hotelbeds** | developer.hotelbeds.com | Enter API key and secret, tick Hotelbeds, untick Demo; set EUR/USD rates under Exchange rates |
| **Card payments** | **Stripe** is built in (for businesses registered in a country Stripe supports). A Pakistani bank or payment-service gateway can be added as one more file in `server/providers/payments/` | Enter the keys; **Bank transfer** (with staff verification) works from day one |
| **Email / SMS / WhatsApp** | Your email provider (SMTP) and SMS/WhatsApp provider | Enter them so customers receive notifications |

Tour Packages use whichever flight and hotel sources are switched on, with your markups, so they become live automatically once Travelport and Hotelbeds are connected.

**Never paste passwords or API keys into emails or chats.** Enter them only in Admin › Integrations on your own server.

---

## E. Put the website online

Full instructions with every command: **DEPLOY.md**. In short:

1. **Domain:** buy one (e.g. `mytravelpass.pk` from PKNIC or `mytravelpass.com` from any registrar) and create a sub-domain such as `app.mytravelpass.pk`.
2. **Server:** a cloud server (DigitalOcean, Hetzner, AWS Lightsail, Azure, Google Cloud) with Ubuntu 24.04, 2 GB RAM, about USD 10–15 a month. A computer in your office also works (DEPLOY.md, Option B).
3. Point the domain to the server's IP address (an `A` record at your domain registrar).
4. On the server: install Docker, upload this folder, create `.env` (set `APP_URL=https://app.mytravelpass.pk`), run `docker compose up -d`, and install **Caddy** for the free HTTPS certificate (three lines, in DEPLOY.md).
5. Open your address in a browser and sign in as admin.
6. **Back up the `data/` folder every day** (Admin › System has a backup download; DEPLOY.md shows an automatic nightly backup).

---

## F. Publish the iPhone and Android apps

Full instructions: **README.md › section 5**. In short:

1. Set your live address in `app/js/config.js` (`API_BASE`) and your app id in `capacitor.config.json` (e.g. `pk.mytravelpass.app`).
2. On a Mac with Xcode and Android Studio: `npm run mobile:setup`, then `npm run ios` and `npm run android`.
3. Test first with **TestFlight** (Apple) and **Internal testing** (Google Play), then submit for review.
4. Store requirements already built in: account deletion, privacy policy page, the non-affiliation notice (the app states that it is a private travel agency and not a government website).

---

## G. Going-live checklist

- [ ] Administrator password changed; staff accounts created (Admin › Users › role *staff*).
- [ ] Company details and licence information set in `.env`.
- [ ] All placeholder prices replaced (visa fees, insurance premiums, tour and transfer prices).
- [ ] Travelport connected and tested; **Demo flights switched off**.
- [ ] Hotelbeds connected, or Demo hotels switched off and only Hotel Reservation Requests used.
- [ ] **Test payments (`mock`) removed** from the payment methods; real gateway and/or bank transfer details entered.
- [ ] HTTPS working on your domain; daily backups running.
- [ ] Privacy Policy completed and reviewed.
- [ ] One real end-to-end test of each service with a small amount, then refunded.

---

## H. Daily work for your staff

1. **Admin › Dashboard** shows what needs attention: payments to verify, flights to ticket, hotels and tour packages to confirm, open visa files.
2. **Payments:** approve bank transfers after checking your bank statement.
3. **Flights:** issue the ticket; the customer sees the ticket number in My Bookings.
4. **Hotels:** confirm with the supplier or the hotel; enter the confirmation number; attach the voucher.
5. **Tour packages:** for each paid order, book the flights (enter the PNR), the hotel (enter the confirmation), arrange the tours, process each traveller's visa file (Admin › Visa files, linked from the order), attach e-tickets and vouchers, then set the status to **Confirmed** with a short message. The customer is notified at each step.
6. **Visa files:** check documents, request missing ones through the correspondence, update the status, attach the issued visa.

---

## I. Your website on GitHub (mytravelpasss.com)

- **Every change pushed to the `main` branch publishes automatically.** GitHub runs the automatic checks, builds the website and publishes it to **mytravelpasss.com** within about two minutes (Actions tab shows progress). If a check fails, nothing is published and the previous version stays live.
- **What GitHub can host:** GitHub Pages serves files only; it cannot run the server, database or payments. The website on mytravelpasss.com therefore runs in **demonstration mode**: every screen works, with sample fares and hotels and test payments, and the banner states that no reservations are made.
- **To take real bookings,** host the same repository with its server: in **Render** (render.com) choose *New › Blueprint* and select this repository; `render.yaml` sets everything up (Starter plan plus a 1 GB disk for the database). It also redeploys automatically on every change. Then point the domain to it: either `app.mytravelpasss.com` for the booking site alongside, or the main domain once you remove the `CNAME` file and the GitHub Pages workflow.
- **Company details** shown in the footer of the GitHub website are in `demo/site.json`; on the real server they come from the environment settings (`render.yaml` or `.env`).
- The repository is **public**, so anyone can read the code. It contains no passwords or keys (those are entered in Admin › Integrations on the server). GitHub Pages from a private repository needs a paid GitHub plan.

| Command | What it does |
|---|---|
| `npm start` | runs the real website with its server on your computer |
| `npm test` | automatic checks |
| `npm run site` | builds the GitHub website into `dist-site/` |
| `npm run demo` | builds the demonstration (with the admin login shown) into `dist-demo/` |

---

## J. Where everything is

```
travel-pass/
├── START-HERE.md          this guide
├── README.md              technical overview, integrations, mobile app build
├── DEPLOY.md              putting the server online (cloud or office)
├── .env.example           all settings (copy to .env)
├── server/                the server: API, database, suppliers, admin
│   ├── routes/            flights · hotels · packages · visa · insurance · payments · admin
│   ├── lib/planner-core.js     Tour Packages: package building (Economy → Premium)
│   ├── lib/tour-catalogue.js   Tour Packages: starting destinations and local tours
│   ├── lib/visa-catalogue.js   starting visa services and document checklists
│   └── providers/         Travelport, Duffel, Hotelbeds, payment gateways, demo suppliers
├── app/                   the website and app screens (HTML, CSS, JavaScript)
├── demo/                  the in-browser stand-in server used by the GitHub website (demonstration mode)
├── scripts/build-demo.js  builds the GitHub website (npm run site)
├── .github/workflows/     automatic checks and publishing to GitHub Pages
├── render.yaml            one-click hosting of the real website with its server on Render
├── tests/                 automatic checks (npm test)
├── Dockerfile, docker-compose.yml   for hosting
└── data/                  created on first start: database and uploaded documents (back this up)
```

#!/usr/bin/env node
'use strict';
// Builds the demonstration website: the real app (app/) with an in-browser stand-in for the server and sample data.
// It needs no server, so it can be published on GitHub Pages or any static host.
//   node scripts/build-demo.js [output folder]            demonstration with the admin login shown (default: dist-demo)
//   node scripts/build-demo.js --public [output folder]   public website: your company details (demo/site.json), domain (CNAME)
//   node scripts/build-demo.js --refresh-data             only refresh demo/demo-data.js from the server code
const fs = require('fs');
const path = require('path');
const { servicesSource, refreshData, ROOT } = require('./demo-gen');

const DEMO = path.join(ROOT, 'demo');
const dataFile = path.join(DEMO, 'demo-data.js');
fs.writeFileSync(dataFile, refreshData(fs.readFileSync(dataFile, 'utf8')));
if (process.argv.includes('--refresh-data')) { console.log('demo/demo-data.js refreshed'); process.exit(0); }

const PUBLIC = process.argv.includes('--public');
// The legal pages are written once, in app/js/views/legal.js; the public build reads their titles and summaries from there for each page's own title and description.
function legalPages() {
  const src = fs.readFileSync(path.join(ROOT, 'app/js/views/legal.js'), 'utf8');
  const out = [];
  for (const m of src.matchAll(/\{ slug: '([a-z-]+)', title: '([^']+)', summary: ([`'])([^\n]*?)\3, sections/g)) out.push({ slug: m[1], title: m[2], summary: m[4].replace(/\$\{CO\}/g, 'My Travel Pass (SMC-Private) Limited') });
  if (out.length !== 14) throw new Error(`legal pages: expected 14 in app/js/views/legal.js, found ${out.length}`);
  return out;
}
// Screens shown on the public website (everything else in app/js/app.js must be in the removed list in enquiryMode)
const PUBLIC_ROUTES = ['/', '/flights', '/flight/:id', '/hotels', '/hotels/results', '/hotel/:id', '/hotel-rate/:id',
  '/packages', '/packages/build', '/package/:id', '/insurance', '/insurance/buy', '/requirements', '/help', '/legal', '/legal/:slug', '/visa', '/visa/:id', '/visa/:id/university/:u', '/visa/:id/apply',
  '/things-to-do', '/getting-around', '/transport', '/tickets', '/tickets/book', '/excursions', '/attractions', '/cruises', '/events', '/car-rental', '/airport-transfers', '/bus', '/international-bus', '/rail', '/ferry', '/esim',
  '/news', '/careers', '/careers/:id', '/partners', '/partners/:id', '/api-partners'];
const OUT = path.resolve(ROOT, process.argv.slice(2).find((a) => !a.startsWith('--')) || (PUBLIC ? 'dist-site' : 'dist-demo'));
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'app'), OUT, { recursive: true });
fs.copyFileSync(path.join(DEMO, 'api.js'), path.join(OUT, 'js/api.js'));
let server = fs.readFileSync(path.join(DEMO, 'demo-server.js'), 'utf8');
if (PUBLIC) {
  const site = JSON.parse(fs.readFileSync(path.join(DEMO, 'site.json'), 'utf8'));
  const line = server.split('\n').find((l) => l.startsWith('const SITE = '));
  if (!line) throw new Error('demo-server.js: SITE line not found');
  server = server.replace(line, `const SITE = ${JSON.stringify(site)};`);
}
fs.writeFileSync(path.join(OUT, 'js/demo-server.js'), server);
fs.copyFileSync(dataFile, path.join(OUT, 'js/demo-data.js'));
fs.writeFileSync(path.join(OUT, 'js/demo-services.js'), servicesSource());

let html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
if (!PUBLIC) {
const swap = (a, b) => { if (!html.includes(a)) throw new Error(`index.html: cannot find ${a.slice(0, 60)}`); html = html.replace(a, b); };
swap('<title>My Travel Pass</title>', '<title>My Travel Pass demo</title>\n  <meta name="claude:search" content="A working demo of the My Travel Pass travel agency app. Search and book sample flights and hotels, plan tour packages within a budget, request hotel quotations, buy travel insurance, apply for visas with document upload, check official travel requirements, pay with a test payment, and manage everything in the staff admin panel.">');
swap('<div id="demo-banner" class="demo-banner" hidden>Demonstration mode: sample data only. No reservations are made.</div>',
  '<div id="demo-banner" class="demo-banner" hidden>Demonstration mode: sample data only. Administrator login: admin@travelpass.local / ChangeMe123! · <button id="reset-demo" class="link" style="font-size:14.5px;padding:0">Reset Demonstration</button></div>');
swap('<script type="module" src="js/app.js"></script>',
  '<script type="module" src="js/app.js"></script>\n  <script type="module">import { resetDemo } from \'./js/demo-server.js\'; document.getElementById(\'reset-demo\').onclick = () => { resetDemo(); try { localStorage.removeItem(\'tp_token\'); } catch {} location.hash = \'/\'; location.reload(); };</script>');
}
if (PUBLIC && fs.existsSync(path.join(ROOT, 'CNAME'))) fs.copyFileSync(path.join(ROOT, 'CNAME'), path.join(OUT, 'CNAME'));
if (PUBLIC) html = enquiryMode(html);
fs.writeFileSync(path.join(OUT, 'index.html'), html);

// ---------------- Public website: preview mode (function name kept: enquiryMode) ----------------
// Until live booking and payment run on a server, the public website shows the app exactly as it is,
// with sample data, and only the final booking/payment step is held until live booking opens. No WhatsApp on the website.
// Login, My Bookings, Admin, test payments and sample bookings are removed. This runs on every build,
// so each app update reaches the website with enquiry mode still applied.
function enquiryMode(page) {
  const js = (f) => path.join(OUT, 'js', f);
  const patch = (file, from, to, required = true) => {
    const t = fs.readFileSync(file, 'utf8');
    const hit = typeof from === 'string' ? t.includes(from) : from.test(t);
    if (!hit) { if (required) throw new Error(`enquiry mode: cannot find ${String(from).slice(0, 70)} in ${path.relative(OUT, file)}`); return; }
    fs.writeFileSync(file, t.replace(from, to));
  };
  for (const f of ['admin.js', 'pay.js', 'vendor.js', 'alerts.js']) fs.rmSync(js(`views/${f}`), { force: true });
  fs.rmSync(js('accounts-calc.js'), { force: true }); // administrators-only calculations; the page that uses them is removed above
  // The privacy policy is published once its template blanks are filled in (see START-HERE.md); while any
  // remain, the page is removed and its footer link hidden below, rather than shipping a page with blanks.
  const privacyIsPlaceholder = fs.readFileSync(path.join(OUT, 'privacy.html'), 'utf8').includes('[Company legal name]');
  if (privacyIsPlaceholder) fs.rmSync(path.join(OUT, 'privacy.html'));
  // Routes: booking steps become quotation requests; account, bookings, payments and admin are removed
  // Every screen in the app must be either kept on the public website (list below) or deliberately removed.
  // A new screen left off both lists would silently show the Flights page there, so the build stops instead.
  {
    const src = fs.readFileSync(js('app.js'), 'utf8');
    const block = src.slice(src.indexOf('const routes = ['), src.indexOf('];', src.indexOf('const routes = [')));
    const all = [...block.matchAll(/'(\/[^']*)'/g)].map((m) => m[1]);
    const keep = new Set(PUBLIC_ROUTES);
    const removed = new Set(['/booking/:ref', '/hotel-booking/:ref', '/package-booking/:ref', '/policy/:ref', '/ticket-booking/:ref', '/visa-app/:ref', '/trips', '/account', '/login']);
    const unknown = all.filter((p) => !keep.has(p) && !removed.has(p) && !p.startsWith('/pay/') && !p.startsWith('/admin') && !p.startsWith('/vendor'));
    if (unknown.length) throw new Error('Public website: add these screens to PUBLIC_ROUTES or the removed list in scripts/build-demo.js: ' + unknown.join(', '));
  }
  patch(js('app.js'), /^import \* as admin from '\.\/views\/admin\.js';\n/m, '');
  patch(js('app.js'), /^import \* as vendor from '\.\/views\/vendor\.js';\n/m, '');
  patch(js('app.js'), /^import \* as alerts from '\.\/views\/alerts\.js';\n/m, '');
  patch(js('app.js'), /\n\s*alerts\.sync\(state\.user\);/, '');
  patch(js('app.js'), /^import \* as pay from '\.\/views\/pay\.js';\n/m, '');
  patch(js('app.js'), 'function match(path) {', `// Public website: every search, result and booking page works as it will with live supplier APIs
// (sample data). Only the final step (creating a booking or paying) is held until online booking opens.
{
  const keep = new Set(${JSON.stringify(PUBLIC_ROUTES)});
  for (let i = routes.length - 1; i >= 0; i--) if (!keep.has(routes[i][0])) routes.splice(i, 1);
}

function match(path) {`);
  // A guest preview visitor (no login on the public website), and the final booking or payment step is held
  patch(js('api.js'), "export async function api(path, { method = 'GET', body } = {}) {", `const HELD = /^\\/api\\/(bookings|payments|visa\\/applications|hotels\\/bookings|hotels\\/requests|insurance\\/policies|packages\\/bookings|transport\\/bookings|careers\\/applications|partners\\/applications)(\\/|$)/;
export async function api(path, { method = 'GET', body } = {}) {
  if (method === 'POST' && HELD.test(path)) {
    await new Promise((r) => setTimeout(r, 400));
    const e = new Error(path.startsWith('/api/careers/') ? 'Online job applications are opening soon. Your application has not been sent yet; please check back shortly.' : path.startsWith('/api/partners/') ? 'Online partner applications are opening soon. Your application has not been sent yet; please check back shortly.' : path.startsWith('/api/visa/') ? 'Online visa applications are opening soon. This is a preview of how applying works: nothing has been submitted and no payment has been taken.' : 'Online booking is opening soon. This is a preview of how booking works: nothing has been booked and no payment has been taken.'); e.status = 503; throw e;
  }`);
  patch(js('api.js'), '  state.user = me.user;\n', "  state.user = me.user || { id: 0, name: '', email: '', phone: '', role: 'customer', guest: true };\n");
  patch(js('app.js'), /\n\s*\['\/pay\/:type\/:ref', pay\.checkout[^\n]*/, '', false);
  patch(js('app.js'), /\n\s*\['\/(admin|vendor)[^\n]*/g, '', false);
  // The app reads enquiryMode from the configuration (e.g. Tour Packages shows "Request This Package")
  patch(js('demo-server.js'), "demoMode: true,", 'demoMode: true, enquiryMode: true,');
  // No logins on the public website
  patch(js('demo-server.js'), /^ {2}users: \[.*\],$/m, '  users: [],');
  // Wording on home pages that promises online payment or My Bookings
  const words = [
    ['views/hotels.js', /<h4>Secure Payment Processing<\/h4><p>[^<]*<\/p>/, '<h4>Clear Room Rates</h4><p>See room types, meal plans and cancellation terms with the full price before you choose.</p>'],
    ['views/hotels.js', /<p>Reservations are confirmed with the hotel upon receipt of payment\.[^<]*<\/p>/, '<p>Once you book, the reservation is confirmed with the hotel and the voucher is sent to you.</p>'],
    ['views/insurance.js', /is issued after payment and is available under My Bookings/, 'is issued once the policy is confirmed'],
    ['views/visa.js', /<a class="\$\{tab === 'mine' \? 'on' : ''\}" href="#\/visa\?tab=mine">Application Status<\/a>/, ''],
    // the payment step is shown but held until online booking opens
    ['ui.js', /'Payment'(?=[,\]])/g, "'Payment (Soon)'"],
  ];
  for (const [f, a, b] of words) patch(js(f), a, b, false);

  const logoHost = (() => { try { const u = JSON.parse(fs.readFileSync(path.join(DEMO, 'site.json'), 'utf8')).airlineLogoUrl; return u ? new URL(u.replace('{code}', 'EK')).origin : ''; } catch { return ''; } })();
  const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://images.unsplash.com https://tile.openstreetmap.org https://assets.science.nasa.gov" + (logoHost ? ` ${logoHost}` : '') + "; connect-src 'self' https://get.geojs.io https://api.worldbank.org https://earthquake.usgs.gov https://science.nasa.gov https://date.nager.at https://en.wikipedia.org; object-src 'none'; base-uri 'self'; form-action 'none'; upgrade-insecure-requests";
  const hide = 'a[href^="#/trips"],a[href^="#/account"],a[href^="#/login"],a[href^="#/admin"],a[href^="#/vendor"],a[href*="tab=mine"],#demo-banner .link{display:none!important}' +
    (privacyIsPlaceholder ? 'a[href$="privacy.html"]{display:none!important}' : '') +
    '.topbar .req-btn{margin-left:auto}';
  page = page.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${csp}">\n  <meta name="referrer" content="strict-origin-when-cross-origin">`);
  page = page.replace('</head>', `  <style>${hide}</style>\n</head>`);
  // Links to pages the public website does not have are taken out of the page itself, not only hidden: search engines and AI assistants read the HTML, not the styles.
  page = page.replace(/\n[ \t]*<a href="#\/(?:trips|admin|visa\?tab=mine)"[^>]*>[\s\S]*?<\/a>/g, '');
  if (/href="#\/(?:trips|admin)"/.test(page)) throw new Error('enquiry mode: a link to My Bookings or Admin is still in the public page');
  page = page.replace(/(<div id="demo-banner"[^>]*?) hidden>/, '$1>'); // shown from the first paint, so nothing moves when the app starts
  // The preview notice sits above the footer on every page, not across the top: it is always there, but it is not the first line a visitor reads.
  { const m = page.match(/\n[ \t]*<div id="demo-banner"[\s\S]*?<\/div>/); if (!m || !page.includes('<footer class="site-footer">')) throw new Error('enquiry mode: preview notice or footer not found');
    page = page.replace(m[0], '').replace('<footer class="site-footer">', `${m[0].trim().replace('class="demo-banner"', 'class="demo-banner demo-banner-foot"')}\n  <footer class="site-footer">`); }
  page = page.replace(/(<div id="demo-banner"[^>]*>)[\s\S]*?(<\/div>)/, '$1Preview: this website shows sample fares and rates. Online booking is opening soon; nothing is booked or charged yet.$2');
  page = page.replace(/All payments are processed through secure channels;[^<]*/, 'Card payments open with online booking. Card details are never stored on our systems.');
  page = page.replace(/<title>[^<]*<\/title>/, '<title>My Travel Pass | Flights, Hotels, Make Your Tour, Visa &amp; Insurance</title>');
  // admin.js and pay.js are deleted above; drop their modulepreload tags too, or every visitor's browser
  // requests two files that no longer exist and logs a 404 on first load.
  for (const f of ['admin.js', 'pay.js', 'vendor.js', 'alerts.js']) {
    const tag = `  <link rel="modulepreload" href="js/views/${f}">\n`;
    if (!page.includes(tag)) throw new Error(`enquiry mode: cannot find modulepreload tag for ${f} in index.html`);
    page = page.replace(tag, '');
  }
  if (/<script(?![^>]*\bsrc=)[^>]*>/.test(page)) throw new Error('enquiry mode: inline <script> in index.html is blocked by the security policy; move it into a .js file');
  return page;
}
// Version every file reference so browsers fetch the new files after each update (no stale styles or scripts)
{
  const v = Date.now().toString(36);
  const stamp = (t) => t.replace(/((?:from|import)\s*\(?\s*['"]\.{1,2}\/[^'"?]+\.js)(['"])/g, `$1?v=${v}$2`);
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) fs.writeFileSync(p, stamp(fs.readFileSync(p, 'utf8')));
  });
  walk(path.join(OUT, 'js'));
  const index = path.join(OUT, 'index.html');
  let page = fs.readFileSync(index, 'utf8');
  // The sample-data modules are the largest files and were only discovered after api.js had been read: fetch them at once with the rest.
  const data = ['js/demo-server.js', 'js/demo-data.js', 'js/demo-services.js'].filter((f) => fs.existsSync(path.join(OUT, f)) && !page.includes(`href="${f}"`));
  page = page.replace(/(\n[ \t]*<link rel="modulepreload" href="js\/app\.js">)/, (m) => m + data.map((f) => `\n  <link rel="modulepreload" href="${f}" fetchpriority="low">`).join(''));
  // Preloads must carry the same version as the imports, otherwise the browser downloads every module twice.
  page = page.replace(/(href="css\/styles\.css|src="js\/app\.js|src="js\/boot\.js|href="img\/[^"?]+|<link rel="modulepreload" href="js\/[^"?]+\.js)"/g, `$1?v=${v}"`);
  if (!/src="js\/boot\.js\?v=/.test(page)) throw new Error('build: js/boot.js has no version; a returning visitor would run the old copy against the new page');
  if (/rel="modulepreload" href="[^"?]+"/.test(page)) throw new Error('build: a modulepreload link has no version and would be downloaded twice');
  fs.writeFileSync(index, page);
}
// Smaller files for visitors: strip comments and spare spaces from the published scripts and styles (the source stays readable).
// Uses esbuild when it is installed (the publishing workflow installs it); without it the site is built unminified and still works.
{
  let esbuild = null;
  try { esbuild = require('esbuild'); } catch { /* not installed: skip */ }
  if (esbuild) {
    let before = 0, after = 0;
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
      const p = path.join(d, e.name);
      if (e.isDirectory()) return walk(p);
      const css = p.endsWith('.css'); if (!css && !p.endsWith('.js')) return;
      const src = fs.readFileSync(p, 'utf8');
      const classic = !css && !/^\s*(import|export)\b/m.test(src); // boot.js and the service worker are plain scripts: keep their top-level names
      const out = esbuild.transformSync(src, css ? { loader: 'css', minify: true, legalComments: 'none' }
        : { loader: 'js', format: classic ? undefined : 'esm', minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: !classic, legalComments: 'none', target: 'es2020' }).code;
      before += src.length; after += out.length; fs.writeFileSync(p, out);
    });
    walk(path.join(OUT, 'js')); walk(path.join(OUT, 'css'));
    if (fs.existsSync(path.join(OUT, 'sw.js'))) { const p = path.join(OUT, 'sw.js'); fs.writeFileSync(p, esbuild.transformSync(fs.readFileSync(p, 'utf8'), { loader: 'js', minifyWhitespace: true, legalComments: 'none' }).code); }
    console.log(`Minified scripts and styles: ${Math.round(before / 1024)} KB to ${Math.round(after / 1024)} KB`);
  } else console.log('esbuild is not installed: scripts and styles are published unminified');
}
// ---------------- Public website: a page per section for search engines, link previews and AI assistants ----------------
if (PUBLIC) {
  const domain = fs.existsSync(path.join(ROOT, 'CNAME')) ? 'https://' + fs.readFileSync(path.join(ROOT, 'CNAME'), 'utf8').trim() : '';
  const { VISA_CATALOGUE } = require(path.join(ROOT, 'server/lib/visa-catalogue.js'));
  const escA = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const slug = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const NAME = 'My Travel Pass';
  const pages = [
    ['', '/', `${NAME} | Flights, Hotels, Make Your Tour, Visa and Insurance`, 'Bring your passport; the rest is ours. Book flights and hotels, make your own tour, apply for visas and buy travel insurance, with the full price shown before you book.'],
    ['flights/', '/flights', `Flights | ${NAME}`, 'Compare fares on all major airlines, with timings, stops, baggage and fare rules shown before you book.'],
    ['hotels/', '/hotels', `Hotels | ${NAME}`, 'Hotels worldwide with room types, cancellation terms and the full price for your stay shown up front.'],
    ['make-your-tour/', '/packages', `Make Your Tour | ${NAME}`, 'Build your own tour step by step: flights, hotels, excursions, a private guide and transport, with a day-by-day itinerary and one full price.'],
    ['visa/', '/visa', `Visa Applications | ${NAME}`, 'Visa applications with a clear document checklist, processing times and fees for each country.'],
    ['student-visas/', '/visa?tab=student', `Student Visas | ${NAME}`, 'Student visas for the United Kingdom, United States, Canada, Australia and Germany: what each country asks for, the funds to show and the documents your file needs.'],
    ['immigration/', '/visa?tab=immigration', `Immigration | ${NAME}`, 'Immigration programmes country by country: skilled and points-based migration, investment, business, family and work-permit routes, with the requirements for each.'],
    ['travel-insurance/', '/insurance', `Travel Insurance | ${NAME}`, 'Travel insurance plans with emergency medical cover, repatriation and travel disruption, including cover for Schengen visas.'],
    ['travel-requirements/', '/requirements', `Travel Requirements | ${NAME}`, 'Check passport, visa and health requirements for your journey with the official IATA Travel Centre.'],
    ...legalPages().map((p) => [`legal/${p.slug}/`, `/legal/${p.slug}`, `${p.title} | ${NAME}`, p.summary]),
    ['legal/', '/legal', `Legal and Policies | ${NAME}`, 'Terms, privacy, refunds, cancellations and the other policies that apply to bookings, visas and payments.'],
    ['help/', '/help', `Help Centre | ${NAME}`, 'Answers about booking, payment, price holds, visas, tours, cancellations and safety.'],
    ['travel-news/', '/news', `Travel News and Safe Travel Guide | ${NAME}`, 'The latest travel advisories, airline and visa news, and a guide to travelling abroad safely and respectfully.'],
    ['careers/', '/careers', `Careers | ${NAME}`, 'Open roles at My Travel Pass in customer support, visa processing, reservations, marketing and engineering.'],
    ['partners/', '/partners', `Partner With Us | ${NAME}`, 'Partner with My Travel Pass: individual travel agents, visa and immigration consultants, drivers and transport operators, tour guides, hotels and affiliates worldwide.'],
    ['api-partners/', '/api-partners', `API Partners | ${NAME}`, 'The free, open third-party data APIs this site uses - OpenStreetMap, World Bank Open Data, USGS, NASA and DB-IP - and the credit each one\u2019s licence asks for.'],
  ];
  { const tc = require(path.join(ROOT, 'server/lib/transport-catalogue.js'));
    const seen = new Set(); // a section and its only category can share one address (eSIM)
    for (const c of [...tc.TICKET_GROUPS, ...tc.TRANSPORT_CATEGORIES]) { if (seen.has(c.path)) continue; seen.add(c.path); pages.push([`${c.path.slice(1)}/`, c.path, `${c.title} | ${NAME}`, c.note]); } }
  const PHOTOS = Object.fromEntries([...fs.readFileSync(path.join(ROOT, 'app/js/landmarks.js'), 'utf8').matchAll(/\b([A-Z]{2}): '([0-9a-f-]+)'/g)].map((m) => [m[1], `https://images.unsplash.com/photo-${m[2]}?w=1200&h=630&q=75&fit=crop&auto=format`]));
  const shareImage = {};
  const seenCountry = new Set();
  const visaByDir = {};
  VISA_CATALOGUE.forEach((v, i) => {
    if (seenCountry.has(v.country)) return; seenCountry.add(v.country);
    if (PHOTOS[v.code]) shareImage[`visa/${slug(v.country)}/`] = PHOTOS[v.code];
    visaByDir[`visa/${slug(v.country)}/`] = v;
    pages.push([`visa/${slug(v.country)}/`, `/visa/${i + 1}`, `${v.country} Visa: Documents, Fees and Processing | ${NAME}`,
      `${v.country} ${v.type}: document checklist, processing time (${v.processing}) and fee. Apply online with ${NAME}.`]);
  });
  const base = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
  const org = { '@context': 'https://schema.org', '@type': 'TravelAgency', name: NAME, legalName: 'My Travel Pass (SMC-Private) Limited', url: domain + '/', logo: domain + '/img/icon-512.png',
    description: pages[0][3], makesOffer: ['Flights', 'Hotels', 'Make Your Tour', 'Visa applications', 'Travel insurance', 'Excursions', 'Attraction and event tickets', 'Car rental', 'Airport transfers', 'Bus tickets', 'Rail tickets', 'Ferry tickets', 'Travel eSIM'].map((n) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: n } })) };
  const head = (dir, route, title, desc) => {
    const url = domain + '/' + dir;
    return `<base href="/">\n  <link rel="canonical" href="${url}">\n  <meta property="og:type" content="website">\n  <meta property="og:site_name" content="${NAME}">\n  <meta property="og:title" content="${escA(title)}">\n  <meta property="og:description" content="${escA(desc)}">\n  <meta property="og:url" content="${url}">\n  <meta property="og:image" content="${shareImage[dir] || domain + '/img/share.png'}">\n  <meta property="og:image:width" content="1200">\n  <meta property="og:image:height" content="630">\n  <meta name="twitter:card" content="summary_large_image">\n  <script type="application/ld+json">${JSON.stringify(dir ? { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description: desc, url, isPartOf: { '@type': 'WebSite', name: NAME, url: domain + '/' } } : org).replace(/</g, '\\u003c')}</script>`;
  };
  // What a crawler that does not run scripts sees: a real heading, the page's own text and plain links to the main pages.
  // The app replaces all of it as soon as it starts, so visitors only ever see the finished screen.
  const MAIN_LINKS = ['flights/', 'hotels/', 'make-your-tour/', 'visa/', 'student-visas/', 'immigration/', 'travel-insurance/', 'travel-requirements/', 'help/', 'partners/'];
  const staticMain = (dir, title, desc) => {
    const label = (d) => pages.find((q) => q[0] === d)[2].split(' | ')[0];
    const v = visaByDir[dir];
    const facts = v ? `<h2>${escA(v.country)} visa at a glance</h2><ul><li>Visa type: ${escA(v.type)}</li><li>Processing time: ${escA(v.processing)}</li><li>Validity: ${escA(v.validity)}</li><li>Length of stay: ${escA(v.stay)}</li></ul>
      <p>${escA(v.description)}</p>
      <h2>Documents you will need</h2>${(v.requirements || []).map((r) => `<h3>${escA(r.label)}${r.required ? '' : ' (if it applies to you)'}</h3><ul>${(r.details || []).map((d) => `<li>${escA(d)}</li>`).join('')}</ul>`).join('')}
      ${(v.notes || []).length ? `<h2>Good to know</h2><ul>${v.notes.map((n) => `<li>${escA(n)}</li>`).join('')}</ul>` : ''}` : '';
    // The visa index lists every country page, so crawlers can reach all of them from one place.
    const countries = dir === 'visa/' ? `<h2>Visas by country</h2><ul>${Object.entries(visaByDir).map(([d, x]) => `<li><a href="/${d}">${escA(x.country)}: ${escA(x.type)}</a></li>`).join('')}</ul>` : '';
    return `<main id="view" tabindex="-1"><div class="page seo-static"><h1 class="page-title">${escA(dir ? title.split(' | ')[0] : 'Bring your passport.')}</h1><p>${escA(desc)}</p>${facts}${countries}
      <nav aria-label="Explore ${NAME}"><h2>Explore ${NAME}</h2><ul>${MAIN_LINKS.filter((d) => d !== dir).map((d) => `<li><a href="/${d}">${escA(label(d))}</a></li>`).join('')}</ul></nav></div></main>`;
  };
  const visaService = (dir) => visaByDir[dir] ? `\n  <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Service', name: `${visaByDir[dir].country} ${visaByDir[dir].type}`, serviceType: 'Visa application assistance', description: visaByDir[dir].description, provider: { '@type': 'TravelAgency', name: NAME, url: domain + '/' }, url: domain + '/' + dir }).replace(/</g, '\\u003c')}</script>` : '';
  const crumbs = (dir, title) => dir ? `\n  <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: NAME, item: domain + '/' }, { '@type': 'ListItem', position: 2, name: title.split(' | ')[0], item: domain + '/' + dir }] }).replace(/</g, '\\u003c')}</script>` : '';
  for (const [dir, route, title, desc] of pages) {
    let t = base.replace(/<title>[^<]*<\/title>/, `<title>${escA(title)}</title>`).replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${escA(desc)}">`)
      .replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  ${head(dir, route, title, desc)}${crumbs(dir, title)}${visaService(dir)}`)
      .replace(/<main id="view"[^>]*>[\s\S]*?<\/main>/, () => staticMain(dir, title, desc));
    if (dir) t = t.replace('<html lang="en">', `<html lang="en" data-route="${escA(route)}">`);
    fs.mkdirSync(path.join(OUT, dir), { recursive: true });
    fs.writeFileSync(path.join(OUT, dir, 'index.html'), t);
  }
  // Short addresses people type or link to: send them to the real page instead of a bare "not found"
  const ALIASES = { insurance: 'travel-insurance', tours: 'make-your-tour', packages: 'make-your-tour', news: 'travel-news', requirements: 'travel-requirements', transfers: 'getting-around', transport: 'getting-around', activities: 'things-to-do', buses: 'bus', ferries: 'ferry', partner: 'partners', 'partner-with-us': 'partners', esims: 'esim' };
  for (const [from, to] of Object.entries(ALIASES)) {
    if (!pages.some(([d]) => d === to + '/')) throw new Error(`alias ${from}: no page ${to}/`);
    fs.mkdirSync(path.join(OUT, from), { recursive: true });
    fs.writeFileSync(path.join(OUT, from, 'index.html'), `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <title>${NAME}</title>\n  <meta name="robots" content="noindex">\n  <link rel="canonical" href="${domain}/${to}/">\n  <meta http-equiv="refresh" content="0; url=/${to}/">\n</head>\n<body><p><a href="/${to}/">Continue to ${NAME}</a></p></body>\n</html>\n`);
  }
  // Any other unknown address: our own page with the way back, instead of the host's plain error page
  { const links = [['/', 'Flights'], ['/visa/', 'Visa'], ['/hotels/', 'Hotels'], ['/immigration/', 'Immigration'], ['/make-your-tour/', 'Tours'], ['/travel-insurance/', 'Insurance'], ['/help/', 'Help Centre']];
    fs.writeFileSync(path.join(OUT, '404.html'), `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <meta name="robots" content="noindex">\n  <title>Page Not Found | ${NAME}</title>\n  <link rel="icon" href="/img/icon-192.png">\n  <link rel="stylesheet" href="/css/styles.css">\n  <style>.nf{max-width:560px;margin:0 auto;padding:56px 24px;text-align:left}.nf img{height:34px;width:auto;margin-bottom:40px}.nf h1{font-size:30px;margin:0 0 10px}.nf p{margin:0 0 24px}.nf nav{display:flex;flex-wrap:wrap;gap:10px}</style>\n</head>\n<body>\n  <main class="nf">\n    <a href="/"><img src="/img/logo.png" alt="${NAME}"></a>\n    <h1>This page could not be found</h1>\n    <p class="muted">The address may be mistyped, or the page may have moved. Choose a section to continue.</p>\n    <nav aria-label="Sections">${links.map(([h, l]) => `<a class="chip" href="${h}">${l}</a>`).join('')}</nav>\n  </main>\n</body>\n</html>\n`);
  }
  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(([d]) => `  <url><loc>${domain}/${d}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${domain}/sitemap.xml\n`);
  fs.writeFileSync(path.join(OUT, 'llms.txt'), `# ${NAME}\n\n> ${pages[0][3]}\n\n${NAME} (My Travel Pass (SMC-Private) Limited) is a private travel company. Every price includes taxes and charges and is paid in full when booked; everything is then booked at the prices shown. A tour abroad is booked once every traveller holds the visa; visas are applied for in the Visa section. Meals are not included in tours. Online booking is opening soon: the website currently shows sample fares and rates.\n\n## Sections\n${pages.map(([d, , t, desc]) => `- [${t.replace(' | ' + NAME, '')}](${domain}/${d}): ${desc}`).join('\n')}\n`);
}
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
const count = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(path.join(d, e.name)) : 1), 0);
console.log(`${PUBLIC ? 'Public website' : 'Demonstration website'} built in ${path.relative(ROOT, OUT) || '.'}/ (${count(OUT)} files)`);

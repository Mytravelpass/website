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
const OUT = path.resolve(ROOT, process.argv.slice(2).find((a) => !a.startsWith('--')) || (PUBLIC ? 'dist-site' : 'dist-demo'));
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'app'), OUT, { recursive: true, filter: (src) => !src.endsWith('manifest.webmanifest') });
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
html = html.split('\n').filter((l) => !l.includes('manifest.webmanifest')).join('\n');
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
  for (const f of ['admin.js', 'pay.js']) fs.rmSync(js(`views/${f}`), { force: true });
  // The privacy policy is still a template with blanks: publish it once completed (see START-HERE.md)
  if (fs.readFileSync(path.join(OUT, 'privacy.html'), 'utf8').includes('[Company legal name]')) fs.rmSync(path.join(OUT, 'privacy.html'));
  // Routes: booking steps become quotation requests; account, bookings, payments and admin are removed
  patch(js('app.js'), /^import \* as admin from '\.\/views\/admin\.js';\n/m, '');
  patch(js('app.js'), /^import \* as pay from '\.\/views\/pay\.js';\n/m, '');
  patch(js('app.js'), 'function match(path) {', `// Public website: every search, result and booking page works as it will with live supplier APIs
// (sample data). Only the final step (creating a booking or paying) is held until online booking opens.
{
  const keep = new Set(['/', '/flights', '/flight/:id', '/hotels', '/hotels/results', '/hotel/:id', '/hotel-rate/:id',
    '/packages', '/packages/build', '/package/:id', '/insurance', '/insurance/buy', '/requirements', '/visa', '/visa/:id', '/visa/:id/apply']);
  for (let i = routes.length - 1; i >= 0; i--) if (!keep.has(routes[i][0])) routes.splice(i, 1);
}

function match(path) {`);
  // A guest preview visitor (no login on the public website), and the final booking or payment step is held
  patch(js('api.js'), "export async function api(path, { method = 'GET', body } = {}) {", `const HELD = /^\\/api\\/(bookings|payments|visa\\/applications|hotels\\/bookings|hotels\\/requests|insurance\\/policies|packages\\/bookings)(\\/|$)/;
export async function api(path, { method = 'GET', body } = {}) {
  if (method === 'POST' && HELD.test(path)) {
    await new Promise((r) => setTimeout(r, 400));
    const e = new Error('Online booking is opening soon. This is a preview of how booking works: nothing has been booked and no payment has been taken.'); e.status = 503; throw e;
  }`);
  patch(js('api.js'), '  state.user = me.user;\n', "  state.user = me.user || { id: 0, name: '', email: '', phone: '', role: 'customer', guest: true };\n");
  patch(js('app.js'), /\n\s*\['\/pay\/:type\/:ref', pay\.checkout[^\n]*/, '', false);
  patch(js('app.js'), /\n\s*\['\/admin[^\n]*/g, '', false);
  // The app reads enquiryMode from the configuration (e.g. Tour Packages shows "Request This Package")
  patch(js('demo-server.js'), "demoMode: true,", 'demoMode: true, enquiryMode: true,');
  // No logins on the public website
  patch(js('demo-server.js'), /^ {2}users: \[.*\],$/m, '  users: [],');
  // Wording on home pages that promises online payment or My Bookings
  const words = [
    ['views/flights.js', /<h4>Secure Payment Processing<\/h4><p>[^<]*<\/p>/, '<h4>Fares Side by Side</h4><p>Compare fares, timings, stops and baggage across airlines and choose the option that suits you.</p>'],
    ['views/flights.js', /<h4>Immediate Reservation<\/h4><p>[^<]*<\/p>/, '<h4>All Major Airlines</h4><p>Domestic and international flights on all major airlines, with fare options to suit every budget.</p>'],
    ['views/hotels.js', /<h4>Secure Payment Processing<\/h4><p>[^<]*<\/p>/, '<h4>Clear Room Rates</h4><p>See room types, meal plans and cancellation terms with the full price before you choose.</p>'],
    ['views/hotels.js', /<p>Reservations are confirmed with the hotel upon receipt of payment\.[^<]*<\/p>/, '<p>Once you book, the reservation is confirmed with the hotel and the voucher is sent to you.</p>'],
    ['views/insurance.js', /is issued after payment and is available under My Bookings/, 'is issued once the policy is confirmed'],
    ['views/visa.js', /<a class="\$\{tab === 'mine' \? 'on' : ''\}" href="#\/visa\?tab=mine">Application Status<\/a>/, ''],
  ];
  for (const [f, a, b] of words) patch(js(f), a, b, false);

  const logoHost = (() => { try { const u = JSON.parse(fs.readFileSync(path.join(DEMO, 'site.json'), 'utf8')).airlineLogoUrl; return u ? new URL(u.replace('{code}', 'EK')).origin : ''; } catch { return ''; } })();
  const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://upload.wikimedia.org https://thumb.wikimedia.org" + (logoHost ? ` ${logoHost}` : '') + "; connect-src 'self' https://en.wikipedia.org; object-src 'none'; base-uri 'none'; form-action 'none'; upgrade-insecure-requests";
  const hide = 'a[href^="#/trips"],a[href^="#/account"],a[href^="#/login"],a[href^="#/admin"],a[href*="tab=mine"],a[href$="privacy.html"],#demo-banner .link{display:none!important}' +
    '.topbar .req-btn{margin-left:auto}';
  page = page.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${csp}">\n  <meta name="referrer" content="strict-origin-when-cross-origin">`);
  page = page.replace('</head>', `  <style>${hide}</style>\n</head>`);
  page = page.replace(/(<div id="demo-banner"[^>]*>)[\s\S]*?(<\/div>)/, '$1Preview: this website shows sample fares and rates. Online booking is opening soon; nothing is booked or charged yet.$2');
  page = page.replace(/All payments are processed through secure channels;[^<]*/, 'Card payments by Mastercard open with online booking. Card details are never stored on our systems.');
  page = page.replace(/<title>[^<]*<\/title>/, '<title>My Travel Pass | Flights, Hotels, Make Your Tour, Visa &amp; Insurance</title>');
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
  fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace(/(href="css\/styles\.css|src="js\/app\.js|href="img\/[^"?]+)"/g, `$1?v=${v}"`));
}
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
const count = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(path.join(d, e.name)) : 1), 0);
console.log(`${PUBLIC ? 'Public website' : 'Demonstration website'} built in ${path.relative(ROOT, OUT) || '.'}/ (${count(OUT)} files)`);

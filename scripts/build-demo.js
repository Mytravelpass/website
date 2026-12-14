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

// ---------------- Public website: enquiry mode ----------------
// Until live booking and payment run on a server, the public website shows the app exactly as it is,
// but every booking step ends in a quotation request sent to the travel desk on WhatsApp or email.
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
  fs.copyFileSync(path.join(DEMO, 'enquiry.js'), js('views/enquiry.js'));
  for (const f of ['admin.js', 'pay.js']) fs.rmSync(js(`views/${f}`), { force: true });
  // The privacy policy is still a template with blanks: publish it once completed (see START-HERE.md)
  if (fs.readFileSync(path.join(OUT, 'privacy.html'), 'utf8').includes('[Company legal name]')) fs.rmSync(path.join(OUT, 'privacy.html'));
  // Routes: booking steps become quotation requests; account, bookings, payments and admin are removed
  patch(js('app.js'), /^import \* as admin from '\.\/views\/admin\.js';\n/m, '');
  patch(js('app.js'), /^import \* as pay from '\.\/views\/pay\.js';\n/m, '');
  patch(js('app.js'), "import { go } from './nav.js';", "import { go } from './nav.js';\nimport * as enquiry from './views/enquiry.js';");
  patch(js('app.js'), 'function match(path) {', `// Public website (enquiry mode)
{
  const quote = { '/flights': enquiry.flight, '/hotels/results': enquiry.hotel, '/hotel-request': enquiry.hotelRequest, '/insurance/buy': enquiry.insurance, '/visa/:id/apply': enquiry.visa };
  // Tour packages show their real options (indicative prices); "Request This Package" ends in a quotation
  const keep = new Set(['/', '/hotels', '/packages', '/packages/results', '/package/:id', '/insurance', '/requirements', '/visa', '/visa/:id', ...Object.keys(quote)]);
  for (let i = routes.length - 1; i >= 0; i--) {
    const [p] = routes[i];
    if (!keep.has(p)) routes.splice(i, 1); else if (quote[p]) routes[i][1] = quote[p];
  }
  routes.push(['/package-quote', enquiry.tourPackage, 'packages']);
}

function match(path) {`);
  patch(js('app.js'), /\n\s*\['\/pay\/:type\/:ref', pay\.checkout[^\n]*/, '', false);
  patch(js('app.js'), /\n\s*\['\/admin[^\n]*/g, '', false);
  // The app reads enquiryMode from the configuration (e.g. Tour Packages shows "Request This Package")
  patch(js('demo-server.js'), "demoMode: true,", 'demoMode: true, enquiryMode: true,');
  // No logins on the public website
  patch(js('demo-server.js'), /^ {2}users: \[.*\],$/m, '  users: [],');
  // Wording on home pages that promises online payment or My Bookings
  const words = [
    ['views/flights.js', /<h4>Secure Payment Processing<\/h4><p>[^<]*<\/p>/, '<h4>Quotation on WhatsApp</h4><p>Search your route and send the request. Our travel desk replies on WhatsApp with confirmed fares and options.</p>'],
    ['views/flights.js', /<h4>Immediate Reservation<\/h4><p>[^<]*<\/p>/, '<h4>All Major Airlines</h4><p>Domestic and international flights on all major airlines, with fare options to suit every budget.</p>'],
    ['views/hotels.js', /<h4>Secure Payment Processing<\/h4><p>[^<]*<\/p>/, '<h4>Quotation on WhatsApp</h4><p>Send your dates and requirements. Our Reservations Desk replies on WhatsApp with available hotels and rates.</p>'],
    ['views/hotels.js', /<p>Reservations are confirmed with the hotel upon receipt of payment\.[^<]*<\/p>/, '<p>Once you accept a quotation, the reservation is confirmed with the hotel and the voucher is sent to you.</p>'],
    ['views/insurance.js', /is issued after payment and is available under My Bookings/, 'is issued once the policy is confirmed'],
    ['views/requirements.js', /href="#\/account">Contact Details →/, 'href="https://wa.me/923335639369" target="_blank" rel="noopener">Chat on WhatsApp →'],
    ['views/visa.js', /<a class="\$\{tab === 'mine' \? 'on' : ''\}" href="#\/visa\?tab=mine">Application Status<\/a>/, ''],
    ['views/visa.js', /Begin Application<\/a>/g, 'Request This Visa</a>'],
  ];
  for (const [f, a, b] of words) patch(js(f), a, b, false);

  const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; upgrade-insecure-requests";
  const wa = '<a href="https://wa.me/923335639369" class="account-btn wa-btn" target="_blank" rel="noopener"><span class="avatar-sm"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.8-.8L3 20.5l1.4-4.2A8 8 0 0 1 3 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/></svg></span><span>WhatsApp</span></a>';
  const hide = 'a[href^="#/trips"],a[href^="#/account"],a[href^="#/login"],a[href^="#/admin"],a[href*="tab=mine"],a[href$="privacy.html"],#demo-banner .link{display:none!important}' +
    '.wa-btn{margin-left:auto}@media (max-width:520px){.wa-btn>span:last-child{display:none}}';
  page = page.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${csp}">\n  <meta name="referrer" content="strict-origin-when-cross-origin">`);
  page = page.replace('</head>', `  <style>${hide}</style>\n</head>`);
  page = page.replace(/(<div id="demo-banner"[^>]*>)[\s\S]*?(<\/div>)/, '$1Online booking is opening soon. Prices shown are indicative; our travel desk confirms availability and the final price on WhatsApp.$2');
  page = page.replace(/<a href="#\/account" class="account-btn"/, `${wa}\n    <a href="#/account" class="account-btn"`);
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

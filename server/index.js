'use strict';
// Travel Pass API + web app server. Start with: npm start
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const config = require('./config');
const { Router, HttpError, readBody, parseCookies, sendJson } = require('./lib/http');
const { readToken } = require('./lib/auth');
const geo = require('./lib/geo');
const { seed } = require('./seed');
const F = require('./providers/flights');
const H = require('./providers/hotels');
const P = require('./providers/payments');

// Refuse to boot in production with placeholder secrets a real attacker could guess from this
// public repository. In any other environment (local dev, the demo build) this is a warning only.
if (process.env.NODE_ENV === 'production') {
  const problems = [];
  if (!process.env.ENCRYPTION_KEY) problems.push('ENCRYPTION_KEY is not set (it protects passport, CNIC and document data; keep a copy of it somewhere safe, because data cannot be read without it)');
  if (!process.env.ADMIN_PASSWORD || config.admin.password === 'ChangeMe123!') problems.push('ADMIN_PASSWORD is not set (or is still the placeholder default)');
  if (!process.env.SESSION_SECRET) problems.push('SESSION_SECRET is not set (a random one was generated and saved to disk; set it explicitly so sessions survive a move to new hosting)');
  if (config.appUrl.startsWith('http://')) problems.push('APP_URL is not https:// - cookies, HSTS and the Secure flag all depend on this being correct');
  if (problems.length) {
    console.error('Refusing to start in production with insecure configuration:\n - ' + problems.join('\n - '));
    process.exit(1);
  }
}

seed();
// Personal data saved before encryption at rest existed (and anything sealed with an old key) is sealed with the current key now.
try { const r = require('./lib/seal-migrate').sealExisting(); if (r.rows || r.files) console.log(`Sealed ${r.rows} records and ${r.files} files with the current encryption key.`); } catch (e) { console.error('[seal]', e.message); }

const router = new Router();
const HANDLED = Symbol('handled');
require('./routes/auth')(router);
require('./routes/flights')(router);
require('./routes/visa')(router);
require('./routes/hotels')(router);
require('./routes/insurance')(router);
require('./routes/packages')(router);
require('./routes/transport')(router);
require('./routes/news')(router);
require('./routes/careers')(router);
require('./routes/partners')(router);
require('./routes/payments')(router);
require('./routes/admin')(router);
require('./routes/admin-services')(router);
require('./routes/vendors')(router);
require('./lib/doclinks').registerPublicDocRoute(router); // signed, no-login document links for WhatsApp delivery
require('./lib/maintenance').start(); // daily encrypted backup, retention deletion, weekly restore test
require('./lib/reminders').start(); // daily passport-expiry and birthday emails/WhatsApp
require('./lib/news').start(); // hourly travel news refresh (background; never blocks a request if feeds are unreachable)
require('./lib/fx-live').start(); // free, keyless live exchange rates, refreshed in the background (see Admin > Integrations > Exchange rates)
geo.start(); // the visitor's country from their IP address (database downloaded in the background)

router.get('/api/config', () => ({
  appName: config.appName,
  currency: config.currency,
  support: {}, // no contact channels (email, WhatsApp, phone) are shown in the app or on the website
  agency: { name: config.agency.name, licence: config.agency.licence, duns: config.agency.duns }, // no office address on the app or website
  flightProvider: F.getProvider().name,
  demoMode: F.getProvider().demo,
  hotelProvider: H.info().name,
  hotelDemo: H.info().demo,
  paymentMethods: P.enabled().map((m) => m.info()),
  airlineLogoUrl: require('./lib/integrations').get('flights').airlineLogoUrl || '', // licensed airline-logo service, if set
  botCheck: require('./lib/botcheck').publicInfo(), // the public site key for the security check on sign-up, sign-in and application forms (null when off)
  fx: require('./lib/settings-fx')(), // approximate display rates for the currency selector (charged in PKR)
  passportScan: require('./providers/documents').isEnabled(), // lets the visa form offer "scan passport to auto-fill"
}));
router.get('/api/health', () => ({ ok: true, time: new Date().toISOString() }));
// The visitor's country, from their connection (never from anything the browser sends). null when unknown.
router.get('/api/geo', (ctx) => ({ country: ctx.country }));

// ---- static web app (the same files are packaged into the iOS/Android apps) ----
const APP_DIR = path.join(config.root, 'app');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

// Files are read once, compressed once and kept in memory, so pages load fast even under load.
const fileCache = new Map();
function loadFile(file) {
  const stat = fs.statSync(file);
  const hit = fileCache.get(file);
  if (hit && hit.mtime === stat.mtimeMs) return hit;
  const body = fs.readFileSync(file);
  const type = MIME[path.extname(file)] || 'application/octet-stream';
  const compressible = /text|javascript|json|svg|manifest/.test(type);
  const entry = { mtime: stat.mtimeMs, body, type, gz: compressible && body.length > 1024 ? zlib.gzipSync(body, { level: 9 }) : null, etag: '"' + crypto.createHash('sha1').update(body).digest('base64url').slice(0, 16) + '"' };
  fileCache.set(file, entry);
  return entry;
}

function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return false; }
  if (rel === '/' || !path.extname(rel)) rel = '/index.html';
  const file = path.normalize(path.join(APP_DIR, rel));
  if (!file.startsWith(APP_DIR + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return false;
  const f = loadFile(file);
  const headers = { 'Content-Type': f.type, ETag: f.etag, 'Cache-Control': rel === '/index.html' ? 'no-cache' : 'public, max-age=600', Vary: 'Accept-Encoding' };
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, headers); res.end(); return true; }
  const gzip = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (gzip) headers['Content-Encoding'] = 'gzip';
  res.writeHead(200, headers);
  res.end(gzip ? f.gz : f.body);
  return true;
}

// Same policy as the public demo build (scripts/build-demo.js), but set as a real response header here
// (not just a <meta> tag) so it also covers frame-ancestors, which meta tags can't express, and can't be
// stripped by anything that edits the HTML after the fact.
const isHttps = config.appUrl.startsWith('https');
function securityHeaders(res) {
  const logoHost = (() => { try { const u = require('./lib/integrations').get('flights').airlineLogoUrl; return u ? new URL(u.replace('{code}', 'EK')).origin : ''; } catch { return ''; } })();
  const bot = require('./lib/botcheck').enabled() ? ' https://challenges.cloudflare.com' : ''; // the Turnstile check loads its script and a frame from Cloudflare, only while bot protection is on
  const csp = "default-src 'self'; script-src 'self'" + bot + "; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://images.unsplash.com https://tile.openstreetmap.org https://assets.science.nasa.gov" + (logoHost ? ` ${logoHost}` : '') +
    "; connect-src 'self' https://api.worldbank.org https://earthquake.usgs.gov https://science.nasa.gov https://date.nager.at https://en.wikipedia.org" + (bot ? `; frame-src${bot}` : '') + "; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'self'; upgrade-insecure-requests";
  res.setHeader('Content-Security-Policy', csp);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=(), payment=(self)');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  // Only sent over HTTPS: a Secure-flagged header on a plain-HTTP response would be ignored anyway,
  // and wrongly sending it in local http:// development would needlessly lock the browser into https.
  if (isHttps) res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
}

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && (config.corsOrigins.includes(origin) || origin === new URL(config.appUrl).origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  }
}

const server = http.createServer(async (req, res) => {
  securityHeaders(res);
  const url = new URL(req.url, 'http://local');
  try {
    if (!url.pathname.startsWith('/api/')) {
      if (req.method === 'GET' && serveStatic(req, res, url.pathname)) return;
      return sendJson(res, 404, { error: 'Not found' });
    }
    cors(req, res);
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const match = router.match(req.method, url.pathname);
    if (!match) return sendJson(res, 404, { error: 'Not found' });

    const rawBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ? await readBody(req, 12 * 1024 * 1024) : Buffer.alloc(0);
    let body = {};
    if (rawBody.length && (req.headers['content-type'] || '').includes('application/json')) {
      try { body = JSON.parse(rawBody.toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
    }
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : parseCookies(req.headers.cookie).tp_session;
    const extraHeaders = {};
    const ctx = {
      req, res, url, query: url.searchParams, params: match.params, body: body || {}, rawBody,
      ip: geo.clientIp(req), // the address added by our hosting proxy; the client cannot set it
      country: geo.countryOf(req),
      user: readToken(token), HANDLED,
      setHeader: (k, v) => { extraHeaders[k] = v; },
    };
    let result;
    for (const h of match.handlers) result = await h(ctx);
    if (result === HANDLED) return;
    sendJson(res, 200, result ?? { ok: true }, extraHeaders);
  } catch (err) {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) { console.error(`[${req.method} ${url.pathname}]`, err); require('./lib/monitor').capture(err, `${req.method} ${url.pathname}`); }
    if (res.headersSent) return res.end();
    sendJson(res, status, { error: status >= 500 && !err.status ? 'An unexpected error has occurred. Please try again.' : err.message });
  }
});

// Connection limits: slow or stuck clients are cut off instead of tying up the server.
server.requestTimeout = 90 * 1000;   // whole request, including a long airline search
server.headersTimeout = 20 * 1000;
server.keepAliveTimeout = 65 * 1000;
server.maxHeadersCount = 100;

// Unexpected errors are logged and the server keeps running for everyone else.
process.on('unhandledRejection', (err) => { console.error('[unhandledRejection]', err); require('./lib/monitor').capture(err, 'unhandledRejection'); });
process.on('uncaughtException', (err) => { console.error('[uncaughtException]', err); require('./lib/monitor').capture(err, 'uncaughtException'); });

// Graceful shutdown: finish in-flight requests before exiting (e.g. during a deploy).
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    console.log(`${sig} received, finishing open requests…`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 10000).unref();
  });
}

server.listen(config.port, () => {
  console.log(`${config.appName} running at http://localhost:${config.port}`);
  console.log(`Flights: ${F.getProvider().label} | Hotels: ${H.info().label} | Payments: ${P.enabled().map((m) => m.id).join(', ') || 'none'}`);
});

module.exports = server;

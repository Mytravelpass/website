'use strict';
/*
 * Integrations: every outside service the app talks to (flights and hotel APIs, payment gateways,
 * email, SMS/WhatsApp, webhooks). Values can be set in two places:
 *   1. Admin › Integrations (saved in the database; secrets encrypted with AES-256-GCM)
 *   2. .env (used as the default when nothing is saved in the admin panel)
 * Secret values are never sent back to the browser — only a masked hint.
 *
 * To add a new integration: add a section to SCHEMA, then read it with get('<section>').
 */
const crypto = require('crypto');
const config = require('../config');
const { one, run } = require('../db');

const F = (key, label, opts = {}) => ({ key, label, type: 'text', ...opts });
const SCHEMA = [
  {
    id: 'flights', group: 'Flights', title: 'Flight content sources', icon: 'plane',
    description: 'Tick every source to search. All ticked sources are searched together, results are merged, and the cheapest copy of each flight is shown. Untick Demo when you go live.',
    fields: [F('provider', 'Sources', { type: 'multi', env: 'FLIGHT_PROVIDER', def: 'mock', options: [['travelport_json', 'Travelport JSON API (Travelport+): 470+ airlines incl. PIA'], ['travelport_uapi', 'Travelport Universal API (uAPI)'], ['duffel', 'Duffel: 300+ airlines incl. low-cost and NDC'], ['mock', 'Demo flights (sample data)']] }), F('airlineLogoUrl', 'Airline logos (optional)', { env: 'AIRLINE_LOGO_URL', def: 'https://pics.avs.io/200/80/{code}.png', placeholder: 'https://logo-service.example/{code}.png', help: 'Web address of a licensed airline-logo service. {code} is replaced by the airline code (e.g. EK). Leave empty to show coloured airline badges. Logos sent by the flight supplier are always shown.' })],
    testable: true,
  },
  {
    id: 'travelport_json', group: 'Flights', title: 'Travelport JSON API', icon: 'plane',
    description: 'Credentials from your Travelport provisioning letter. Start with pre-production.',
    fields: [
      F('environment', 'Environment', { type: 'select', env: 'TP_JSON_ENV', def: 'preprod', options: [['preprod', 'Pre-production (testing)'], ['production', 'Production (live)']] }),
      F('username', 'Username', { env: 'TP_JSON_USERNAME' }),
      F('password', 'Password', { type: 'secret', env: 'TP_JSON_PASSWORD' }),
      F('clientId', 'Client ID', { env: 'TP_JSON_CLIENT_ID' }),
      F('clientSecret', 'Client secret', { type: 'secret', env: 'TP_JSON_CLIENT_SECRET' }),
      F('accessGroup', 'Access group', { env: 'TP_JSON_ACCESS_GROUP' }),
      F('pcc', 'PCC (optional)', { env: 'TP_JSON_PCC', help: 'e.g. ABC1_1G' }),
      F('contentSources', 'Content sources', { env: 'TP_JSON_CONTENT_SOURCES', def: 'GDS', help: 'Comma separated, e.g. GDS,NDC' }),
      F('authUrl', 'Auth URL override (optional)', { env: 'TP_JSON_AUTH_URL', advanced: true }),
      F('baseUrl', 'API base URL override (optional)', { env: 'TP_JSON_BASE_URL', advanced: true }),
    ],
  },
  {
    id: 'travelport_uapi', group: 'Flights', title: 'Travelport Universal API (uAPI)', icon: 'plane',
    description: 'SOAP access with a Target Branch.',
    fields: [
      F('endpoint', 'Endpoint', { env: 'TP_UAPI_ENDPOINT', def: 'https://apac.universal-api.pp.travelport.com/B2BGateway/connect/uAPI' }),
      F('username', 'Username', { env: 'TP_UAPI_USERNAME', help: 'e.g. Universal API/uAPI1234567890-abcd1234' }),
      F('password', 'Password', { type: 'secret', env: 'TP_UAPI_PASSWORD' }),
      F('targetBranch', 'Target Branch', { env: 'TP_UAPI_TARGET_BRANCH' }),
      F('provider', 'GDS', { type: 'select', env: 'TP_UAPI_PROVIDER', def: '1G', options: [['1G', 'Galileo (1G)'], ['1V', 'Apollo (1V)'], ['1P', 'Worldspan (1P)']] }),
      F('schemaVersion', 'Schema version', { env: 'TP_UAPI_SCHEMA', def: 'v52_0', advanced: true }),
    ],
  },
  {
    id: 'duffel', group: 'Flights', title: 'Duffel', icon: 'plane',
    description: 'Adds low-cost and NDC airlines. Create an access token in your Duffel dashboard (Developers › Access tokens). A token starting duffel_test_ uses Duffel\'s test airline only.',
    fields: [
      F('accessToken', 'Access token', { type: 'secret', env: 'DUFFEL_ACCESS_TOKEN', help: 'duffel_live_… or duffel_test_…' }),
      F('maxConnections', 'Maximum stops', { type: 'select', env: 'DUFFEL_MAX_CONNECTIONS', def: '1', options: [['0', 'Direct only'], ['1', 'Up to 1 stop'], ['2', 'Up to 2 stops']] }),
    ],
    testable: true,
  },
  {
    id: 'fx', group: 'Flights', title: 'Exchange rates', icon: 'sliders',
    description: 'Drives the currency selector shown to customers, and converts supplier fares/hotel rates quoted in foreign currency (e.g. Duffel in USD, Hotelbeds in EUR). Customers are always charged in PKR.',
    fields: [
      F('source', 'Rates', { type: 'select', env: 'FX_SOURCE', def: 'live', options: [['live', 'Live, refreshed automatically (free, no account needed)'], ['manual', 'Set manually']] }),
      F('rates', 'Manual rates', { env: 'FX_RATES', def: '', optional: true, help: 'Only used when "Set manually" is chosen above. One per line or comma separated, e.g. USD=280, GBP=355, EUR=302, AED=76, SAR=74' }),
    ],
  },
  {
    id: 'hotels', group: 'Hotels', title: 'Hotel content sources', icon: 'hotel',
    description: 'Tick every hotel supplier to search. Results from all ticked suppliers are combined and sorted by price. Untick Demo when you go live. Hotel Reservation Requests (quotations by your staff) are always available.',
    fields: [F('provider', 'Sources', { type: 'multi', env: 'HOTEL_PROVIDER', def: 'mock', options: [['hotelbeds', 'Hotelbeds APItude: hotels worldwide incl. Makkah and Madinah'], ['mock', 'Demo hotels (sample data)']] })],
    testable: true,
  },
  {
    id: 'hotelbeds', group: 'Hotels', title: 'Hotelbeds', icon: 'hotel',
    description: 'API key and secret from the Hotelbeds developer portal (developer.hotelbeds.com). Start with the test environment. Reservations are confirmed with Hotelbeds by your staff after the customer has paid.',
    fields: [
      F('environment', 'Environment', { type: 'select', env: 'HOTELBEDS_ENV', def: 'test', options: [['test', 'Test'], ['live', 'Live']] }),
      F('apiKey', 'API key', { env: 'HOTELBEDS_API_KEY' }),
      F('secret', 'Secret', { type: 'secret', env: 'HOTELBEDS_SECRET' }),
      F('radius', 'Search radius around the city (km)', { env: 'HOTELBEDS_RADIUS', def: '20', advanced: true }),
    ],
    testable: true,
  },
  {
    id: 'payments', group: 'Payments', title: 'Payment methods offered', icon: 'lock',
    description: 'Tick the ways customers can pay. Order = order shown at checkout.',
    fields: [F('methods', 'Methods', { type: 'multi', env: 'PAYMENT_METHODS', def: 'mock,bank_transfer', options: [['stripe', 'Card payments (Stripe)'], ['gateway', 'Card / wallet (your bank gateway)'], ['bank_transfer', 'Bank transfer'], ['crypto', 'Crypto: BTC, ETH, SOL, XRP (+2% fee)'], ['mock', 'Test payments (turn off when live)']] })],
  },
  {
    id: 'stripe', group: 'Payments', title: 'Stripe (cards)', icon: 'lock',
    description: 'Hosted card checkout. Webhook URL: {your server}/api/payments/webhook/stripe',
    fields: [F('secretKey', 'Secret key', { type: 'secret', env: 'STRIPE_SECRET_KEY', help: 'Starts with sk_live_ or sk_test_' }), F('webhookSecret', 'Webhook signing secret', { type: 'secret', env: 'STRIPE_WEBHOOK_SECRET', help: 'Starts with whsec_' })],
    testable: true,
  },
  {
    id: 'gateway', group: 'Payments', title: 'Bank / wallet gateway', icon: 'lock',
    description: 'Hosted checkout from your bank or wallet provider (most Pakistani banks and wallets offer one). Our developer connects it once using these details.',
    fields: [
      F('name', 'Label shown to customers', { env: 'GATEWAY_NAME', def: 'Debit / credit card' }),
      F('provider', 'Provider name', { env: 'GATEWAY_PROVIDER', help: 'e.g. your bank or wallet', optional: true }),
      F('merchantId', 'Merchant ID', { env: 'GATEWAY_MERCHANT_ID' }),
      F('apiKey', 'API key / password', { type: 'secret', env: 'GATEWAY_API_KEY' }),
      F('secret', 'Hash / integrity salt', { type: 'secret', env: 'GATEWAY_SECRET' }),
      F('checkoutUrl', 'Checkout API URL', { env: 'GATEWAY_CHECKOUT_URL' }),
      F('mode', 'Mode', { type: 'select', env: 'GATEWAY_MODE', def: 'sandbox', options: [['sandbox', 'Sandbox (testing)'], ['live', 'Live']] }),
    ],
  },
  {
    id: 'bank', group: 'Payments', title: 'Bank transfer details', icon: 'lock',
    description: 'Shown to customers who choose bank transfer.',
    fields: [F('accountTitle', 'Account title', { env: 'BANK_ACCOUNT_TITLE', def: 'My Travel Pass' }), F('bankName', 'Bank', { env: 'BANK_NAME', def: 'Your Bank' }), F('accountNumber', 'Account number', { env: 'BANK_ACCOUNT_NUMBER', def: '0000-0000000000' }), F('iban', 'IBAN', { env: 'BANK_IBAN', def: 'PK00XXXX0000000000000000' })],
  },
  {
    id: 'email', group: 'Messaging', title: 'Email', icon: 'mail',
    description: 'Booking confirmations and visa updates by email.',
    fields: [F('provider', 'Provider', { type: 'select', env: 'EMAIL_PROVIDER', def: 'none', options: [['none', 'Off'], ['resend', 'Resend'], ['sendgrid', 'SendGrid']] }), F('apiKey', 'API key', { type: 'secret', env: 'EMAIL_API_KEY' }), F('from', 'From address', { env: 'EMAIL_FROM', help: 'e.g. My Travel Pass <bookings@yourdomain.com>' })],
    testable: true,
  },
  {
    id: 'sms', group: 'Messaging', title: 'SMS & WhatsApp', icon: 'chat',
    description: 'Text and WhatsApp updates through Twilio.',
    fields: [F('provider', 'Provider', { type: 'select', env: 'SMS_PROVIDER', def: 'none', options: [['none', 'Off'], ['twilio', 'Twilio']] }), F('accountSid', 'Account SID', { env: 'TWILIO_ACCOUNT_SID' }), F('authToken', 'Auth token', { type: 'secret', env: 'TWILIO_AUTH_TOKEN' }), F('smsFrom', 'SMS sender number', { env: 'TWILIO_SMS_FROM', optional: true }), F('whatsappFrom', 'WhatsApp sender number', { env: 'TWILIO_WHATSAPP_FROM', optional: true }), F('channel', 'Send updates by', { type: 'select', env: 'SMS_CHANNEL', def: 'whatsapp', options: [['whatsapp', 'WhatsApp'], ['sms', 'SMS'], ['both', 'Both']] })],
    testable: true,
  },
  {
    id: 'document_ocr', group: 'Documents', title: 'Passport scan (auto-fill)', icon: 'passport',
    description: 'Lets a customer photograph their passport to auto-fill the visa application form instead of typing it in. The photo is sent to the provider below purely to read it and is never stored by us. Leave as Off to keep the form manual-entry only.',
    fields: [
      F('provider', 'Provider', { type: 'select', env: 'OCR_PROVIDER', def: 'none', options: [['none', 'Off'], ['google_vision', 'Google Cloud Vision']] }),
      F('apiKey', 'API key', { type: 'secret', env: 'GOOGLE_VISION_API_KEY', help: 'Google Cloud Console › APIs & Services › Credentials, with the Cloud Vision API enabled on the project.' }),
    ],
    testable: true,
  },
  {
    id: 'timatic', group: 'Documents', title: 'Timatic AutoCheck (passport/visa/health check)', icon: 'passport',
    description: 'IATA\'s Timatic AutoCheck checks whether a traveller\'s documents (passport, visa, health) are sufficient for a whole journey, for use on the Visa/Immigration pages. Off by default: the free tier listed on IATA\'s developer portal (api.developer.iata.org) needs its own sign-in to confirm the request/response format and the actual request limit before this can go live, which has not been done yet - paste the key below once that\'s confirmed. IATA\'s main Timatic AutoCheck page is sales-gated ("Request a demo"), so verify the free listing still gives working access before relying on it.',
    fields: [
      F('provider', 'Status', { type: 'select', env: 'TIMATIC_PROVIDER', def: 'none', options: [['none', 'Off'], ['timatic_autocheck', 'Timatic AutoCheck']] }),
      F('apiKey', 'API key', { type: 'secret', env: 'TIMATIC_API_KEY', help: 'From your api.developer.iata.org account, Timatic AutoCheck REST API subscription.' }),
    ],
  },
  {
    id: 'botcheck', group: 'Security', title: 'Bot protection', icon: 'lock',
    description: 'Stops automated sign-ups, password guessing and junk partner or job applications. When on, sign-up, sign-in and the two application forms show a Cloudflare Turnstile check (free). Off by default.',
    fields: [
      F('provider', 'Status', { type: 'select', env: 'BOTCHECK_PROVIDER', def: 'none', options: [['none', 'Off'], ['turnstile', 'Cloudflare Turnstile']] }),
      F('siteKey', 'Site key', { env: 'TURNSTILE_SITE_KEY', help: 'Cloudflare dashboard › Turnstile › your site. The site key is public.' }),
      F('secretKey', 'Secret key', { type: 'secret', env: 'TURNSTILE_SECRET_KEY' }),
    ],
    testable: true,
  },
  {
    id: 'backup_storage', group: 'Security', title: 'Off-server backups', icon: 'lock',
    description: 'Copies each daily backup to storage outside this server, so the data survives if the server is lost. Backups are encrypted before they leave; keep ENCRYPTION_KEY somewhere safe and separate, because nothing can be read without it. Works with Amazon S3, Cloudflare R2, Backblaze B2 and Wasabi. Off by default.',
    fields: [
      F('provider', 'Status', { type: 'select', env: 'BACKUP_STORAGE', def: 'none', options: [['none', 'Off'], ['s3', 'S3-compatible storage']] }),
      F('endpoint', 'Endpoint URL (optional for Amazon S3)', { env: 'BACKUP_S3_ENDPOINT', help: 'For example https://<account>.r2.cloudflarestorage.com. Leave empty for Amazon S3.' }),
      F('region', 'Region', { env: 'BACKUP_S3_REGION', def: 'auto', help: 'For Amazon S3 use the bucket region, such as ap-south-1. For Cloudflare R2 leave as auto.' }),
      F('bucket', 'Bucket', { env: 'BACKUP_S3_BUCKET' }),
      F('prefix', 'Folder (optional)', { env: 'BACKUP_S3_PREFIX', def: 'backups' }),
      F('accessKeyId', 'Access key ID', { env: 'BACKUP_S3_ACCESS_KEY_ID' }),
      F('secretAccessKey', 'Secret access key', { type: 'secret', env: 'BACKUP_S3_SECRET_ACCESS_KEY' }),
    ],
    testable: true,
  },
  {
    id: 'monitoring', group: 'Security', title: 'Error reporting', icon: 'sliders',
    description: 'Tells you when the site breaks. Server errors are sent to an error-tracking service (Sentry, or any service that accepts its format). Only the error and the page address are sent, never customer details. For "is the site up" checks, point an uptime monitor at /api/health. Off by default.',
    fields: [F('dsn', 'DSN', { type: 'secret', env: 'ERROR_REPORTING_DSN', help: 'From your error-tracking project settings, under Client Keys (DSN).' })],
    testable: true,
  },
  {
    id: 'webhooks', group: 'Developers', title: 'Webhooks', icon: 'sliders',
    description: 'Send every booking, payment and visa event to another system (CRM, accounting, Zapier, your own software). Requests are signed with X-Signature (HMAC-SHA256).',
    fields: [F('url', 'Webhook URL', { env: 'WEBHOOK_URL' }), F('secret', 'Signing secret', { type: 'secret', env: 'WEBHOOK_SECRET' })],
    testable: true,
  },
];
const BY_ID = Object.fromEntries(SCHEMA.map((s) => [s.id, s]));

// ---- encryption for stored secrets ----
const KEY = crypto.scryptSync(process.env.ENCRYPTION_KEY || config.sessionSecret, 'mtp-integrations', 32);
function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return `enc:${iv.toString('base64')}:${c.getAuthTag().toString('base64')}:${enc.toString('base64')}`;
}
function decrypt(v) {
  if (typeof v !== 'string' || !v.startsWith('enc:')) return v;
  try {
    const [, iv, tag, data] = v.split(':');
    const d = crypto.createDecipheriv('aes-256-gcm', KEY, Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
  } catch { return ''; }
}

const cache = new Map();
function stored(id) {
  const r = one('SELECT value FROM settings WHERE key = ?', `int:${id}`);
  try { return r ? JSON.parse(r.value) : {}; } catch { return {}; }
}

// Effective values for a section: admin-saved value, else .env, else default
function get(id) {
  if (cache.has(id)) return cache.get(id);
  const s = BY_ID[id];
  if (!s) throw new Error(`Unknown integration ${id}`);
  const saved = stored(id);
  const out = {};
  for (const f of s.fields) {
    const v = saved[f.key];
    out[f.key] = v !== undefined && v !== '' ? decrypt(v) : (f.env && process.env[f.env]) || f.def || '';
  }
  cache.set(id, out);
  return out;
}

function source(id, key) {
  const s = BY_ID[id]; const f = s.fields.find((x) => x.key === key);
  const saved = stored(id)[key];
  if (saved !== undefined && saved !== '') return 'admin';
  if (f.env && process.env[f.env]) return 'env';
  return 'default';
}

const mask = (v) => (v ? `•••• ${String(v).slice(-4)}` : '');

// What the admin screen receives (secrets masked)
function describe() {
  return SCHEMA.map((s) => {
    const vals = get(s.id);
    return {
      id: s.id, group: s.group, title: s.title, description: s.description, icon: s.icon, testable: !!s.testable,
      fields: s.fields.map((f) => ({
        key: f.key, label: f.label, type: f.type, options: f.options, help: f.help, advanced: !!f.advanced, optional: !!f.optional || /optional/i.test(f.label),
        value: f.type === 'secret' ? '' : vals[f.key], isSet: !!vals[f.key], hint: f.type === 'secret' ? mask(vals[f.key]) : undefined,
        source: source(s.id, f.key), env: f.env,
      })),
    };
  });
}

// Save from the admin screen. Empty secret = keep current; "__clear__" removes the saved value.
function save(id, values) {
  const s = BY_ID[id];
  if (!s) throw Object.assign(new Error('Unknown integration'), { status: 404 });
  const current = stored(id);
  for (const f of s.fields) {
    if (!(f.key in values)) continue;
    let v = values[f.key];
    if (v === '__clear__') { delete current[f.key]; continue; }
    if (f.type === 'secret') { if (!v) continue; current[f.key] = encrypt(String(v).trim()); continue; }
    if (f.type === 'multi') v = (Array.isArray(v) ? v : String(v).split(',')).map((x) => String(x).trim()).filter((x) => f.options.some(([o]) => o === x)).join(',');
    else if (f.type === 'select') { if (!f.options.some(([o]) => o === v)) throw Object.assign(new Error(`${f.label}: invalid choice`), { status: 400 }); }
    else v = String(v ?? '').trim().slice(0, 500);
    current[f.key] = v;
  }
  run('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', `int:${id}`, JSON.stringify(current));
  cache.delete(id);
  listeners.forEach((fn) => fn(id));
}

const listeners = [];
const onChange = (fn) => listeners.push(fn);

module.exports = { get, describe, save, onChange, SCHEMA, _encrypt: encrypt, _decrypt: decrypt };

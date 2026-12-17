// In-browser stand-in for the Travel Pass server, used only by the online demo.
// It answers the same API calls with sample data and keeps it in this browser.
import { AIRPORTS, CARRIERS, VISAS, INTEGRATIONS, VISA_GENERAL_NOTES, COORDS } from './demo-data.js';
import { pkVisaNeeded, pkConveyance, pkCompose, pkVaccines, pkLayoverOk, pkPayPlan, payByOf, HOTEL_CITIES, mockHotelsFor, insDays, insAge, insPremium, insQuote, SAMPLE_PLANS, pkAddDays, pkSplitNights, pkRooms, pkBuild, pkSort, pkInsuranceFits, PK_SCOPES, TOUR_TIERS, TOUR_THEMES, TOUR_DESTINATIONS, TICKET_GROUPS, TRANSPORT_CATEGORIES, TRANSPORT_PRODUCTS, ticketQuote, JOB_POSTINGS, PARTNER_CATEGORIES, IMMIGRATION_TYPES, IMMIGRATION_PROGRAMS, NEWS } from './demo-services.js';

const KEY = 'tp_demo_db_v2';
// Contact and company details shown in the footer. The public website build (npm run site) fills these from demo/site.json.
const SITE = { support: {}, agency: { name: 'My Travel Pass', licence: 'Licence details appear here (set LICENCE_INFO in .env)' } };
// Tour Packages catalogue (same starting data as the server), visa services matched by country + type
function tourSeed() {
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const destinations = [], tours = [];
  let tid = 1;
  TOUR_DESTINATIONS.forEach((d, i) => {
    const visa = d.visa && VISAS.find((v) => v.countryCode === d.visa.code && norm(v.visaType) === norm(d.visa.type));
    destinations.push({ id: i + 1, key: d.key, name: d.name, country: d.country, countryCode: d.countryCode, region: d.region, airport: d.airport, roadFrom: d.roadFrom || [],
      stays: d.stays.map(([city, share]) => ({ city, share })), visaProductId: visa ? visa.id : null, visaNote: d.visaNote || '', insuranceRequired: !!d.insuranceRequired,
      themes: d.themes || [], months: d.months || [], minNights: d.minNights, maxNights: d.maxNights, leadDays: d.leadDays, priority: d.priority, summary: d.summary, notes: d.notes || [], active: true, sort: i });
    d.tours.forEach(([name, kind, duration, minTier, priceAdult, priceChild, description], k) => tours.push({ id: tid++, destinationId: i + 1, name, kind, duration, minTier, priceAdult, priceChild, currency: 'PKR', description, priority: k, active: true }));
  });
  return { destinations, tours };
}
const now = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const fresh = () => ({
  seq: 10,
  users: [{ id: 1, name: 'Admin', email: 'admin@travelpass.local', phone: '', password: 'ChangeMe123!', role: 'admin', created_at: now() }],
  bookings: [], apps: [], docs: [], messages: [], payments: [],
  products: VISAS.map((p) => ({ ...p })), markup: { percent: 0, fixed: 0 }, integ: { payments: { methods: 'bank_transfer,crypto,mock' } },
  hotels: [], policies: [], attachments: [], hotelMarkup: { percent: 0, fixed: 0 },
  packages: [], packageCharge: { percent: 0, fixed: 0 }, ...tourSeed(),
  transport: [], jobApps: [], partnerApps: [], partnerCategories: PARTNER_CATEGORIES.map((c) => ({ ...c })),
  plans: SAMPLE_PLANS.map(([name, region, coverage, benefits, bands], i) => ({ id: i + 1, name, insurer: null, region, coverage, benefits, pricing: { bands, seniorAge: 66, seniorPercent: 50, maxAge: 80 }, currency: 'PKR',
    description: 'Sample plan: premiums, benefits and insurer details are placeholders. Please update them in Admin before going live.', active: true, sort: i })),
});
let db;
try { db = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { db = fresh(); }
// demo data saved by an earlier version: add anything new without losing it
for (const [k, v] of Object.entries(fresh())) if (db[k] === undefined) db[k] = v;
{ // refresh visa listings whenever the catalogue changes (fees and listings edited in the demo admin are reset)
  let h = 0; const t = JSON.stringify(VISAS); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  if (db.visaHash !== h) { db.products = VISAS.map((p) => ({ ...p })); db.visaHash = h; }
}
{ // refresh package destinations and tours whenever the catalogue changes (edits made in the demo admin are reset)
  let h = 0; const t = JSON.stringify(TOUR_DESTINATIONS); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  if (db.tourHash !== h) { Object.assign(db, tourSeed()); db.tourHash = h; }
}
const files = new Map(); // uploaded file data stays in memory only
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
const id = () => ++db.seq;
const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const ref = (p, n = 6) => `${p}-${Array.from({ length: n }, () => ALPHA[Math.floor(Math.random() * 32)]).join('')}`;
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const round = (n) => Math.round(n * 100) / 100;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const pub = (u) => u && { id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, created_at: u.created_at, permissions: u.role === 'staff' ? (u.perms || []) : undefined };

// ---------- demo flights ----------
function rng(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
const AP = new Map(AIRPORTS.map((a) => [a.code, a]));
// Sample flights shaped like live airline content: flying times from the real distance, local clock times,
// each airline's own aircraft, non-stop only where the airline flies the route, otherwise via its home hub.
const HUB = { EK: 'DXB', QR: 'DOH', EY: 'AUH', TK: 'IST', SV: 'JED', GF: 'BAH', WY: 'MCT', FZ: 'DXB', G9: 'SHJ' };
const HOME = { EK: 'AE', FZ: 'AE', EY: 'AE', G9: 'AE', QR: 'QA', TK: 'TR', SV: 'SA', GF: 'BH', WY: 'OM', PK: 'PK', PA: 'PK', ER: 'PK', PF: 'PK', '9P': 'PK' };
const FLEET = { EK: ['B777-300ER', 'A380'], FZ: ['B737 MAX 8'], G9: ['A320'], EY: ['B787-9', 'A321'], QR: ['A350-900', 'B787-8', 'A320'], TK: ['A321neo', 'A330-300', 'B777-300ER'],
  SV: ['B777-300ER', 'A320'], GF: ['A320neo', 'B787-9'], WY: ['B737 MAX 8', 'B787-9'], PK: ['A320', 'B777-200ER'], PA: ['A320'], ER: ['B737-800'], PF: ['A320'], '9P': ['A320neo'] };
const NARROW = new Set(['FZ', 'G9', 'PA', 'ER', 'PF', '9P']); // single-aisle fleets: shorter routes only
const GULF = new Set(['AE', 'SA', 'QA', 'BH', 'OM', 'KW']);
const PK_ABROAD = new Set(['AE', 'SA', 'QA', 'BH', 'OM', 'KW', 'GB', 'FR', 'NO', 'CN', 'MY', 'TH', 'TR', 'AZ']); // countries PIA serves non-stop
const PRICE_LEVEL = { EK: 1.15, QR: 1.15, EY: 1.08, TK: 1.05, SV: 1, GF: 0.98, WY: 0.95, PK: 0.95, FZ: 0.86, G9: 0.82, PA: 0.85, ER: 0.85, PF: 0.84, '9P': 0.8 };
const TZ = { PK: 5, AE: 4, OM: 4, AZ: 4, GE: 4, AM: 4, SA: 3, QA: 3, BH: 3, KW: 3, TR: 3, IQ: 3, JO: 3, RU: 3, IR: 3.5, AF: 4.5, IN: 5.5, LK: 5.5, NP: 5.75, BD: 6, MV: 5,
  UZ: 5, KZ: 5, TH: 7, VN: 7, KH: 7, ID: 7, MY: 8, SG: 8, CN: 8, HK: 8, PH: 8, JP: 9, KR: 9, AU: 10, NZ: 13, GB: 0, IE: 0, PT: 0, IS: 0, MA: 1, EG: 2, ZA: 2, KE: 3,
  GR: 2, FI: 2, RO: 2, BG: 2, CY: 2, UA: 2, US: -5, CA: -5, BR: -3, AR: -3, MX: -6 };
const TZ_AIRPORT = { LAX: -8, SFO: -8, YVR: -8, SEA: -8, ORD: -6, IAH: -6, DFW: -6, PER: 8, URC: 6 };
const tzOf = (code) => { const a = AP.get(code); if (code in TZ_AIRPORT) return TZ_AIRPORT[code]; if (a && a.countryCode in TZ) return TZ[a.countryCode]; const c = COORDS[code]; return c ? (c[1] > -30 && c[1] < 40 && c[0] > 35 ? 1 : Math.round(c[1] / 15)) : 0; };
const km = (a, b) => {
  const p = COORDS[a], q = COORDS[b]; if (!p || !q) return 2500;
  const R = Math.PI / 180, dLat = (q[0] - p[0]) * R, dLon = (q[1] - p[1]) * R;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(p[0] * R) * Math.cos(q[0] * R) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};
const blockMin = (d) => Math.round((d / 800) * 60 + 35);
const country = (code) => AP.get(code)?.countryCode;
const pad = (n) => String(n).padStart(2, '0');
// local departure (date + HH:MM at the origin) plus flying minutes → local arrival at the destination
const localArrive = (depLocal, fromTz, m, toTz) => new Date(Date.parse(depLocal + ':00Z') - fromTz * 3600e3 + m * 60e3 + toTz * 3600e3).toISOString().slice(0, 16);
const addLocal = (local, m) => new Date(Date.parse(local + ':00Z') + m * 60e3).toISOString().slice(0, 16);

// How a carrier flies o → d: non-stop, via its hub, or not at all
function routing(c, o, d) {
  const co = country(o), cd = country(d), home = HOME[c], dist = km(o, d), hub = HUB[c];
  const pkCarrier = home === 'PK';
  if (co === 'PK' && cd === 'PK') return pkCarrier ? { via: null } : null;
  if (pkCarrier && c !== 'PK') return (GULF.has(co) || GULF.has(cd)) && dist < 3500 ? { via: null } : null;
  if (c === 'PK') return PK_ABROAD.has(co === 'PK' ? cd : co) ? { via: null } : null;
  const range = NARROW.has(c) ? 4800 : 15000;
  if ((co === home || cd === home) && dist <= range) return { via: null };
  if (!hub || o === hub || d === hub) return null;
  const l1 = km(o, hub), l2 = km(hub, d);
  if (l1 > range || l2 > range || l1 + l2 > dist * 1.45 + 600) return null; // too long a detour
  return { via: hub };
}
function carriersFor(o, d) {
  const dom = country(o) === 'PK' && country(d) === 'PK';
  const pool = dom ? ['PK', 'PA', 'ER', 'PF', '9P'] : ['EK', 'QR', 'EY', 'TK', 'PK', 'FZ', 'SV', 'G9', 'GF', 'WY', 'PA', 'ER', 'PF', '9P'];
  return pool.filter((c) => routing(c, o, d));
}

function slice(r, c, o, d, date, cabin) {
  const route = routing(c, o, d) || { via: null };
  const fleet = FLEET[c] || ['A320'];
  const t = `${pad(Math.floor(r() * 24))}:${pad(Math.floor(r() * 12) * 5)}`;
  const seg = (a, b, depLocal) => {
    const dist = km(a, b), m = blockMin(dist) + Math.floor(r() * 12);
    const ac = dist > 4500 ? fleet[fleet.length > 1 ? 1 + Math.floor(r() * (fleet.length - 1)) : 0] : fleet[0];
    return { carrier: c, carrierName: CARRIERS[c] || c, flightNumber: `${c}${100 + Math.floor(r() * 800)}`, origin: a, destination: b,
      departAt: depLocal, arriveAt: localArrive(depLocal, tzOf(a), m, tzOf(b)), durationMin: m, cabin, bookingClass: 'Y', aircraft: ac };
  };
  const segs = [];
  const first = seg(o, route.via || d, `${date}T${t}`);
  segs.push(first);
  if (route.via) segs.push(seg(route.via, d, addLocal(first.arriveAt, 75 + Math.floor(r() * 30) * 5)));
  const f = segs[0], l = segs[segs.length - 1];
  const total = Math.round((Date.parse(l.arriveAt + ':00Z') - tzOf(d) * 3600e3 - (Date.parse(f.departAt + ':00Z') - tzOf(o) * 3600e3)) / 60000);
  return { origin: o, destination: d, departAt: f.departAt, arriveAt: l.arriveAt, durationMin: total, stops: segs.length - 1, segments: segs, _c: c, _km: km(o, d) };
}

const offers = new Map();
const HOLD = 30 * 60 * 1000; // fares, rooms and tours are held for 30 minutes (the app shows a countdown)
function search(q) {
  const r = rng(`${q.legs.map((l) => l.origin + l.destination + l.date).join('')}${q.cabin}`);
  const cab = String(q.cabin || 'economy').toLowerCase().replace(/\s+/g, '_');
  const mult = { economy: 1, premium_economy: 1.6, premiumeconomy: 1.6, business: 3.2, first: 5 }[cab] || 1;
  const CAB_LABEL = { premium_economy: 'Premium Economy', premiumeconomy: 'Premium Economy', business: 'Business', first: 'First' };
  const L0 = q.legs[0];
  let pool = carriersFor(L0.origin, L0.destination).filter((c) => q.legs.every((l) => routing(c, l.origin, l.destination)));
  if (!pool.length) pool = carriersFor(L0.origin, L0.destination);
  if (!pool.length) pool = ['EK', 'QR', 'TK'].filter((c) => HUB[c] !== L0.origin && HUB[c] !== L0.destination);
  const n = Math.min(14, Math.max(6, pool.length * 2));
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = pool[i % pool.length];
    const sl = q.legs.map((l) => slice(r, routing(c, l.origin, l.destination) ? c : pool[0], l.origin, l.destination, l.date, q.cabin));
    const per = sl.reduce((s2, x) => s2 + (x._km * 15 + 13000) * (x.stops ? 0.9 : 1), 0) * (PRICE_LEVEL[c] || 1) * (0.92 + r() * 0.4) * mult;
    const total = Math.round(per * (q.adults + q.children * 0.75 + q.infants * 0.1) / 100) * 100;
    const taxes = Math.round(total * 0.22 / 100) * 100;
    const brands = NARROW.has(c) ? ['Value', 'Flex', 'Extra'] : ['Economy Saver', 'Economy Classic', 'Economy Flex'];
    const bi = Math.floor(r() * 3);
    const o = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2), provider: 'mock', validatingCarrier: c,
      price: { base: total - taxes, taxes, total, currency: 'PKR' },
      slices: sl.map(({ _c, _km, ...x }) => x),
      baggage: cab === 'economy' ? (NARROW.has(c) ? ['20 kg', '30 kg', '40 kg'][bi] : ['25 kg', '30 kg', '35 kg'][bi]) : '40 kg',
      refundable: bi === 2, fareBrand: cab === 'economy' ? brands[bi] : (CAB_LABEL[cab] || 'Economy'),
    };
    offers.set(o.id, { offer: o, query: q, exp: Date.now() + HOLD });
    out.push(o);
  }
  return out.filter((o) => pkLayoverOk(o)).sort((a, b2) => a.price.total - b2.price.total); // connections of under 8 hours only
}
const markup = (t) => round(t * (Number(db.markup.percent) || 0) / 100 + (Number(db.markup.fixed) || 0));
const withMarkup = (o) => { const m = markup(o.price.total); return { ...o, price: { ...o.price, taxes: round(o.price.taxes + m), total: round(o.price.total + m) } }; };
const intl = (o) => o.slices.some((s) => s.segments.some((g) => [g.origin, g.destination].some((c) => AP.get(c)?.countryCode !== 'PK')));

// ---------- views (same shapes as the real server) ----------
const bookingView = (b) => ({ ref: b.ref, status: b.status, pnr: b.pnr, provider: 'mock', offer: b.offer, passengers: b.passengers, contact: b.contact, total: b.total, currency: b.currency, ticketNumbers: b.tickets || [], timeLimit: b.timeLimit, createdAt: b.created_at, updatedAt: b.updated_at });
const product = (pid) => db.products.find((p) => p.id === Number(pid));
function appView(a, detail = true) {
  const v = { packageRef: a.package_id ? db.packages.find((k) => k.id === a.package_id)?.ref || null : null, ref: a.ref, status: a.status, amount: a.amount, currency: a.currency, product: product(a.product_id) || null, applicant: a.applicant, travel: a.travel, createdAt: a.created_at, updatedAt: a.updated_at };
  if (detail) {
    v.documents = db.docs.filter((d) => d.application_id === a.id);
    v.messages = db.messages.filter((m) => m.item_id === a.id).map((m) => ({ ...m, author_name: db.users.find((u) => u.id === m.author_id)?.name }));
    v.payments = db.payments.filter((p) => p.item_type === 'visa' && p.item_id === a.id).map(payView);
  }
  return v;
}
const payView = (p) => ({ ref: p.ref, itemType: p.item_type, method: p.method, amount: p.amount, currency: p.currency, status: p.status, createdAt: p.created_at, created_at: p.created_at });
const ITEMS = {
  booking: { list: () => db.bookings, due: 'pending_payment', paid: 'paid', amount: (x) => x.total },
  visa: { list: () => db.apps, due: 'awaiting_payment', paid: 'submitted', amount: (x) => x.amount },
  hotel: { list: () => db.hotels, due: 'pending_payment', paid: 'paid', amount: (x) => x.total },
  insurance: { list: () => db.policies, due: 'pending_payment', paid: 'paid', amount: (x) => x.amount },
  package: { list: () => db.packages, due: 'pending_payment', paid: 'paid', amount: (x) => pkDue(x) },
  transport: { list: () => db.transport, due: 'pending_payment', paid: 'confirmed', amount: (x) => x.amount },
};
// A tour that needs a visa is paid in two stages: visa and travel insurance first, the balance once the visa is approved
const PK_DUE = ['visa_payment_pending', 'visa_approved', 'pending_payment'];
const pkDue = (k) => { const plan = k.package?.payPlan || { first: k.total, balance: 0 }; return k.status === 'visa_payment_pending' ? plan.first : k.status === 'visa_approved' ? plan.balance : k.total; };
const itemOf = (p) => ITEMS[p.item_type]?.list().find((x) => x.id === p.item_id);
const payAdmin = (p) => ({ ...payView(p), itemRef: itemOf(p)?.ref, customer: pub(db.users.find((u) => u.id === p.user_id)), details: p.details || {} });
const customer = (uid) => { const u = db.users.find((x) => x.id === uid); return u && { id: u.id, name: u.name, email: u.email, phone: u.phone }; };
const adminBooking = (b) => ({ ...bookingView(b), id: b.id, customer: customer(b.user_id), adminNotes: b.notes, baseAmount: b.base, markupAmount: b.markup, providerData: {} });

function markPaid(p) {
  if (p.status === 'paid') return p;
  p.status = 'paid'; p.updated_at = now();
  const it = itemOf(p), def = ITEMS[p.item_type];
  if (it && p.item_type === 'package') {
    // visa and insurance paid → application in process with an application number; balance (or a tour without a visa) paid → paid
    if (it.status === 'visa_payment_pending') { it.status = 'visa_processing'; it.package.applicationNo ||= ref('APP'); }
    else if (['visa_approved', 'pending_payment', 'payment_review'].includes(it.status)) it.status = 'paid';
    it.updated_at = now();
    db.apps.filter((a) => a.package_id === it.id && a.status === 'package_pending').forEach((a) => { a.status = 'submitted'; a.updated_at = now(); });
  } else if (it && [def.due, 'payment_review'].includes(it.status)) it.status = def.paid;
  return p;
}
function markFailed(p) {
  if (p.status === 'paid') return p;
  p.status = 'failed';
  const it = itemOf(p);
  if (it && it.status === 'payment_review') it.status = ITEMS[p.item_type].due;
  return p;
}
function storeFile(body) {
  if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(body.mime)) fail(400, 'Only PDF, JPG, PNG or WEBP files are accepted.');
  const key = String(id());
  files.set(key, { mime: body.mime, data: body.data });
  return { stored: key, filename: String(body.filename || 'document').slice(0, 120), mime: body.mime, size: Math.round((body.data || '').length * 0.75) };
}
const req = (v, name) => { if (v == null || String(v).trim() === '') fail(400, `${name} is a mandatory field.`); return String(v).trim(); };

// ---------- routes ----------
const R = [];
const on = (m, p, fn) => R.push([m, new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn]);
const me = (c) => c.user || fail(401, 'Authentication required. Please log in to continue.');
const staff = (c) => { const u = me(c); if (!['staff', 'admin'].includes(u.role)) fail(403, 'Access restricted to authorised staff.'); return u; };

const METHOD_INFO = {
  bank_transfer: { id: 'bank_transfer', label: 'Bank Transfer', description: 'Remit the amount to the designated bank account and submit the transaction ID for verification.', kind: 'manual' },
  crypto: { id: 'crypto', label: 'Crypto (BTC, ETH, SOL, XRP)', description: 'Send Bitcoin, Ethereum, Solana or XRP and submit the transaction hash for verification. A 2% crypto fee is added.', kind: 'manual', surcharge: 0.02 },
  mock: { id: 'mock', label: 'Test Payment', description: 'For testing purposes only. No funds are charged.', kind: 'test' },
};
// Must match server/providers/payments/crypto.js exactly (tests/crypto.test.js checks it)
const CRYPTO_COINS = [
  { id: 'btc', name: 'Bitcoin', code: 'BTC', network: 'Bitcoin', address: '14FxGNoooJrCKXKV5dyJwMh9RDkjkh3PKb',
    warning: 'Send BTC on the Bitcoin network only. BTC sent on BSC, Lightning or any other network will not arrive.' },
  { id: 'eth', name: 'Ethereum', code: 'ETH', network: 'Ethereum (ERC20)', address: '0x3e783d71afb9552497b095cb8b18e9626e338306',
    warning: 'Send ETH on Ethereum (ERC20) only. Do not use Base, Arbitrum, BSC or any other network.' },
  { id: 'sol', name: 'Solana', code: 'SOL', network: 'Solana', address: '5ALFRSiUoK9zy4Vs2zUK5NSpEsdFq77LenHa2BsHmXAM',
    warning: 'Send SOL on the Solana network only. Solana addresses are case-sensitive: copy the address rather than typing it.' },
  { id: 'xrp', name: 'XRP', code: 'XRP', network: 'XRP Ledger', address: 'rNxp4h8apvRis6mJf9Sh8C6iRxfrDWN7AV', memo: '504834965',
    warning: 'Enter both the address and the memo (destination tag) 504834965. A payment without the correct memo may be lost.' },
];
const iget = (id) => { const sec = INTEGRATIONS.find((x) => x.id === id); const saved = (db.integ || {})[id] || {}; return Object.fromEntries(sec.fields.map((f) => [f.key, saved[f.key] !== undefined && saved[f.key] !== '' ? saved[f.key] : f.def || ''])); };
const enabledMethods = () => String(iget('payments').methods).split(',').filter((m) => METHOD_INFO[m]).map((m) => METHOD_INFO[m]);
on('GET', '/api/config', () => ({ appName: 'My Travel Pass', currency: 'PKR', support: SITE.support, agency: SITE.agency, airlineLogoUrl: SITE.airlineLogoUrl || '', fx: SITE.fx || null, flightProvider: 'mock', demoMode: true, hotelProvider: 'mock', hotelDemo: true, paymentMethods: enabledMethods() }));
on('GET', '/api/me', (c) => ({ user: pub(c.user) }));
on('POST', '/api/auth/register', (c) => {
  const b = c.body; const email = String(b.email || '').trim().toLowerCase();
  if (String(b.name || '').trim().length < 2) fail(400, 'Name is too short');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fail(400, 'Please enter a valid email address.');
  if (String(b.password || '').length < 8) fail(400, 'The password must contain at least 8 characters.');
  if (db.users.some((u) => u.email === email)) fail(409, 'An account is already registered with this email address.');
  const u = { id: id(), name: b.name.trim(), email, phone: b.phone || '', password: b.password, role: 'customer', created_at: now() };
  db.users.push(u); return { user: pub(u), token: String(u.id) };
});
on('POST', '/api/auth/login', (c) => {
  const u = db.users.find((x) => x.email === String(c.body.email || '').trim().toLowerCase());
  if (!u || u.password !== c.body.password) fail(401, 'The email address or password entered is incorrect.');
  return { user: pub(u), token: String(u.id) };
});
on('POST', '/api/auth/logout', () => ({ ok: true }));
on('PATCH', '/api/me', (c) => { const u = db.users.find((x) => x.id === me(c).id); u.name = req(c.body.name, 'Name'); u.phone = c.body.phone || ''; return { user: pub(u) }; });
on('POST', '/api/me/password', (c) => {
  const u = db.users.find((x) => x.id === me(c).id);
  if (u.password !== c.body.currentPassword) fail(400, 'The current password entered is incorrect.');
  if (String(c.body.newPassword || '').length < 8) fail(400, 'The new password must contain at least 8 characters.');
  u.password = c.body.newPassword; return { ok: true, token: String(u.id) };
});
on('DELETE', '/api/me', (c) => {
  const u = db.users.find((x) => x.id === me(c).id);
  if (u.password !== c.body.password) fail(400, 'The password entered is incorrect.');
  if (u.role === 'admin') fail(400, 'Administrator accounts cannot be closed through the application.');
  Object.assign(u, { name: 'Deleted user', email: `deleted-${u.id}@deleted.invalid`, phone: '', password: Math.random().toString(36) }); return { ok: true };
});

on('GET', '/api/airports', (c) => {
  const s = (c.query.get('q') || '').trim().toLowerCase();
  if (!s) return { airports: AIRPORTS.slice(0, 10) };
  const sc = AIRPORTS.map((a) => [a.code.toLowerCase() === s ? 100 : a.city.toLowerCase().startsWith(s) ? 80 : a.code.toLowerCase().startsWith(s) ? 70 : a.name.toLowerCase().includes(s) ? 50 : a.country.toLowerCase().startsWith(s) ? 40 : 0, a]).filter((x) => x[0]);
  return { airports: sc.sort((a, b) => b[0] - a[0]).slice(0, 10).map((x) => x[1]) };
});
on('POST', '/api/flights/search', (c) => {
  const b = c.body;
  const multi = Array.isArray(b.legs) && b.legs.length > 0;
  let legs = multi ? b.legs.map((l) => ({ origin: l.origin, destination: l.destination, date: l.date })) : [{ origin: b.origin, destination: b.destination, date: b.departDate }];
  if (!multi && b.returnDate) legs.push({ origin: b.destination, destination: b.origin, date: b.returnDate });
  if (multi && (legs.length < 2 || legs.length > 6)) fail(400, 'A multi-city itinerary must contain between two (2) and six (6) flight segments.');
  legs.forEach((l, i) => {
    const n = legs.length > 1 ? ` (flight ${i + 1})` : '';
    if (l.origin === l.destination) fail(400, `Origin and destination cannot be the same${n}.`);
    if (!l.date || l.date < today()) fail(400, `Please select a travel date from today onwards${n}.`);
    if (i > 0 && l.date < legs[i - 1].date) fail(400, multi ? `Segment ${i + 1} cannot depart before segment ${i}.` : 'The return date must be after the departure date.');
  });
  const q = { tripType: multi ? 'multi' : legs.length === 2 ? 'return' : 'oneway', legs, origin: legs[0].origin, destination: multi ? legs[legs.length - 1].destination : legs[0].destination, departDate: legs[0].date, returnDate: !multi && legs[1] ? legs[1].date : null, adults: Number(b.adults || 1), children: Number(b.children || 0), infants: Number(b.infants || 0), cabin: b.cabin || 'Economy' };
  return { query: q, offers: search(q).map(withMarkup), provider: 'mock', heldUntil: new Date(Date.now() + HOLD).toISOString() };
});
on('POST', '/api/flights/offers/:id/price', (c) => {
  const hit = offers.get(c.params.id); if (!hit || hit.exp < Date.now()) fail(410, 'This fare is no longer held. Please perform a new search.');
  return { offer: withMarkup(hit.offer), query: hit.query, priceChanged: false, international: intl(hit.offer), heldUntil: new Date(hit.exp).toISOString() };
});
on('POST', '/api/bookings', (c) => {
  const u = me(c);
  const hit = offers.get(String(c.body.offerId)) || fail(410, 'This fare is no longer valid. Please perform a new search.');
  const pax = c.body.passengers || [];
  pax.forEach((p, i) => { ['firstName', 'lastName', 'birthDate'].forEach((k) => req(p[k], `Passenger ${i + 1} ${k.replace(/[A-Z]/, (m) => ' ' + m.toLowerCase())}`)); if (intl(hit.offer)) { req(p.passportNumber, `Passenger ${i + 1} passport number`); req(p.passportExpiry, `Passenger ${i + 1} passport expiry`); } });
  const ct = c.body.contact || {}; req(ct.name, 'Contact name'); req(ct.email, 'Contact email'); req(ct.phone, 'Contact phone');
  const m = markup(hit.offer.price.total);
  const b = { id: id(), ref: ref('TPF'), user_id: u.id, status: 'pending_payment', pnr: ref('X').slice(2), offer: withMarkup(hit.offer), passengers: pax.map((p) => ({ ...p, firstName: p.firstName.trim(), lastName: p.lastName.trim(), passportNumber: p.passportNumber?.toUpperCase() })), contact: ct,
    base: hit.offer.price.total, markup: m, total: round(hit.offer.price.total + m), currency: 'PKR', timeLimit: new Date(Date.now() + 86400000).toISOString(), created_at: now(), updated_at: now(), tickets: [] };
  db.bookings.push(b); return { booking: bookingView(b) };
});
on('GET', '/api/bookings', (c) => ({ bookings: db.bookings.filter((b) => b.user_id === me(c).id).reverse().map(bookingView) }));
on('GET', '/api/bookings/:ref', (c) => {
  const b = db.bookings.find((x) => x.ref === c.params.ref && x.user_id === me(c).id) || fail(404, 'No booking was found with this reference.');
  return { booking: bookingView(b), payments: db.payments.filter((p) => p.item_type === 'booking' && p.item_id === b.id).reverse().map(payView) };
});

on('GET', '/api/visa/products', () => ({ products: db.products.filter((p) => p.active).sort((a, b) => a.sort - b.sort) }));
on('GET', '/api/visa/immigration', () => ({ types: IMMIGRATION_TYPES, programs: IMMIGRATION_PROGRAMS }));
on('GET', '/api/visa/products/:id', (c) => { const product = db.products.find((p) => p.id === Number(c.params.id) && p.active) || fail(404, 'The requested visa was not found.'); return { product, generalNotes: product.countryCode === 'PK' ? [] : VISA_GENERAL_NOTES }; });
on('POST', '/api/visa/applications', (c) => {
  const u = me(c); const p = product(c.body.productId) || fail(404, 'This visa service is currently unavailable.');
  const a = c.body.applicant || {}; const t = c.body.travel || {};
  ['fullName', 'birthDate', 'passportNumber', 'passportExpiry', 'email', 'phone'].forEach((k) => req(a[k], k));
  req(t.travelDate, 'Travel date');
  const app = { id: id(), ref: ref('TPV'), user_id: u.id, product_id: p.id, status: 'awaiting_payment', applicant: { ...a, passportNumber: a.passportNumber.toUpperCase() }, travel: t, amount: p.fee, currency: p.currency, created_at: now(), updated_at: now() };
  db.apps.push(app); return { application: appView(app) };
});
on('GET', '/api/visa/applications', (c) => ({ applications: db.apps.filter((a) => a.user_id === me(c).id).reverse().map((a) => appView(a, false)) }));
const myApp = (c) => db.apps.find((a) => a.ref === c.params.ref && a.user_id === me(c).id) || fail(404, 'No application was found with this reference.');
on('GET', '/api/visa/applications/:ref', (c) => ({ application: appView(myApp(c)) }));
on('POST', '/api/visa/applications/:ref/documents', (c) => {
  const a = myApp(c); const f = storeFile(c.body);
  db.docs.push({ id: id(), application_id: a.id, doc_type: req(c.body.docType, 'Document type'), filename: f.filename, stored_name: f.stored, mime: f.mime, size: f.size, uploaded_by: 'customer', created_at: now() });
  if (a.status === 'documents_required') a.status = 'in_review';
  return { application: appView(a) };
});
on('DELETE', '/api/visa/applications/:ref/documents/:id', (c) => { const a = myApp(c); db.docs = db.docs.filter((d) => !(d.id === Number(c.params.id) && d.application_id === a.id && d.uploaded_by === 'customer')); return { application: appView(a) }; });
on('POST', '/api/visa/applications/:ref/messages', (c) => { const a = myApp(c); db.messages.push({ id: id(), item_id: a.id, author_id: me(c).id, author_role: 'customer', body: req(c.body.body, 'Message'), created_at: now() }); return { application: appView(a) }; });
on('POST', '/api/visa/applications/:ref/cancel', (c) => { const a = myApp(c); if (a.package_id) fail(400, 'This application forms part of a tour and cannot be withdrawn separately. Cancel the tour order instead.'); if (a.status !== 'awaiting_payment') fail(400, 'Only applications pending payment can be withdrawn.'); a.status = 'cancelled'; return { application: appView(a) }; });

on('GET', '/api/payments/methods', () => ({ methods: routes('GET', '/api/config').paymentMethods }));
on('POST', '/api/payments', (c) => {
  const u = me(c); const type = c.body.itemType;
  const def = ITEMS[type] || fail(400, 'The item to be paid is not recognised.');
  const it = def.list().find((x) => x.ref === c.body.itemRef && x.user_id === u.id) || fail(404, 'No booking was found with this reference.');
  if (!(type === 'package' ? PK_DUE.includes(it.status) : it.status === def.due) || !(def.amount(it) > 0)) fail(400, 'No payment is due for this item.');
  { const by = (type === 'package' || (type === 'hotel' && it.kind === 'online')) ? payByOf(it.created_at, it.status) : null;
    if (by && Date.parse(by) < Date.now()) fail(410, 'The prices for this booking were held for 30 minutes and have now been released. Please book again to see the current prices.'); }
  if (!enabledMethods().some((m) => m.id === c.body.method)) fail(400, 'The selected payment method is not available.');
  const base = def.amount(it), fee = c.body.method === 'crypto' ? Math.round(base * 0.02 * 100) / 100 : 0;
  const p = { id: id(), ref: ref('PAY', 8), user_id: u.id, item_type: type, item_id: it.id, method: c.body.method, amount: Math.round((base + fee) * 100) / 100, currency: it.currency, status: 'pending', created_at: now() };
  db.payments.push(p);
  if (!enabledMethods().some((m) => m.id === p.method)) fail(400, 'The selected payment method is not available.');
  const action = p.method === 'mock' ? { action: 'test' } : p.method === 'crypto' ? { action: 'crypto', instructions: { coins: CRYPTO_COINS, base, fee, feePercent: 2, amount: p.amount, currency: p.currency, reference: p.ref, note: `Send the equivalent of ${p.currency} ${p.amount} (including the 2% crypto fee) at the time of payment. The booking is confirmed once the payment is verified.` } } : { action: 'manual', instructions: { accountTitle: 'Travel Pass (Pvt) Ltd', bankName: 'Your Bank', accountNumber: '0000-0000000000', iban: 'PK00XXXX0000000000000000', amount: p.amount, currency: p.currency, reference: p.ref, note: `Please quote ${p.ref} as the payment reference. The booking will be confirmed upon verification of payment.` } };
  return { payment: payView(p), action };
});
const myPay = (c) => db.payments.find((p) => p.ref === c.params.ref && p.user_id === me(c).id) || fail(404, 'No payment was found with this reference.');
on('GET', '/api/payments/:ref', (c) => ({ payment: payView(myPay(c)) }));
on('POST', '/api/payments/:ref/test', (c) => { const p = myPay(c); return { payment: payView(c.body.outcome === 'success' ? markPaid(p) : markFailed(p)) }; });
on('POST', '/api/payments/:ref/bank-reference', (c) => {
  const p = myPay(c); if (p.status !== 'pending') fail(400, 'Payment details have already been submitted for this transaction.');
  p.details = { transactionId: req(c.body.transactionId, 'Transaction ID'), paidFrom: c.body.paidFrom || '' };
  if (c.body.slip) p.details.slip = storeFile(c.body.slip);
  p.status = 'review';
  const it = itemOf(p); if (it && p.item_type !== 'package') it.status = 'payment_review';
  return { payment: payView(p) };
});

// admin
on('GET', '/api/admin/stats', (c) => {
  staff(c); const open = ['submitted', 'in_review', 'documents_required', 'processing'];
  const paid = db.payments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0);
  return { bookings: { total: db.bookings.length, awaitingTicket: db.bookings.filter((b) => b.status === 'paid').length, pendingPayment: db.bookings.filter((b) => ['pending_payment', 'payment_review'].includes(b.status)).length },
    visa: { total: db.apps.length, open: db.apps.filter((a) => open.includes(a.status)).length, newToday: db.apps.filter((a) => a.created_at.slice(0, 10) === new Date().toISOString().slice(0, 10)).length },
    hotels: { total: db.hotels.length, toConfirm: db.hotels.filter((h) => h.status === 'paid').length, toQuote: db.hotels.filter((h) => h.status === 'quote_requested').length },
    insurance: { total: db.policies.length, toIssue: db.policies.filter((t) => t.status === 'paid').length },
    packages: { total: db.packages.length, toConfirm: db.packages.filter((k) => ['paid', 'in_progress', 'visa_processing'].includes(k.status)).length },
    paymentsToReview: db.payments.filter((p) => p.status === 'review').length, revenue30d: paid ? [{ currency: 'PKR', amount: paid }] : [], customers: db.users.filter((u) => u.role === 'customer').length, provider: 'Demo flights (sample data)', hotelProvider: 'Demo hotels' };
});
const match = (q, ...fields) => !q || fields.some((f) => String(f || '').toLowerCase().includes(q.toLowerCase()));
on('GET', '/api/admin/bookings', (c) => { staff(c); const st = c.query.get('status'), q = c.query.get('q');
  return { bookings: db.bookings.filter((b) => (!st || b.status === st) && match(q, b.ref, b.pnr, customer(b.user_id)?.email, customer(b.user_id)?.name)).reverse().map(adminBooking) }; });
const getB = (r) => db.bookings.find((b) => b.ref === r) || fail(404, 'No booking was found with this reference.');
on('GET', '/api/admin/bookings/:ref', (c) => { staff(c); const b = getB(c.params.ref); return { booking: adminBooking(b), payments: db.payments.filter((p) => p.item_type === 'booking' && p.item_id === b.id).map(payAdmin) }; });
on('PATCH', '/api/admin/bookings/:ref', (c) => {
  staff(c); const b = getB(c.params.ref);
  if (Array.isArray(c.body.ticketNumbers)) b.tickets = c.body.ticketNumbers;
  if (c.body.status === 'ticketed' && !b.tickets.length) fail(400, 'Add the ticket numbers before marking as ticketed');
  if (c.body.status) b.status = c.body.status;
  if (c.body.adminNotes !== undefined) b.notes = c.body.adminNotes;
  return { booking: adminBooking(b) };
});
on('POST', '/api/admin/bookings/:ref/ticket', (c) => { staff(c); const b = getB(c.params.ref); if (b.status !== 'paid') fail(400, 'Only paid bookings can be ticketed');
  b.tickets = b.passengers.map(() => '176' + String(Math.floor(Math.random() * 1e10)).padStart(10, '0')); b.status = 'ticketed'; return { booking: adminBooking(b) }; });
on('POST', '/api/admin/bookings/:ref/cancel', (c) => { staff(c); const b = getB(c.params.ref); b.status = 'cancelled'; return { booking: adminBooking(b) }; });
on('GET', '/api/admin/visa', (c) => { staff(c); const st = c.query.get('status'), q = c.query.get('q');
  return { applications: db.apps.filter((a) => (!st || a.status === st) && match(q, a.ref, a.applicant.fullName, customer(a.user_id)?.email)).reverse().map((a) => ({ ...appView(a, false), customer: customer(a.user_id) })) }; });
const getA = (r) => db.apps.find((a) => a.ref === r) || fail(404, 'No application was found with this reference.');
on('GET', '/api/admin/visa/:ref', (c) => { staff(c); const a = getA(c.params.ref); const v = appView(a); v.payments = db.payments.filter((p) => p.item_type === 'visa' && p.item_id === a.id).map(payAdmin); v.customer = customer(a.user_id); return { application: v }; });
const LABEL = { submitted: 'Submitted', in_review: 'Under Review', documents_required: 'Documents Required', processing: 'In Process', approved: 'Approved', rejected: 'Rejected', cancelled: 'Withdrawn', awaiting_payment: 'Payment Pending', payment_review: 'Payment Under Verification', package_pending: 'Awaiting Package Payment' };
on('PATCH', '/api/admin/visa/:ref', (c) => { const u = staff(c); const a = getA(c.params.ref); a.status = c.body.status; a.updated_at = now();
  db.messages.push({ id: id(), item_id: a.id, author_id: u.id, author_role: 'staff', body: `Application status updated to: ${LABEL[a.status]}.${c.body.message ? ' ' + c.body.message : ''}`, created_at: now() }); return { ok: true }; });
on('POST', '/api/admin/visa/:ref/messages', (c) => { const u = staff(c); const a = getA(c.params.ref); db.messages.push({ id: id(), item_id: a.id, author_id: u.id, author_role: 'staff', body: req(c.body.body, 'Message'), created_at: now() }); return { ok: true }; });
on('POST', '/api/admin/visa/:ref/documents', (c) => { staff(c); const a = getA(c.params.ref); const f = storeFile(c.body);
  db.docs.push({ id: id(), application_id: a.id, doc_type: c.body.docType || 'issued_visa', filename: f.filename, stored_name: f.stored, mime: f.mime, size: f.size, uploaded_by: 'staff', created_at: now() }); return { ok: true }; });
on('GET', '/api/admin/payments', (c) => { staff(c); const st = c.query.get('status'); return { payments: db.payments.filter((p) => !st || p.status === st).reverse().map(payAdmin) }; });
const getP = (r) => db.payments.find((p) => p.ref === r) || fail(404, 'No payment was found with this reference.');
on('POST', '/api/admin/payments/:ref/approve', (c) => { staff(c); return { payment: payAdmin(markPaid(getP(c.params.ref))) }; });
on('POST', '/api/admin/payments/:ref/reject', (c) => { staff(c); return { payment: payAdmin(markFailed(getP(c.params.ref))) }; });
on('GET', '/api/admin/visa-products', (c) => { staff(c); return { products: [...db.products].sort((a, b) => a.sort - b.sort) }; });
const prodIn = (b, p) => Object.assign(p, { country: req(b.country, 'Country'), countryCode: req(b.countryCode, 'Country code'), flag: b.flag, visaType: req(b.visaType, 'Visa type'), processingDays: b.processingDays, validity: b.validity, stay: b.stay, fee: Number(b.fee) || 0, currency: b.currency || 'PKR',
  requirements: (b.requirements || []).map((r) => ({ key: r.key || r.label.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40), label: r.label, required: r.required !== false, details: (r.details || []).filter(Boolean) })), notes: (b.notes || []).filter(Boolean), description: b.description, active: b.active !== false, sort: Number(b.sort) || 0 });
on('POST', '/api/admin/visa-products', (c) => { staff(c); const p = prodIn(c.body, { id: id() }); db.products.push(p); return { product: p }; });
on('PUT', '/api/admin/visa-products/:id', (c) => { staff(c); const p = product(c.params.id) || fail(404, 'Not found'); return { product: prodIn(c.body, p) }; });
on('GET', '/api/admin/settings', (c) => { staff(c); return { markup: db.markup, hotelMarkup: db.hotelMarkup }; });
// Accounts (administrators only): the same shape as the server's /api/admin/accounts
const AREA_LABELS = { bookings: 'Flights', hotels: 'Hotels', tours: 'Tours', visa_visit: 'Visit visas', visa_student: 'Student visas', immigration: 'Immigration', insurance: 'Insurance', payments: 'Payments', accounts: 'Accounts', content: 'Partnerships and careers' };
const permOf = (c, area) => { const u = staff(c); if (u.role !== 'admin' && !(u.perms || []).includes(area)) fail(403, 'Your account does not have access to this area.'); return u; };
const vendorId = (id) => 'V-' + String(id).padStart(4, '0');
const vInv = () => (db.vendorInvoices ||= []);
const vView = (i, withVendor) => { const u = db.users.find((x) => x.id === i.vendor_user_id); return { id: i.id, invoiceNo: i.invoiceNo, amount: i.amount, currency: i.currency, note: i.note, status: i.status, reviewNote: i.reviewNote, filename: i.file.filename, createdAt: i.createdAt, reviewedAt: i.reviewedAt, ...(withVendor ? { vendorId: vendorId(i.vendor_user_id), vendorName: u?.name, vendorEmail: u?.email } : {}) }; };
const vendor = (c) => { const u = me(c); if (u.role !== 'vendor') fail(403, 'This page is for vendor accounts.'); return u; };
const adminOnly = (c) => { const u = staff(c); if (u.role !== 'admin') fail(403, 'Access restricted to administrators.'); return u; };
const acct = () => (db.acct = db.acct || { tax: { rate: 5, basis: 'margin' }, payments: [], seq: 1 });
const acctPayments = () => [...acct().payments].reverse();
on('GET', '/api/admin/accounts', (c) => { permOf(c, 'accounts');
  const SUP = { mystifly: 'Mystifly', travelport: 'Travelport', duffel: 'Duffel', hotelbeds: 'Hotelbeds', manual: 'Direct hotel quotation', mock: 'Sample supplier' };
  const row = (type, x, cost) => ({ supplier: acct().suppliers?.[x.ref] || SUP[x.provider] || (x.provider ? String(x.provider) : 'Unassigned'), type, ref: x.ref, status: x.status, date: String(x.created_at || '').slice(0, 10), currency: x.currency || 'PKR', total: Number(x.total) || 0, cost });
  const sales = [...db.bookings.map((b) => row('Flight', b, Number(b.base) || 0)), ...db.hotels.map((h) => row('Hotel', h, Number(h.base) || 0)), ...db.packages.map((k) => row('Tour', { ...k, total: k.total ?? pkDue(k) }, null))];
  const bills = vInv().filter((i) => ['approved', 'paid'].includes(i.status)).map((i) => { const u = db.users.find((x) => x.id === i.vendor_user_id); return { ref: i.invoiceNo, head: `${u?.name} (${vendorId(i.vendor_user_id)})`, amount: i.amount, currency: i.currency, date: String(i.createdAt).slice(0, 10), status: i.status }; });
  return { sales, payments: acctPayments(), tax: acct().tax, bills, currency: 'PKR' }; });
on('PUT', '/api/admin/accounts/supplier', (c) => { permOf(c, 'accounts'); const a = acct(); a.suppliers = a.suppliers || {}; const ref = req(c.body.ref, 'Reference'); const n = String(c.body.supplier || '').trim().slice(0, 60); if (n) a.suppliers[ref] = n; else delete a.suppliers[ref]; return { ok: true }; });
on('PUT', '/api/admin/accounts/tax', (c) => { adminOnly(c); const rate = Number(c.body.rate); if (!(rate >= 0 && rate <= 25)) fail(400, 'Tax rate must be between 0 and 25%'); if (!['margin', 'full'].includes(c.body.basis)) fail(400, 'Choose whether tax applies to the service charge or the full price'); acct().tax = { rate, basis: c.body.basis }; return { tax: acct().tax }; });
on('POST', '/api/admin/accounts/payments', (c) => { permOf(c, 'accounts'); const kind = c.body.kind, amount = Number(c.body.amount), ref = String(c.body.ref || '').trim();
  if (!['supplier', 'supplier_head', 'tax'].includes(kind)) fail(400, 'Payment type must be supplier, supplier_head or tax'); if (!(amount > 0)) fail(400, 'Enter an amount above zero'); if (!ref) fail(400, 'Enter the booking reference');
  const a = acct(); a.payments.push({ id: a.seq++, kind, ref, amount: round(amount), note: String(c.body.note || '').slice(0, 200) || null, paid_at: /^\d{4}-\d{2}-\d{2}$/.test(c.body.paidAt || '') ? c.body.paidAt : now().slice(0, 10) }); return { payments: acctPayments() }; });
on('DELETE', '/api/admin/accounts/payments/:id', (c) => { permOf(c, 'accounts'); const a = acct(); a.payments = a.payments.filter((p) => p.id !== Number(c.params.id)); return { payments: acctPayments() }; });
on('PUT', '/api/admin/settings', (c) => { staff(c); const m = c.body.markup || {}; if (!(m.percent >= 0 && m.percent <= 50) || !(m.fixed >= 0)) fail(400, 'Markup must be 0–50% and a non-negative fixed amount'); db.markup = { percent: m.percent, fixed: m.fixed }; const hm = c.body.hotelMarkup; if (hm) { if (!(hm.percent >= 0 && hm.percent <= 50) || !(hm.fixed >= 0)) fail(400, 'Hotel markup must be 0–50% and a non-negative fixed amount'); db.hotelMarkup = { percent: hm.percent, fixed: hm.fixed }; } return { markup: db.markup, hotelMarkup: db.hotelMarkup }; });
on('GET', '/api/admin/alerts', (c) => { const u = staff(c); const can = (area) => u.role === 'admin' || (u.perms || []).includes(area); const items = [];
  const add = (area, kind, ref, label, link, at) => { if (can(area)) items.push({ key: `${kind}:${ref}`, area, ref, label, link, at: String(at || '') }); };
  for (const x of db.bookings.filter((b) => b.status === 'paid')) add('bookings', 'flight', x.ref, `Flight ${x.ref} is paid: issue the ticket`, `/admin/bookings/${x.ref}`, x.created_at);
  for (const x of db.hotels.filter((h) => ['quote_requested', 'paid'].includes(h.status))) add('hotels', 'hotel', x.ref, x.status === 'paid' ? `Hotel ${x.ref} is paid: confirm it` : `Hotel request ${x.ref}: send the quotation`, `/admin/hotels/${x.ref}`, x.created_at);
  for (const x of db.packages.filter((k) => k.status === 'paid')) add('tours', 'tour', x.ref, `Tour ${x.ref} is paid: book the services`, `/admin/packages/${x.ref}`, x.created_at);
  for (const x of db.policies.filter((k) => k.status === 'paid')) add('insurance', 'policy', x.ref, `Insurance ${x.ref} is paid: issue the policy`, `/admin/insurance/${x.ref}`, x.created_at);
  for (const x of db.payments.filter((k) => k.status === 'review')) add('payments', 'payment', x.ref, `Payment ${x.ref} needs checking`, '/admin/payments?status=review', x.created_at);
  for (const x of db.apps.filter((k) => k.status === 'submitted')) { const p = db.products.find((q) => q.id === x.product_id); add(p?.universities?.length ? 'visa_student' : 'visa_visit', 'visa', x.ref, `New visa file ${x.ref} is paid: start work`, `/admin/visa/${x.ref}`, x.created_at); }
  for (const x of vInv().filter((k) => k.status === 'submitted')) add('accounts', 'invoice', String(x.id), `Vendor invoice ${x.invoiceNo} from ${db.users.find((q) => q.id === x.vendor_user_id)?.name}: review`, '/admin/vendor-invoices?status=submitted', x.createdAt);
  return { items: items.sort((m, n) => n.at.localeCompare(m.at)) }; });
on('GET', '/api/admin/areas', (c) => { adminOnly(c); return { areas: Object.entries(AREA_LABELS).map(([id, label]) => ({ id, label })) }; });
on('PUT', '/api/admin/users/:id/areas', (c) => { adminOnly(c); const u = db.users.find((x) => x.id === Number(c.params.id)) || fail(404, 'No such user'); if (u.role !== 'staff') fail(400, 'Areas are set only for staff accounts'); const l = [...new Set(c.body.areas || [])]; if (l.some((a) => !AREA_LABELS[a])) fail(400, 'Unknown area'); u.perms = l; return { areas: l }; });
on('GET', '/api/vendor/me', (c) => { const u = vendor(c); return { vendorId: vendorId(u.id), name: u.name }; });
on('GET', '/api/vendor/invoices', (c) => { const u = vendor(c); return { vendorId: vendorId(u.id), invoices: vInv().filter((i) => i.vendor_user_id === u.id).reverse().map((i) => vView(i)) }; });
on('POST', '/api/vendor/invoices', (c) => { const u = vendor(c); const no = req(c.body.invoiceNo, 'Invoice number'); const amount = Number(c.body.amount); if (!(amount > 0)) fail(400, 'Enter the invoice amount'); if (vInv().some((i) => i.vendor_user_id === u.id && i.invoiceNo === no)) fail(409, 'You have already uploaded an invoice with this number.'); const f = storeFile(c.body.file || {}); const i = { id: id(), vendor_user_id: u.id, invoiceNo: no, amount, currency: c.body.currency || 'PKR', note: c.body.note || '', status: 'submitted', file: f, createdAt: now() }; vInv().push(i); return { id: i.id }; });
on('GET', '/api/admin/vendor-invoices', (c) => { permOf(c, 'accounts'); const st = c.query.get('status'); return { invoices: vInv().filter((i) => !st || i.status === st).reverse().map((i) => vView(i, true)) }; });
on('POST', '/api/admin/vendor-invoices/:id/status', (c) => { permOf(c, 'accounts'); const i = vInv().find((x) => x.id === Number(c.params.id)) || fail(404, 'Not found'); if (!['approved', 'rejected', 'paid'].includes(c.body.status)) fail(400, 'Choose approved, rejected or paid'); if (i.status === 'paid') fail(409, 'This invoice is already marked paid.'); if (c.body.status === 'paid' && i.status !== 'approved') fail(409, 'Approve the invoice before marking it paid.'); if (c.body.status === 'rejected' && !c.body.reviewNote) fail(400, 'Tell the vendor why the invoice was rejected'); i.status = c.body.status; i.reviewNote = c.body.reviewNote || ''; i.reviewedAt = now(); if (i.status === 'paid' && i.currency === 'PKR') { const u = db.users.find((x) => x.id === i.vendor_user_id); const a = acct(); a.payments.push({ id: a.seq++, kind: 'supplier_head', ref: `${u?.name} (${vendorId(i.vendor_user_id)})`, amount: i.amount, note: `Invoice ${i.invoiceNo}`, paid_at: now().slice(0, 10) }); } return { ok: true }; });
on('GET', '/api/admin/users', (c) => { staff(c); const q = c.query.get('q'); return { users: db.users.filter((u) => match(q, u.name, u.email)).reverse().map(pub) }; });
on('PATCH', '/api/admin/users/:id', (c) => { staff(c); const u = db.users.find((x) => x.id === Number(c.params.id)) || fail(404, 'Not found'); u.role = c.body.role; return { ok: true }; });

const mask = (v) => (v ? `•••• ${String(v).slice(-4)}` : '');
function describeIntegrations() {
  return INTEGRATIONS.map((sec) => {
    const vals = iget(sec.id); const saved = (db.integ || {})[sec.id] || {};
    return { id: sec.id, group: sec.group, title: sec.title, description: sec.description, icon: sec.icon, testable: !!sec.testable,
      fields: sec.fields.map((f) => ({ key: f.key, label: f.label, type: f.type, options: f.options, help: f.help, advanced: !!f.advanced, optional: !!f.optional || /optional/i.test(f.label), value: f.type === 'secret' ? '' : vals[f.key], isSet: !!vals[f.key], hint: f.type === 'secret' ? mask(vals[f.key]) : undefined, source: saved[f.key] ? 'admin' : 'default' })) };
  });
}
const integPayload = () => ({ sections: describeIntegrations(), activeFlights: 'Demo flights (sample data). Real sources connect on your own server', paymentMethods: enabledMethods().map((m) => m.label) });
on('GET', '/api/admin/integrations', (c) => { staff(c); return integPayload(); });
on('PUT', '/api/admin/integrations/:id', (c) => {
  staff(c); const sec = INTEGRATIONS.find((x) => x.id === c.params.id) || fail(404, 'Unknown integration');
  db.integ = db.integ || {}; const cur = db.integ[sec.id] = db.integ[sec.id] || {};
  for (const f of sec.fields) {
    if (!(f.key in (c.body.values || {}))) continue;
    let v = c.body.values[f.key];
    if (f.type === 'secret' && !v) continue;
    if (f.type === 'multi') v = (Array.isArray(v) ? v : String(v).split(',')).join(',');
    cur[f.key] = String(v ?? '').trim();
  }
  return integPayload();
});
on('POST', '/api/admin/integrations/:id/test', (c) => {
  staff(c);
  if (c.params.id === 'flights') return { ok: true, message: 'Demo mode is on: sample flights are shown and nothing is booked with airlines.' };
  if (c.params.id === 'hotels') return { ok: true, message: 'Demo hotels are active (sample data only). Nothing is booked with hotels.' };
  if (c.params.id === 'ratehawk') return { ok: false, message: "This online demo can't reach RateHawk. On your own server this button checks your RateHawk key ID and API key against the sandbox or live API." };
  return { ok: false, message: "This online demo can't reach outside services. On your own server this button tests the real connection." };
});
on('GET', '/api/admin/system', (c) => {
  staff(c);
  const bytes = new Blob([localStorage.getItem(KEY) || '']).size;
  return { app: { name: 'My Travel Pass', url: location.origin, node: 'Online demo', uptimeSec: Math.round(performance.now() / 1000), startedAt: '' },
    host: { hostname: 'Online demo (runs in your browser)', platform: navigator.platform || 'Browser', cpus: navigator.hardwareConcurrency || 1, memoryMB: 0, freeMemoryMB: 0, loadAvg: [0, 0, 0], container: false },
    storage: { dataDir: 'Browser storage', databaseBytes: bytes, uploads: { bytes: [...files.values()].reduce((s, f) => s + f.data.length * 0.75, 0), files: files.size } },
    counts: { users: db.users.length, bookings: db.bookings.length, hotelBookings: db.hotels.length, insurancePolicies: db.policies.length, visaApplications: db.apps.length, payments: db.payments.length } };
});

// ---------- hotels (demo) ----------
const hotelCache = new Map(), rateCache = new Map();
const rid = () => Math.random().toString(36).slice(2, 12);
const hmk = (t) => round(t * (Number(db.hotelMarkup?.percent) || 0) / 100 + (Number(db.hotelMarkup?.fixed) || 0));
const nightsOf = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const pubRate = (r, q) => { const total = round(r.price.total + hmk(r.price.total)); const { providerData, key, ...rest } = r; return { ...rest, price: { total, perNight: round(total / (q.nights || 1)), currency: r.price.currency } }; };
const pubHotel = (h, q, rooms = true) => { const { code, rooms: rs, ...rest } = h; const o = { ...rest, minPrice: round(h.minPrice + hmk(h.minPrice)) }; if (rooms) o.rooms = rs.map((r) => ({ name: r.name, rates: r.rates.map((x) => pubRate(x, q)) })); else o.boards = [...new Set(rs.flatMap((r) => r.rates.map((x) => x.board)))]; return o; };
const pubQuery = (q) => ({ city: q.city, cityName: q.cityInfo.city, country: q.cityInfo.country, checkIn: q.checkIn, checkOut: q.checkOut, nights: q.nights, rooms: q.rooms, adults: q.adults, children: q.children, childAges: q.childAges });
const TITLES = ['MR', 'MRS', 'MS', 'MISS', 'MSTR'];
const guestOf = (g = {}, n) => {
  if (!TITLES.includes(g.title)) fail(400, `${n}: please select a title.`);
  const firstName = req(g.firstName, `${n} given name(s)`), lastName = req(g.lastName, `${n} surname`);
  if (!/^[A-Za-z][A-Za-z '\-]*$/.test(firstName + lastName)) fail(400, `${n}: names must be entered in English letters as they appear in the passport.`);
  return { title: g.title, firstName, lastName };
};
const contactOf = (ct = {}) => { const c = { name: req(ct.name, 'Contact name'), email: String(ct.email || '').trim().toLowerCase(), phone: req(ct.phone, 'Contact mobile number') }; if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) fail(400, 'Please enter a valid contact email address.'); return c; };
const attachmentsOf = (type, itemId) => db.attachments.filter((a) => a.item_type === type && a.item_id === itemId).map(({ id: aid, label, filename, mime, size, created_at }) => ({ id: aid, label, filename, mime, size, created_at }));
const paysOf = (type, itemId) => db.payments.filter((p) => p.item_type === type && p.item_id === itemId).reverse().map(payView);
const hotelView = (h, detail = true) => {
  const v = { ref: h.ref, kind: h.kind, status: h.status, provider: h.provider, hotel: h.hotel, stay: h.stay, guests: h.guests, contact: h.contact, requests: h.requests, total: h.total, currency: h.currency, supplierRef: h.supplierRef || null, payBy: h.kind === 'online' ? payByOf(h.created_at, h.status) : null, createdAt: h.created_at, updatedAt: h.updated_at };
  if (detail) { v.attachments = attachmentsOf('hotel', h.id); v.payments = paysOf('hotel', h.id); }
  return v;
};
on('GET', '/api/hotels/cities', (c) => { const s = (c.query.get('q') || '').trim().toLowerCase(); return { cities: HOTEL_CITIES.filter((x) => !s || x.city.toLowerCase().includes(s) || x.country.toLowerCase().includes(s) || x.code.toLowerCase() === s).slice(0, 40).map(({ code, city, countryCode, country }) => ({ code, city, countryCode, country })) }; });
on('POST', '/api/hotels/search', (c) => {
  const b = c.body; const cityInfo = HOTEL_CITIES.find((x) => x.code === String(b.city || '').toUpperCase()) || fail(400, 'Please select a destination city.');
  if (!b.checkIn || b.checkIn < today()) fail(400, 'Please select a check-in date from today onwards.');
  if (!b.checkOut || b.checkOut <= b.checkIn) fail(400, 'The check-out date must be after the check-in date.');
  const nights = nightsOf(b.checkIn, b.checkOut);
  if (nights > 30) fail(400, 'A maximum stay of thirty (30) nights can be reserved at a time. For a longer stay, please make a second reservation.');
  const q = { city: cityInfo.code, cityInfo, checkIn: b.checkIn, checkOut: b.checkOut, nights, rooms: Math.min(4, Math.max(1, Number(b.rooms) || 1)), adults: Math.min(4, Math.max(1, Number(b.adults) || 2)), children: Math.min(3, Math.max(0, Number(b.children) || 0)) };
  q.childAges = (b.childAges || []).map(Number).slice(0, q.children);
  const list = mockHotelsFor(cityInfo, q, today()).map((h) => {
    h.id = rid(); h.currency = 'PKR';
    h.rooms.forEach((room) => room.rates.forEach((r) => { r.id = rid(); r.room = room.name; rateCache.set(r.id, { hotelId: h.id, rate: r, exp: Date.now() + HOLD }); }));
    hotelCache.set(h.id, { hotel: h, query: q });
    return h;
  }).sort((a, b2) => a.minPrice - b2.minPrice);
  return { query: pubQuery(q), hotels: list.map((h) => pubHotel(h, q, false)), provider: 'mock', partial: false, heldUntil: new Date(Date.now() + HOLD).toISOString() };
});
on('GET', '/api/hotels/hotel/:id', (c) => { const hit = hotelCache.get(c.params.id) || fail(410, 'These search results have expired. Please perform a new search.'); return { hotel: pubHotel(hit.hotel, hit.query), query: pubQuery(hit.query) }; });
const rateHit = (rateId) => { const r = rateCache.get(rateId); const h = r && r.exp > Date.now() && hotelCache.get(r.hotelId); return h ? { hotel: h.hotel, rate: r.rate, query: h.query, exp: r.exp } : fail(410, 'This room rate is no longer valid. Please perform a new search.'); };
on('POST', '/api/hotels/rates/:id/price', (c) => { const { hotel, rate, query, exp } = rateHit(c.params.id); return { heldUntil: new Date(exp).toISOString(), hotel: pubHotel(hotel, query, false), rate: pubRate(rate, query), query: pubQuery(query), priceChanged: false }; });
on('POST', '/api/hotels/bookings', (c) => {
  const u = me(c); const { hotel, rate, query } = rateHit(String(c.body.rateId || ''));
  const list = Array.isArray(c.body.guests) ? c.body.guests : [];
  if (list.length !== query.rooms) fail(400, 'Please provide the lead guest for each room.');
  const guests = list.map((g, i) => guestOf(g, `Room ${i + 1} lead guest`));
  const contact = contactOf(c.body.contact);
  const m = hmk(rate.price.total);
  const h = { id: id(), ref: ref('TPH'), user_id: u.id, kind: 'online', status: 'pending_payment', provider: 'mock',
    hotel: { name: hotel.name, stars: hotel.stars, address: hotel.address, area: hotel.area, city: hotel.city, country: hotel.country, countryCode: hotel.countryCode, distance: hotel.distance, amenities: hotel.amenities, room: rate.room, board: rate.board, refundable: rate.refundable, cancellation: rate.cancellation, freeCancelUntil: rate.freeCancelUntil },
    stay: { city: query.cityInfo.city, cityCode: query.city, country: query.cityInfo.country, checkIn: query.checkIn, checkOut: query.checkOut, nights: query.nights, rooms: query.rooms, adults: query.adults, children: query.children, childAges: query.childAges },
    guests, contact, requests: String(c.body.requests || '').trim() || null, base: rate.price.total, markup: m, total: round(rate.price.total + m), currency: 'PKR', created_at: now(), updated_at: now() };
  db.hotels.push(h); return { booking: hotelView(h) };
});
on('POST', '/api/hotels/requests', (c) => {
  const u = me(c); const b = c.body;
  const city = req(b.city, 'Destination city');
  if (!b.checkIn || b.checkIn < today()) fail(400, 'Please select a check-in date from today onwards.');
  if (!b.checkOut || b.checkOut <= b.checkIn) fail(400, 'The check-out date must be after the check-in date.');
  const rooms = Number(b.rooms) || 1, adults = Number(b.adults) || 1, children = Number(b.children) || 0;
  if (adults < rooms) fail(400, 'Each room must have at least one adult guest.');
  const hotelName = String(b.hotelName || '').trim();
  const h = { id: id(), ref: ref('TPH'), user_id: u.id, kind: 'request', status: 'quote_requested', provider: 'manual',
    hotel: { name: hotelName || 'To be advised by the Reservations Desk', requestedHotel: hotelName || null, room: b.roomType || 'No preference', board: b.board || 'No preference', budget: b.budget || null },
    stay: { city, checkIn: b.checkIn, checkOut: b.checkOut, nights: nightsOf(b.checkIn, b.checkOut), rooms, adults, children },
    guests: [guestOf(b.guest, 'Lead guest')], contact: contactOf(b.contact), requests: String(b.notes || '').trim() || null, base: 0, markup: 0, total: 0, currency: 'PKR', created_at: now(), updated_at: now() };
  db.hotels.push(h); return { booking: hotelView(h) };
});
on('GET', '/api/hotels/bookings', (c) => ({ bookings: db.hotels.filter((h) => h.user_id === me(c).id).reverse().map((h) => hotelView(h, false)) }));
const myHotel = (c) => db.hotels.find((h) => h.ref === c.params.ref && h.user_id === me(c).id) || fail(404, 'No hotel booking was found with this reference.');
on('GET', '/api/hotels/bookings/:ref', (c) => ({ booking: hotelView(myHotel(c)) }));
on('POST', '/api/hotels/bookings/:ref/cancel', (c) => { const h = myHotel(c); if (!['quote_requested', 'pending_payment'].includes(h.status)) fail(400, 'Only bookings pending payment can be cancelled.'); h.status = 'cancelled'; h.updated_at = now(); return { booking: hotelView(h) }; });

// ---------- travel insurance (demo) ----------
const planOut = (p) => ({ id: p.id, name: p.name, insurer: p.insurer, region: p.region, coverage: p.coverage, benefits: p.benefits, pricing: p.pricing, currency: p.currency, description: p.description, active: !!p.active, sort: p.sort });
const activePlans = () => db.plans.filter((p) => p.active).sort((a, b) => a.sort - b.sort || a.id - b.id);
const tripOf = (b) => {
  if (!b.startDate || b.startDate < today()) fail(400, 'Please select a travel start date from today onwards.');
  if (!b.endDate || b.endDate < b.startDate) fail(400, 'The travel end date cannot be before the start date.');
  const days = insDays(b.startDate, b.endDate); if (days > 365) fail(400, 'The period of cover cannot exceed 365 days.');
  return { startDate: b.startDate, endDate: b.endDate, days };
};
const policyView = (t, detail = true) => { const v = { ref: t.ref, status: t.status, plan: t.plan, trip: t.trip, travellers: t.travellers, contact: t.contact, amount: t.amount, currency: t.currency, policyNumber: t.policyNumber || null, createdAt: t.created_at, updatedAt: t.updated_at }; if (detail) { v.attachments = attachmentsOf('insurance', t.id); v.payments = paysOf('insurance', t.id); } return v; };
on('GET', '/api/insurance/plans', () => ({ plans: activePlans().map(planOut) }));
on('POST', '/api/insurance/quote', (c) => {
  const t = tripOf(c.body); const standard = Number(c.body.standard ?? 1), senior = Number(c.body.senior ?? 0);
  if (standard + senior < 1) fail(400, 'Please specify at least one traveller.');
  if (standard + senior > 9) fail(400, 'A maximum of nine (9) travellers may be covered per policy.');
  return { trip: t, standard, senior, quotes: activePlans().map(planOut).map((p) => { const q = insQuote(p.pricing, t.days, standard, senior); return { plan: p, available: q.ok, reason: q.ok ? null : q.reason, total: q.ok ? q.total : null, perStandard: q.perStandard ?? null, perSenior: q.perSenior ?? null }; }) };
});
on('POST', '/api/insurance/policies', (c) => {
  const u = me(c); const b = c.body;
  const p = activePlans().find((x) => x.id === Number(b.planId)) || fail(404, 'The selected insurance plan is not available.');
  const t = tripOf(b); const destination = req(b.destination, 'Destination country');
  const list = Array.isArray(b.travellers) ? b.travellers : [];
  if (!list.length || list.length > 9) fail(400, 'Please provide the details of one to nine (9) travellers.');
  const travellers = list.map((x = {}, i) => {
    const n = `Traveller ${i + 1}`; const g = guestOf(x, n);
    if (!x.birthDate || x.birthDate >= today()) fail(400, `${n}: a valid date of birth is mandatory.`);
    const age = insAge(x.birthDate, t.startDate); const prem = insPremium(p.pricing, t.days, age);
    if (!prem.ok) fail(400, `${n}: ${prem.reason}`);
    return { ...g, birthDate: x.birthDate, age, passportNumber: req(x.passportNumber, `${n} passport number`).toUpperCase(), cnic: x.cnic || '', nationality: x.nationality || 'PK', premium: prem.amount };
  });
  if (b.declaration !== true) fail(400, 'Please confirm the declaration before proceeding.');
  const pol = { id: id(), ref: ref('TPI'), user_id: u.id, plan_id: p.id, plan: { id: p.id, name: p.name, insurer: p.insurer, region: p.region, coverage: p.coverage, benefits: p.benefits }, status: 'pending_payment',
    trip: { ...t, destination }, travellers, contact: contactOf(b.contact), amount: travellers.reduce((s, x) => s + x.premium, 0), currency: p.currency, created_at: now(), updated_at: now() };
  db.policies.push(pol); return { policy: policyView(pol) };
});
on('GET', '/api/insurance/policies', (c) => ({ policies: db.policies.filter((t) => t.user_id === me(c).id).reverse().map((t) => policyView(t, false)) }));
const myPolicy = (c) => db.policies.find((t) => t.ref === c.params.ref && t.user_id === me(c).id) || fail(404, 'No insurance policy was found with this reference.');
on('GET', '/api/insurance/policies/:ref', (c) => ({ policy: policyView(myPolicy(c)) }));
on('POST', '/api/insurance/policies/:ref/cancel', (c) => { const t = myPolicy(c); if (t.status !== 'pending_payment') fail(400, 'Only applications pending payment can be withdrawn.'); t.status = 'cancelled'; return { policy: policyView(t) }; });

// ---------- Things to Do (excursions, attractions, events) and Transport (car rental, transfers, bus, rail, ferry, eSIM) ----------
const VEHICLE = (u) => u === 'vehicle' || u === 'vehicle_day';
const tProducts = () => TRANSPORT_PRODUCTS.filter((p) => p.active);
const tBooking = (t) => ({ ref: t.ref, status: t.status, product: t.product, travelDate: t.travel_date, travellers: t.travellers, options: t.options, contact: t.contact, amount: t.amount, currency: t.currency, createdAt: t.created_at, updatedAt: t.updated_at });
on('GET', '/api/transport/categories', () => ({ groups: TICKET_GROUPS, categories: TRANSPORT_CATEGORIES }));
on('GET', '/api/transport/products', (c) => {
  const category = c.query.get('category') || '';
  if (!TRANSPORT_CATEGORIES.some((x) => x.key === category)) fail(400, 'Please select a valid ticket category.');
  const has = (a, b) => !b || String(a || '').toLowerCase().includes(b.trim().toLowerCase());
  const city = c.query.get('city') || '', from = c.query.get('from') || '', to = c.query.get('to') || '';
  return { products: tProducts().filter((p) => p.category === category && (has(p.origin, city) || has(p.destination, city)) && has(p.origin, from) && has(p.destination, to)) };
});
on('GET', '/api/transport/products/:id', (c) => ({ product: tProducts().find((p) => p.id === Number(c.params.id)) || fail(404, 'The selected ticket is not available.') }));
on('POST', '/api/transport/bookings', (c) => {
  const u = me(c); const b = c.body;
  const p = tProducts().find((x) => x.id === Number(b.productId)) || fail(404, 'The selected ticket is not available.');
  if (!b.travelDate || b.travelDate < today()) fail(400, 'Please select a date from today onwards.');
  const vehicle = VEHICLE(p.unit);
  const list = (Array.isArray(b.travellers) ? b.travellers : []).slice(0, vehicle ? 1 : 9);
  if (!list.length) fail(400, vehicle ? 'Please enter the lead passenger’s name.' : 'Please provide the details of one to nine (9) travellers.');
  const travellers = list.map((x = {}, i) => { const n = vehicle ? 'Lead passenger' : `Traveller ${i + 1}`; return { firstName: req(x.firstName, `${n} given name(s)`), lastName: req(x.lastName, `${n} surname`), type: vehicle ? 'adult' : x.type === 'child' ? 'child' : 'adult' }; });
  const cabins = p.details?.cabins || [];
  if (p.unit === 'cabin' && !cabins[Number(b.cabin)]) fail(400, 'Please choose a cabin type.');
  const q = ticketQuote(p, { adult: travellers.filter((t) => t.type === 'adult').length, child: travellers.filter((t) => t.type === 'child').length, quantity: Math.min(5, Number(b.quantity) || 1), days: Math.min(30, Number(b.days) || 1), cabin: Number(b.cabin) || 0 });
  if (p.unit === 'cabin' && travellers.length > q.maxGuests) fail(400, `${/^[AEIOU]/.test(q.cabinType) ? 'An' : 'A'} ${q.cabinType} cabin sleeps up to ${cabins[q.cabin].guests} guests. Add another cabin or choose a larger cabin.`);
  const t = { id: id(), ref: ref('TPT'), user_id: u.id, status: 'pending_payment', travel_date: b.travelDate, travellers, contact: contactOf(b.contact), amount: q.total, currency: 'PKR',
    product: { id: p.id, category: p.category, name: p.name, operator: p.operator, origin: p.origin, destination: p.destination, classLabel: p.classLabel, duration: p.duration, unit: p.unit, notes: p.notes, ...(p.unit === 'cabin' ? { nights: p.details.nights, ports: p.details.ports } : {}) },
    options: { unit: q.unit, adult: q.adult, child: q.child, quantity: q.quantity, days: q.days, ...(q.unit === 'cabin' ? { cabin: q.cabin, cabinType: q.cabinType } : {}) }, created_at: now(), updated_at: now() };
  db.transport.push(t); return { booking: tBooking(t) };
});
on('GET', '/api/transport/bookings', (c) => ({ bookings: db.transport.filter((t) => t.user_id === me(c).id).reverse().map(tBooking) }));
const myTicket = (c) => db.transport.find((t) => t.ref === c.params.ref && t.user_id === me(c).id) || fail(404, 'No booking was found with this reference.');
on('GET', '/api/transport/bookings/:ref', (c) => ({ booking: tBooking(myTicket(c)) }));
on('POST', '/api/transport/bookings/:ref/cancel', (c) => { const t = myTicket(c); if (t.status !== 'pending_payment') fail(400, 'Only bookings pending payment can be withdrawn.'); t.status = 'cancelled'; return { booking: tBooking(t) }; });

// ---------- travel news (collected when the website is published) and careers ----------
on('GET', '/api/news', () => NEWS);
// no server here: the app looks the country up itself on the preview website (app/js/region.js)
on('GET', '/api/geo', () => ({ country: null }));
on('GET', '/api/careers/postings', () => ({ postings: JOB_POSTINGS.filter((p) => p.active) }));
on('GET', '/api/careers/postings/:id', (c) => ({ posting: JOB_POSTINGS.find((p) => p.id === Number(c.params.id) && p.active) || fail(404, 'This role is no longer open.') }));
on('POST', '/api/careers/applications', (c) => {
  const b = c.body; const p = JOB_POSTINGS.find((x) => x.id === Number(b.postingId)) || fail(404, 'This role is no longer open.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(b.email || '').trim())) fail(400, 'Please enter a valid email address.');
  const a = { id: id(), ref: ref('TPC'), postingId: p.id, postingTitle: p.title, name: req(b.name, 'Full name'), email: String(b.email).trim().toLowerCase(), phone: req(b.phone, 'Mobile number'), coverNote: b.coverNote || '', status: 'new', createdAt: now() };
  db.jobApps.push(a); return { application: a };
});
on('GET', '/api/careers/applications', (c) => { staff(c); return { applications: [...db.jobApps].reverse() }; });

// ---------- partnerships ----------
on('GET', '/api/partners/categories', () => ({ categories: db.partnerCategories.filter((p) => p.active) }));
on('GET', '/api/partners/categories/:slug', (c) => ({ category: db.partnerCategories.find((x) => x.slug === c.params.slug && x.active) || fail(404, 'This partner category is no longer open.') }));
on('POST', '/api/partners/applications', (c) => {
  const b = c.body; const cat = db.partnerCategories.find((x) => x.slug === b.categorySlug && x.active) || fail(404, 'This partner category is no longer open.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(b.email || '').trim())) fail(400, 'Please enter a valid email address.');
  const a = { id: id(), ref: ref('TPP'), categoryId: cat.id, categoryTitle: cat.title, name: req(b.name, 'Contact name'), businessName: b.businessName || '', country: req(b.country, 'Country'), city: b.city || '',
    email: String(b.email).trim().toLowerCase(), phone: req(b.phone, 'Phone number'), website: b.website || '', yearsExperience: b.yearsExperience || '', message: b.message || '', status: 'new', createdAt: now() };
  db.partnerApps.push(a); return { application: a };
});
on('GET', '/api/partners/applications', (c) => { staff(c); return { applications: [...db.partnerApps].reverse() }; });
on('PUT', '/api/partners/applications/:ref', (c) => { staff(c); const a = db.partnerApps.find((x) => x.ref === c.params.ref) || fail(404, 'No application was found with this reference.'); a.status = c.body.status || a.status; a.staffNotes = c.body.staffNotes || ''; return { application: a }; });
on('GET', '/api/admin/partner-categories', (c) => { staff(c); return { categories: [...db.partnerCategories].sort((x, y) => x.sort - y.sort) }; });
on('POST', '/api/admin/partner-categories', (c) => { staff(c); const b = c.body; const cat = { id: id(), slug: b.slug, title: req(b.title, 'Title'), icon: b.icon || 'globe', summary: b.summary || '', description: b.description || '', requirements: b.requirements || [], active: b.active !== false, sort: Number(b.sort) || 0 }; db.partnerCategories.push(cat); return { category: cat }; });
on('PUT', '/api/admin/partner-categories/:id', (c) => { staff(c); const cat = db.partnerCategories.find((x) => x.id === Number(c.params.id)) || fail(404, 'Not found'); Object.assign(cat, { slug: c.body.slug, title: c.body.title, icon: c.body.icon || 'globe', summary: c.body.summary || '', description: c.body.description || '', requirements: c.body.requirements || [], active: c.body.active !== false, sort: Number(c.body.sort) || 0 }); return { category: cat }; });
on('DELETE', '/api/admin/partner-categories/:id', (c) => { staff(c); const cat = db.partnerCategories.find((x) => x.id === Number(c.params.id)); if (cat) cat.active = false; return { ok: true }; });

// ---------- admin: hotels, insurance, plans (demo) ----------
const adminHotel = (h) => ({ ...hotelView(h), customer: customer(h.user_id), adminNotes: h.notes, baseAmount: h.base, markupAmount: h.markup, providerData: {}, supplierEnabled: h.provider === 'mock' });
const getH = (r) => db.hotels.find((h) => h.ref === r) || fail(404, 'No hotel booking was found with this reference.');
on('GET', '/api/admin/hotels', (c) => { staff(c); const st = c.query.get('status'), q = c.query.get('q');
  return { bookings: db.hotels.filter((h) => (!st || h.status === st) && match(q, h.ref, h.supplierRef, h.hotel.name, customer(h.user_id)?.email, customer(h.user_id)?.name)).reverse().map((h) => ({ ...hotelView(h, false), customer: customer(h.user_id) })) }; });
on('GET', '/api/admin/hotels/:ref', (c) => { staff(c); const h = getH(c.params.ref); return { booking: adminHotel(h), payments: db.payments.filter((p) => p.item_type === 'hotel' && p.item_id === h.id).map(payAdmin) }; });
on('PATCH', '/api/admin/hotels/:ref', (c) => { staff(c); const h = getH(c.params.ref); const b = c.body;
  const supplierRef = b.supplierRef !== undefined ? String(b.supplierRef).trim() || null : h.supplierRef;
  const status = b.status || h.status;
  if (status === 'confirmed' && !supplierRef) fail(400, 'Enter the hotel confirmation number before marking the booking as confirmed.');
  Object.assign(h, { status, supplierRef, notes: b.adminNotes !== undefined ? b.adminNotes : h.notes, updated_at: now() }); return { booking: adminHotel(h) }; });
on('POST', '/api/admin/hotels/:ref/quote', (c) => { staff(c); const h = getH(c.params.ref); const b = c.body;
  if (h.kind !== 'request') fail(400, 'Quotations apply to hotel reservation requests only.');
  const amount = Number(b.amount); if (!(amount > 0)) fail(400, 'Enter the total amount payable by the customer.');
  h.hotel = { ...h.hotel, name: req(b.hotelName, 'Hotel name'), stars: Number(b.stars) || null, address: b.address || '', room: req(b.room, 'Room type'), board: req(b.board, 'Meal plan'), cancellation: req(b.cancellation, 'Cancellation policy'), refundable: b.refundable === true };
  const cost = b.cost != null && b.cost !== '' ? Number(b.cost) : amount;
  Object.assign(h, { status: 'pending_payment', base: cost, markup: round(amount - cost), total: round(amount), updated_at: now() }); return { booking: adminHotel(h) }; });
on('POST', '/api/admin/hotels/:ref/confirm', (c) => { staff(c); const h = getH(c.params.ref); if (h.status !== 'paid') fail(400, 'Only paid bookings can be confirmed with the supplier.');
  if (h.provider !== 'mock') fail(400, 'This booking has no online supplier. Reserve it directly with the hotel and enter the confirmation number.');
  Object.assign(h, { status: 'confirmed', supplierRef: 'DEMO-' + Math.random().toString(16).slice(2, 10).toUpperCase(), updated_at: now() }); return { booking: adminHotel(h) }; });
on('POST', '/api/admin/hotels/:ref/cancel', (c) => { staff(c); const h = getH(c.params.ref); h.status = 'cancelled'; return { booking: adminHotel(h) }; });
const addAttachment = (type, itemId, body, label) => { const f = storeFile(body); db.attachments.push({ id: id(), item_type: type, item_id: itemId, label: body.label || label, filename: f.filename, stored_name: f.stored, mime: f.mime, size: f.size, created_at: now() }); };
on('POST', '/api/admin/hotels/:ref/attachments', (c) => { staff(c); const h = getH(c.params.ref); addAttachment('hotel', h.id, c.body, 'Hotel Voucher'); return { booking: adminHotel(h) }; });
const adminPolicy = (t) => ({ ...policyView(t), customer: customer(t.user_id), adminNotes: t.notes });
const getT = (r) => db.policies.find((t) => t.ref === r) || fail(404, 'No insurance policy was found with this reference.');
on('GET', '/api/admin/insurance', (c) => { staff(c); const st = c.query.get('status'), q = c.query.get('q');
  return { policies: db.policies.filter((t) => (!st || t.status === st) && match(q, t.ref, t.policyNumber, customer(t.user_id)?.email, ...t.travellers.map((x) => `${x.firstName} ${x.lastName}`))).reverse().map((t) => ({ ...policyView(t, false), customer: customer(t.user_id) })) }; });
on('GET', '/api/admin/insurance/:ref', (c) => { staff(c); const t = getT(c.params.ref); return { policy: adminPolicy(t), payments: db.payments.filter((p) => p.item_type === 'insurance' && p.item_id === t.id).map(payAdmin) }; });
on('PATCH', '/api/admin/insurance/:ref', (c) => { staff(c); const t = getT(c.params.ref); const b = c.body;
  const policyNumber = b.policyNumber !== undefined ? String(b.policyNumber).trim() || null : t.policyNumber; const status = b.status || t.status;
  if (status === 'issued' && !policyNumber) fail(400, 'Enter the policy number before marking the policy as issued.');
  Object.assign(t, { status, policyNumber, notes: b.adminNotes !== undefined ? b.adminNotes : t.notes, updated_at: now() }); return { policy: adminPolicy(t) }; });
on('POST', '/api/admin/insurance/:ref/attachments', (c) => { staff(c); const t = getT(c.params.ref); addAttachment('insurance', t.id, c.body, 'Policy Certificate'); return { policy: adminPolicy(t) }; });
on('GET', '/api/admin/insurance-plans', (c) => { staff(c); return { plans: [...db.plans].sort((a, b) => a.sort - b.sort || a.id - b.id).map(planOut) }; });
const planIn = (b, p) => {
  const bands = (b.bands || []).map(([d, v]) => [Math.round(Number(d)), Number(v)]).filter(([d, v]) => d > 0 && v >= 0).sort((x, y) => x[0] - y[0]);
  if (!bands.length) fail(400, 'Add at least one premium band, e.g. 7 days = 2500.');
  return Object.assign(p, { name: req(b.name, 'Plan name'), insurer: b.insurer || null, region: b.region || '', coverage: b.coverage || '', benefits: (b.benefits || []).filter(Boolean), pricing: { bands, seniorAge: Number(b.seniorAge) || 0, seniorPercent: Number(b.seniorPercent) || 0, maxAge: Number(b.maxAge) || 0 }, currency: b.currency || 'PKR', description: b.description || '', active: b.active !== false, sort: Number(b.sort) || 0 });
};
on('POST', '/api/admin/insurance-plans', (c) => { staff(c); const p = planIn(c.body, { id: Math.max(0, ...db.plans.map((x) => x.id)) + 1 }); db.plans.push(p); return { plan: planOut(p) }; });
on('PUT', '/api/admin/insurance-plans/:id', (c) => { staff(c); const p = db.plans.find((x) => x.id === Number(c.params.id)) || fail(404, 'Not found'); return { plan: planOut(planIn(c.body, p)) }; });


// ---------- Tour Packages ----------
const PK_DEPARTURES = ['KHI', 'LHE', 'ISB', 'PEW', 'MUX', 'LYP', 'SKT', 'UET'].map((code) => ({ code, city: AP.get(code)?.city || code }));
const PK_STATUS_LABEL = { visa_payment_pending: 'Visa and Insurance Payment Pending', visa_processing: 'Visa Application in Process', visa_approved: 'Visa Approved – Balance Payment Pending', pending_payment: 'Payment Pending', payment_review: 'Payment Under Verification', paid: 'Paid – Under Review by Our Team', in_progress: 'Arrangements in Progress', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' };
const PK_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PK_NOTES = [
  'The tour is paid in full when you book. As soon as your payment is received, we book your flights, hotel, excursions and transport at the prices shown, so they cannot rise.',
  'Prices are those available at the time of your search. If a fare or room is no longer available when your payment is received, we book the closest alternative of the same standard and show it in My Bookings.',
  'Visa issuance is at the sole discretion of the embassy or issuing authority. The visa fee is payable for the processing of the application and does not guarantee a visa.',
  'For international tours, the documents required for the visa are uploaded for each traveller after booking, and the visa is applied for straight away. Flights and hotels booked on receipt of payment follow their own cancellation terms if a visa is refused.',
  'Passports must be valid for at least six (6) months from the date of departure. Names must be entered exactly as they appear in the passport.',
];
const pkOptions = new Map();
const cityLabel = (code) => (HOTEL_CITIES.find((c) => c.code === code)?.city || code).replace(/ \(.*\)/, '');
const destOut = (d) => ({ ...d, stays: d.stays.map((s) => ({ ...s, cityName: cityLabel(s.city) })) });
const pkCustomer = (p) => p && ({ ...p, flight: p.flight ? { slices: p.flight.slices, stops: p.flight.stops, baggage: p.flight.baggage, refundable: p.flight.refundable, carrierName: p.flight.carrierName, price: p.flight.price } : null,
  stays: p.stays.map(({ rateKey, hotel: { provider, code, ...h }, ...st }) => ({ ...st, hotel: h })) });
const pkCard = (p) => ({ id: p.id, destKey: p.destKey, tier: p.tier, tierLabel: p.tierLabel, tierRank: p.tierRank, destination: p.destination, startDate: p.startDate, endDate: p.endDate, nights: p.nights,
  flight: p.flight ? { carrierName: p.flight.carrierName, stops: p.flight.stops } : null, stays: p.stays.map((st) => ({ cityName: st.cityName, nights: st.nights, board: st.board, hotel: { name: st.hotel.name, stars: st.hotel.stars } })),
  tours: p.tours.filter((t) => t.kind !== 'transfer').map((t) => t.name), transfers: p.tours.some((t) => t.kind === 'transfer'), visa: p.visa ? { visaType: p.visa.visaType } : null, visaFree: !p.visa, insurance: !!p.insurance,
  visaByTeam: !p.visa && !p.custom && p.destination.region === 'international' && !!p.visaNote, scope: p.scope, scopeLabel: p.scopeLabel, guide: p.guide ? p.guide.label : null, vaccinations: !!(p.vaccinations && p.vaccinations.included), selfArranged: p.selfArranged || [],
  price: { perPerson: p.price.perPerson, total: p.price.total, currency: p.price.currency }, budget: p.budget });
function pkBuildFor(d, q) {
  let flights = null;
  if (!(d.roadFrom.includes(q.origin) || q.origin === d.airport)) {
    const ret = pkAddDays(q.startDate, q.nights);
    flights = search({ legs: [{ origin: q.origin, destination: d.airport, date: q.startDate }, { origin: d.airport, destination: q.origin, date: ret }], adults: q.adults, children: q.children, infants: 0, cabin: 'Economy' }).map(withMarkup);
    if (!flights.length) return { packages: [] };
  }
  const split = pkSplitNights(q.nights, d.stays.map((x) => x.share));
  const room = pkRooms(q.adults, q.children);
  let cursor = q.startDate;
  const stays = d.stays.map((st, i) => {
    const cityInfo = HOTEL_CITIES.find((c) => c.code === st.city);
    const checkIn = cursor; cursor = pkAddDays(cursor, split[i]);
    if (!cityInfo) return null;
    const hq = { city: cityInfo.code, cityInfo, checkIn, checkOut: cursor, nights: split[i], rooms: room.rooms, adults: room.adults, children: room.children, childAges: Array(room.children).fill(8) };
    const hotels = mockHotelsFor(cityInfo, hq, today()).map((h) => ({ ...h, rooms: h.rooms.map((r) => ({ name: r.name, rates: r.rates.map((x) => ({ ...x, price: { ...x.price, total: round(x.price.total + hmk(x.price.total)) } })) })) }));
    return { city: st.city, cityName: cityLabel(st.city), landmark: cityInfo?.landmark || null, areas: cityInfo?.areas || [], checkIn, checkOut: cursor, nights: split[i], rooms: room.rooms, hotels };
  });
  if (stays.some((x) => !x || !x.hotels.length)) return { packages: [] };
  let visa = null;
  if (d.visaProductId) {
    const p = db.products.find((x) => x.id === d.visaProductId && x.active);
    if (!p) return { packages: [], reason: `${d.name}: the visa is currently unavailable.` };
    visa = { id: p.id, country: p.country, visaType: p.visaType, processingDays: p.processingDays, fee: p.fee };
  }
  let insurance = null;
  if (d.insuranceRequired || (q.scope === 'complete' && d.region === 'international')) {
    const plans = activePlans(); const pref = plans.filter((p) => pkInsuranceFits(p, d.countryCode));
    const quotes = (pref.length ? pref : plans).map((p) => ({ p, qt: insQuote(p.pricing, q.nights + 1, q.adults + q.children, 0) })).filter((x) => x.qt.ok).sort((a, b) => a.qt.total - b.qt.total);
    if (quotes.length) insurance = { planId: quotes[0].p.id, name: quotes[0].p.name, coverage: quotes[0].p.coverage, total: round(quotes[0].qt.total) };
    else if (d.insuranceRequired) return { packages: [], reason: `${d.name}: the required travel insurance is not available for this duration.` };
  }
  const tours = db.tours.filter((t) => t.destinationId === d.id && t.active).sort((a, b) => a.priority - b.priority || a.id - b.id);
  const packages = TOUR_TIERS.map((t) => pkBuild({ tier: t.key, dest: d, q, flights, stays, tours, visa, insurance, charge: db.packageCharge, scope: q.scope })).filter(Boolean);
  return { packages };
}
const pkView = (k, detail = true, staffView = false) => {
  const v = { ref: k.ref, status: k.status, statusLabel: PK_STATUS_LABEL[k.status], destination: k.destination, tier: k.tier, startDate: k.startDate, endDate: k.endDate, package: staffView ? k.package : pkCustomer(k.package),
    travellers: k.travellers, contact: k.contact, requests: k.requests, budgetPerPerson: k.budgetPerPerson, total: k.total, currency: k.currency, flightPnr: k.flightPnr || null, hotelConfirmation: k.hotelConfirmation || null, payBy: payByOf(k.created_at, k.status), createdAt: k.created_at, updatedAt: k.updated_at };
  if (detail) {
    v.visaApplications = db.apps.filter((a) => a.package_id === k.id).map((a) => {
      const reqs = (product(a.product_id)?.requirements || []).filter((r) => r.required);
      const docs = db.docs.filter((x) => x.application_id === a.id && x.uploaded_by === 'customer').map((x) => x.doc_type);
      return { ref: a.ref, status: a.status, applicant: a.applicant.fullName, mandatory: reqs.length, uploaded: reqs.filter((r) => docs.includes(r.key)).length, files: docs.length };
    });
    v.messages = db.messages.filter((m) => m.item_type === 'package' && m.item_id === k.id).map((m) => ({ ...m, author_name: db.users.find((u) => u.id === m.author_id)?.name }));
    v.attachments = attachmentsOf('package', k.id);
    v.payments = paysOf('package', k.id);
  }
  return v;
};
const myPkg = (c) => db.packages.find((k) => k.ref === c.params.ref && k.user_id === me(c).id) || fail(404, 'No tour was found with this reference.');
const getPkg = (r) => db.packages.find((k) => k.ref === r) || fail(404, 'No tour was found with this reference.');
const pkAdmin = (k) => ({ ...pkView(k, true, true), customer: customer(k.user_id), adminNotes: k.notes || '' });
const pkMsg = (k, u, role, body) => db.messages.push({ id: id(), item_type: 'package', item_id: k.id, author_id: u.id, author_role: role, body, created_at: now() });

// Countries shown with the featured destinations (Europe and the Americas); every other country is searched when picked
const FEATURED_COUNTRIES = new Set(['country-gb', 'country-de', 'country-it', 'country-es', 'country-ch', 'country-nl', 'country-us', 'country-ca']);
const isCountry = (d) => d.key.startsWith('country-') && !FEATURED_COUNTRIES.has(d.key);
on('GET', '/api/packages/meta', () => ({ departures: PK_DEPARTURES, tiers: TOUR_TIERS, themes: TOUR_THEMES.map(([key, label]) => ({ key, label })), generalNotes: PK_NOTES,
  scopes: Object.entries(PK_SCOPES).map(([key, v]) => ({ key, ...v })),
  destinations: db.destinations.filter((d) => d.active && !isCountry(d)).sort((a, b) => a.sort - b.sort).map((d) => ({ key: d.key, name: d.name, country: d.country, region: d.region, summary: d.summary, months: d.months, minNights: d.minNights, maxNights: d.maxNights })),
  countries: db.destinations.filter((d) => d.active && isCountry(d)).map((d) => ({ key: d.key, name: d.name })).sort((a, b) => a.name.localeCompare(b.name)) }));
on('POST', '/api/packages/search', (c) => {
  const b = c.body;
  const budget = Math.round(Number(String(b.budget ?? '').replace(/[,\s]/g, '')));
  if (!(budget >= 10000 && budget <= 10000000)) fail(400, 'Please enter a budget per person between Rs 10,000 and Rs 10,000,000.');
  const dep = PK_DEPARTURES.find((x) => x.code === String(b.origin || '').toUpperCase()) || fail(400, 'Please select the city of departure.');
  if (!b.startDate || b.startDate < today()) fail(400, 'Please select a departure date from today onwards.');
  const q = { budget, origin: dep.code, originCity: dep.city, startDate: b.startDate, nights: Math.min(21, Math.max(2, Number(b.nights) || 5)), adults: Math.min(9, Math.max(1, Number(b.adults) || 1)), children: Math.min(4, Math.max(0, Number(b.children) || 0)),
    theme: TOUR_THEMES.some(([k]) => k === b.theme) ? b.theme : '', region: ['international', 'domestic'].includes(b.region) ? b.region : '',
    scope: b.scope === 'essentials' ? 'essentials' : 'complete', destination: /^[a-z0-9-]{2,40}$/.test(String(b.destination || '')) ? String(b.destination) : '' };
  if (q.adults + q.children > 9) fail(400, 'A maximum of nine (9) travellers is permitted per package. For a larger group, please make a second booking.');
  const month = Number(q.startDate.slice(5, 7)), ahead = Math.round((Date.parse(q.startDate) - Date.parse(today())) / 86400000);
  const notices = [];
  const eligible = db.destinations.filter((d) => d.active).sort((a, b2) => a.sort - b2.sort).filter((d) => {
    if (q.destination) { if (d.key !== q.destination) return false; }
    else {
      if (isCountry(d)) return false;
      if (q.region && d.region !== q.region) return false;
      if (q.theme && !d.themes.includes(q.theme)) return false;
    }
    if (d.region === 'international' && q.origin === d.airport) return false;
    if (d.months.length && !d.months.includes(month)) { notices.push(`${d.name} is not offered for travel in ${PK_MONTHS[month - 1]}.`); return false; }
    if (q.nights < d.minNights || q.nights > d.maxNights) { notices.push(`${d.name} packages are available for ${d.minNights} to ${d.maxNights} nights.`); return false; }
    if (ahead < d.leadDays) { notices.push(`${d.name} must be booked at least ${d.leadDays} days before departure${d.visaProductId ? ' to allow for visa processing' : ''}.`); return false; }
    return d.stays.length <= q.nights;
  });
  const results = eligible.map((d) => { try { return pkBuildFor(d, q); } catch (e) { console.error(e); return { packages: [], reason: `${d.name}: prices could not be retrieved at this time.` }; } });
  results.forEach((x) => { if (x.reason) notices.push(x.reason); });
  const all = results.flatMap((x) => x.packages).map((p) => { p.id = rid() + rid(); pkOptions.set(p.id, { pkg: p, query: q }); return p; });
  const within = pkSort(all.filter((p) => p.budget.within));
  const fits = new Set(within.map((p) => p.destKey)); const cheapest = new Map();
  all.filter((p) => !fits.has(p.destKey)).forEach((p) => { const x = cheapest.get(p.destKey); if (!x || p.price.perPerson < x.price.perPerson) cheapest.set(p.destKey, p); });
  const above = q.destination ? pkSort(all.filter((p) => !p.budget.within)) : [...cheapest.values()].sort((a, b2) => a.price.perPerson - b2.price.perPerson).slice(0, 8);
  if (pkOptions.size > 600) [...pkOptions.keys()].slice(0, pkOptions.size - 600).forEach((k) => pkOptions.delete(k)); // keep memory small
  return { query: { budget: q.budget, origin: q.origin, originCity: q.originCity, startDate: q.startDate, endDate: pkAddDays(q.startDate, q.nights), nights: q.nights, adults: q.adults, children: q.children, theme: q.theme, region: q.region, scope: q.scope, destination: q.destination },
    packages: within.map(pkCard), above: above.map(pkCard), notices, tiers: TOUR_TIERS, searched: eligible.length };
});
// ---- Make Your Tour: the customer chooses each part (flight, hotels, excursions, conveyance), then the tour is composed ----
function tourPlan(b) {
  const d = db.destinations.find((x) => x.active && x.key === String(b.destination || '')) || fail(400, 'Please select a destination.');
  const dep = PK_DEPARTURES.find((x) => x.code === String(b.origin || '').toUpperCase()) || fail(400, 'Please select the city of departure.');
  if (!b.startDate || b.startDate < today()) fail(400, 'Please select a departure date from today onwards.');
  const q = { origin: dep.code, originCity: dep.city, startDate: String(b.startDate), nights: Math.min(21, Math.max(2, Number(b.nights) || 5)),
    adults: Math.min(9, Math.max(1, Number(b.adults) || 1)), children: Math.min(4, Math.max(0, Number(b.children) || 0)) };
  if (q.adults + q.children > 9) fail(400, 'A maximum of nine (9) travellers is permitted per tour. For a larger group, please make a second tour.');
  if (d.region === 'international' && q.origin === d.airport) fail(400, 'Please choose a different city of departure for this destination.');
  const month = Number(q.startDate.slice(5, 7)), ahead = Math.round((Date.parse(q.startDate) - Date.parse(today())) / 86400000);
  if (d.months.length && !d.months.includes(month)) fail(400, `${d.name} is not offered for travel in ${PK_MONTHS[month - 1]}. Please choose other dates.`);
  if (q.nights < d.minNights || q.nights > d.maxNights) fail(400, `${d.name} can be planned for ${d.minNights} to ${d.maxNights} nights.`);
  if (ahead < d.leadDays) fail(400, `${d.name} must be planned at least ${d.leadDays} days before departure${d.visaProductId ? ' to allow for visa processing' : ''}. Please choose a later date.`);
  if (d.stays.length > q.nights) fail(400, `${d.name} needs at least ${d.stays.length} nights.`);
  const roadTrip = d.region === 'domestic' && (d.roadFrom.includes(q.origin) || q.origin === d.airport);
  const split = pkSplitNights(q.nights, d.stays.map((x) => x.share));
  const room = pkRooms(q.adults, q.children);
  let cursor = q.startDate;
  const stays = d.stays.map((st, i) => {
    const cityInfo = HOTEL_CITIES.find((c) => c.code === st.city);
    const checkIn = cursor; cursor = pkAddDays(cursor, split[i]);
    return { city: st.city, cityName: cityLabel(st.city), landmark: cityInfo?.landmark || null, areas: cityInfo?.areas || [], checkIn, checkOut: cursor, nights: split[i], rooms: room.rooms,
      search: { city: st.city, checkIn, checkOut: cursor, rooms: room.rooms, adults: room.adults, children: room.children, childAges: Array(room.children).fill(8) } };
  });
  const allTours = db.tours.filter((t) => t.destinationId === d.id && t.active).sort((a, b2) => a.priority - b2.priority || a.id - b2.id);
  const transferTour = allTours.find((t) => t.kind === 'transfer');
  const tours = allTours.filter((t) => t.kind !== 'transfer');
  // visa: every visa of the same country, the destination's own one first
  const own = d.visaProductId ? db.products.find((x) => x.id === d.visaProductId && x.active) : null;
  const visas = own ? [own, ...db.products.filter((x) => x.active && x.id !== own.id && x.countryCode === own.countryCode)] : [];
  // travel insurance: required for every international tour (the most economical plan that suits the destination)
  let insurance = null;
  if (d.region === 'international' || d.insuranceRequired) {
    const plans = activePlans(); const pref = plans.filter((p) => pkInsuranceFits(p, d.countryCode));
    const quotes = (pref.length ? pref : plans).map((p) => ({ p, qt: insQuote(p.pricing, q.nights + 1, q.adults + q.children, 0) })).filter((x) => x.qt.ok).sort((a, b2) => a.qt.total - b2.qt.total);
    if (quotes.length) insurance = { planId: quotes[0].p.id, name: quotes[0].p.name, coverage: quotes[0].p.coverage, total: round(quotes[0].qt.total) };
  }
  return { d, q, roadTrip, stays, tours, transferTour, visas, insurance };
}
const tourPax = (q) => q.adults + q.children;
on('POST', '/api/packages/plan', (c) => {
  const { d, q, roadTrip, stays, tours, transferTour, visas, insurance } = tourPlan(c.body);
  const n = tourPax(q), dOut = { ...d, roadTrip };
  return {
    destination: { key: d.key, name: d.name, country: d.country, countryCode: d.countryCode, region: d.region, summary: d.summary, airport: d.airport },
    query: { ...q, endDate: pkAddDays(q.startDate, q.nights) }, roadTrip,
    flightSearch: roadTrip ? null : { origin: q.origin, destination: d.airport, departDate: q.startDate, returnDate: pkAddDays(q.startDate, q.nights), adults: q.adults, children: q.children, infants: 0, cabin: 'economy' },
    stays: stays.map(({ landmark, areas, ...s }) => s),
    tours: tours.map((t) => ({ id: t.id, name: t.name, duration: t.duration, description: t.description, priceAdult: t.priceAdult, priceChild: t.priceChild, price: round(t.priceAdult * q.adults + t.priceChild * q.children) })),
    conveyance: pkConveyance(dOut, q, transferTour).filter((x) => !(roadTrip && x.key !== 'car')),
    guidePerDay: db.packageGuideRate || 9000,
    visas: visas.map((v) => ({ id: v.id, visaType: v.visaType, processingDays: v.processingDays, stay: v.stay, fee: v.fee, total: round(v.fee * n) })),
    visaNeeded: pkVisaNeeded(d),
    visaNote: visas.length ? null : (d.visaNote || (d.region === 'domestic' ? 'No visa is required. Travellers must carry their original CNIC (B-Form for children).' : 'No visa needs to be arranged in advance.')),
    insurance,
    vaccinations: (() => { const items = pkVaccines(d); return items.length ? { items, feePerPerson: 2500, total: 2500 * n } : null; })(),
  };
});
on('POST', '/api/packages/compose', (c) => {
  const b = c.body;
  const { d, q, roadTrip, stays, tours, transferTour, visas, insurance } = tourPlan(b);
  let flight = null; const holds = [Date.now() + HOLD];
  if (b.flightId && !roadTrip) {
    const hit = offers.get(String(b.flightId));
    if (!hit || hit.exp < Date.now()) fail(410, 'The ticket price for the selected flight is no longer held. Please choose your flight again.');
    flight = withMarkup(hit.offer); holds.push(hit.exp);
  }
  const rateIds = Array.isArray(b.rateIds) ? b.rateIds : [];
  const chosenStays = stays.map((s, i) => {
    if (!rateIds[i]) return s;
    const { hotel, rate, query, exp } = rateHit(String(rateIds[i])); holds.push(exp);
    if (query.city !== s.city || query.checkIn !== s.checkIn || query.checkOut !== s.checkOut) fail(400, `The hotel chosen for ${s.cityName} does not match the tour dates. Please choose it again.`);
    return { ...s, hotel, rate: { ...rate, room: rate.room, price: { ...rate.price, total: round(rate.price.total + hmk(rate.price.total)) } } };
  });
  const ids = new Set((Array.isArray(b.tourIds) ? b.tourIds : []).map(Number));
  const chosenTours = tours.filter((t) => ids.has(t.id));
  const conv = pkConveyance({ ...d, roadTrip }, q, transferTour).find((x) => x.key === String(b.conveyance || 'none')) || fail(400, 'Please choose how you will get around.');
  if (roadTrip && conv.key !== 'car') fail(400, 'This tour travels by road: a car with driver is included.');
  if (pkVisaNeeded(d) && !b.hasVisa) fail(400, `A tour to ${d.country} can be booked once every traveller holds a valid visa. Please apply for the visa in the Visa section first.`);
  const visa = null;
  const pkg = pkCompose({ dest: { ...d, roadTrip }, q, flight, stays: chosenStays, tours: chosenTours, conveyance: conv, guide: !!b.guide && chosenTours.length > 0,
    visa: visa ? { id: visa.id, country: visa.country, visaType: visa.visaType, processingDays: visa.processingDays, fee: visa.fee } : null,
    visaHeld: !!b.hasVisa && d.region === 'international', insurance, vaccinations: !!b.vaccinations, charge: db.packageCharge, guideRate: db.packageGuideRate || 9000 });
  pkg.id = rid() + rid();
  const exp = Math.min(...holds); // held only as long as its ticket and hotel prices are
  pkOptions.set(pkg.id, { pkg, query: { ...q, scope: 'custom', budget: null }, exp });
  return { id: pkg.id, price: pkg.price, heldUntil: new Date(exp).toISOString() };
});
on('GET', '/api/packages/options/:id', (c) => { const hit = pkOptions.get(c.params.id); if (!hit || (hit.exp && hit.exp < Date.now())) fail(410, 'The ticket and hotel prices for this tour are no longer held. Please choose them again.'); return { package: pkCustomer(hit.pkg), query: hit.query, generalNotes: PK_NOTES, heldUntil: new Date(hit.exp || Date.now() + HOLD).toISOString() }; });
on('POST', '/api/packages/bookings', (c) => {
  const u = me(c);
  const hit = pkOptions.get(String(c.body.optionId || '')); if (!hit || (hit.exp && hit.exp < Date.now())) fail(410, 'The ticket and hotel prices for this tour are no longer held. Please choose them again.');
  const p = hit.pkg;
  if (c.body.declaration !== true) fail(400, 'Please confirm the declaration to proceed.');
  const intl = p.destination.region === 'international';
  const travellers = (c.body.travellers || []).map((t, i) => {
    const n = `Traveller ${i + 1}`;
    const o = { type: t.type === 'child' ? 'child' : 'adult', title: req(t.title, `${n} title`), firstName: req(t.firstName, `${n} given name(s)`), lastName: req(t.lastName, `${n} surname`), gender: t.gender === 'F' ? 'F' : 'M', birthDate: req(t.birthDate, `${n} date of birth`) };
    if (!/^[A-Za-z][A-Za-z '\-]*$/.test(o.firstName + o.lastName)) fail(400, `${n}: names must be entered in English letters exactly as they appear in the passport.`);
    if (intl) {
      o.nationality = t.nationality || 'PK'; o.passportNumber = req(t.passportNumber, `${n} passport number`).toUpperCase(); o.passportExpiry = req(t.passportExpiry, `${n} passport expiry date`);
      if (o.passportExpiry < pkAddDays(p.startDate, 183)) fail(400, `${n}: the passport must be valid for at least six (6) months from the date of departure.`);
    } else o.cnic = t.cnic || '';
    return o;
  });
  if (travellers.filter((t) => t.type === 'adult').length !== p.travellers.adults || travellers.filter((t) => t.type === 'child').length !== p.travellers.children) fail(400, 'The number of adult and child travellers does not match the package.');
  const contact = contactOf(c.body.contact);
  p.payPlan = pkPayPlan(p);
  const k = { id: id(), ref: ref('TPK'), user_id: u.id, status: 'pending_payment', destination: p.destination.name, tier: p.tier, startDate: p.startDate, endDate: p.endDate, package: p, travellers, contact,
    requests: c.body.requests || '', budgetPerPerson: p.budget ? p.budget.perPerson : p.price.perPerson, total: p.price.total, currency: 'PKR', created_at: now(), updated_at: now() };
  db.packages.push(k);
  if (p.visa) travellers.forEach((t) => db.apps.push({ id: id(), ref: ref('TPV'), user_id: u.id, product_id: p.visa.productId, status: 'package_pending', package_id: k.id,
    applicant: { fullName: `${t.firstName} ${t.lastName}`, gender: t.gender, birthDate: t.birthDate, nationality: t.nationality, passportNumber: t.passportNumber, passportExpiry: t.passportExpiry, occupation: '', email: contact.email, phone: contact.phone, city: '' },
    travel: { travelDate: p.startDate, returnDate: p.endDate, purpose: 'Tourism', notes: `Part of tour ${k.ref}.`, packageRef: k.ref }, amount: p.visa.feePerPerson, currency: 'PKR', created_at: now(), updated_at: now() }));
  return { booking: pkView(k) };
});
on('GET', '/api/packages/bookings', (c) => ({ bookings: db.packages.filter((k) => k.user_id === me(c).id).reverse().map((k) => pkView(k, false)) }));
on('GET', '/api/packages/bookings/:ref', (c) => ({ booking: pkView(myPkg(c)), generalNotes: PK_NOTES }));
on('POST', '/api/packages/bookings/:ref/cancel', (c) => { const k = myPkg(c); if (!['pending_payment', 'visa_payment_pending'].includes(k.status)) fail(400, 'Only orders pending payment can be cancelled.');
  k.status = 'cancelled'; k.updated_at = now(); db.apps.filter((a) => a.package_id === k.id && a.status === 'package_pending').forEach((a) => { a.status = 'cancelled'; }); return { booking: pkView(k) }; });
on('POST', '/api/packages/bookings/:ref/messages', (c) => { const k = myPkg(c); pkMsg(k, me(c), 'customer', req(c.body.body, 'Message')); return { booking: pkView(k) }; });
on('GET', '/api/admin/packages', (c) => { staff(c); const st = c.query.get('status'), q = c.query.get('q');
  return { bookings: db.packages.filter((k) => (!st || k.status === st) && match(q, k.ref, k.destination, k.flightPnr, customer(k.user_id)?.email, customer(k.user_id)?.name, JSON.stringify(k.travellers))).reverse().map((k) => ({ ...pkView(k, false), customer: customer(k.user_id) })) }; });
on('GET', '/api/admin/packages/:ref', (c) => { staff(c); return { booking: pkAdmin(getPkg(c.params.ref)) }; });
on('PATCH', '/api/admin/packages/:ref', (c) => {
  const u = staff(c); const k = getPkg(c.params.ref); const b = c.body;
  const status = b.status || k.status; if (!PK_STATUS_LABEL[status]) fail(400, 'Invalid status');
  const prev = k.status;
  Object.assign(k, { status, flightPnr: b.flightPnr || null, hotelConfirmation: b.hotelConfirmation || null, notes: b.adminNotes || '', updated_at: now() });
  if (status === 'cancelled') db.apps.filter((a) => a.package_id === k.id && a.status === 'package_pending').forEach((a) => { a.status = 'cancelled'; });
  if (status !== prev || b.message) pkMsg(k, u, 'staff', `${status !== prev ? `Package status updated to: ${PK_STATUS_LABEL[status]}.` : ''}${b.message ? ` ${b.message}` : ''}`.trim());
  return { booking: pkAdmin(k) };
});
on('POST', '/api/admin/packages/:ref/messages', (c) => { const u = staff(c); const k = getPkg(c.params.ref); pkMsg(k, u, 'staff', req(c.body.body, 'Message')); return { booking: pkAdmin(k) }; });
on('POST', '/api/admin/packages/:ref/attachments', (c) => { staff(c); const k = getPkg(c.params.ref); addAttachment('package', k.id, c.body, 'Travel Document'); return { booking: pkAdmin(k) }; });
on('GET', '/api/admin/package-setup', (c) => { staff(c); return {
  destinations: db.destinations.slice().sort((a, b) => a.sort - b.sort).map((d) => ({ ...destOut(d), tours: db.tours.filter((t) => t.destinationId === d.id).sort((a, b) => a.priority - b.priority || a.id - b.id) })),
  visaProducts: db.products.slice().sort((a, b) => a.sort - b.sort).map((p) => ({ id: p.id, label: `${p.country}: ${p.visaType}`, fee: p.fee, active: !!p.active })),
  hotelCities: HOTEL_CITIES.map((x) => ({ code: x.code, city: x.city, country: x.country })), departures: PK_DEPARTURES, tiers: TOUR_TIERS, themes: TOUR_THEMES.map(([key, label]) => ({ key, label })), charge: db.packageCharge }; });
const destIn = (b, d) => {
  if (!AP.get(String(b.airport || '').toUpperCase())) fail(400, 'Please enter a valid gateway airport code (e.g. DXB).');
  const stays = (b.stays || []).filter((x) => HOTEL_CITIES.some((h) => h.code === x.city)).map((x) => ({ city: x.city, share: Number(x.share) || 1 }));
  if (!stays.length) fail(400, 'Please select at least one hotel city.');
  return Object.assign(d, { name: req(b.name, 'Destination name'), country: req(b.country, 'Country'), countryCode: req(b.countryCode, 'Country code').toUpperCase().slice(0, 2), region: b.region === 'domestic' ? 'domestic' : 'international',
    airport: String(b.airport).toUpperCase(), roadFrom: b.roadFrom || [], stays, visaProductId: b.visaProductId ? Number(b.visaProductId) : null, visaNote: b.visaNote || '', insuranceRequired: !!b.insuranceRequired,
    themes: b.themes || [], months: (b.months || []).map(Number), minNights: Number(b.minNights) || 3, maxNights: Math.max(Number(b.minNights) || 3, Number(b.maxNights) || 14), leadDays: Number(b.leadDays) || 0,
    priority: Number(b.priority) || 0, summary: b.summary || '', notes: String(b.notes || '').split('\n').map((x) => x.trim()).filter(Boolean), active: b.active !== false, sort: Number(b.sort) || 0 });
};
on('POST', '/api/admin/tour-destinations', (c) => { staff(c); const d = destIn(c.body, { id: Math.max(0, ...db.destinations.map((x) => x.id)) + 1 }); d.key = d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'); db.destinations.push(d); return { destination: destOut(d) }; });
on('PUT', '/api/admin/tour-destinations/:id', (c) => { staff(c); const d = db.destinations.find((x) => x.id === Number(c.params.id)) || fail(404, 'Destination not found.'); return { destination: destOut(destIn(c.body, d)) }; });
const tourIn = (b, t) => Object.assign(t, { name: req(b.name, 'Tour name'), kind: b.kind === 'transfer' ? 'transfer' : 'tour', duration: b.duration || '', minTier: TOUR_TIERS.some((x) => x.key === b.minTier) ? b.minTier : 'standard',
  priceAdult: Math.max(0, Math.round(Number(b.priceAdult) || 0)), priceChild: Math.max(0, Math.round(Number(b.priceChild ?? b.priceAdult) || 0)), description: b.description || '', priority: Number(b.priority) || 0, active: b.active !== false, currency: 'PKR' });
on('POST', '/api/admin/local-tours', (c) => { staff(c); const d = db.destinations.find((x) => x.id === Number(c.body.destinationId)) || fail(400, 'Please select the destination.'); const t = tourIn(c.body, { id: Math.max(0, ...db.tours.map((x) => x.id)) + 1, destinationId: d.id }); db.tours.push(t); return { tour: t }; });
on('PUT', '/api/admin/local-tours/:id', (c) => { staff(c); const t = db.tours.find((x) => x.id === Number(c.params.id)) || fail(404, 'Tour not found.'); return { tour: tourIn(c.body, t) }; });
on('DELETE', '/api/admin/local-tours/:id', (c) => { staff(c); db.tours = db.tours.filter((x) => x.id !== Number(c.params.id)); return { ok: true }; });
on('PUT', '/api/admin/package-charge', (c) => { staff(c); const percent = Number(c.body.percent), fixed = Number(c.body.fixed);
  if (!(percent >= 0 && percent <= 50) || !(fixed >= 0)) fail(400, 'The service charge must be 0–50% plus a non-negative fixed amount per traveller.'); db.packageCharge = { percent, fixed: Math.round(fixed) }; return { charge: db.packageCharge }; });

function routes(method, path, ctx = {}) {
  for (const [m, re, fn] of R) { const x = path.match(re); if (m === method && x) return fn({ ...ctx, params: x.groups || {} }); }
  fail(404, 'Not found');
}

export function handle(method, url, body, token) {
  const [path, qs] = url.split('?');
  const user = token ? db.users.find((u) => String(u.id) === token) : null;
  const ctx = { body: body || {}, query: new URLSearchParams(qs || ''), user };
  const data = routes(method, path, ctx);
  if (method !== 'GET') save();
  return JSON.parse(JSON.stringify(data));
}

// For opening uploaded files in the demo
export function demoFile(url) {
  const vi = url.match(/\/api\/(?:vendor|admin\/vendor-invoices)\/(?:invoices\/)?(\d+)\/file$/);
  if (vi) { const i = vInv().find((x) => x.id === Number(vi[1])); return i && files.get(i.file.stored) ? { ...files.get(i.file.stored), filename: i.file.filename } : { missing: true }; }
  const at = url.match(/\/api\/attachments\/(\d+)$/);
  if (at) { const a = db.attachments.find((x) => x.id === Number(at[1])); return a && files.get(a.stored_name) ? { ...files.get(a.stored_name), filename: a.filename } : { missing: true }; }
  const m = url.match(/\/api\/(?:visa\/documents\/(\d+)|admin\/payments\/([^/]+)\/slip)$/);
  if (!m) return null;
  if (m[1]) { const d = db.docs.find((x) => x.id === Number(m[1])); return d && files.get(d.stored_name) ? { ...files.get(d.stored_name), filename: d.filename } : { missing: true }; }
  const p = db.payments.find((x) => x.ref === m[2]); const s = p?.details?.slip;
  return s && files.get(s.stored) ? { ...files.get(s.stored), filename: s.filename } : { missing: true };
}

export function resetDemo() { db = fresh(); save(); }

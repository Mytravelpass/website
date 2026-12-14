'use strict';
// Tour Packages: the customer enters a budget per person, travel dates and travellers; the planner searches
// flights, hotels, visa services, local tours and (where required) insurance for every active destination and
// returns complete packages from the most economical to the most premium that fit the budget.
// Payment places the order; every component is then confirmed manually by staff (Admin › Tour packages).
const crypto = require('crypto');
const { one, all, run, json, parse, getSetting, setSetting, transaction } = require('../db');
const { fail } = require('../lib/http');
const { requireUser, requireStaff, requireAdmin, rateLimit } = require('../lib/auth');
const { makeRef, isEmail, isDate, str, int, todayISO, ageOn, round } = require('../lib/util');
const { byCode } = require('../lib/airports');
const { byCity, CITIES } = require('../lib/hotel-cities');
const { insQuote } = require('../lib/insurance');
const { saveUpload } = require('../lib/files');
const { notify, emit, sendEmail } = require('../lib/notify');
const core = require('../lib/planner-core');
const { TOUR_TIERS, TOUR_THEMES } = require('../lib/tour-catalogue');
const F = require('../providers/flights');
const H = require('../providers/hotels');
const config = require('../config');

const DEPARTURES = ['KHI', 'LHE', 'ISB', 'PEW', 'MUX', 'LYP', 'SKT', 'UET'].map((code) => ({ code, city: byCode.get(code)?.city || code }));
const THEME_KEYS = TOUR_THEMES.map(([k]) => k);
const TIER_KEYS = TOUR_TIERS.map((t) => t.key);
const STATUSES = ['visa_payment_pending', 'visa_processing', 'visa_approved', 'pending_payment', 'payment_review', 'paid', 'in_progress', 'confirmed', 'completed', 'cancelled'];
const STATUS_LABEL = {
  visa_payment_pending: 'Visa and Insurance Payment Pending', visa_processing: 'Visa Application in Process', visa_approved: 'Visa Approved – Balance Payment Pending',
  pending_payment: 'Payment Pending', payment_review: 'Payment Under Verification', paid: 'Paid – Under Review by Our Team', in_progress: 'Arrangements in Progress',
  confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled',
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const TITLES = ['MR', 'MRS', 'MS', 'MISS', 'MSTR'];

// ---- package options stay in memory for 30 minutes; the app only ever sends an option id back ----
const TTL = 30 * 60 * 1000;
const options = new Map();
const newId = () => crypto.randomBytes(9).toString('base64url');
function remember(pkg, query) { pkg.id = newId(); options.set(pkg.id, { pkg, query, exp: Date.now() + TTL }); return pkg; }
function recall(id) {
  const hit = options.get(id);
  if (!hit || hit.exp < Date.now()) { options.delete(id); return null; }
  return hit;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of options) if (v.exp < now) options.delete(k); }, 60000).unref();

// ---- catalogue rows ----
const cityName = (code) => (byCity.get(code)?.city || code).replace(/ \(.*\)/, '');
function destView(d) {
  return {
    id: d.id, key: d.key, name: d.name, country: d.country, countryCode: d.country_code, region: d.region, airport: d.airport,
    roadFrom: parse(d.road_from, []), stays: parse(d.stays, []).map(([city, share]) => ({ city, share, cityName: cityName(city) })),
    visaProductId: d.visa_product_id, visaNote: d.visa_note || '', insuranceRequired: !!d.insurance_required,
    themes: parse(d.themes, []), months: parse(d.months, []), minNights: d.min_nights, maxNights: d.max_nights, leadDays: d.lead_days,
    priority: d.priority, summary: d.summary || '', notes: parse(d.notes, []), active: !!d.active, sort: d.sort,
  };
}
function tourView(t) {
  return { id: t.id, destinationId: t.destination_id, name: t.name, kind: t.kind, duration: t.duration || '', minTier: t.min_tier, priceAdult: t.price_adult, priceChild: t.price_child, currency: t.currency, description: t.description || '', priority: t.priority, active: !!t.active };
}

// prices including the markups configured for flights and hotels
function flightMarkup(total) { const m = getSetting('markup', { percent: 0, fixed: 0 }); return round(total * (Number(m.percent) || 0) / 100 + (Number(m.fixed) || 0)); }
function hotelMarkup(total) { const m = getSetting('hotelMarkup', { percent: 0, fixed: 0 }); return round(total * (Number(m.percent) || 0) / 100 + (Number(m.fixed) || 0)); }
const withFlightMarkup = (o) => { const mk = flightMarkup(o.price.total); return { ...o, price: { ...o.price, taxes: round(o.price.taxes + mk), total: round(o.price.total + mk) } }; };

function parseSearch(b = {}) {
  const budget = Math.round(Number(String(b.budget ?? '').replace(/[,\s]/g, '')));
  if (!(budget >= 10000 && budget <= 10000000)) fail(400, 'Please enter a budget per person between Rs 10,000 and Rs 10,000,000.');
  const origin = String(b.origin || '').toUpperCase();
  const dep = DEPARTURES.find((x) => x.code === origin) || fail(400, 'Please select the city of departure.');
  if (!isDate(b.startDate) || b.startDate < todayISO()) fail(400, 'Please select a departure date from today onwards.');
  const q = {
    budget, origin, originCity: dep.city, startDate: b.startDate,
    nights: int(b.nights ?? 5, 'Number of nights', { min: 2, max: 21 }),
    adults: int(b.adults ?? 1, 'Adults', { min: 1, max: 9 }),
    children: int(b.children ?? 0, 'Children', { min: 0, max: 4 }),
    theme: THEME_KEYS.includes(b.theme) ? b.theme : '',
    region: ['international', 'domestic'].includes(b.region) ? b.region : '',
    scope: b.scope === 'essentials' ? 'essentials' : 'complete',
    destination: /^[a-z0-9-]{2,40}$/.test(String(b.destination || '')) ? String(b.destination) : '',
  };
  if (q.adults + q.children > 9) fail(400, 'A maximum of nine (9) travellers is permitted per package. For a larger group, please make a second booking.');
  return q;
}
const publicQuery = (q) => ({ budget: q.budget, origin: q.origin, originCity: q.originCity, startDate: q.startDate, endDate: core.pkAddDays(q.startDate, q.nights), nights: q.nights, adults: q.adults, children: q.children, theme: q.theme, region: q.region, scope: q.scope, destination: q.destination });

// ---- keeping searches fast and safe ----
// "All destinations" searches the featured destinations only; a country is searched when the customer picks it.
// Each destination has a time limit, at most four are searched at once, and identical searches within
// three minutes share one result, so a slow supplier or a burst of visitors cannot slow the app down.
// Countries shown with the featured destinations (Europe and the Americas); every other country is searched when picked
const FEATURED_COUNTRIES = new Set(['country-gb', 'country-de', 'country-it', 'country-es', 'country-ch', 'country-nl', 'country-us', 'country-ca']);
const isCountry = (d) => d.key.startsWith('country-') && !FEATURED_COUNTRIES.has(d.key);
const DEST_TIMEOUT = 25000;
const withTimeout = (promise, ms, label) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${label}: the suppliers did not respond in time.`)), ms).unref?.())]);
async function mapLimit(list, limit, fn) {
  const out = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => { while (next < list.length) { const i = next++; out[i] = await fn(list[i]); } }));
  return out;
}
const searchCache = new Map();
const SEARCH_TTL = 3 * 60 * 1000;
setInterval(() => { const now = Date.now(); for (const [k, v] of searchCache) if (v.exp < now) searchCache.delete(k); }, 60000).unref();

// What the customer sees: no supplier codes or internal ids
function customerPackage(p) {
  if (!p) return p;
  const { flight, stays, ...rest } = p;
  return {
    ...rest,
    flight: flight ? { slices: flight.slices, stops: flight.stops, baggage: flight.baggage, refundable: flight.refundable, carrierName: flight.carrierName, price: flight.price } : null,
    stays: stays.map(({ rateKey, hotel: { provider, code, ...h }, ...s }) => ({ ...s, hotel: h })),
  };
}
function cardView(p) {
  return {
    id: p.id, destKey: p.destKey, tier: p.tier, tierLabel: p.tierLabel, tierRank: p.tierRank, destination: p.destination,
    startDate: p.startDate, endDate: p.endDate, nights: p.nights,
    flight: p.flight ? { carrierName: p.flight.carrierName, stops: p.flight.stops } : null,
    stays: p.stays.map((s) => ({ cityName: s.cityName, nights: s.nights, board: s.board, hotel: { name: s.hotel.name, stars: s.hotel.stars } })),
    tours: p.tours.filter((t) => t.kind !== 'transfer').map((t) => t.name), transfers: p.tours.some((t) => t.kind === 'transfer'),
    visa: p.visa ? { visaType: p.visa.visaType } : null, visaFree: !p.visa, visaByTeam: !p.visa && p.destination.region === 'international' && !!p.visaNote, insurance: !!p.insurance,
    scope: p.scope, scopeLabel: p.scopeLabel, guide: p.guide ? p.guide.label : null, vaccinations: !!(p.vaccinations && p.vaccinations.included), selfArranged: p.selfArranged || [],
    price: { perPerson: p.price.perPerson, total: p.price.total, currency: p.price.currency }, budget: p.budget,
  };
}

async function buildFor(d, q, charge) {
  const reasons = [];
  // flights (none when the destination is reached by road from this city)
  let flights = null;
  const byRoad = d.roadFrom.includes(q.origin) || q.origin === d.airport;
  if (!byRoad) {
    const ret = core.pkAddDays(q.startDate, q.nights);
    const fq = {
      tripType: 'return', legs: [{ origin: q.origin, destination: d.airport, date: q.startDate }, { origin: d.airport, destination: q.origin, date: ret }],
      origin: q.origin, destination: d.airport, departDate: q.startDate, returnDate: ret, adults: q.adults, children: q.children, infants: 0, cabin: 'Economy',
    };
    const { offers } = await F.getProvider().search(fq);
    flights = offers.filter((o) => o.price.currency === config.currency && core.pkLayoverOk(o)).map(withFlightMarkup);
    if (!flights.length) return { packages: [], reason: `${d.name}: no flights are available on the selected dates.` };
  }
  // hotels for each city of the stay
  const split = core.pkSplitNights(q.nights, d.stays.map((s) => s.share));
  if (split.some((n) => n < 1)) return { packages: [] };
  const room = core.pkRooms(q.adults, q.children);
  let cursor = q.startDate;
  const plan = d.stays.map((s, i) => { const checkIn = cursor; cursor = core.pkAddDays(cursor, split[i]); return { ...s, landmark: byCity.get(s.city)?.landmark || null, areas: byCity.get(s.city)?.areas || [], checkIn, checkOut: cursor, nights: split[i] }; });
  const stays = await Promise.all(plan.map(async (s) => {
    const cityInfo = byCity.get(s.city);
    if (!cityInfo) return null;
    const { hotels } = await H.search({ city: cityInfo.code, cityInfo, checkIn: s.checkIn, checkOut: s.checkOut, nights: s.nights, rooms: room.rooms, adults: room.adults, children: room.children, childAges: Array(room.children).fill(8) });
    const priced = hotels.map((h) => ({
      ...h,
      rooms: h.rooms.map((r) => ({ name: r.name, rates: r.rates.filter((x) => x.price.currency === config.currency).map((x) => ({ ...x, price: { ...x.price, total: round(x.price.total + hotelMarkup(x.price.total)) } })) })).filter((r) => r.rates.length),
    })).filter((h) => h.rooms.length);
    return { city: s.city, cityName: s.cityName, checkIn: s.checkIn, checkOut: s.checkOut, nights: s.nights, rooms: room.rooms, hotels: priced };
  }));
  if (stays.some((s) => !s || !s.hotels.length)) return { packages: [], reason: `${d.name}: no hotel availability on the selected dates.` };
  // visa
  let visa = null;
  if (d.visaProductId) {
    const p = one('SELECT * FROM visa_products WHERE id = ? AND active = 1', d.visaProductId);
    if (!p || p.currency !== config.currency) return { packages: [], reason: `${d.name}: the visa is currently unavailable.` };
    visa = { id: p.id, country: p.country, visaType: p.visa_type, processingDays: p.processing_days, fee: p.fee };
  }
  // travel insurance: always in a complete international package, and whenever the visa requires it (e.g. Schengen)
  let insurance = null;
  if (d.insuranceRequired || (q.scope === 'complete' && d.region === 'international')) {
    const plans = all('SELECT * FROM insurance_plans WHERE active = 1 ORDER BY sort, id').filter((p) => p.currency === config.currency);
    const preferred = plans.filter((p) => core.pkInsuranceFits(p, d.countryCode));
    const days = q.nights + 1;
    const quotes = (preferred.length ? preferred : plans).map((p) => ({ p, qt: insQuote(parse(p.pricing, { bands: [] }), days, q.adults + q.children, 0) })).filter((x) => x.qt.ok).sort((a, b) => a.qt.total - b.qt.total);
    if (quotes.length) insurance = { planId: quotes[0].p.id, name: quotes[0].p.name, coverage: quotes[0].p.coverage, total: round(quotes[0].qt.total) };
    else if (d.insuranceRequired) return { packages: [], reason: `${d.name}: the required travel insurance is not available for this duration.` };
  }
  const tours = all('SELECT * FROM local_tours WHERE destination_id = ? AND active = 1 ORDER BY priority, id', d.id).map(tourView);
  const extras = getSetting('packageExtras', { vaccineFee: 2500, guideRate: 9000 });
  const packages = TIER_KEYS.map((tier) => core.pkBuild({ tier, dest: d, q, flights, stays, tours, visa, insurance, charge, scope: q.scope, vaccineFee: extras.vaccineFee, guideRate: extras.guideRate })).filter(Boolean);
  return { packages, reasons };
}

function travellerIn(t = {}, n, intl, pkg) {
  const type = t.type === 'child' ? 'child' : 'adult';
  const title = TITLES.includes(t.title) ? t.title : fail(400, `${n}: please select a title.`);
  const firstName = str(t.firstName, `${n} given name(s)`, { max: 40 });
  const lastName = str(t.lastName, `${n} surname`, { max: 40 });
  if (!/^[A-Za-z][A-Za-z '\-]*$/.test(firstName + lastName)) fail(400, `${n}: names must be entered in English letters exactly as they appear in the passport.`);
  const gender = ['M', 'F'].includes(t.gender) ? t.gender : fail(400, `${n}: please select gender.`);
  if (!isDate(t.birthDate) || t.birthDate > todayISO()) fail(400, `${n}: date of birth is a mandatory field.`);
  const age = ageOn(t.birthDate, pkg.startDate);
  if (type === 'adult' && age < 12) fail(400, `${n}: adult travellers must be 12 years of age or older on the date of travel.`);
  if (type === 'child' && (age < 2 || age >= 12)) fail(400, `${n}: child travellers must be between 2 and 11 years of age on the date of travel.`);
  const out = { type, title, firstName, lastName, gender, birthDate: t.birthDate };
  if (intl) {
    out.nationality = /^[A-Z]{2}$/.test(t.nationality) ? t.nationality : 'PK';
    out.passportNumber = str(t.passportNumber, `${n} passport number`, { min: 5, max: 20 }).toUpperCase();
    if (!isDate(t.passportExpiry)) fail(400, `${n}: the passport expiry date is mandatory.`);
    const sixMonths = core.pkAddDays(pkg.startDate, 183);
    if (t.passportExpiry < sixMonths) fail(400, `${n}: the passport must be valid for at least six (6) months from the date of departure.`);
    out.passportExpiry = t.passportExpiry;
  } else {
    out.cnic = str(t.cnic, `${n} CNIC / B-Form number`, { required: false, max: 15 });
  }
  return out;
}

function visaSummary(a) {
  const p = one('SELECT requirements FROM visa_products WHERE id = ?', a.product_id);
  const reqs = parse(p?.requirements, []).filter((r) => r.required);
  const docs = all(`SELECT doc_type FROM visa_documents WHERE application_id = ? AND uploaded_by = 'customer'`, a.id).map((d) => d.doc_type);
  const applicant = parse(a.applicant, {});
  return { ref: a.ref, status: a.status, applicant: applicant.fullName, mandatory: reqs.length, uploaded: reqs.filter((r) => docs.includes(r.key)).length, files: docs.length };
}

function packageView(b, { withDetail = false, staff = false } = {}) {
  const pkg = parse(b.package, {});
  const v = {
    ref: b.ref, status: b.status, statusLabel: STATUS_LABEL[b.status] || b.status, destination: b.destination, tier: b.tier, startDate: b.start_date, endDate: b.end_date,
    package: staff ? pkg : customerPackage(pkg), travellers: parse(b.travellers, []), contact: parse(b.contact, {}), requests: b.requests,
    budgetPerPerson: b.budget_per_person, total: b.total_amount, currency: b.currency, flightPnr: b.flight_pnr, hotelConfirmation: b.hotel_confirmation,
    createdAt: b.created_at, updatedAt: b.updated_at,
  };
  if (withDetail) {
    v.visaApplications = all('SELECT * FROM visa_applications WHERE package_id = ? ORDER BY id', b.id).map(visaSummary);
    v.messages = all(`SELECT m.id, m.author_role, m.body, m.created_at, u.name AS author_name FROM messages m LEFT JOIN users u ON u.id = m.author_id
                      WHERE m.item_type = 'package' AND m.item_id = ? ORDER BY m.id`, b.id);
    v.attachments = all(`SELECT id, label, filename, mime, size, created_at FROM attachments WHERE item_type = 'package' AND item_id = ? ORDER BY id`, b.id);
    v.payments = all('SELECT ref, method, amount, currency, status, created_at FROM payments WHERE item_type = ? AND item_id = ? ORDER BY id DESC', 'package', b.id);
  }
  return v;
}

const GENERAL_NOTES = [
  'Payment confirms your order only. It does not confirm the flights, hotel, tours or visa. Every component is reviewed and confirmed by our team, and you are notified once the package is confirmed.',
  'Prices are calculated from the fares and hotel rates available at the time of the search and are subject to availability until confirmed by our team. Should a component become unavailable, our team will contact you with an alternative of a similar standard before proceeding.',
  'Visa issuance is at the sole discretion of the embassy or issuing authority. The visa fee is payable for the processing of the application and does not guarantee a visa.',
  'For international packages, the documents required for the visa must be uploaded for each traveller after booking. Processing begins once payment is received and the mandatory documents are complete.',
  'Passports must be valid for at least six (6) months from the date of departure. Names must be entered exactly as they appear in the passport.',
];


// ---- Make Your Tour: the customer chooses each part (flight, hotels, excursions, conveyance), then the tour is composed ----
function tourPlan(b = {}) {
  const d0 = one('SELECT * FROM tour_destinations WHERE key = ? AND active = 1', String(b.destination || ''));
  if (!d0) fail(400, 'Please select a destination.');
  const d = destView(d0);
  const dep = DEPARTURES.find((x) => x.code === String(b.origin || '').toUpperCase()) || fail(400, 'Please select the city of departure.');
  if (!isDate(b.startDate) || b.startDate < todayISO()) fail(400, 'Please select a departure date from today onwards.');
  const q = { origin: dep.code, originCity: dep.city, startDate: b.startDate, nights: Math.min(21, Math.max(2, Number(b.nights) || 5)),
    adults: Math.min(9, Math.max(1, Number(b.adults) || 1)), children: Math.min(4, Math.max(0, Number(b.children) || 0)) };
  if (q.adults + q.children > 9) fail(400, 'A maximum of nine (9) travellers is permitted per tour. For a larger group, please make a second tour.');
  if (d.region === 'international' && q.origin === d.airport) fail(400, 'Please choose a different city of departure for this destination.');
  const month = Number(q.startDate.slice(5, 7)), ahead = Math.round((Date.parse(q.startDate) - Date.parse(todayISO())) / 86400000);
  if (d.months.length && !d.months.includes(month)) fail(400, `${d.name} is not offered for travel in ${MONTHS[month - 1]}. Please choose other dates.`);
  if (q.nights < d.minNights || q.nights > d.maxNights) fail(400, `${d.name} can be planned for ${d.minNights} to ${d.maxNights} nights.`);
  if (ahead < d.leadDays) fail(400, `${d.name} must be planned at least ${d.leadDays} days before departure${d.visaProductId ? ' to allow for visa processing' : ''}. Please choose a later date.`);
  if (d.stays.length > q.nights) fail(400, `${d.name} needs at least ${d.stays.length} nights.`);
  const roadTrip = d.region === 'domestic' && (d.roadFrom.includes(q.origin) || q.origin === d.airport);
  const split = core.pkSplitNights(q.nights, d.stays.map((x) => x.share));
  const room = core.pkRooms(q.adults, q.children);
  let cursor = q.startDate;
  const stays = d.stays.map((st, i) => {
    const info = byCity.get(st.city);
    const checkIn = cursor; cursor = core.pkAddDays(cursor, split[i]);
    return { city: st.city, cityName: st.cityName, landmark: info?.landmark || null, areas: info?.areas || [], checkIn, checkOut: cursor, nights: split[i], rooms: room.rooms,
      search: { city: st.city, checkIn, checkOut: cursor, rooms: room.rooms, adults: room.adults, children: room.children, childAges: Array(room.children).fill(8) } };
  });
  const allTours = all('SELECT * FROM local_tours WHERE destination_id = ? AND active = 1 ORDER BY priority, id', d.id).map(tourView);
  const transferTour = allTours.find((t) => t.kind === 'transfer');
  const tours = allTours.filter((t) => t.kind !== 'transfer');
  const own = d.visaProductId ? one('SELECT * FROM visa_products WHERE id = ? AND active = 1', d.visaProductId) : null;
  const visas = own ? [own, ...all('SELECT * FROM visa_products WHERE active = 1 AND country_code = ? AND id <> ? ORDER BY sort, id', own.country_code, own.id)]
    .filter((v) => v.currency === config.currency).map((v) => ({ id: v.id, country: v.country, visaType: v.visa_type, processingDays: v.processing_days, stay: v.stay, fee: v.fee })) : [];
  // travel insurance: required for every international tour (the most economical plan that suits the destination)
  let insurance = null;
  if (d.region === 'international' || d.insuranceRequired) {
    const plans = all('SELECT * FROM insurance_plans WHERE active = 1 ORDER BY sort, id').filter((p) => p.currency === config.currency);
    const preferred = plans.filter((p) => core.pkInsuranceFits(p, d.countryCode));
    const quotes = (preferred.length ? preferred : plans).map((p) => ({ p, qt: insQuote(parse(p.pricing, { bands: [] }), q.nights + 1, q.adults + q.children, 0) })).filter((x) => x.qt.ok).sort((a, b2) => a.qt.total - b2.qt.total);
    if (quotes.length) insurance = { planId: quotes[0].p.id, name: quotes[0].p.name, coverage: quotes[0].p.coverage, total: round(quotes[0].qt.total) };
  }
  return { d, q, roadTrip, stays, tours, transferTour, visas, insurance };
}

module.exports = (r) => {
  r.get('/api/packages/meta', () => ({
    departures: DEPARTURES, tiers: TOUR_TIERS, themes: TOUR_THEMES.map(([key, label]) => ({ key, label })), generalNotes: GENERAL_NOTES,
    scopes: Object.entries(core.PK_SCOPES).map(([key, v]) => ({ key, ...v })),
    ...(() => {
      const list = all('SELECT * FROM tour_destinations WHERE active = 1 ORDER BY sort, name').map(destView);
      return {
        destinations: list.filter((d) => !isCountry(d)).map((d) => ({ key: d.key, name: d.name, country: d.country, region: d.region, summary: d.summary, months: d.months, minNights: d.minNights, maxNights: d.maxNights })),
        countries: list.filter(isCountry).map((d) => ({ key: d.key, name: d.name })).sort((a, b) => a.name.localeCompare(b.name)),
      };
    })(),
  }));

  r.post('/api/packages/search', async (ctx) => {
    const q = parseSearch(ctx.body);
    rateLimit(`psearch:${ctx.ip}`, 15, 60000);
    const cacheKey = JSON.stringify(publicQuery(q));
    const cached = searchCache.get(cacheKey);
    if (cached && cached.exp > Date.now()) return cached.value;
    const month = Number(q.startDate.slice(5, 7));
    const daysAhead = Math.round((Date.parse(q.startDate) - Date.parse(todayISO())) / 86400000);
    const notices = [];
    const eligible = all('SELECT * FROM tour_destinations WHERE active = 1 ORDER BY sort, name').map(destView).filter((d) => {
      if (q.destination) { if (d.key !== q.destination) return false; }
      else {
        if (isCountry(d)) return false;
        if (q.region && d.region !== q.region) return false;
        if (q.theme && !d.themes.includes(q.theme)) return false;
      }
      if (d.region === 'international' && q.origin === d.airport) return false;
      if (d.months.length && !d.months.includes(month)) { notices.push(`${d.name} is not offered for travel in ${MONTHS[month - 1]}.`); return false; }
      if (q.nights < d.minNights || q.nights > d.maxNights) { notices.push(`${d.name} packages are available for ${d.minNights} to ${d.maxNights} nights.`); return false; }
      if (daysAhead < d.leadDays) { notices.push(`${d.name} must be booked at least ${d.leadDays} days before departure${d.visaProductId ? ' to allow for visa processing' : ''}.`); return false; }
      if (d.stays.length > q.nights) return false;
      return true;
    });
    const charge = getSetting('packageCharge', { percent: 0, fixed: 0 });
    const results = await mapLimit(eligible, 4, (d) => withTimeout(buildFor(d, q, charge), DEST_TIMEOUT, d.name).catch((e) => { console.error(`[packages] ${d.key}:`, e.message); return { packages: [], reason: `${d.name}: prices could not be retrieved at this time. Please try again shortly.` }; }));
    results.forEach((x) => { if (x.reason) notices.push(x.reason); });
    const everything = results.flatMap((x) => x.packages).map((p) => remember(p, q));
    const within = core.pkSort(everything.filter((p) => p.budget.within));
    // closest options above the budget: the cheapest package of each destination that has nothing within the budget
    const fits = new Set(within.map((p) => p.destKey));
    const cheapestByDest = new Map();
    everything.filter((p) => !fits.has(p.destKey)).forEach((p) => { const c = cheapestByDest.get(p.destKey); if (!c || p.price.perPerson < c.price.perPerson) cheapestByDest.set(p.destKey, p); });
    // a picked destination shows every option above the budget; otherwise the closest destination of each
    const above = q.destination ? core.pkSort(everything.filter((p) => !p.budget.within)) : [...cheapestByDest.values()].sort((a, b) => a.price.perPerson - b.price.perPerson).slice(0, 8);
    const value = { query: publicQuery(q), packages: within.map(cardView), above: above.map(cardView), notices, tiers: TOUR_TIERS, searched: eligible.length };
    if (everything.length) searchCache.set(cacheKey, { value, exp: Date.now() + Math.min(SEARCH_TTL, TTL) });
    return value;
  });

  r.post('/api/packages/plan', (ctx) => {
    rateLimit(`pplan:${ctx.ip}`, 30, 60000);
    const { d, q, roadTrip, stays, tours, transferTour, visas, insurance } = tourPlan(ctx.body);
    const n = q.adults + q.children;
    const extras = getSetting('packageExtras', { vaccineFee: 2500, guideRate: 9000 });
    const vacc = core.pkVaccines(d);
    return {
      destination: { key: d.key, name: d.name, country: d.country, countryCode: d.countryCode, region: d.region, summary: d.summary, airport: d.airport },
      query: { ...q, endDate: core.pkAddDays(q.startDate, q.nights) }, roadTrip,
      flightSearch: roadTrip ? null : { origin: q.origin, destination: d.airport, departDate: q.startDate, returnDate: core.pkAddDays(q.startDate, q.nights), adults: q.adults, children: q.children, infants: 0, cabin: 'Economy' },
      stays: stays.map(({ landmark, areas, ...s2 }) => s2),
      tours: tours.map((t) => ({ id: t.id, name: t.name, duration: t.duration, description: t.description, priceAdult: t.priceAdult, priceChild: t.priceChild, price: round(t.priceAdult * q.adults + t.priceChild * q.children) })),
      conveyance: core.pkConveyance({ ...d, roadTrip }, q, transferTour).filter((x) => !(roadTrip && x.key !== 'car')),
      guidePerDay: extras.guideRate,
      visas: visas.map((v) => ({ ...v, total: round(v.fee * n) })),
      visaNote: visas.length ? null : (d.visaNote || (d.region === 'domestic' ? 'No visa is required. Travellers must carry their original CNIC (B-Form for children).' : 'No visa needs to be arranged in advance.')),
      insurance,
      vaccinations: vacc.length ? { items: vacc, feePerPerson: extras.vaccineFee, total: extras.vaccineFee * n } : null,
    };
  });

  r.post('/api/packages/compose', (ctx) => {
    rateLimit(`pcompose:${ctx.ip}`, 30, 60000);
    const b = ctx.body || {};
    const { d, q, roadTrip, stays, tours, transferTour, visas, insurance } = tourPlan(b);
    let flight = null;
    if (b.flightId && !roadTrip) {
      const hit = F.recall(String(b.flightId));
      if (!hit) fail(410, 'The selected flight is no longer available. Please choose your flight again.');
      if (!core.pkLayoverOk(hit.offer)) fail(400, 'Please choose a flight with connections of under 8 hours.');
      flight = withFlightMarkup(hit.offer);
    }
    const rateIds = Array.isArray(b.rateIds) ? b.rateIds : [];
    const chosen = stays.map((st, i) => {
      if (!rateIds[i]) return st;
      const hit = H.recallRate(String(rateIds[i]));
      if (!hit) fail(410, `The room chosen for ${st.cityName} is no longer available. Please choose it again.`);
      if (hit.query.city !== st.city || hit.query.checkIn !== st.checkIn || hit.query.checkOut !== st.checkOut) fail(400, `The hotel chosen for ${st.cityName} does not match the tour dates. Please choose it again.`);
      return { ...st, hotel: hit.hotel, rate: { ...hit.rate, price: { ...hit.rate.price, total: round(hit.rate.price.total + hotelMarkup(hit.rate.price.total)) } } };
    });
    const ids = new Set((Array.isArray(b.tourIds) ? b.tourIds : []).map(Number));
    const chosenTours = tours.filter((t) => ids.has(t.id));
    const conv = core.pkConveyance({ ...d, roadTrip }, q, transferTour).find((x) => x.key === String(b.conveyance || 'none')) || fail(400, 'Please choose how you will get around.');
    if (roadTrip && conv.key !== 'car') fail(400, 'This tour travels by road: a car with driver is included.');
    const visa = visas.length && !b.hasVisa ? (visas.find((v) => v.id === Number(b.visaId)) || visas[0]) : null;
    const extras = getSetting('packageExtras', { vaccineFee: 2500, guideRate: 9000 });
    const pkg = core.pkCompose({ dest: { ...d, roadTrip }, q, flight, stays: chosen, tours: chosenTours, conveyance: conv, guide: !!b.guide && chosenTours.length > 0,
      visa, visaHeld: !!b.hasVisa && d.region === 'international', insurance, vaccinations: !!b.vaccinations, charge: getSetting('packageCharge', { percent: 0, fixed: 0 }), vaccineFee: extras.vaccineFee, guideRate: extras.guideRate });
    remember(pkg, { ...q, scope: 'custom', budget: null, destination: d.key });
    return { id: pkg.id, price: pkg.price };
  });

  r.get('/api/packages/options/:id', (ctx) => {
    const hit = recall(ctx.params.id);
    if (!hit) fail(410, 'This package option has expired. Package prices are held for 30 minutes; please perform a new search.');
    return { package: customerPackage(hit.pkg), query: publicQuery(hit.query), generalNotes: GENERAL_NOTES };
  });

  r.post('/api/packages/bookings', (ctx) => {
    requireUser(ctx);
    const hit = recall(String(ctx.body.optionId || ''));
    if (!hit) fail(410, 'This package option has expired. Package prices are held for 30 minutes; please perform a new search.');
    const pkg = hit.pkg;
    pkg.payPlan = core.pkPayPlan(pkg);
    if (ctx.body.declaration !== true) fail(400, 'Please confirm the declaration to proceed.');
    const intl = pkg.destination.region === 'international';
    const list = Array.isArray(ctx.body.travellers) ? ctx.body.travellers : [];
    const travellers = list.map((t, i) => travellerIn(t, `Traveller ${i + 1}`, intl, pkg));
    if (travellers.filter((t) => t.type === 'adult').length !== pkg.travellers.adults || travellers.filter((t) => t.type === 'child').length !== pkg.travellers.children) {
      fail(400, 'The number of adult and child travellers does not match the package.');
    }
    const c = ctx.body.contact || {};
    const contact = { name: str(c.name, 'Contact name', { max: 80 }), email: String(c.email || '').trim().toLowerCase(), phone: str(c.phone, 'Contact mobile number', { min: 7, max: 20 }) };
    if (!isEmail(contact.email)) fail(400, 'Please enter a valid contact email address.');
    const requests = str(ctx.body.requests, 'Special requests', { required: false, max: 1000 });
    const ref = makeRef('TPK');
    const visaRefs = transaction(() => {
      const res = run(`INSERT INTO package_bookings(ref, user_id, status, destination, tier, start_date, end_date, package, travellers, contact, requests, budget_per_person, total_amount, currency)
                       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ref, ctx.user.id, pkg.payPlan.stages === 2 ? 'visa_payment_pending' : 'pending_payment', pkg.destination.name, pkg.tier, pkg.startDate, pkg.endDate, json(pkg), json(travellers), json(contact), requests || null,
        pkg.budget ? pkg.budget.perPerson : pkg.price.perPerson, pkg.price.total, pkg.price.currency);
      const out = [];
      if (pkg.visa) {
        const product = one('SELECT * FROM visa_products WHERE id = ?', pkg.visa.productId);
        if (!product) fail(400, 'The visa service for this package is no longer available. Please perform a new search.');
        travellers.forEach((t) => {
          const vref = makeRef('TPV');
          const applicant = { fullName: `${t.firstName} ${t.lastName}`, gender: t.gender, birthDate: t.birthDate, nationality: t.nationality, passportNumber: t.passportNumber, passportExpiry: t.passportExpiry, occupation: '', email: contact.email, phone: contact.phone, city: '' };
          const travel = { travelDate: pkg.startDate, returnDate: pkg.endDate, purpose: 'Tourism', notes: `Part of tour ${ref}.`, packageRef: ref };
          run('INSERT INTO visa_applications(ref, user_id, product_id, status, applicant, travel, amount, currency, package_id) VALUES(?,?,?,?,?,?,?,?,?)',
            vref, ctx.user.id, product.id, 'package_pending', json(applicant), json(travel), pkg.visa.feePerPerson, pkg.price.currency, res.lastInsertRowid);
          out.push(vref);
        });
      }
      return out;
    });
    const created = packageView(one('SELECT * FROM package_bookings WHERE ref = ?', ref), { withDetail: true });
    notify(ctx.user, 'Tour Order Received', `Your tour order ${ref} (${pkg.destination.name}, ${pkg.tierLabel}, ${pkg.startDate} to ${pkg.endDate}) has been received and is pending payment.${visaRefs.length ? ' Please upload the visa documents for each traveller.' : ''} Payment confirms the order; all arrangements are subject to confirmation by our team.`);
    emit('package.created', { ref, destination: pkg.destination.name, tier: pkg.tier, total: pkg.price.total, currency: pkg.price.currency, visaApplications: visaRefs, customer: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email } });
    return { booking: created };
  });

  const mine = (ctx) => {
    requireUser(ctx);
    return one('SELECT * FROM package_bookings WHERE ref = ? AND user_id = ?', ctx.params.ref, ctx.user.id) || fail(404, 'No tour was found with this reference.');
  };
  r.get('/api/packages/bookings', (ctx) => {
    requireUser(ctx);
    return { bookings: all('SELECT * FROM package_bookings WHERE user_id = ? ORDER BY id DESC LIMIT 200', ctx.user.id).map((b) => packageView(b)) };
  });
  r.get('/api/packages/bookings/:ref', (ctx) => ({ booking: packageView(mine(ctx), { withDetail: true }), generalNotes: GENERAL_NOTES }));
  r.post('/api/packages/bookings/:ref/cancel', (ctx) => {
    const b = mine(ctx);
    if (!['pending_payment', 'visa_payment_pending'].includes(b.status)) fail(400, 'Only orders pending payment can be cancelled.');
    transaction(() => {
      run(`UPDATE package_bookings SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`, b.id);
      run(`UPDATE visa_applications SET status = 'cancelled', updated_at = datetime('now') WHERE package_id = ? AND status = 'package_pending'`, b.id);
    });
    emit('package.cancelled', { ref: b.ref, by: 'customer' });
    return { booking: packageView(one('SELECT * FROM package_bookings WHERE id = ?', b.id), { withDetail: true }) };
  });
  r.post('/api/packages/bookings/:ref/messages', (ctx) => {
    const b = mine(ctx);
    const body = str(ctx.body.body, 'Message', { max: 2000 });
    run('INSERT INTO messages(item_type, item_id, author_id, author_role, body) VALUES(?,?,?,?,?)', 'package', b.id, ctx.user.id, 'customer', body);
    emit('package.message', { ref: b.ref, body });
    return { booking: packageView(b, { withDetail: true }) };
  });

  // ---------------- Admin: package orders ----------------
  const getPkg = (ref) => one('SELECT * FROM package_bookings WHERE ref = ?', ref) || fail(404, 'No tour was found with this reference.');
  const customer = (id) => one('SELECT id, name, email, phone FROM users WHERE id = ?', id);
  const adminView = (b) => ({ ...packageView(b, { withDetail: true, staff: true }), customer: customer(b.user_id), adminNotes: b.admin_notes });

  r.get('/api/admin/packages', (ctx) => {
    requireStaff(ctx);
    const status = ctx.query.get('status') || null, q = ctx.query.get('q') || null, like = `%${q || ''}%`;
    const rows = all(`SELECT p.* FROM package_bookings p JOIN users u ON u.id = p.user_id
      WHERE (? IS NULL OR p.status = ?) AND (? IS NULL OR p.ref LIKE ? OR p.destination LIKE ? OR u.email LIKE ? OR u.name LIKE ? OR p.flight_pnr LIKE ? OR p.travellers LIKE ?)
      ORDER BY p.id DESC LIMIT 300`, status, status, q, like, like, like, like, like, like);
    return { bookings: rows.map((b) => ({ ...packageView(b), customer: customer(b.user_id) })) };
  });
  r.get('/api/admin/packages/:ref', (ctx) => { requireStaff(ctx); return { booking: adminView(getPkg(ctx.params.ref)) }; });
  // The visa decision for a tour paid in two stages. Approval emails the customer a congratulations note with the
  // link to pay the balance; refusal closes the order (the balance is never charged).
  r.post('/api/admin/packages/:ref/visa-decision', (ctx) => {
    requireStaff(ctx);
    const b = getPkg(ctx.params.ref);
    if (b.status !== 'visa_processing') fail(400, 'A visa decision can only be recorded while the visa application is in process.');
    const approved = ctx.body.decision === 'approved';
    if (!approved && ctx.body.decision !== 'refused') fail(400, 'Please choose Approved or Refused.');
    const pkg = parse(b.package, {});
    transaction(() => {
      run(`UPDATE package_bookings SET status = ?, updated_at = datetime('now') WHERE id = ?`, approved ? 'visa_approved' : 'cancelled', b.id);
      run(`UPDATE visa_applications SET status = ?, updated_at = datetime('now') WHERE package_id = ? AND status NOT IN ('cancelled', 'approved', 'rejected')`, approved ? 'approved' : 'rejected', b.id);
    });
    const user = one('SELECT * FROM users WHERE id = ?', b.user_id);
    if (approved) {
      const balance = pkg.payPlan ? pkg.payPlan.balance : b.total_amount;
      const link = `${config.appUrl.replace(/\/$/, '')}/#/package-booking/${encodeURIComponent(b.ref)}`;
      const text = [`Dear ${user.name || 'Traveller'},`, '',
        `Congratulations! Your visa for ${b.destination} has been approved (application number ${pkg.applicationNo || b.ref}).`, '',
        `To proceed with your tour (${b.start_date} to ${b.end_date}), please pay the balance of ${b.currency} ${Number(balance).toLocaleString('en-US')} here:`, link, '',
        'Once the balance is paid, your flights, hotel and the rest of your tour are confirmed and your travel documents are issued.', '', `${config.appName}`].join('\n');
      setImmediate(() => sendEmail(user.email, `Congratulations, your visa is approved · ${b.ref}`, text).catch((e) => console.error('[packages] approval email:', e.message)));
    }
    emit('package.visa_decision', { ref: b.ref, decision: approved ? 'approved' : 'refused' });
    return { booking: adminView(getPkg(b.ref)) };
  });

  r.patch('/api/admin/packages/:ref', (ctx) => {
    requireStaff(ctx);
    const b = getPkg(ctx.params.ref);
    const status = ctx.body.status || b.status;
    if (!STATUSES.includes(status)) fail(400, 'Invalid status');
    const pnr = str(ctx.body.flightPnr, 'Flight PNR', { required: false, max: 40 });
    const hotelConf = str(ctx.body.hotelConfirmation, 'Hotel confirmation', { required: false, max: 120 });
    const notes = str(ctx.body.adminNotes, 'Internal notes', { required: false, max: 4000 });
    const message = str(ctx.body.message, 'Message to customer', { required: false, max: 2000 });
    transaction(() => {
      run(`UPDATE package_bookings SET status = ?, flight_pnr = ?, hotel_confirmation = ?, admin_notes = ?, updated_at = datetime('now') WHERE id = ?`, status, pnr || null, hotelConf || null, notes || null, b.id);
      if (status === 'cancelled') run(`UPDATE visa_applications SET status = 'cancelled', updated_at = datetime('now') WHERE package_id = ? AND status = 'package_pending'`, b.id);
      if (status !== b.status || message) {
        const body = `${status !== b.status ? `Package status updated to: ${STATUS_LABEL[status]}.` : ''}${message ? ` ${message}` : ''}`.trim();
        run('INSERT INTO messages(item_type, item_id, author_id, author_role, body) VALUES(?,?,?,?,?)', 'package', b.id, ctx.user.id, 'staff', body);
        notify(one('SELECT * FROM users WHERE id = ?', b.user_id), 'Tour Update', `${b.ref}: ${body}`);
      }
    });
    if (status !== b.status) emit('package.status_changed', { ref: b.ref, from: b.status, to: status, message });
    return { booking: adminView(getPkg(b.ref)) };
  });
  r.post('/api/admin/packages/:ref/messages', (ctx) => {
    requireStaff(ctx);
    const b = getPkg(ctx.params.ref);
    const body = str(ctx.body.body, 'Message', { max: 2000 });
    run('INSERT INTO messages(item_type, item_id, author_id, author_role, body) VALUES(?,?,?,?,?)', 'package', b.id, ctx.user.id, 'staff', body);
    notify(one('SELECT * FROM users WHERE id = ?', b.user_id), 'New Correspondence: Tour', body);
    return { booking: adminView(b) };
  });
  r.post('/api/admin/packages/:ref/attachments', (ctx) => {
    requireStaff(ctx);
    const b = getPkg(ctx.params.ref);
    const f = saveUpload(ctx.body);
    run('INSERT INTO attachments(item_type, item_id, label, filename, stored_name, mime, size) VALUES(?,?,?,?,?,?,?)',
      'package', b.id, str(ctx.body.label || 'Travel Document', 'Document label', { max: 60 }), f.filename, f.stored, f.mime, f.size);
    return { booking: adminView(b) };
  });

  // ---------------- Admin: package setup (destinations, local tours, service charge) ----------------
  r.get('/api/admin/package-setup', (ctx) => {
    requireStaff(ctx);
    const tours = all('SELECT * FROM local_tours ORDER BY priority, id').map(tourView);
    return {
      destinations: all('SELECT * FROM tour_destinations ORDER BY sort, name').map(destView).map((d) => ({ ...d, tours: tours.filter((t) => t.destinationId === d.id) })),
      visaProducts: all('SELECT id, country, visa_type, fee, active FROM visa_products ORDER BY sort, country').map((p) => ({ id: p.id, label: `${p.country}: ${p.visa_type}`, fee: p.fee, active: !!p.active })),
      hotelCities: CITIES.map((c) => ({ code: c.code, city: c.city, country: c.country })),
      departures: DEPARTURES, tiers: TOUR_TIERS, themes: TOUR_THEMES.map(([key, label]) => ({ key, label })),
      charge: getSetting('packageCharge', { percent: 0, fixed: 0 }),
    };
  });
  function destIn(b = {}) {
    const region = ['international', 'domestic'].includes(b.region) ? b.region : fail(400, 'Please select the region.');
    const airport = String(b.airport || '').toUpperCase();
    if (!byCode.get(airport)) fail(400, 'Please enter a valid gateway airport code (e.g. DXB).');
    const stays = (Array.isArray(b.stays) ? b.stays : []).map((s) => [String(s.city || '').toUpperCase(), Number(s.share) || 1]).filter(([c]) => byCity.get(c));
    if (!stays.length) fail(400, 'Please select at least one hotel city.');
    const roadFrom = (Array.isArray(b.roadFrom) ? b.roadFrom : []).map((c) => String(c).toUpperCase()).filter((c) => DEPARTURES.some((x) => x.code === c));
    const months = (Array.isArray(b.months) ? b.months : []).map(Number).filter((m) => m >= 1 && m <= 12);
    const themes = (Array.isArray(b.themes) ? b.themes : []).filter((t) => THEME_KEYS.includes(t));
    const minNights = int(b.minNights ?? 3, 'Minimum nights', { min: 1, max: 30 });
    const maxNights = int(b.maxNights ?? 14, 'Maximum nights', { min: minNights, max: 30 });
    const visaProductId = b.visaProductId ? Number(b.visaProductId) : null;
    if (visaProductId && !one('SELECT id FROM visa_products WHERE id = ?', visaProductId)) fail(400, 'The selected visa service was not found.');
    const notes = (Array.isArray(b.notes) ? b.notes : String(b.notes || '').split('\n')).map((s) => String(s).trim()).filter(Boolean).slice(0, 12);
    return {
      name: str(b.name, 'Destination name', { max: 60 }), country: str(b.country, 'Country', { max: 60 }), country_code: str(b.countryCode, 'Country code', { min: 2, max: 2 }).toUpperCase(),
      region, airport, road_from: json(roadFrom), stays: json(stays), visa_product_id: visaProductId, visa_note: str(b.visaNote, 'Visa note', { required: false, max: 600 }) || null,
      insurance_required: b.insuranceRequired ? 1 : 0, themes: json(themes), months: json(months), min_nights: minNights, max_nights: maxNights,
      lead_days: int(b.leadDays ?? 3, 'Minimum days before departure', { min: 0, max: 120 }), priority: int(b.priority ?? 5, 'Priority', { min: 0, max: 10 }),
      summary: str(b.summary, 'Summary', { required: false, max: 300 }) || null, notes: json(notes), active: b.active === false ? 0 : 1, sort: int(b.sort ?? 0, 'Order', { min: 0, max: 999 }),
    };
  }
  r.post('/api/admin/tour-destinations', (ctx) => {
    requireAdmin(ctx);
    const d = destIn(ctx.body);
    const key = (str(ctx.body.key || d.name, 'Key', { max: 40 }).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')) || newId();
    if (one('SELECT id FROM tour_destinations WHERE key = ?', key)) fail(400, 'A destination with this name already exists.');
    const cols = Object.keys(d);
    const res = run(`INSERT INTO tour_destinations(key, ${cols.join(', ')}) VALUES(?, ${cols.map(() => '?').join(', ')})`, key, ...cols.map((c) => d[c]));
    return { destination: destView(one('SELECT * FROM tour_destinations WHERE id = ?', res.lastInsertRowid)) };
  });
  r.put('/api/admin/tour-destinations/:id', (ctx) => {
    requireAdmin(ctx);
    const cur = one('SELECT * FROM tour_destinations WHERE id = ?', Number(ctx.params.id)) || fail(404, 'Destination not found.');
    const d = destIn(ctx.body);
    const cols = Object.keys(d);
    run(`UPDATE tour_destinations SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map((c) => d[c]), cur.id);
    return { destination: destView(one('SELECT * FROM tour_destinations WHERE id = ?', cur.id)) };
  });
  function tourIn(b = {}) {
    const price = (v, name) => { const n = Number(v); if (!(n >= 0 && n <= 5000000)) fail(400, `${name} must be a number between 0 and 5,000,000.`); return Math.round(n); };
    return {
      name: str(b.name, 'Tour name', { max: 120 }), kind: b.kind === 'transfer' ? 'transfer' : 'tour', duration: str(b.duration, 'Duration', { required: false, max: 40 }) || null,
      min_tier: TIER_KEYS.includes(b.minTier) ? b.minTier : 'standard', price_adult: price(b.priceAdult, 'Price per adult'), price_child: price(b.priceChild ?? b.priceAdult, 'Price per child'),
      description: str(b.description, 'Description', { required: false, max: 600 }) || null, priority: int(b.priority ?? 0, 'Order', { min: 0, max: 99 }), active: b.active === false ? 0 : 1,
    };
  }
  r.post('/api/admin/local-tours', (ctx) => {
    requireAdmin(ctx);
    const dest = one('SELECT id FROM tour_destinations WHERE id = ?', Number(ctx.body.destinationId)) || fail(400, 'Please select the destination.');
    const t = tourIn(ctx.body);
    const cols = Object.keys(t);
    const res = run(`INSERT INTO local_tours(destination_id, currency, ${cols.join(', ')}) VALUES(?, ?, ${cols.map(() => '?').join(', ')})`, dest.id, config.currency, ...cols.map((c) => t[c]));
    return { tour: tourView(one('SELECT * FROM local_tours WHERE id = ?', res.lastInsertRowid)) };
  });
  r.put('/api/admin/local-tours/:id', (ctx) => {
    requireAdmin(ctx);
    const cur = one('SELECT * FROM local_tours WHERE id = ?', Number(ctx.params.id)) || fail(404, 'Tour not found.');
    const t = tourIn(ctx.body);
    const cols = Object.keys(t);
    run(`UPDATE local_tours SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map((c) => t[c]), cur.id);
    return { tour: tourView(one('SELECT * FROM local_tours WHERE id = ?', cur.id)) };
  });
  r.delete('/api/admin/local-tours/:id', (ctx) => {
    requireAdmin(ctx);
    run('DELETE FROM local_tours WHERE id = ?', Number(ctx.params.id));
    return { ok: true };
  });
  r.put('/api/admin/package-charge', (ctx) => {
    requireAdmin(ctx);
    const percent = Number(ctx.body.percent), fixed = Number(ctx.body.fixed);
    if (!(percent >= 0 && percent <= 50) || !(fixed >= 0 && fixed <= 1000000)) fail(400, 'The service charge must be 0–50% plus a non-negative fixed amount per traveller.');
    const charge = { percent, fixed: Math.round(fixed) };
    setSetting('packageCharge', charge);
    return { charge };
  });
};

module.exports.STATUSES = STATUSES;
module.exports.GENERAL_NOTES = GENERAL_NOTES;

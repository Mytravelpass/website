'use strict';
/*
 * Travelport JSON API (TripServices / Travelport+) adapter, API version 11.
 *
 * Flow used here:
 *   Search  -> POST catalog/search/catalogproductofferings
 *   Price   -> POST price/offers/buildfromcatalogproductofferings   (reference payload)
 *   Book    -> create workbench, add offer, add travelers, commit    (creates a PNR on hold)
 *   Ticket  -> issue in Smartpoint/your back office, then enter ticket numbers in the admin panel
 *
 * Endpoints and auth URLs come from Travelport's developer docs (post-migration *.travelport.net hosts).
 * Every path is in PATHS below so you can match it to the version you are provisioned for.
 * Test in pre-production first: Travelport usually requires certification before production access.
 */
const crypto = require('crypto');
const config = require('../../config');
const { fetchWithTimeout } = require('../../lib/net');
const { carrierName } = require('./carriers');

const I = require('../../lib/integrations');
const c = new Proxy({}, { get: (_, k) => I.get('travelport_json')[k] }); // live values from Admin › Integrations / .env
const isProd = () => c.environment === 'production';
const AUTH_URL = () => c.authUrl || (isProd() ? 'https://auth.travelport.net/oauth/token' : 'https://auth.pp.travelport.net/oauth/token');
const BASE_URL = () => (c.baseUrl || (isProd() ? 'https://api.travelport.net/11/air/' : 'https://api.pp.travelport.net/11/air/')).replace(/\/?$/, '/');
// forget the sign-in token when credentials change
I.onChange((id) => { if (id === 'travelport_json') tokenCache = { value: null, exp: 0 }; });

const PATHS = {
  search: 'catalog/search/catalogproductofferings',
  price: 'price/offers/buildfromcatalogproductofferings',
  createWorkbench: 'book/session/reservationworkbench',
  addOffer: (wb) => `book/airoffer/reservationworkbench/${wb}/offers/buildfromcatalogproductofferings`,
  addTraveler: (wb) => `book/traveler/reservationworkbench/${wb}/travelers`,
  commit: (wb) => `book/reservation/reservations/${wb}`,
};

class ProviderError extends Error { constructor(msg, status = 502) { super(msg); this.status = status; } }

function ensureConfigured() {
  const missing = ['username', 'password', 'clientId', 'clientSecret', 'accessGroup'].filter((k) => !c[k]);
  if (missing.length) throw new ProviderError(`Travelport JSON API is not configured. Add these in Admin › Integrations › Travelport JSON API: ${missing.map((k) => ({ username: 'Username', password: 'Password', clientId: 'Client ID', clientSecret: 'Client secret', accessGroup: 'Access group' }[k])).join(', ')}`, 503);
}

// ---- OAuth token (valid 24h; Travelport asks you not to request one per call) ----
let tokenCache = { value: null, exp: 0 };
async function getToken() {
  if (tokenCache.value && Date.now() < tokenCache.exp) return tokenCache.value;
  ensureConfigured();
  const body = new URLSearchParams({ grant_type: 'password', username: c.username, password: c.password, client_id: c.clientId, client_secret: c.clientSecret, scope: 'openid' });
  const res = await fetchWithTimeout(AUTH_URL(), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body }, 15000, 'Travelport sign-in');
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new ProviderError(`Travelport sign-in failed (${res.status}). Check your JSON API credentials.`);
  const ttl = Math.max(60, Number(data.expires_in || 86400) - 300) * 1000;
  tokenCache = { value: data.access_token, exp: Date.now() + ttl };
  return tokenCache.value;
}

async function call(path, body, method = 'POST') {
  const token = await getToken();
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'Accept-Encoding': 'gzip, deflate',
    'Cache-Control': 'no-cache',
    XAUTH_TRAVELPORT_ACCESSGROUP: c.accessGroup,
    'Accept-Version': '11',
    'Content-Version': '11',
    TraceId: `tp-${crypto.randomUUID()}`,
  };
  if (c.pcc) headers['TVP-PCC-Core'] = c.pcc;
  const res = await fetchWithTimeout(BASE_URL() + path, { method, headers, body: body ? JSON.stringify(body) : undefined }, 45000, 'The airline system');
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (res.status === 401) tokenCache = { value: null, exp: 0 };
  const err = errorMessage(data);
  if (!res.ok || (err && !hasPayload(data))) throw new ProviderError(err || `Travelport error ${res.status}`);
  return data;
}

function hasPayload(d) {
  return !!(d && (d.CatalogProductOfferingsResponse?.CatalogProductOfferings || d.OfferListResponse || d.ReservationResponse?.Reservation));
}

function errorMessage(d) {
  const errs = deepFindAll(d, 'Error');
  const first = errs.flat().find((e) => e && (e.Message || e.message));
  return first ? String(first.Message || first.message) : null;
}

// ---- helpers for the reference-list style responses ----
function deepFindAll(obj, key, out = []) {
  if (!obj || typeof obj !== 'object') return out;
  if (Array.isArray(obj)) { obj.forEach((o) => deepFindAll(o, key, out)); return out; }
  for (const [k, v] of Object.entries(obj)) { if (k === key) out.push(v); deepFindAll(v, key, out); }
  return out;
}
const deepFind = (obj, key) => deepFindAll(obj, key)[0];
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

function isoDuration(s) {
  const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(s || '');
  return m ? (Number(m[1] || 0) * 1440 + Number(m[2] || 0) * 60 + Number(m[3] || 0)) : 0;
}
const dt = (p) => (p && p.date ? `${p.date}T${String(p.time || '00:00').slice(0, 5)}` : null);
const num = (v) => (v == null ? 0 : Number(typeof v === 'object' ? v.value ?? v.amount ?? 0 : v));

const CABIN = { Economy: 'Economy', PremiumEconomy: 'PremiumEconomy', Business: 'Business', First: 'First' };
const PTC = { adults: 'ADT', children: 'CHD', infants: 'INF' };

// ---- Search ----
async function search(q) {
  const passengers = Object.entries(PTC).filter(([k]) => q[k] > 0).map(([k, code]) => ({ '@type': 'PassengerCriteria', number: q[k], passengerTypeCode: code }));
  const legs = q.legs.map((l) => ({ '@type': 'SearchCriteriaFlight', departureDate: l.date, From: { value: l.origin }, To: { value: l.destination } }));
  const body = {
    CatalogProductOfferingsQueryRequest: {
      CatalogProductOfferingsRequest: {
        '@type': 'CatalogProductOfferingsRequestAir',
        maxNumberOfUpsellsToReturn: 1,
        contentSourceList: String(c.contentSources || 'GDS').split(',').map((x) => x.trim()).filter(Boolean),
        PassengerCriteria: passengers,
        SearchCriteriaFlight: legs,
        SearchModifiersAir: { '@type': 'SearchModifiersAir', CabinPreference: [{ '@type': 'CabinPreference', preferenceType: 'Permitted', cabins: [CABIN[q.cabin] || 'Economy'] }] },
      },
    },
  };
  const data = await call(PATHS.search, body);
  return parseSearch(data, q);
}

function parseSearch(data, q) {
  const resp = data.CatalogProductOfferingsResponse || {};
  const catalog = resp.CatalogProductOfferings || {};
  const catalogId = catalog.Identifier?.value;
  const refs = arr(resp.ReferenceList);
  const flights = new Map(arr(refs.find((r) => r['@type'] === 'ReferenceListFlight')?.Flight).map((f) => [f.id, f]));
  const products = new Map(arr(refs.find((r) => r['@type'] === 'ReferenceListProduct')?.Product).map((p) => [p.id, p]));
  const brands = new Map(arr(refs.find((r) => r['@type'] === 'ReferenceListBrand')?.Brand).map((b) => [b.id, b]));

  // Each "option" = one way to fly one leg, at its cheapest brand.
  const optionsBySeq = {};
  for (const off of arr(catalog.CatalogProductOffering)) {
    const seq = off.sequence || 1;
    for (const pbo of arr(off.ProductBrandOptions)) {
      const choices = arr(pbo.ProductBrandOffering);
      if (!choices.length) continue;
      const cheapest = choices.reduce((a, b) => (num(a.Price?.TotalPrice) <= num(b.Price?.TotalPrice) ? a : b));
      const productId = arr(cheapest.Product)[0]?.productRef;
      const product = products.get(productId);
      const fp = arr(arr(product?.PassengerFlight)[0]?.FlightProduct)[0] || {};
      const brand = brands.get(cheapest.Brand?.BrandRef);
      const segments = arr(pbo.flightRefs).map((ref) => {
        const f = flights.get(ref) || {};
        return {
          carrier: f.carrier, carrierName: carrierName(f.carrier), flightNumber: `${f.carrier || ''}${f.number || ''}`,
          origin: f.Departure?.location, destination: f.Arrival?.location,
          departAt: dt(f.Departure), arriveAt: dt(f.Arrival), durationMin: isoDuration(f.duration),
          cabin: fp.cabin || q.cabin, bookingClass: fp.classOfService, aircraft: f.equipment,
        };
      });
      if (!segments.length) continue;
      const first = segments[0], last = segments[segments.length - 1];
      (optionsBySeq[seq] = optionsBySeq[seq] || []).push({
        offeringId: off.id, productId, combinability: arr(cheapest.CombinabilityCode),
        price: cheapest.Price || {}, bestCombinable: cheapest.BestCombinablePrice,
        brand: brand?.name, baggage: bagText(brand),
        refundable: /refund/i.test(JSON.stringify(brand?.BrandAttribute || '')) ? true : undefined,
        slice: {
          origin: first.origin, destination: last.destination, departAt: first.departAt, arriveAt: last.arriveAt,
          durationMin: segments.reduce((s, x) => s + x.durationMin, 0) + arr(product?.FlightSegment).reduce((s, x) => s + isoDuration(x.connectionDuration), 0),
          stops: segments.length - 1, segments,
        },
      });
    }
  }

  // Build complete trips: each first-flight option + the cheapest combinable option for every later flight
  const nLegs = q.legs ? q.legs.length : (q.returnDate ? 2 : 1);
  const seqs = Array.from({ length: nLegs }, (_, i) => i + 1);
  const offers = [];
  for (const o of optionsBySeq[1] || []) {
    const parts = [o];
    let ok = true;
    for (const seq of seqs.slice(1)) {
      const match = (optionsBySeq[seq] || []).filter((x) => !o.combinability.length || x.combinability.some((c) => o.combinability.includes(c)))
        .sort((a, b) => num(a.price.TotalPrice) - num(b.price.TotalPrice))[0];
      if (!match) { ok = false; break; }
      parts.push(match);
    }
    if (!ok) continue;
    const summed = {
      TotalPrice: parts.reduce((s, p) => s + num(p.price.TotalPrice), 0),
      Base: parts.reduce((s, p) => s + num(p.price.Base), 0),
      TotalTaxes: parts.reduce((s, p) => s + num(p.price.TotalTaxes), 0),
      CurrencyCode: o.price.CurrencyCode,
    };
    const priceObj = parts.length === 1 ? o.price : (o.bestCombinable || summed);
    const total = num(priceObj.TotalPrice);
    if (!total) continue;
    const slices = parts.map((p) => p.slice);
    offers.push({
      id: crypto.randomUUID(),
      provider: 'travelport_json',
      validatingCarrier: slices[0].segments[0].carrier,
      price: { base: num(priceObj.Base), taxes: num(priceObj.TotalTaxes), total, currency: priceObj.CurrencyCode?.value || config.currency },
      slices,
      baggage: o.baggage,
      refundable: o.refundable,
      fareBrand: o.brand,
      providerData: { catalogId, selections: parts.map((p) => ({ offeringId: p.offeringId, productIds: [p.productId] })) },
    });
  }
  return offers.sort((a, b) => a.price.total - b.price.total).slice(0, 60);
}

function bagText(brand) {
  const s = JSON.stringify(brand?.BrandAttribute || brand?.AdditionalBrandAttribute || '');
  const m = /(\d{2})\s*(?:K|KG)/i.exec(s) || /"(\d)\s*(?:PC|piece)/i.exec(s);
  return m ? (m[0].toUpperCase().includes('K') ? `${m[1]} kg` : `${m[1]} piece(s)`) : undefined;
}

function buildFromCatalog(pd) {
  return {
    OfferQueryBuildFromCatalogProductOfferings: {
      '@type': 'OfferQueryBuildFromCatalogProductOfferings',
      BuildFromCatalogProductOfferingsRequest: {
        '@type': 'BuildFromCatalogProductOfferingsRequestAir',
        CatalogProductOfferingsIdentifier: { Identifier: { value: pd.catalogId } },
        CatalogProductOfferingSelection: pd.selections.map((s) => ({
          CatalogProductOfferingIdentifier: { Identifier: { value: s.offeringId } },
          ProductIdentifier: s.productIds.map((p) => ({ Identifier: { value: p } })),
        })),
      },
    },
  };
}

// ---- Price (confirms the fare before booking) ----
async function price(offer) {
  const data = await call(PATHS.price, buildFromCatalog(offer.providerData));
  const p = deepFind(data.OfferListResponse || data, 'Price') || {};
  const total = num(p.TotalPrice);
  if (!total) return { ...offer, priceConfirmed: false };
  return {
    ...offer,
    priceConfirmed: true,
    price: { base: num(p.Base), taxes: num(p.TotalTaxes), total, currency: p.CurrencyCode?.value || offer.price.currency },
  };
}

// ---- Book (creates PNR on hold) ----
function traveler(p, contact) {
  const ptc = p.type === 'child' ? 'CHD' : p.type === 'infant' ? 'INF' : 'ADT';
  const gender = p.gender === 'F' ? 'Female' : 'Male';
  const name = { '@type': 'PersonNameDetail', Prefix: p.title, Given: p.firstName.toUpperCase(), Surname: p.lastName.toUpperCase() };
  const phone = String(contact.phone || '').replace(/[^\d]/g, '');
  return {
    Traveler: {
      '@type': 'Traveler',
      birthDate: p.birthDate,
      gender,
      passengerTypeCode: ptc,
      PersonName: name,
      Telephone: phone ? [{ '@type': 'Telephone', phoneNumber: phone, role: 'Mobile' }] : undefined,
      Email: contact.email ? [{ value: contact.email }] : undefined,
      TravelDocument: p.passportNumber ? [{
        '@type': 'TravelDocumentDetail', docNumber: p.passportNumber, docType: 'Passport',
        expireDate: p.passportExpiry, issueCountry: p.passportCountry, birthDate: p.birthDate, Gender: gender, PersonName: name,
        Nationality: p.nationality,
      }] : undefined,
    },
  };
}

async function book({ offer, passengers, contact }) {
  const wbData = await call(PATHS.createWorkbench, {});
  const wb = deepFind(wbData, 'Identifier')?.value;
  if (!wb) throw new ProviderError('Travelport did not return a reservation workbench id');
  await call(PATHS.addOffer(wb), buildFromCatalog(offer.providerData));
  for (const p of passengers) await call(PATHS.addTraveler(wb), traveler(p, contact));
  const committed = await call(PATHS.commit(wb), {});
  const locators = deepFindAll(committed, 'Locator').map((l) => (typeof l === 'object' ? l.value : l)).filter(Boolean);
  if (!locators.length) throw new ProviderError('Booking was not confirmed by Travelport (no locator returned)');
  const tl = deepFind(committed, 'TicketingTimeLimit') || deepFind(committed, 'ticketingDeadline');
  return { pnr: String(locators[0]), timeLimit: tl ? String(tl.value || tl) : null, providerData: { workbench: wb, locators } };
}

async function ticket() {
  throw new ProviderError('Automatic ticketing is not switched on for the JSON API. Issue the ticket in Smartpoint, then add the ticket numbers on this booking.', 501);
}
async function cancel() {
  throw new ProviderError('Cancel this PNR in Smartpoint, then mark the booking cancelled here.', 501);
}

// Connection test: signing in proves the credentials and network path work
async function ping() {
  tokenCache = { value: null, exp: 0 };
  await getToken();
  return `Signed in to Travelport ${isProd() ? 'production' : 'pre-production'} successfully.`;
}

module.exports = { name: 'travelport_json', label: 'Travelport JSON API', search, price, book, ticket, cancel, ping, _parseSearch: parseSearch };

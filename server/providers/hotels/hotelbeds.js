'use strict';
/*
 * Hotelbeds APItude Booking API (https://developer.hotelbeds.com).
 * Set the API key, secret and environment in Admin › Integrations › Hotelbeds.
 *
 * Flow used by the app:
 *   search    POST /hotel-api/1.0/hotels       availability around the city's coordinates
 *   price     POST /hotel-api/1.0/checkrates   confirms the latest price before the customer pays
 *   book      POST /hotel-api/1.0/bookings     run by staff after payment ("Confirm with supplier")
 *   cancel    DELETE /hotel-api/1.0/bookings/{reference}
 *   photos    GET  /hotel-content-api/1.0/hotels   hotel photos (Content API), cached for a day
 */
const crypto = require('crypto');
const I = require('../../lib/integrations');
const { fetchWithTimeout } = require('../../lib/net');

const S = () => I.get('hotelbeds');
const base = () => process.env.HOTELBEDS_API_BASE || (S().environment === 'live' ? 'https://api.hotelbeds.com' : 'https://api.test.hotelbeds.com');

function headers() {
  const s = S();
  if (!s.apiKey || !s.secret) throw Object.assign(new Error('Hotelbeds is not configured. Add the API key and secret in Admin › Integrations › Hotelbeds.'), { status: 400 });
  const ts = Math.floor(Date.now() / 1000);
  return {
    'Api-key': s.apiKey,
    'X-Signature': crypto.createHash('sha256').update(s.apiKey + s.secret + ts).digest('hex'),
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
}

async function call(method, path, body, ms = 30000) {
  const res = await fetchWithTimeout(base() + path, { method, headers: headers(), body: body ? JSON.stringify(body) : undefined }, ms, 'The hotel supplier (Hotelbeds)');
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { /* non-JSON error page */ }
  if (!res.ok) {
    const msg = data.error?.message || data.message || text.slice(0, 200) || 'request failed';
    throw Object.assign(new Error(`Hotelbeds: ${msg} (${res.status})`), { status: res.status >= 500 || res.status === 401 || res.status === 403 ? 502 : 400 });
  }
  return data;
}

const titleCase = (s) => String(s || '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
const fmtDate = (iso) => String(iso || '').slice(0, 10);
const longDate = (iso) => new Date(fmtDate(iso) + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function distanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function childPaxes(q) {
  const out = [];
  for (let r = 1; r <= q.rooms; r++) (q.childAges || []).slice(0, q.children).forEach((age) => out.push({ roomId: r, type: 'CH', age }));
  return out;
}

function rateOf(rt, currency, nights) {
  const charges = (rt.cancellationPolicies || []).map((p) => p.from).filter(Boolean).sort();
  const firstCharge = charges[0];
  const refundable = rt.rateClass !== 'NRF' && !!firstCharge && Date.parse(firstCharge) > Date.now() + 3600 * 1000;
  const total = Number(rt.net ?? rt.sellingRate ?? 0);
  return {
    key: rt.rateKey,
    board: titleCase(rt.boardName || 'Room Only'),
    refundable,
    cancellation: refundable ? `Free cancellation until ${longDate(firstCharge)}. Thereafter, cancellation charges apply as per hotel policy.` : 'Non-refundable. No refund is applicable upon cancellation.',
    freeCancelUntil: refundable ? fmtDate(firstCharge) : null,
    remarks: rt.rateComments || undefined,
    price: { total, perNight: nights ? Math.round((total / nights) * 100) / 100 : total, currency },
    providerData: { rateKey: rt.rateKey, rateType: rt.rateType, rateClass: rt.rateClass },
  };
}

// Hotel photos from the Content API, cached for a day. A slow or failed photo lookup never holds up the search.
const PHOTO_BASE = 'https://photos.hotelbeds.com/giata/bigger/';
const photoCache = new Map();
async function photosFor(codes) {
  const now = Date.now();
  const need = codes.filter((c) => !(photoCache.get(c)?.exp > now));
  for (let i = 0; i < need.length; i += 100) {
    const batch = need.slice(i, i + 100);
    try {
      const data = await call('GET', `/hotel-content-api/1.0/hotels?codes=${batch.join(',')}&fields=code,images&language=ENG&from=1&to=${batch.length}&useSecondaryLanguage=false`, null, 8000);
      (data.hotels || []).forEach((h) => {
        const imgs = (h.images || []).slice().sort((a, b) => (a.order || 99) - (b.order || 99) || (a.visualOrder || 99) - (b.visualOrder || 99))
          .map((x) => x.path).filter(Boolean).slice(0, 8).map((p) => PHOTO_BASE + p);
        photoCache.set(String(h.code), { imgs, exp: now + 24 * 3600 * 1000 });
      });
      batch.forEach((c) => { if (!photoCache.has(c)) photoCache.set(c, { imgs: [], exp: now + 3600 * 1000 }); });
    } catch (e) { console.error('[hotelbeds] photos:', e.message); }
  }
  return (code) => photoCache.get(code)?.imgs || [];
}

function parseAvailability(data, q) {
  const hotels = data?.hotels?.hotels || [];
  const c = q.cityInfo || {};
  return hotels.map((h) => {
    const stars = Number((/(\d)/.exec(h.categoryName || h.categoryCode || '') || [])[1]) || 0;
    const rooms = (h.rooms || []).map((r) => ({
      name: titleCase(r.name),
      rates: (r.rates || []).filter((rt) => ['BOOKABLE', 'RECHECK'].includes(rt.rateType)).map((rt) => rateOf(rt, h.currency, q.nights)),
    })).filter((r) => r.rates.length);
    if (!rooms.length) return null;
    const km = h.latitude && c.lat != null ? distanceKm(Number(h.latitude), Number(h.longitude), c.lat, c.lng) : null;
    const all = rooms.flatMap((r) => r.rates);
    return {
      provider: 'hotelbeds', code: String(h.code), name: titleCase(h.name), stars,
      city: c.city || titleCase(h.destinationName), countryCode: c.countryCode, country: c.country,
      area: titleCase(h.zoneName || ''), address: [titleCase(h.zoneName), c.city || titleCase(h.destinationName)].filter(Boolean).join(', '),
      distance: km == null ? '' : km < 1 ? `${Math.round(km * 100) * 10} m from ${c.landmark}` : `${km.toFixed(1)} km from ${c.landmark}`,
      distanceMeters: km == null ? null : Math.round(km * 1000),
      latitude: h.latitude != null ? Number(h.latitude) : null,
      longitude: h.longitude != null ? Number(h.longitude) : null,
      amenities: [],
      rooms,
      minPrice: Math.min(...all.map((r) => r.price.total)),
      freeCancellation: all.some((r) => r.refundable),
    };
  }).filter(Boolean);
}

module.exports = {
  name: 'hotelbeds',
  label: 'Hotelbeds',
  demo: false,

  async search(q) {
    const occupancy = { rooms: q.rooms, adults: q.adults, children: q.children };
    if (q.children) occupancy.paxes = childPaxes(q).map(({ type, age }) => ({ type, age }));
    const body = {
      stay: { checkIn: q.checkIn, checkOut: q.checkOut },
      occupancies: [occupancy],
      geolocation: { latitude: q.cityInfo.lat, longitude: q.cityInfo.lng, radius: Number(S().radius) || 20, unit: 'km' },
      filter: { maxHotels: 80, maxRatesPerRoom: 3 },
    };
    const hotels = parseAvailability(await call('POST', '/hotel-api/1.0/hotels', body, 40000), q);
    const photos = await photosFor(hotels.map((h) => h.code));
    hotels.forEach((h) => { h.images = photos(h.code); });
    return hotels;
  },

  // Confirms the current price for one rate (required for RECHECK rates, harmless for the rest)
  async price(hotel, rate, q) {
    const data = await call('POST', '/hotel-api/1.0/checkrates', { rooms: [{ rateKey: rate.providerData.rateKey }] });
    const h = data.hotel || {};
    const rt = h.rooms?.[0]?.rates?.[0];
    if (!rt) throw Object.assign(new Error('This room rate is no longer available. Please select another room.'), { status: 410 });
    return { ...rate, ...rateOf(rt, h.currency || rate.price.currency, q?.nights), id: rate.id };
  },

  async book({ booking, guests, stay, requests }) {
    const pd = booking.provider_data || {};
    const paxes = guests.map((g, i) => ({ roomId: i + 1, type: 'AD', name: g.firstName, surname: g.lastName }));
    childPaxes(stay).forEach((p) => paxes.push({ ...p, name: guests[p.roomId - 1]?.firstName || guests[0].firstName, surname: guests[p.roomId - 1]?.lastName || guests[0].lastName }));
    const body = {
      holder: { name: guests[0].firstName, surname: guests[0].lastName },
      rooms: [{ rateKey: pd.rateKey, paxes }],
      clientReference: booking.ref.slice(0, 20),
      remark: requests ? String(requests).slice(0, 2000) : undefined,
      tolerance: 2,
    };
    const data = await call('POST', '/hotel-api/1.0/bookings', body, 60000);
    const b = data.booking || {};
    if (!b.reference) throw Object.assign(new Error('Hotelbeds did not return a booking reference. Please check the booking in the Hotelbeds portal.'), { status: 502 });
    return { supplierRef: b.reference, status: String(b.status || 'CONFIRMED').toLowerCase(), providerData: { ...pd, reference: b.reference } };
  },

  async cancel({ booking }) {
    const ref = (booking.provider_data || {}).reference || booking.supplier_ref;
    if (!ref) return { cancelled: false };
    await call('DELETE', `/hotel-api/1.0/bookings/${encodeURIComponent(ref)}?cancellationFlag=CANCELLATION`, null, 40000);
    return { cancelled: true };
  },

  async ping() {
    const data = await call('GET', '/hotel-api/1.0/status', null, 15000);
    return `Connected to Hotelbeds (${S().environment === 'live' ? 'live' : 'test'}): ${data.status || 'OK'}.`;
  },

  _parseAvailability: parseAvailability,
};

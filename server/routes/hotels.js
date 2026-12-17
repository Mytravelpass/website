'use strict';
const { payByOf } = require('../lib/planner-core');
const { one, all, run, json, sjson, parse, getSetting } = require('../db');
const { fail } = require('../lib/http');
const { requireUser, rateLimit } = require('../lib/auth');
const { makeRef, isEmail, isDate, str, int, todayISO, round } = require('../lib/util');
const { byCity, searchCities } = require('../lib/hotel-cities');
const H = require('../providers/hotels');
const { notify, emit } = require('../lib/notify');
const config = require('../config');

const ROOM_TYPES = ['No preference', 'Standard Room', 'Deluxe Room', 'Family Room', 'Suite'];
const BOARDS = ['No preference', 'Room Only', 'Bed & Breakfast', 'Half Board', 'Full Board'];
const TITLES = ['MR', 'MRS', 'MS', 'MISS', 'MSTR'];
const nightsBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

function hotelMarkup(total) {
  const m = getSetting('hotelMarkup', { percent: 0, fixed: 0 });
  return round(total * (Number(m.percent) || 0) / 100 + (Number(m.fixed) || 0));
}

// What the app receives: prices including our markup, no supplier internals
function publicRate(rate, query) {
  const { providerData, supplierPrice, priceConfirmed, key, ...rest } = rate;
  const total = round(rate.price.total + hotelMarkup(rate.price.total));
  return { ...rest, price: { total, perNight: round(total / (query.nights || 1)), currency: rate.price.currency } };
}
function publicHotel(h, query, { rooms = true } = {}) {
  const { code, rooms: rs, ...rest } = h;
  const out = { ...rest, minPrice: round(h.minPrice + hotelMarkup(h.minPrice)) };
  if (rooms) out.rooms = rs.map((r) => ({ name: r.name, rates: r.rates.map((x) => publicRate(x, query)) }));
  else out.boards = [...new Set(rs.flatMap((r) => r.rates.map((x) => x.board)))];
  return out;
}
const publicQuery = (q) => ({ city: q.city, cityName: q.cityInfo.city, country: q.cityInfo.country, checkIn: q.checkIn, checkOut: q.checkOut, nights: q.nights, rooms: q.rooms, adults: q.adults, children: q.children, childAges: q.childAges });

function parseQuery(b) {
  const cityInfo = byCity.get(String(b.city || '').toUpperCase());
  if (!cityInfo) fail(400, 'Please select a destination city.');
  if (!isDate(b.checkIn) || b.checkIn < todayISO()) fail(400, 'Please select a check-in date from today onwards.');
  if (!isDate(b.checkOut) || b.checkOut <= b.checkIn) fail(400, 'The check-out date must be after the check-in date.');
  const nights = nightsBetween(b.checkIn, b.checkOut);
  if (nights > 30) fail(400, 'A maximum stay of thirty (30) nights can be reserved at a time. For a longer stay, please make a second reservation.');
  const q = {
    city: cityInfo.code, cityInfo, checkIn: b.checkIn, checkOut: b.checkOut, nights,
    rooms: int(b.rooms ?? 1, 'Rooms', { min: 1, max: 4 }),
    adults: int(b.adults ?? 2, 'Adults per room', { min: 1, max: 4 }),
    children: int(b.children ?? 0, 'Children per room', { min: 0, max: 3 }),
  };
  const ages = Array.isArray(b.childAges) ? b.childAges.map(Number) : [];
  if (ages.length < q.children || ages.slice(0, q.children).some((a) => !Number.isInteger(a) || a < 0 || a > 17)) fail(400, 'Please specify the age of each child (0 to 17 years).');
  q.childAges = ages.slice(0, q.children);
  return q;
}

function validateGuest(g = {}, n) {
  const title = TITLES.includes(g.title) ? g.title : fail(400, `${n}: please select a title.`);
  const firstName = str(g.firstName, `${n} given name(s)`, { max: 40 });
  const lastName = str(g.lastName, `${n} surname`, { max: 40 });
  if (!/^[A-Za-z][A-Za-z '\-]*$/.test(firstName + lastName)) fail(400, `${n}: names must be entered in English letters as they appear in the passport.`);
  return { title, firstName, lastName };
}
function validateContact(c = {}) {
  const contact = { name: str(c.name, 'Contact name', { max: 80 }), email: String(c.email || '').trim().toLowerCase(), phone: str(c.phone, 'Contact mobile number', { min: 7, max: 20 }) };
  if (!isEmail(contact.email)) fail(400, 'Please enter a valid contact email address.');
  return contact;
}

function hotelView(h, { withDetail = false } = {}) {
  const v = {
    ref: h.ref, kind: h.kind, status: h.status, provider: h.provider,
    hotel: parse(h.hotel, {}), stay: parse(h.stay, {}), guests: parse(h.guests, []), contact: parse(h.contact, {}), requests: h.requests,
    total: h.total_amount, currency: h.currency, supplierRef: h.supplier_ref, createdAt: h.created_at, updatedAt: h.updated_at,
    payBy: h.kind === 'online' ? payByOf(h.created_at, h.status) : null,
  };
  if (withDetail) {
    v.attachments = all(`SELECT id, label, filename, mime, size, created_at FROM attachments WHERE item_type = 'hotel' AND item_id = ? ORDER BY id`, h.id);
    v.payments = all('SELECT ref, method, amount, currency, status, created_at FROM payments WHERE item_type = ? AND item_id = ? ORDER BY id DESC', 'hotel', h.id);
  }
  return v;
}

module.exports = (r) => {
  r.get('/api/hotels/cities', (ctx) => ({ cities: searchCities(ctx.query.get('q'), Number(ctx.query.get('limit')) || 40) }));

  r.post('/api/hotels/search', async (ctx) => {
    const q = parseQuery(ctx.body);
    rateLimit(`hsearch:${ctx.ip}`, 40, 60000);
    const { hotels, partial } = await H.search(q);
    return { query: publicQuery(q), hotels: hotels.map((h) => publicHotel(h, q, { rooms: false })), provider: H.info().name, partial: partial.length > 0, heldUntil: new Date(Date.now() + 30 * 60 * 1000).toISOString() };
  });

  r.get('/api/hotels/hotel/:id', (ctx) => {
    const hit = H.recallHotel(ctx.params.id);
    if (!hit) fail(410, 'These search results have expired. Please perform a new search.');
    return { hotel: publicHotel(hit.hotel, hit.query), query: publicQuery(hit.query) };
  });

  // Confirms the latest price for the selected room before the customer enters guest details
  r.post('/api/hotels/rates/:id/price', async (ctx) => {
    const hit = H.recallRate(ctx.params.id);
    if (!hit) fail(410, 'This room rate is no longer valid. Please perform a new search.');
    const before = hit.rate.price.total;
    const priced = await H.price(hit.hotel, hit.rate, hit.query);
    H.updateRate(hit.rate.id, { ...priced, priceConfirmed: true });
    return { hotel: publicHotel(hit.hotel, hit.query, { rooms: false }), rate: publicRate(priced, hit.query), query: publicQuery(hit.query), priceChanged: Math.abs(priced.price.total - before) > 0.5, heldUntil: new Date(H.recallRate(ctx.params.id)?.exp || Date.now() + 30 * 60 * 1000).toISOString() };
  });

  // Creates a hotel booking awaiting payment. The reservation is confirmed with the supplier by staff once paid.
  r.post('/api/hotels/bookings', async (ctx) => {
    requireUser(ctx);
    const hit = H.recallRate(String(ctx.body.rateId || ''));
    if (!hit) fail(410, 'This room rate is no longer valid. Please perform a new search.');
    const { hotel, query } = hit;
    const list = Array.isArray(ctx.body.guests) ? ctx.body.guests : [];
    if (list.length !== query.rooms) fail(400, 'Please provide the lead guest for each room.');
    const guests = list.map((g, i) => validateGuest(g, `Room ${i + 1} lead guest`));
    const contact = validateContact(ctx.body.contact);
    const requests = str(ctx.body.requests, 'Special requests', { required: false, max: 1000 });
    let rate = hit.rate;
    if (!rate.priceConfirmed) { rate = await H.price(hotel, rate, query); H.updateRate(rate.id, { ...rate, priceConfirmed: true }); }
    const mk = hotelMarkup(rate.price.total);
    const ref = makeRef('TPH');
    const snapshot = {
      name: hotel.name, stars: hotel.stars, address: hotel.address, area: hotel.area, city: hotel.city, country: hotel.country, countryCode: hotel.countryCode,
      distance: hotel.distance, amenities: hotel.amenities, room: rate.room, board: rate.board, refundable: rate.refundable, cancellation: rate.cancellation, freeCancelUntil: rate.freeCancelUntil,
    };
    const stay = { city: query.cityInfo.city, cityCode: query.city, country: query.cityInfo.country, checkIn: query.checkIn, checkOut: query.checkOut, nights: query.nights, rooms: query.rooms, adults: query.adults, children: query.children, childAges: query.childAges };
    run(`INSERT INTO hotel_bookings(ref, user_id, kind, status, provider, provider_data, hotel, stay, guests, contact, requests, base_amount, markup_amount, total_amount, currency)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ref, ctx.user.id, 'online', 'pending_payment', hotel.provider, json({ ...rate.providerData, hotelCode: hotel.code, supplierPrice: rate.supplierPrice || rate.price }),
      json(snapshot), json(stay), sjson(guests), sjson(contact), requests || null, rate.price.total, mk, round(rate.price.total + mk), rate.price.currency);
    const created = hotelView(one('SELECT * FROM hotel_bookings WHERE ref = ?', ref), { withDetail: true });
    notify(ctx.user, 'Hotel Booking Received', `Your hotel booking ${ref} (${snapshot.name}, ${stay.checkIn} to ${stay.checkOut}) has been received and is pending payment. The reservation will be confirmed with the hotel upon receipt of payment.`);
    emit('hotel.created', { ...created, customer: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email } });
    return { booking: created };
  });

  // Hotel Reservation Request: staff source the hotel and send a quotation
  r.post('/api/hotels/requests', (ctx) => {
    requireUser(ctx);
    const b = ctx.body;
    const city = str(b.city, 'Destination city', { min: 2, max: 80 });
    const hotelName = str(b.hotelName, 'Preferred hotel', { required: false, max: 120 });
    if (!isDate(b.checkIn) || b.checkIn < todayISO()) fail(400, 'Please select a check-in date from today onwards.');
    if (!isDate(b.checkOut) || b.checkOut <= b.checkIn) fail(400, 'The check-out date must be after the check-in date.');
    const nights = nightsBetween(b.checkIn, b.checkOut);
    if (nights > 90) fail(400, 'A maximum stay of ninety (90) nights may be requested.');
    const rooms = int(b.rooms ?? 1, 'Rooms', { min: 1, max: 9 });
    const adults = int(b.adults ?? 2, 'Adults', { min: 1, max: 30 });
    const children = int(b.children ?? 0, 'Children', { min: 0, max: 20 });
    if (adults < rooms) fail(400, 'Each room must have at least one adult guest.');
    const roomType = ROOM_TYPES.includes(b.roomType) ? b.roomType : 'No preference';
    const board = BOARDS.includes(b.board) ? b.board : 'No preference';
    const budget = str(b.budget, 'Budget', { required: false, max: 60 });
    const guests = [validateGuest(b.guest, 'Lead guest')];
    const contact = validateContact(b.contact);
    const notes = str(b.notes, 'Additional requirements', { required: false, max: 1500 });
    const ref = makeRef('TPH');
    const hotel = { name: hotelName || 'To be advised by the Reservations Desk', requestedHotel: hotelName || null, room: roomType, board, budget: budget || null };
    const stay = { city, checkIn: b.checkIn, checkOut: b.checkOut, nights, rooms, adults, children };
    run(`INSERT INTO hotel_bookings(ref, user_id, kind, status, provider, hotel, stay, guests, contact, requests, currency) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
      ref, ctx.user.id, 'request', 'quote_requested', 'manual', json(hotel), json(stay), sjson(guests), sjson(contact), notes || null, config.currency);
    const created = hotelView(one('SELECT * FROM hotel_bookings WHERE ref = ?', ref), { withDetail: true });
    notify(ctx.user, 'Hotel Reservation Request Received', `Your hotel reservation request ${ref} for ${city} (${b.checkIn} to ${b.checkOut}) has been received. A quotation will be provided by our Reservations Desk.`);
    emit('hotel.requested', { ...created, customer: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email } });
    return { booking: created };
  });

  r.get('/api/hotels/bookings', (ctx) => {
    requireUser(ctx);
    return { bookings: all('SELECT * FROM hotel_bookings WHERE user_id = ? ORDER BY id DESC LIMIT 200', ctx.user.id).map((h) => hotelView(h)) };
  });

  const mine = (ctx) => {
    requireUser(ctx);
    return one('SELECT * FROM hotel_bookings WHERE ref = ? AND user_id = ?', ctx.params.ref, ctx.user.id) || fail(404, 'No hotel booking was found with this reference.');
  };

  r.get('/api/hotels/bookings/:ref', (ctx) => ({ booking: hotelView(mine(ctx), { withDetail: true }) }));

  r.post('/api/hotels/bookings/:ref/cancel', (ctx) => {
    const h = mine(ctx);
    if (!['quote_requested', 'pending_payment'].includes(h.status)) fail(400, 'Only bookings pending payment can be cancelled.');
    run(`UPDATE hotel_bookings SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`, h.id);
    emit('hotel.cancelled', { ref: h.ref, by: 'customer' });
    return { booking: hotelView(one('SELECT * FROM hotel_bookings WHERE id = ?', h.id), { withDetail: true }) };
  });
};

module.exports.hotelView = hotelView;
module.exports.hotelMarkup = hotelMarkup;

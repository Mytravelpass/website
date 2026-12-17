'use strict';
// Things to Do (excursions, attractions, events) and Transport (car rental, airport transfers, domestic and international
// bus, rail, ferry, eSIM), each bought on its own. Same shape as insurance.js: a catalogue, a booking,
// payment handled generically by payments.js (ITEMS.transport there).
const { one, all, run, json, sjson, parse } = require('../db');
const { fail } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const { makeRef, isDate, isEmail, str, todayISO } = require('../lib/util');
const { notify, emit } = require('../lib/notify');
const { TICKET_GROUPS, TRANSPORT_CATEGORIES, ticketQuote } = require('../lib/transport-catalogue');

const TYPES = ['adult', 'child'];
const VEHICLE = (unit) => unit === 'vehicle' || unit === 'vehicle_day';

function productView(p) {
  return {
    id: p.id, category: p.category, name: p.name, operator: p.operator, origin: p.origin, destination: p.destination,
    classLabel: p.class_label, duration: p.duration, frequency: p.frequency, priceAdult: p.price_adult, priceChild: p.price_child,
    unit: p.unit || 'person', details: parse(p.details, null), countries: parse(p.countries, []), bookableFrom: parse(p.bookable_from, []), currency: p.currency, description: p.description, notes: p.notes, active: !!p.active, sort: p.sort,
  };
}

function bookingView(t) {
  return {
    ref: t.ref, status: t.status, product: parse(t.product, {}), travelDate: t.travel_date, travellers: parse(t.travellers, []),
    options: parse(t.options, {}), contact: parse(t.contact, {}), amount: t.amount, currency: t.currency, createdAt: t.created_at, updatedAt: t.updated_at,
  };
}

// Text search: "city" matches either end; "from"/"to" match the departure and arrival separately
function searchProducts(category, { city = '', from = '', to = '' } = {}) {
  const has = (a, b) => !b || String(a || '').toLowerCase().includes(b.toLowerCase());
  return all('SELECT * FROM transport_products WHERE active = 1 AND category = ? ORDER BY sort, id', category).map(productView)
    .filter((p) => (has(p.origin, city) || has(p.destination, city)) && has(p.origin, from) && has(p.destination, to));
}

module.exports = (r) => {
  r.get('/api/transport/categories', () => ({ groups: TICKET_GROUPS, categories: TRANSPORT_CATEGORIES }));

  r.get('/api/transport/products', (ctx) => {
    const category = String(ctx.query.get('category') || '');
    if (!TRANSPORT_CATEGORIES.some((c) => c.key === category)) fail(400, 'Please select a valid ticket category.');
    const q = (k) => String(ctx.query.get(k) || '').trim();
    return { products: searchProducts(category, { city: q('city'), from: q('from'), to: q('to') }) };
  });

  r.get('/api/transport/products/:id', (ctx) => {
    const p = one('SELECT * FROM transport_products WHERE id = ? AND active = 1', Number(ctx.params.id));
    if (!p) fail(404, 'The selected ticket is not available.');
    return { product: productView(p) };
  });

  r.post('/api/transport/bookings', (ctx) => {
    requireUser(ctx);
    const b = ctx.body;
    const row = one('SELECT * FROM transport_products WHERE id = ? AND active = 1', Number(b.productId));
    if (!row) fail(404, 'The selected ticket is not available.');
    const product = productView(row);
    // where the visitor is connecting from, worked out by the server (lib/geo.js); the browser cannot change it
    if (product.bookableFrom.length && !product.bookableFrom.includes(ctx.country)) fail(403, 'This ticket can only be booked from the country it is sold in.');
    // car rental must always be booked at least 24 hours before pick-up; every other category can be booked from today
    const minDate = product.category === 'car_rental' ? todayISO(1) : todayISO();
    if (!isDate(b.travelDate) || b.travelDate < minDate) fail(400, product.category === 'car_rental' ? 'Car rental must be booked at least 24 hours before pick-up.' : 'Please select a date from today onwards.');
    const list = Array.isArray(b.travellers) ? b.travellers : [];
    const vehicle = VEHICLE(product.unit);
    if (!list.length || list.length > 9) fail(400, vehicle ? 'Please enter the lead passenger’s name.' : 'Please provide the details of one to nine (9) travellers.');
    const travellers = list.slice(0, vehicle ? 1 : 9).map((x = {}, i) => {
      const n = vehicle ? 'Lead passenger' : `Traveller ${i + 1}`;
      const firstName = str(x.firstName, `${n} given name(s)`, { max: 40 });
      const lastName = str(x.lastName, `${n} surname`, { max: 40 });
      const type = vehicle ? 'adult' : TYPES.includes(x.type) ? x.type : fail(400, `${n}: please select adult or child.`);
      return { firstName, lastName, type };
    });
    let quantity = 1, days = 1, cabin = 0;
    if (product.unit === 'cabin') {
      const cabins = product.details?.cabins || [];
      cabin = Number(b.cabin ?? 0);
      if (!Number.isInteger(cabin) || !cabins[cabin]) fail(400, 'Please choose a cabin type.');
      quantity = Number(b.quantity ?? 1);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5) fail(400, 'Please choose between one and five (5) cabins.');
      if (travellers.length > cabins[cabin].guests * quantity) fail(400, `${/^[AEIOU]/.test(cabins[cabin].type) ? 'An' : 'A'} ${cabins[cabin].type} cabin sleeps up to ${cabins[cabin].guests} guests. Add another cabin or choose a larger cabin.`);
    }
    if (vehicle) {
      quantity = Number(b.quantity ?? 1);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5) fail(400, 'Please choose between one and five (5) vehicles.');
      if (product.unit === 'vehicle_day') {
        days = Number(b.days ?? 1);
        if (!Number.isInteger(days) || days < 1 || days > 30) fail(400, 'Car rental can be booked for one to thirty (30) days.');
      }
    }
    const q = ticketQuote(product, {
      adult: travellers.filter((t) => t.type === 'adult').length, child: travellers.filter((t) => t.type === 'child').length, quantity, days, cabin,
    });
    if (!(q.total > 0)) fail(400, 'This ticket cannot be priced at the moment. Please choose another.');
    const c = b.contact || {};
    const contact = { name: str(c.name, 'Contact name', { max: 80 }), email: String(c.email || '').trim().toLowerCase(), phone: str(c.phone, 'Contact mobile number', { min: 7, max: 20 }) };
    if (!isEmail(contact.email)) fail(400, 'Please enter a valid contact email address.');
    const ref = makeRef('TPT');
    const snapshot = { id: product.id, category: product.category, name: product.name, operator: product.operator, origin: product.origin, destination: product.destination,
      classLabel: product.classLabel, duration: product.duration, unit: product.unit, notes: product.notes,
      ...(product.unit === 'cabin' ? { nights: product.details?.nights, ports: product.details?.ports } : {}) };
    run(`INSERT INTO transport_bookings(ref, user_id, product_id, product, status, travel_date, travellers, options, contact, amount, currency, booking_country) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
      ref, ctx.user.id, product.id, json(snapshot), 'pending_payment', b.travelDate, sjson(travellers),
      json({ unit: q.unit, adult: q.adult, child: q.child, quantity: q.quantity, days: q.days, ...(q.unit === 'cabin' ? { cabin: q.cabin, cabinType: q.cabinType } : {}) }), sjson(contact), q.total, product.currency, ctx.country || null);
    const created = bookingView(one('SELECT * FROM transport_bookings WHERE ref = ?', ref));
    notify(ctx.user, 'Booking Received', `Your booking ${ref} for ${product.name} on ${b.travelDate} has been received and is pending payment.`);
    emit('transport.created', { ...created, customer: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email } });
    return { booking: created };
  });

  r.get('/api/transport/bookings', (ctx) => {
    requireUser(ctx);
    return { bookings: all('SELECT * FROM transport_bookings WHERE user_id = ? ORDER BY id DESC LIMIT 200', ctx.user.id).map(bookingView) };
  });

  const mine = (ctx) => {
    requireUser(ctx);
    return one('SELECT * FROM transport_bookings WHERE ref = ? AND user_id = ?', ctx.params.ref, ctx.user.id) || fail(404, 'No booking was found with this reference.');
  };

  r.get('/api/transport/bookings/:ref', (ctx) => ({ booking: bookingView(mine(ctx)) }));

  r.post('/api/transport/bookings/:ref/cancel', (ctx) => {
    const t = mine(ctx);
    if (t.status !== 'pending_payment') fail(400, 'Only bookings pending payment can be withdrawn.');
    run(`UPDATE transport_bookings SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`, t.id);
    return { booking: bookingView(one('SELECT * FROM transport_bookings WHERE id = ?', t.id)) };
  });
};

module.exports.productView = productView;
module.exports.bookingView = bookingView;

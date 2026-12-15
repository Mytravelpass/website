'use strict';
// Standalone Tickets: excursions (sold on their own, not bundled into a Make Your Tour package),
// domestic bus, international bus and rail. Same shape as insurance.js: a catalogue, a booking,
// payment handled generically by payments.js (see ITEMS.transport there).
const { one, all, run, json, parse } = require('../db');
const { fail } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const { makeRef, isDate, str, int, todayISO } = require('../lib/util');
const { notify, emit } = require('../lib/notify');
const { TRANSPORT_CATEGORIES } = require('../lib/transport-catalogue');

const TYPES = ['adult', 'child'];

function productView(p) {
  return {
    id: p.id, category: p.category, name: p.name, operator: p.operator, origin: p.origin, destination: p.destination,
    classLabel: p.class_label, duration: p.duration, frequency: p.frequency, priceAdult: p.price_adult, priceChild: p.price_child,
    currency: p.currency, description: p.description, notes: p.notes, active: !!p.active, sort: p.sort,
  };
}

function bookingView(t) {
  return {
    ref: t.ref, status: t.status, product: parse(t.product, {}), travelDate: t.travel_date, travellers: parse(t.travellers, []),
    contact: parse(t.contact, {}), amount: t.amount, currency: t.currency, createdAt: t.created_at, updatedAt: t.updated_at,
  };
}

module.exports = (r) => {
  r.get('/api/transport/categories', () => ({ categories: TRANSPORT_CATEGORIES }));

  // ?category= (required) and optional loose text filters on origin/destination
  r.get('/api/transport/products', (ctx) => {
    const category = String(ctx.query.get('category') || '');
    if (!TRANSPORT_CATEGORIES.some((c) => c.key === category)) fail(400, 'Please select a valid ticket category.');
    const from = String(ctx.query.get('from') || '').trim().toLowerCase();
    const to = String(ctx.query.get('to') || '').trim().toLowerCase();
    let products = all('SELECT * FROM transport_products WHERE active = 1 AND category = ? ORDER BY sort, id', category).map(productView);
    if (from) products = products.filter((p) => p.origin.toLowerCase().includes(from));
    if (to) products = products.filter((p) => p.destination.toLowerCase().includes(to));
    return { products };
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
    if (!isDate(b.travelDate) || b.travelDate < todayISO()) fail(400, 'Please select a travel date from today onwards.');
    const list = Array.isArray(b.travellers) ? b.travellers : [];
    if (!list.length || list.length > 9) fail(400, 'Please provide the details of one to nine (9) travellers.');
    const travellers = list.map((x = {}, i) => {
      const n = `Traveller ${i + 1}`;
      const firstName = str(x.firstName, `${n} given name(s)`, { max: 40 });
      const lastName = str(x.lastName, `${n} surname`, { max: 40 });
      const type = TYPES.includes(x.type) ? x.type : fail(400, `${n}: please select adult or child.`);
      return { firstName, lastName, type };
    });
    const c = b.contact || {};
    const contact = { name: str(c.name, 'Contact name', { max: 80 }), email: String(c.email || '').trim().toLowerCase(), phone: str(c.phone, 'Contact mobile number', { min: 7, max: 20 }) };
    const { isEmail } = require('../lib/util');
    if (!isEmail(contact.email)) fail(400, 'Please enter a valid contact email address.');
    const amount = travellers.reduce((s, t) => s + (t.type === 'child' ? product.priceChild : product.priceAdult), 0);
    const ref = makeRef('TPT');
    const snapshot = { id: product.id, category: product.category, name: product.name, operator: product.operator, origin: product.origin, destination: product.destination, classLabel: product.classLabel, duration: product.duration, notes: product.notes };
    run(`INSERT INTO transport_bookings(ref, user_id, product_id, product, status, travel_date, travellers, contact, amount, currency) VALUES(?,?,?,?,?,?,?,?,?,?)`,
      ref, ctx.user.id, product.id, json(snapshot), 'pending_payment', b.travelDate, json(travellers), json(contact), amount, product.currency);
    const created = bookingView(one('SELECT * FROM transport_bookings WHERE ref = ?', ref));
    notify(ctx.user, 'Ticket Booking Received', `Your booking ${ref} for ${product.name} on ${b.travelDate} has been received and is pending payment.`);
    emit('transport.created', { ...created, customer: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email } });
    return { booking: created };
  });

  r.get('/api/transport/bookings', (ctx) => {
    requireUser(ctx);
    return { bookings: all('SELECT * FROM transport_bookings WHERE user_id = ? ORDER BY id DESC LIMIT 200', ctx.user.id).map(bookingView) };
  });

  const mine = (ctx) => {
    requireUser(ctx);
    return one('SELECT * FROM transport_bookings WHERE ref = ? AND user_id = ?', ctx.params.ref, ctx.user.id) || fail(404, 'No ticket booking was found with this reference.');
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

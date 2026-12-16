'use strict';
// Excursions (excursions, attractions, events), Transfers (airport transfers, car rental), Cruises (cruises, ferries), Rail, Buses, eSIM, Travel News and Careers.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { TICKET_GROUPS, TRANSPORT_CATEGORIES, TRANSPORT_PRODUCTS, ticketQuote } = require('../server/lib/transport-catalogue');
const { JOB_POSTINGS } = require('../server/lib/careers-catalogue');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('Every ticket category has products, a unique path and an icon that exists', () => {
  const icons = read('app/js/icons.js');
  const paths = new Set();
  for (const c of TRANSPORT_CATEGORIES) {
    assert.ok(TRANSPORT_PRODUCTS.some((p) => p.category === c.key), `${c.key} has no products`);
    assert.ok(TICKET_GROUPS.some((g) => g.key === c.group), `${c.key} is not in Excursions, Transfers or eSIM`);
    assert.ok(!paths.has(c.path), `duplicate path ${c.path}`); paths.add(c.path);
    assert.match(icons, new RegExp(`\\b${c.icon}: '`), `icon ${c.icon} is missing from app/js/icons.js`);
  }
  for (const p of TRANSPORT_PRODUCTS) {
    assert.ok(TRANSPORT_CATEGORIES.some((c) => c.key === p.category), `${p.name}: unknown category ${p.category}`);
    assert.ok(['person', 'vehicle', 'vehicle_day', 'cabin'].includes(p.unit), `${p.name}: unknown unit ${p.unit}`);
    assert.ok(p.priceAdult > 0, `${p.name}: no price`);
    assert.ok(p.countries.length && p.countries.every((c) => /^[A-Z]{2}$/.test(c)), `${p.name}: no country (add its city to CITY_CC)`);
  }
});

test('Things to Do, Transport, every category, Travel News and Careers screen is routed in the app and shown on the public website', () => {
  const app = read('app/js/app.js');
  const build = read('scripts/build-demo.js');
  const publicRoutes = build.slice(build.indexOf('const PUBLIC_ROUTES = ['), build.indexOf('];', build.indexOf('const PUBLIC_ROUTES = [')));
  for (const p of [...TICKET_GROUPS.map((g) => g.path), ...TRANSPORT_CATEGORIES.map((c) => c.path), '/tickets', '/tickets/book', '/news', '/careers', '/careers/:id']) {
    assert.ok(app.includes(`'${p}'`), `${p} is not routed in app/js/app.js`);
    assert.ok(publicRoutes.includes(`'${p}'`), `${p} is not shown on the public website (PUBLIC_ROUTES in scripts/build-demo.js)`);
  }
});

test('Ticket prices: per adult and child, per vehicle, per vehicle per day', () => {
  const person = { unit: 'person', priceAdult: 3000, priceChild: 2000 };
  assert.strictEqual(ticketQuote(person, { adult: 2, child: 1 }).total, 8000);
  const transfer = { unit: 'vehicle', priceAdult: 3500, priceChild: 0 };
  assert.strictEqual(ticketQuote(transfer, { quantity: 2, days: 9 }).total, 7000); // days do not apply to a transfer
  const car = { unit: 'vehicle_day', priceAdult: 9000, priceChild: 0 };
  assert.strictEqual(ticketQuote(car, { quantity: 1, days: 3 }).total, 27000);
  assert.strictEqual(ticketQuote(car, { quantity: 0, days: 0 }).total, 9000); // at least one vehicle for one day
  const cruise = TRANSPORT_PRODUCTS.find((p) => p.category === 'cruise');
  const balcony = cruise.details.cabins.findIndex((c) => c.type === 'Balcony');
  assert.strictEqual(ticketQuote(cruise, { cabin: balcony, quantity: 2, adult: 4 }).total, cruise.details.cabins[balcony].price * 2);
  assert.strictEqual(cruise.priceAdult, Math.min(...cruise.details.cabins.map((c) => c.price)), 'the "from" price is the cheapest cabin');
});

test('Every cruise has ports, nights, cabin types and a visa notice', () => {
  for (const p of TRANSPORT_PRODUCTS.filter((x) => x.category === 'cruise')) {
    assert.ok(p.details.nights > 0 && p.details.ports.length >= 3, `${p.name}: itinerary`);
    assert.ok(p.details.cabins.length && p.details.cabins.every((c) => c.price > 0 && c.guests > 0), `${p.name}: cabins`);
    assert.match(p.notes, /visa/i, `${p.name}: visa notice`);
  }
});

test('Careers postings are complete', () => {
  assert.ok(JOB_POSTINGS.length > 0);
  for (const [title, , location, type, , description, requirements] of JOB_POSTINGS) {
    assert.ok(title && location && description, `${title}: incomplete`);
    assert.ok(['full_time', 'part_time', 'contract', 'internship'].includes(type), `${title}: unknown type ${type}`);
    assert.ok(Array.isArray(requirements) && requirements.length, `${title}: no requirements`);
  }
});

test('The browser demo answers every Things to Do, Transport, Travel News and Careers request the app makes', () => {
  const demo = read('demo/demo-server.js');
  for (const r of ["'/api/transport/categories'", "'/api/transport/products'", "'/api/transport/products/:id'", "'/api/transport/bookings'", "'/api/transport/bookings/:ref'",
    "'/api/news'", "'/api/careers/postings'", "'/api/careers/postings/:id'", "'/api/careers/applications'"]) {
    assert.ok(demo.includes(`on('GET', ${r}`) || demo.includes(`on('POST', ${r}`), `demo/demo-server.js does not answer ${r}`);
  }
});

test('Visitor country comes from the trusted address, not from what the client sends', () => {
  const geo = require('../server/lib/geo');
  geo.load(['8.8.8.0,8.8.8.255,US', '39.32.0.0,39.63.255.255,PK', '2400:adc0::,2400:adc7:ffff:ffff:ffff:ffff:ffff:ffff,PK'].join('\n'));
  assert.strictEqual(geo.lookup('8.8.8.8'), 'US');
  assert.strictEqual(geo.lookup('2400:adc1::1'), 'PK');
  assert.strictEqual(geo.lookup('10.0.0.1'), null);
  // a client pretending to be in the US by adding its own X-Forwarded-For entry is still seen where it really is
  assert.strictEqual(geo.countryOf({ headers: { 'x-forwarded-for': '8.8.8.8, 39.40.1.2' }, socket: {} }), 'PK');
});

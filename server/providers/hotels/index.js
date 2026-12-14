'use strict';
/*
 * Hotel suppliers. Switch them on in Admin › Integrations › Hotel content sources.
 * Every search goes to all ticked suppliers in parallel; results are combined and sorted by price.
 * Hotels and room rates stay in memory for 30 minutes, so the app only ever sends a rate id.
 */
const crypto = require('crypto');
const I = require('../../lib/integrations');
const { converter } = require('../../lib/fx');
const config = require('../../config');

const registry = {
  mock: () => require('./mock'),
  hotelbeds: () => require('./hotelbeds'),
};

const enabledNames = () => {
  const names = String(I.get('hotels').provider || 'mock').split(',').map((s) => s.trim()).filter((n) => registry[n]);
  return names.length ? names : ['mock'];
};
function byName(name) {
  const make = registry[name];
  if (!make) throw Object.assign(new Error(`Unknown hotel source "${name}"`), { status: 400 });
  return make();
}
const isEnabled = (name) => enabledNames().includes(name);

// ---- caches ----
const TTL = 30 * 60 * 1000;
const hotels = new Map();   // hotelId -> { hotel, query, exp }
const rates = new Map();    // rateId  -> { hotelId, rate, exp }
const newId = () => crypto.randomBytes(9).toString('base64url');
function remember(hotel, query) {
  const exp = Date.now() + TTL;
  hotel.id = newId();
  hotel.rooms.forEach((room) => room.rates.forEach((r) => { r.id = newId(); r.room = room.name; rates.set(r.id, { hotelId: hotel.id, rate: r, exp }); }));
  hotels.set(hotel.id, { hotel, query, exp });
}
function recallHotel(id) {
  const hit = hotels.get(id);
  if (!hit || hit.exp < Date.now()) { hotels.delete(id); return null; }
  return hit;
}
function recallRate(id) {
  const hit = rates.get(id);
  if (!hit || hit.exp < Date.now()) { rates.delete(id); return null; }
  const h = recallHotel(hit.hotelId);
  return h ? { hotel: h.hotel, rate: hit.rate, query: h.query, exp: Math.min(hit.exp, h.exp || hit.exp) } : null;
}
function updateRate(id, rate) { const hit = rates.get(id); if (hit) Object.assign(hit.rate, rate, { id }); }
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hotels) if (v.exp < now) hotels.delete(k);
  for (const [k, v] of rates) if (v.exp < now) rates.delete(k);
}, 60000).unref();

// ---- currency: supplier prices shown in the app currency using the admin's exchange rates ----
function convertRate(rate) {
  const cur = rate.price.currency;
  if (!cur || cur === config.currency) return rate;
  const conv = converter(cur);
  if (!conv) return rate;
  return { ...rate, supplierPrice: rate.price, price: { ...rate.price, total: conv(rate.price.total), perNight: conv(rate.price.perNight), currency: config.currency } };
}
function convertHotel(h) {
  const rooms = h.rooms.map((r) => ({ ...r, rates: r.rates.map(convertRate) }));
  const all = rooms.flatMap((r) => r.rates);
  const inApp = all.filter((r) => r.price.currency === config.currency);
  return { ...h, rooms, minPrice: Math.min(...(inApp.length ? inApp : all).map((r) => r.price.total)), currency: (inApp.length ? config.currency : all[0].price.currency) };
}

// Identical searches within 90 seconds share one request per supplier (protects API quotas)
const SEARCH_TTL = 90 * 1000;
const searches = new Map();
function searchShared(provider, q) {
  const key = JSON.stringify([provider.name, q.city, q.checkIn, q.checkOut, q.rooms, q.adults, q.children, q.childAges]);
  const hit = searches.get(key);
  if (hit && hit.exp > Date.now()) return hit.promise;
  const promise = provider.search(q);
  searches.set(key, { promise, exp: Date.now() + SEARCH_TTL });
  promise.catch(() => searches.delete(key));
  return promise;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of searches) if (v.exp < now) searches.delete(k); }, 60000).unref();

async function search(q) {
  const names = enabledNames();
  const results = await Promise.allSettled(names.map((n) => searchShared(byName(n), q)));
  const ok = [], errors = [];
  results.forEach((r, i) => (r.status === 'fulfilled' ? ok.push(r.value) : errors.push({ source: names[i], error: r.reason })));
  errors.forEach((e) => console.error(`[hotels] ${e.source} search failed:`, e.error.message));
  if (!ok.length) throw errors[0].error;
  // fresh copies: shared search results must not be mutated between customers
  const list = JSON.parse(JSON.stringify(ok.flat())).map(convertHotel)
    .sort((a, b) => (a.currency === b.currency ? a.minPrice - b.minPrice : a.currency === config.currency ? -1 : 1));
  list.forEach((h) => remember(h, q));
  return { hotels: list, partial: errors.map((e) => e.source) };
}

function info() {
  const names = enabledNames();
  return { name: names.join('+'), names, label: names.map((n) => byName(n).label).join(' + '), demo: names.every((n) => n === 'mock') };
}

async function price(hotel, rate, query) {
  return convertRate(await byName(hotel.provider).price(hotel, rate, query));
}

module.exports = { search, info, price, byName, isEnabled, enabledNames, recallHotel, recallRate, updateRate };

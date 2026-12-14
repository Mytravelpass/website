'use strict';
/*
 * Flight sources. Several can be switched on at once (Admin › Integrations › Flight content sources):
 * every search goes to all of them in parallel, results are merged, duplicates removed (cheapest kept),
 * and each fare is priced, booked, ticketed and cancelled with the source it came from.
 *
 * Search results stay in memory for 30 minutes, so the phone only ever sends an offer id
 * (never prices it could tamper with). If you run several server instances later, move this cache to Redis.
 */
const config = require('../../config');
const I = require('../../lib/integrations');

const registry = {
  mock: () => require('./mock'),
  travelport_json: () => require('./travelport-json'),
  travelport_uapi: () => require('./travelport-uapi'),
  duffel: () => require('./duffel'),
};

const enabledNames = () => {
  const names = String(I.get('flights').provider || 'mock').split(',').map((s) => s.trim()).filter((n) => registry[n]);
  return names.length ? names : ['mock'];
};
function byName(name) {
  const make = registry[name];
  if (!make) throw Object.assign(new Error(`Unknown flight source "${name}"`), { status: 400 });
  return make();
}
const isEnabled = (name) => enabledNames().includes(name);

// ---- offer cache ----
const TTL = 30 * 60 * 1000;
const cache = new Map();
function remember(offer, query) { cache.set(offer.id, { offer, query, exp: Date.now() + TTL }); }
function recall(id) {
  const hit = cache.get(id);
  if (!hit || hit.exp < Date.now()) { cache.delete(id); return null; }
  return hit;
}
function update(id, offer) { const hit = cache.get(id); if (hit) hit.offer = offer; }
setInterval(() => { const now = Date.now(); for (const [k, v] of cache) if (v.exp < now) cache.delete(k); }, 60000).unref();

// ---- currency: show every fare in the app currency using the admin's exchange rates ----
function rates() {
  const out = { [config.currency]: 1 };
  String(I.get('fx').rates || '').split(/[,\n;]+/).forEach((pair) => {
    const m = /^\s*([A-Z]{3})\s*[=:]\s*([\d.]+)\s*$/i.exec(pair);
    if (m && Number(m[2]) > 0) out[m[1].toUpperCase()] = Number(m[2]);
  });
  return out;
}
const round = (n) => Math.round(n * 100) / 100;
function toAppCurrency(offer) {
  const cur = offer.price.currency;
  if (!cur || cur === config.currency) return offer;
  const r = rates()[cur];
  if (!r) return offer; // no rate set: show in the supplier's currency
  const conv = (n) => round(n * r);
  return { ...offer, supplierPrice: offer.price, price: { base: conv(offer.price.base), taxes: conv(offer.price.taxes), total: conv(offer.price.total), currency: config.currency } };
}

// Same flights (same flight numbers and times) from two sources: keep the cheaper one
const flightKey = (o) => o.slices.map((s) => s.segments.map((g) => `${g.flightNumber}@${String(g.departAt).slice(0, 16)}`).join('+')).join('/');
function merge(lists) {
  const best = new Map();
  const extra = [];
  for (const o of lists.flat()) {
    const k = flightKey(o);
    const cur = best.get(k);
    if (!cur) best.set(k, o);
    else if (cur.price.currency !== o.price.currency) extra.push(o);
    else if (o.price.total < cur.price.total) best.set(k, o);
  }
  return [...best.values(), ...extra].sort((a, b) => (a.price.currency === b.price.currency ? a.price.total - b.price.total : a.price.currency === config.currency ? -1 : 1));
}

// Identical searches within 90 seconds share one request per source (protects your API quotas)
const SEARCH_TTL = 90 * 1000;
const searches = new Map();
function searchShared(provider, q) {
  const key = JSON.stringify([provider.name, q.legs, q.adults, q.children, q.infants, q.cabin]);
  const hit = searches.get(key);
  if (hit && hit.exp > Date.now()) return hit.promise;
  const promise = provider.search(q);
  searches.set(key, { promise, exp: Date.now() + SEARCH_TTL });
  promise.catch(() => searches.delete(key)); // never cache a failure
  return promise;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of searches) if (v.exp < now) searches.delete(k); }, 60000).unref();

async function searchAll(q) {
  const names = enabledNames();
  const results = await Promise.allSettled(names.map((n) => searchShared(byName(n), q)));
  const ok = [], errors = [];
  results.forEach((r, i) => (r.status === 'fulfilled' ? ok.push(r.value) : errors.push({ source: names[i], error: r.reason })));
  errors.forEach((e) => console.error(`[flights] ${e.source} search failed:`, e.error.message));
  if (!ok.length) throw errors[0].error; // every source failed: show the first error
  const offers = merge(ok.map((list) => list.map(toAppCurrency)));
  offers.forEach((o) => remember(o, q));
  return { offers, partial: errors.map((e) => e.source) };
}

// One object the rest of the app uses; it sends each call to the right source.
function getProvider() {
  const names = enabledNames();
  const label = names.map((n) => byName(n).label).join(' + ');
  return {
    name: names.length === 1 ? names[0] : names.join('+'),
    names, label,
    demo: names.every((n) => n === 'mock'),
    search: searchAll,
    price: async (offer) => toAppCurrency(await byName(offer.provider).price(offer)),
    book: (args) => byName(args.offer.provider).book(args),
    ticket: (args) => byName(args.booking.provider).ticket(args),
    cancel: (args) => byName(args.booking.provider).cancel(args),
  };
}

module.exports = { getProvider, byName, isEnabled, enabledNames, remember, recall, update, searchShared, _merge: merge, _toAppCurrency: toAppCurrency };

'use strict';
// Live exchange rates: a free, keyless public endpoint (open.er-api.com, backed by central-bank and
// market data, refreshed by the provider once a day), refreshed in the background and cached in memory -
// the same pattern as server/lib/news.js. If it cannot be reached (no outbound internet, or the service
// is down), the cache simply stays empty/stale and settings-fx.js falls back to its own baked-in rates;
// this never blocks or fails a request that touches it.
const { fetchWithTimeout } = require('./net');

const SOURCE_URL = 'https://open.er-api.com/v6/latest/PKR';
const SOURCE_LABEL = 'open.er-api.com (free, no account)';

let cache = { date: null, source: null, rates: {}, updatedAt: null };

async function refresh() {
  const res = await fetchWithTimeout(SOURCE_URL, {}, 10000, 'The exchange-rate service');
  if (!res.ok) throw new Error(`Exchange-rate service returned HTTP ${res.status}`);
  const body = await res.json();
  if (body.result !== 'success' || !body.rates) throw new Error('Exchange-rate service returned no rates');
  // The API gives "amount of CODE per 1 PKR" (base_code is PKR); the app wants "PKR per 1 CODE"
  // (e.g. USD: 276.4 means 1 USD = PKR 276.4), which is what customers are shown and charged against.
  const rates = {};
  for (const [code, perPkr] of Object.entries(body.rates)) {
    if (code === 'PKR' || !perPkr) continue;
    rates[code] = Math.round((1 / perPkr) * 100) / 100;
  }
  cache = {
    date: (body.time_last_update_utc || '').slice(0, 16) || new Date().toISOString().slice(0, 10),
    source: SOURCE_LABEL,
    rates,
    updatedAt: new Date().toISOString(),
  };
}

function get() { return cache; }

function start() {
  refresh().catch((e) => console.warn('[fx-live]', e.message)); // try once immediately, but never block startup
  setInterval(() => refresh().catch((e) => console.warn('[fx-live]', e.message)), 6 * 60 * 60000).unref(); // every 6h; the source itself updates once a day
}

module.exports = { start, refresh, get };

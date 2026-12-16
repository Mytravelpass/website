'use strict';
// Exchange rates for showing prices in other currencies on the currency selector (and converting
// supplier fares/rates quoted in foreign currency). Customers are always charged in PKR.
//
// Admin > Integrations > Exchange rates chooses the source:
//   - "live" (default): rates refresh automatically every few hours from a free, keyless public
//     service (see fx-live.js). Nothing to sign up for or configure.
//   - "manual": the rates typed into the admin panel (or FX_RATES env var) are used instead - one
//     per line or comma separated, e.g. "USD=280, GBP=355, EUR=302, AED=76, SAR=74".
// FX_RATES as JSON (the old format, e.g. {"rates":{"USD":276.4}}) is still honoured for anyone who
// already has it set that way. If neither a manual value nor a live rate is available for a given
// currency, the baked-in DEFAULT below is used so the currency selector never shows nothing.
const fxLive = require('./fx-live');
const DEFAULT = { date: '2026-12-11', source: 'State Bank of Pakistan (weighted average customer selling rate)', rates: { USD: 276.4, GBP: 356.85, EUR: 297.9, AED: 75.25, SAR: 73.63 } };

function parseManualRates(text) {
  const rates = {};
  String(text || '').split(/[,\n]/).forEach((part) => {
    const m = part.trim().match(/^([A-Za-z]{3})\s*=\s*([\d.]+)$/);
    if (m) rates[m[1].toUpperCase()] = Number(m[2]);
  });
  return rates;
}

module.exports = () => {
  let source, rawRates;
  try {
    ({ source = 'live', rates: rawRates } = require('./integrations').get('fx'));
  } catch { source = 'live'; } // e.g. before the database is ready (demo build, first boot)

  if (source === 'manual') {
    let manual = {};
    try { manual = JSON.parse(rawRates).rates || JSON.parse(rawRates); } catch { manual = parseManualRates(rawRates); }
    const rates = { ...DEFAULT.rates, ...manual };
    return Object.keys(rates).length ? { date: new Date().toISOString().slice(0, 10), source: 'Manually entered', rates } : DEFAULT;
  }

  const live = fxLive.get();
  if (live.rates && Object.keys(live.rates).length) return { date: live.date, source: live.source, rates: { ...DEFAULT.rates, ...live.rates } };
  return DEFAULT; // live rates not fetched yet (just booted, or the service is unreachable) - never block or fail on this
};

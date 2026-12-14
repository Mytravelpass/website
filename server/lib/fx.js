'use strict';
// Exchange rates set in Admin › Integrations › Exchange rates, used to show supplier prices in the app currency.
const config = require('../config');
const I = require('./integrations');

function rates() {
  const out = { [config.currency]: 1 };
  String(I.get('fx').rates || '').split(/[,\n;]+/).forEach((pair) => {
    const m = /^\s*([A-Z]{3})\s*[=:]\s*([\d.]+)\s*$/i.exec(pair);
    if (m && Number(m[2]) > 0) out[m[1].toUpperCase()] = Number(m[2]);
  });
  return out;
}
const round = (n) => Math.round(n * 100) / 100;

// Returns a converter for one currency, or null when no rate is set
function converter(currency) {
  if (!currency || currency === config.currency) return (n) => n;
  const r = rates()[currency];
  return r ? (n) => round(n * r) : null;
}

module.exports = { rates, converter };

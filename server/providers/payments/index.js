'use strict';
/*
 * Payment methods. Each method implements:
 *   info()                         -> what the customer sees in the checkout list
 *   surcharge                      -> optional fee rate added to the amount due (crypto: 0.02)
 *   isConfigured()                 -> true when its credentials are set
 *   start({ payment, title })      -> { action: 'redirect', url } | { action: 'test' } | { action: 'manual', instructions }
 *   check(payment)                 -> 'paid' | 'pending' | 'failed'   (optional; used after redirects)
 *
 * Which methods are offered is chosen in Admin › Integrations › Payment methods.
 */
const I = require('../../lib/integrations');

const all = {
  stripe: require('./stripe'),
  gateway: require('./gateway'),
  bank_transfer: require('./bank-transfer'),
  crypto: require('./crypto'),
  mock: require('./mock'),
};

const chosen = () => String(I.get('payments').methods || '').split(',').map((s) => s.trim()).filter(Boolean);

function enabled() {
  return chosen().filter((m) => all[m] && all[m].isConfigured()).map((m) => all[m]);
}
function get(id) {
  if (!chosen().includes(id) || !all[id] || !all[id].isConfigured()) return null;
  return all[id];
}

module.exports = { enabled, get, all };

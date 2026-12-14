'use strict';
// Demo hotel supplier: sample hotels with illustrative prices. No real reservations are made.
const crypto = require('crypto');
const { mockHotelsFor } = require('./mock-core');
const { todayISO } = require('../../lib/util');

module.exports = {
  name: 'mock',
  label: 'Demo hotels',
  demo: true,
  async search(q) {
    await new Promise((r) => setTimeout(r, 350));
    return mockHotelsFor(q.cityInfo, q, todayISO());
  },
  async price(hotel, rate) { return rate; },
  async book() { return { supplierRef: 'DEMO-' + crypto.randomBytes(4).toString('hex').toUpperCase(), status: 'confirmed', providerData: {} }; },
  async cancel() { return { cancelled: true }; },
  async ping() { return 'Demo hotels are active (sample data only).'; },
};

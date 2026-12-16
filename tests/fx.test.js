'use strict';
// Checks the exchange-rate settings logic: manual rates parsing, live-rates merge, and fallback.
// Run: npm test
process.env.DATA_DIR = require('path').join(require('os').tmpdir(), 'tp-test-fx-' + process.pid);
const test = require('node:test');
const assert = require('node:assert');
const integrations = require('../server/lib/integrations');
const fxLive = require('../server/lib/fx-live');
const getFx = require('../server/lib/settings-fx');

test('defaults to live rates and falls back to the baked-in default before any live fetch has completed', () => {
  const fx = getFx();
  assert.equal(fx.source, 'State Bank of Pakistan (weighted average customer selling rate)');
  assert.equal(fx.rates.USD, 276.4);
});

test('uses the live cache once it has data, filling in any currency it does not cover from the default', () => {
  // Simulate a completed background refresh (see fx-live.js) without making a real network call.
  const originalGet = fxLive.get;
  const snapshot = { date: '2026-12-16', source: 'open.er-api.com (free, no account)', rates: { USD: 280.1, GBP: 360.2 } };
  fxLive.get = () => snapshot;
  const fx = getFx();
  assert.equal(fx.source, 'open.er-api.com (free, no account)');
  assert.equal(fx.rates.USD, 280.1);
  assert.equal(fx.rates.GBP, 360.2);
  assert.equal(fx.rates.AED, 75.25); // not in the live snapshot above, so the baked-in default fills the gap
  fxLive.get = originalGet; // restore for the tests that follow
});

test('manual rates override the live source once "Set manually" is chosen', () => {
  integrations.save('fx', { source: 'manual', rates: 'USD=300, GBP=400, EUR=320' });
  const fx = getFx();
  assert.equal(fx.source, 'Manually entered');
  assert.equal(fx.rates.USD, 300);
  assert.equal(fx.rates.GBP, 400);
  assert.equal(fx.rates.EUR, 320);
  assert.equal(fx.rates.AED, 75.25); // untouched currencies keep the baked-in default
});

test('manual rates also accept the old JSON format for backwards compatibility', () => {
  integrations.save('fx', { source: 'manual', rates: JSON.stringify({ rates: { USD: 290 } }) });
  const fx = getFx();
  assert.equal(fx.rates.USD, 290);
  integrations.save('fx', { source: 'live', rates: '' }); // leave things as the next test expects
});

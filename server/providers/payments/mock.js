'use strict';
// Test payments for trying the app. Remove "mock" from PAYMENT_METHODS before going live.
module.exports = {
  id: 'mock',
  isConfigured: () => true,
  info: () => ({ id: 'mock', label: 'Test Payment', description: 'For testing purposes only. No funds are charged.', kind: 'test' }),
  async start() { return { action: 'test' }; },
  async check(payment) { return payment.status === 'paid' ? 'paid' : 'pending'; },
};

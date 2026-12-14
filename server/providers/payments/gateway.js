'use strict';
/*
 * Bank / wallet hosted-checkout gateway — template for a one-time developer setup.
 *
 * Every bank or wallet gateway (card acquiring banks, mobile wallets, payment aggregators) works the same way:
 *   1. createCheckout: send amount + order reference (+ a hash made with your secret) → get a payment page URL
 *   2. the customer pays on the bank's page and is sent back to /api/payments/return
 *   3. checkStatus: ask the gateway whether the order was paid (and/or receive its callback)
 *
 * The credentials are entered in Admin › Integrations › Bank / wallet gateway.
 * A developer fills in the two functions below from your gateway's documentation,
 * then sets READY = true. Until then this method stays hidden from customers.
 */
const crypto = require('crypto');
const config = require('../../config');
const I = require('../../lib/integrations');
const { fetchWithTimeout } = require('../../lib/net');

const READY = false;

async function createCheckout({ payment, title, settings }) {
  // Example shape — replace with your gateway's real request:
  const body = { merchant_id: settings.merchantId, order_id: payment.ref, amount: payment.amount, currency: payment.currency, description: title, return_url: `${config.appUrl}/api/payments/return?ref=${payment.ref}` };
  body.signature = crypto.createHmac('sha256', settings.secret).update(`${body.merchant_id}|${body.order_id}|${body.amount}`).digest('hex');
  const res = await fetchWithTimeout(settings.checkoutUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` }, body: JSON.stringify(body) }, 20000, 'The payment gateway');
  const data = await res.json();
  return { url: data.payment_url, providerRef: data.id };
}

async function checkStatus({ payment, settings }) { // eslint-disable-line no-unused-vars
  return 'pending'; // replace with the gateway's status call → 'paid' | 'pending' | 'failed'
}

module.exports = {
  id: 'gateway',
  isConfigured: () => READY && !!(I.get('gateway').merchantId && I.get('gateway').checkoutUrl),
  info: () => ({ id: 'gateway', label: I.get('gateway').name || 'Debit / Credit Card', description: `Secure checkout${I.get('gateway').provider ? ' by ' + I.get('gateway').provider : ''}`, kind: 'redirect' }),
  async start({ payment, title }) {
    const r = await createCheckout({ payment, title, settings: I.get('gateway') });
    return { action: 'redirect', url: r.url, providerRef: r.providerRef };
  },
  async check(payment) { return checkStatus({ payment, settings: I.get('gateway') }); },
};

'use strict';
// Stripe Checkout (hosted card page) using Stripe's REST API directly — no SDK needed.
// Note: Stripe only onboards businesses in supported countries. If yours isn't supported,
// use this file as the template for your local gateway's hosted checkout.
const crypto = require('crypto');
const config = require('../../config');
const { fetchWithTimeout } = require('../../lib/net');

const I = require('../../lib/integrations');
const key = () => I.get('stripe').secretKey;

async function stripe(path, method = 'GET', form) {
  const res = await fetchWithTimeout(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form ? new URLSearchParams(form) : undefined,
  }, 20000, 'The payment provider');
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error?.message || 'Stripe error'), { status: 502 });
  return data;
}

module.exports = {
  async ping() { const b = await stripe('balance'); return `Connected to Stripe (${b.livemode ? 'live' : 'test'} mode).`; },
  id: 'stripe',
  isConfigured: () => !!key(),
  info: () => ({ id: 'stripe', label: 'Debit / Credit Card', description: 'Visa and Mastercard accepted through secure checkout.', kind: 'redirect' }),

  async start({ payment, title }) {
    const ret = `${config.appUrl}/api/payments/return?ref=${encodeURIComponent(payment.ref)}`;
    const s = await stripe('checkout/sessions', 'POST', {
      mode: 'payment',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': payment.currency.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(Math.round(payment.amount * 100)),
      'line_items[0][price_data][product_data][name]': title,
      client_reference_id: payment.ref,
      'metadata[payment_ref]': payment.ref,
      success_url: ret,
      cancel_url: ret + '&cancelled=1',
    });
    return { action: 'redirect', url: s.url, providerRef: s.id };
  },

  async check(payment) {
    if (!payment.provider_ref) return 'pending';
    const s = await stripe(`checkout/sessions/${payment.provider_ref}`);
    if (s.payment_status === 'paid') return 'paid';
    if (s.status === 'expired') return 'failed';
    return 'pending';
  },

  // Verifies the Stripe-Signature header and returns { ref, status } or null
  webhook(rawBody, headers) {
    const secret = I.get('stripe').webhookSecret;
    if (!secret) return null;
    const sig = String(headers['stripe-signature'] || '');
    const parts = Object.fromEntries(sig.split(',').map((p) => p.split('=')));
    if (!parts.t || !parts.v1) return null;
    if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return null;
    const expected = crypto.createHmac('sha256', secret).update(`${parts.t}.${rawBody}`).digest('hex');
    if (expected.length !== parts.v1.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1))) return null;
    const evt = JSON.parse(rawBody);
    const obj = evt.data?.object || {};
    const ref = obj.metadata?.payment_ref || obj.client_reference_id;
    if (evt.type === 'checkout.session.completed' && obj.payment_status === 'paid') return { ref, status: 'paid' };
    if (evt.type === 'checkout.session.expired') return { ref, status: 'failed' };
    return null;
  },
};

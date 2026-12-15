'use strict';
const { one, all, run, json, parse, transaction } = require('../db');
const { fail } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const { makeRef, str } = require('../lib/util');
const { saveUpload } = require('../lib/files');
const P = require('../providers/payments');
const { notify, notifyAdmin, emit } = require('../lib/notify');
const config = require('../config');
const { payByOf } = require('../lib/planner-core');
// a booked tour or hotel can be paid only while its prices are still held
const released = (row) => { const by = payByOf(row.created_at, row.status); return by && Date.parse(by) < Date.now(); };
const RELEASED = 'The prices for this booking were held for 30 minutes and have now been released. Please book again to see the current prices.';

// Everything a customer can pay for: the table, the status that means "payment due",
// and the status it moves to once paid.
const ITEMS = {
  booking: { table: 'bookings', due: 'pending_payment', paid: 'paid', label: 'flight booking' },
  visa: { table: 'visa_applications', due: 'awaiting_payment', paid: 'submitted', label: 'visa application' },
  hotel: { table: 'hotel_bookings', due: 'pending_payment', paid: 'paid', label: 'hotel booking' },
  insurance: { table: 'insurance_policies', due: 'pending_payment', paid: 'paid', label: 'travel insurance' },
  package: { table: 'package_bookings', due: 'pending_payment', paid: 'paid', label: 'tour' },
};

function payable(itemType, ref, userId) {
  if (itemType === 'booking') {
    const b = one('SELECT * FROM bookings WHERE ref = ? AND user_id = ?', ref, userId);
    if (!b) fail(404, 'No booking was found with this reference.');
    if (b.status !== 'pending_payment') fail(400, 'No payment is due for this booking.');
    if (b.time_limit && Date.parse(b.time_limit) < Date.now()) fail(400, 'The airline hold on this booking has expired. Please perform a new search.');
    return { item: b, amount: b.total_amount, currency: b.currency, title: `Flight booking ${b.ref}${b.pnr ? ` (PNR ${b.pnr})` : ''}` };
  }
  if (itemType === 'visa') {
    const a = one('SELECT * FROM visa_applications WHERE ref = ? AND user_id = ?', ref, userId);
    if (!a) fail(404, 'No application was found with this reference.');
    if (a.status !== 'awaiting_payment') fail(400, 'No payment is due for this application.');
    return { item: a, amount: a.amount, currency: a.currency, title: `Visa application ${a.ref}` };
  }
  if (itemType === 'hotel') {
    const h = one('SELECT * FROM hotel_bookings WHERE ref = ? AND user_id = ?', ref, userId);
    if (!h) fail(404, 'No hotel booking was found with this reference.');
    if (h.status !== 'pending_payment' || !(h.total_amount > 0)) fail(400, 'No payment is due for this hotel booking.');
    if (h.kind === 'online' && released(h)) fail(410, RELEASED);
    return { item: h, amount: h.total_amount, currency: h.currency, title: `Hotel booking ${h.ref}` };
  }
  if (itemType === 'insurance') {
    const t = one('SELECT * FROM insurance_policies WHERE ref = ? AND user_id = ?', ref, userId);
    if (!t) fail(404, 'No insurance policy was found with this reference.');
    if (t.status !== 'pending_payment') fail(400, 'No payment is due for this policy.');
    return { item: t, amount: t.amount, currency: t.currency, title: `Travel insurance ${t.ref}` };
  }
  if (itemType === 'package') {
    const k = one('SELECT * FROM package_bookings WHERE ref = ? AND user_id = ?', ref, userId);
    if (!k) fail(404, 'No tour was found with this reference.');
    // a tour that needs a visa is paid in two stages: visa and travel insurance first, the balance once the visa is approved
    const plan = parse(k.package, {}).payPlan || { stages: 1, first: k.total_amount, balance: 0 };
    if (k.status === 'visa_payment_pending') return { item: k, amount: plan.first, currency: k.currency, title: `Visa and travel insurance for tour ${k.ref} (${k.destination})` };
    if (k.status === 'visa_approved') return { item: k, amount: plan.balance, currency: k.currency, title: `Balance for tour ${k.ref} (${k.destination})` };
    if (k.status !== 'pending_payment') fail(400, 'No payment is due for this tour.');
    if (released(k)) fail(410, RELEASED);
    return { item: k, amount: k.total_amount, currency: k.currency, title: `Tour ${k.ref} (${k.destination})` };
  }
  fail(400, 'The item to be paid is not recognised.');
}

// A tour payment moves the order to its next stage:
//   visa and insurance paid → visa application in process (an application number is assigned, the visa is submitted)
//   balance paid, or a tour without a visa paid in full → paid (our team confirms the flights, hotel and the rest)
function packagePaid(p) {
  const k = one('SELECT * FROM package_bookings WHERE id = ?', p.item_id);
  if (!k) return;
  if (k.status === 'visa_payment_pending') {
    const pkg = parse(k.package, {});
    pkg.applicationNo = pkg.applicationNo || makeRef('APP');
    run(`UPDATE package_bookings SET status = 'visa_processing', package = ?, updated_at = datetime('now') WHERE id = ?`, json(pkg), k.id);
    run(`UPDATE visa_applications SET status = 'submitted', updated_at = datetime('now') WHERE package_id = ? AND status = 'package_pending'`, k.id);
  } else if (['visa_approved', 'pending_payment', 'payment_review'].includes(k.status)) {
    run(`UPDATE package_bookings SET status = 'paid', updated_at = datetime('now') WHERE id = ?`, k.id);
    run(`UPDATE visa_applications SET status = 'submitted', updated_at = datetime('now') WHERE package_id = ? AND status = 'package_pending'`, k.id);
  }
}

// Marks a payment paid and moves the booking/application forward. Safe to call twice.
function markPaid(paymentRef, providerRef) {
  return transaction(() => {
    const p = one('SELECT * FROM payments WHERE ref = ?', paymentRef);
    if (!p || p.status === 'paid') return p;
    run(`UPDATE payments SET status = 'paid', provider_ref = COALESCE(?, provider_ref), updated_at = datetime('now') WHERE id = ?`, providerRef || null, p.id);
    const it = ITEMS[p.item_type];
    if (p.item_type === 'package') packagePaid(p);
    else if (it) run(`UPDATE ${it.table} SET status = ?, updated_at = datetime('now') WHERE id = ? AND status IN (?, 'payment_review')`, it.paid, p.item_id, it.due);
    const user = one('SELECT * FROM users WHERE id = ?', p.user_id);
    notify(user, 'Payment Acknowledgement', `We acknowledge receipt of ${p.currency} ${p.amount} against ${it ? it.label : 'booking'} payment reference ${p.ref}.`);
    emit('payment.paid', { ref: p.ref, itemType: p.item_type, method: p.method, amount: p.amount, currency: p.currency, customer: { id: user.id, name: user.name, email: user.email } });
    return one('SELECT * FROM payments WHERE id = ?', p.id);
  });
}

function markFailed(paymentRef) {
  const p = one('SELECT * FROM payments WHERE ref = ?', paymentRef);
  if (!p || p.status === 'paid') return p;
  run(`UPDATE payments SET status = 'failed', updated_at = datetime('now') WHERE id = ?`, p.id);
  const it = ITEMS[p.item_type];
  if (it) run(`UPDATE ${it.table} SET status = ?, updated_at = datetime('now') WHERE id = ? AND status = 'payment_review'`, it.due, p.item_id);
  return one('SELECT * FROM payments WHERE id = ?', p.id);
}

const view = (p) => p && ({ ref: p.ref, itemType: p.item_type, method: p.method, amount: p.amount, currency: p.currency, status: p.status, createdAt: p.created_at });

// Simple, explainable fraud checks run the moment a customer submits a bank/crypto reference for review.
// Flags the payment (shown to staff in Admin › Payments) and emails the owner — it never blocks the submission,
// since a false positive should still reach manual review rather than be silently rejected.
function checkSuspicious(p, details) {
  const reasons = [];
  if (details.transactionId) {
    const needle = `"transactionId":"${details.transactionId.replace(/"/g, '\\"')}"`;
    const dup = one(`SELECT id FROM payments WHERE id != ? AND method = ? AND details LIKE ?`, p.id, p.method, `%${needle}%`);
    if (dup) reasons.push(`The reference "${details.transactionId}" was already submitted on another payment (possible reuse).`);
  }
  const recentFailed = one(`SELECT COUNT(*) n FROM payments WHERE user_id = ? AND status = 'failed' AND created_at >= datetime('now', '-24 hours')`, p.user_id).n;
  if (recentFailed >= 3) reasons.push(`This customer has had ${recentFailed} failed payment attempts in the last 24 hours.`);
  const recentSubmissions = one(`SELECT COUNT(*) n FROM payments WHERE user_id = ? AND method = ? AND status = 'review' AND created_at >= datetime('now', '-1 hours')`, p.user_id, p.method).n;
  if (recentSubmissions >= 3) reasons.push(`This customer has submitted ${recentSubmissions} ${p.method.replace('_', ' ')} references for review in the last hour.`);
  return reasons;
}

module.exports = (r) => {
  r.get('/api/payments/methods', () => ({ methods: P.enabled().map((m) => m.info()) }));

  r.post('/api/payments', async (ctx) => {
    requireUser(ctx);
    const itemType = ctx.body.itemType;
    const { item, amount, currency, title } = payable(itemType, String(ctx.body.itemRef || ''), ctx.user.id);
    const method = P.get(String(ctx.body.method || ''));
    if (!method) fail(400, 'The selected payment method is not available.');
    const ref = makeRef('PAY', 8);
    // a method with a surcharge (crypto: 2%) adds it to the amount due; the payment records the full amount
    const fee = method.feeOf ? method.feeOf(amount) : 0;
    const due = Math.round((Number(amount) + fee) * 100) / 100;
    run('INSERT INTO payments(ref, user_id, item_type, item_id, method, amount, currency, status) VALUES(?,?,?,?,?,?,?,?)',
      ref, ctx.user.id, itemType, item.id, method.id, due, currency, 'pending');
    const payment = one('SELECT * FROM payments WHERE ref = ?', ref);
    const action = await method.start({ payment, title, base: amount, fee });
    if (action.providerRef) run('UPDATE payments SET provider_ref = ? WHERE id = ?', action.providerRef, payment.id);
    return { payment: view(payment), action: { ...action, providerRef: undefined } };
  });

  r.get('/api/payments/:ref', async (ctx) => {
    requireUser(ctx);
    let p = one('SELECT * FROM payments WHERE ref = ? AND user_id = ?', ctx.params.ref, ctx.user.id);
    if (!p) fail(404, 'No payment was found with this reference.');
    if (p.status === 'pending' && ['stripe', 'gateway'].includes(p.method)) {
      const s = await P.all[p.method].check(p).catch(() => 'pending');
      if (s === 'paid') p = markPaid(p.ref);
      else if (s === 'failed') p = markFailed(p.ref);
    }
    return { payment: view(p) };
  });

  // Test method only: simulate the result of a card payment
  r.post('/api/payments/:ref/test', (ctx) => {
    requireUser(ctx);
    if (!P.get('mock')) fail(400, 'Test payments are disabled.');
    const p = one(`SELECT * FROM payments WHERE ref = ? AND user_id = ? AND method = 'mock'`, ctx.params.ref, ctx.user.id);
    if (!p) fail(404, 'No payment was found with this reference.');
    return { payment: view(ctx.body.outcome === 'success' ? markPaid(p.ref, 'TEST') : markFailed(p.ref)) };
  });

  // Bank transfer or crypto: customer submits the transaction id / hash (and optionally a receipt) for staff review
  r.post('/api/payments/:ref/bank-reference', (ctx) => {
    requireUser(ctx);
    const p = one(`SELECT * FROM payments WHERE ref = ? AND user_id = ? AND method IN ('bank_transfer', 'crypto')`, ctx.params.ref, ctx.user.id);
    if (!p) fail(404, 'No payment was found with this reference.');
    if (p.status !== 'pending') fail(400, 'Payment details have already been submitted for this transaction.');
    const details = { transactionId: str(ctx.body.transactionId, 'Transaction ID', { min: 3, max: 140 }), paidFrom: str(ctx.body.paidFrom, 'Paid from', { required: false, max: 80 }) };
    if (ctx.body.slip) details.slip = saveUpload(ctx.body.slip);
    const reasons = checkSuspicious(p, details);
    run(`UPDATE payments SET status = 'review', details = ?, flagged = ?, flag_reason = ?, updated_at = datetime('now') WHERE id = ?`,
      json(details), reasons.length ? 1 : 0, reasons.join(' ') || null, p.id);
    const it = ITEMS[p.item_type];
    if (it && p.item_type !== 'package') run(`UPDATE ${it.table} SET status = 'payment_review', updated_at = datetime('now') WHERE id = ?`, p.item_id);
    if (reasons.length) {
      const user = one('SELECT * FROM users WHERE id = ?', p.user_id);
      notifyAdmin(
        `Suspicious payment submitted — ${p.ref}`,
        `Payment ${p.ref} (${p.currency} ${p.amount}, ${p.method.replace('_', ' ')}) from ${user?.name || 'a customer'} <${user?.email || 'no email'}> looks suspicious:\n\n- ${reasons.join('\n- ')}\n\nReview it in Admin › Payments before approving.`
      );
    }
    return { payment: view(one('SELECT * FROM payments WHERE id = ?', p.id)) };
  });

  // Stripe sends events here. Set this URL in your Stripe dashboard: {APP_URL}/api/payments/webhook/stripe
  r.post('/api/payments/webhook/stripe', (ctx) => {
    const m = P.all.stripe;
    const evt = m.webhook(ctx.rawBody.toString('utf8'), ctx.req.headers);
    if (evt && evt.ref) { if (evt.status === 'paid') markPaid(evt.ref); else markFailed(evt.ref); }
    return { received: true };
  });

  // Page shown after a hosted checkout. The app polls the payment status in the background.
  r.get('/api/payments/return', (ctx) => {
    const esc = (s) => String(s).replace(/[^\w-]/g, '');
    const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>${config.appName}</title>
<body style="font-family:system-ui;display:grid;place-items:center;min-height:90vh;text-align:center;color:#0f172a">
<div><h2>${ctx.query.get('cancelled') ? 'Payment Cancelled' : 'Payment Submitted'}</h2><p>Payment reference: ${esc(ctx.query.get('ref') || '')}</p>
<p>You may now close this window and return to the ${config.appName} application.</p></div></body>`;
    ctx.res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    ctx.res.end(html);
    return ctx.HANDLED;
  });
};

module.exports.markPaid = markPaid;
module.exports.ITEMS = ITEMS;
module.exports.markFailed = markFailed;
module.exports.view = view;

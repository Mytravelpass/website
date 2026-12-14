'use strict';
const { one, all, run, json, parse } = require('../db');
const { fail } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const { makeRef, isEmail, isDate, str, int, todayISO } = require('../lib/util');
const { insDays, insAge, insPremium, insQuote } = require('../lib/insurance');
const { notify, emit } = require('../lib/notify');

const TITLES = ['MR', 'MRS', 'MS', 'MISS', 'MSTR'];

function planView(p) {
  return {
    id: p.id, name: p.name, insurer: p.insurer, region: p.region, coverage: p.coverage,
    benefits: parse(p.benefits, []), pricing: parse(p.pricing, { bands: [] }), currency: p.currency,
    description: p.description, active: !!p.active, sort: p.sort,
  };
}

function policyView(t, { withDetail = false } = {}) {
  const v = {
    ref: t.ref, status: t.status, plan: parse(t.plan, {}), trip: parse(t.trip, {}), travellers: parse(t.travellers, []),
    contact: parse(t.contact, {}), amount: t.amount, currency: t.currency, policyNumber: t.policy_number, createdAt: t.created_at, updatedAt: t.updated_at,
  };
  if (withDetail) {
    v.attachments = all(`SELECT id, label, filename, mime, size, created_at FROM attachments WHERE item_type = 'insurance' AND item_id = ? ORDER BY id`, t.id);
    v.payments = all('SELECT ref, method, amount, currency, status, created_at FROM payments WHERE item_type = ? AND item_id = ? ORDER BY id DESC', 'insurance', t.id);
  }
  return v;
}

function tripDates(b) {
  if (!isDate(b.startDate) || b.startDate < todayISO()) fail(400, 'Please select a travel start date from today onwards.');
  if (!isDate(b.endDate) || b.endDate < b.startDate) fail(400, 'The travel end date cannot be before the start date.');
  const days = insDays(b.startDate, b.endDate);
  if (days > 365) fail(400, 'The period of cover cannot exceed 365 days.');
  return { startDate: b.startDate, endDate: b.endDate, days };
}

module.exports = (r) => {
  r.get('/api/insurance/plans', () => ({ plans: all('SELECT * FROM insurance_plans WHERE active = 1 ORDER BY sort, id').map(planView) }));

  // Premiums for every plan, by age group (before dates of birth are entered)
  r.post('/api/insurance/quote', (ctx) => {
    const t = tripDates(ctx.body);
    const standard = int(ctx.body.standard ?? 1, 'Travellers aged up to 65', { min: 0, max: 9 });
    const senior = int(ctx.body.senior ?? 0, 'Travellers aged 66 and above', { min: 0, max: 9 });
    if (standard + senior < 1) fail(400, 'Please specify at least one traveller.');
    if (standard + senior > 9) fail(400, 'A maximum of nine (9) travellers may be covered per policy.');
    const quotes = all('SELECT * FROM insurance_plans WHERE active = 1 ORDER BY sort, id').map(planView).map((p) => {
      const q = insQuote(p.pricing, t.days, standard, senior);
      return { plan: p, available: q.ok, reason: q.ok ? null : q.reason, total: q.ok ? q.total : null, perStandard: q.perStandard ?? null, perSenior: q.perSenior ?? null };
    });
    return { trip: t, standard, senior, quotes };
  });

  r.post('/api/insurance/policies', (ctx) => {
    requireUser(ctx);
    const b = ctx.body;
    const row = one('SELECT * FROM insurance_plans WHERE id = ? AND active = 1', Number(b.planId));
    if (!row) fail(404, 'The selected insurance plan is not available.');
    const plan = planView(row);
    const t = tripDates(b);
    const destination = str(b.destination, 'Destination country', { min: 2, max: 120 });
    const list = Array.isArray(b.travellers) ? b.travellers : [];
    if (!list.length || list.length > 9) fail(400, 'Please provide the details of one to nine (9) travellers.');
    const travellers = list.map((x = {}, i) => {
      const n = `Traveller ${i + 1}`;
      const title = TITLES.includes(x.title) ? x.title : fail(400, `${n}: please select a title.`);
      const firstName = str(x.firstName, `${n} given name(s)`, { max: 40 });
      const lastName = str(x.lastName, `${n} surname`, { max: 40 });
      if (!/^[A-Za-z][A-Za-z '\-]*$/.test(firstName + lastName)) fail(400, `${n}: names must be entered in English letters as they appear in the passport.`);
      if (!isDate(x.birthDate) || x.birthDate >= todayISO()) fail(400, `${n}: a valid date of birth is mandatory.`);
      const age = insAge(x.birthDate, t.startDate);
      const prem = insPremium(plan.pricing, t.days, age);
      if (!prem.ok) fail(400, `${n}: ${prem.reason}`);
      return {
        title, firstName, lastName, birthDate: x.birthDate, age,
        passportNumber: str(x.passportNumber, `${n} passport number`, { min: 5, max: 20 }).toUpperCase(),
        cnic: str(x.cnic, `${n} CNIC`, { required: false, max: 15 }),
        nationality: /^[A-Z]{2}$/.test(x.nationality) ? x.nationality : 'PK',
        premium: prem.amount,
      };
    });
    if (b.declaration !== true) fail(400, 'Please confirm the declaration before proceeding.');
    const c = b.contact || {};
    const contact = { name: str(c.name, 'Contact name', { max: 80 }), email: String(c.email || '').trim().toLowerCase(), phone: str(c.phone, 'Contact mobile number', { min: 7, max: 20 }) };
    if (!isEmail(contact.email)) fail(400, 'Please enter a valid contact email address.');
    const amount = travellers.reduce((s, x) => s + x.premium, 0);
    const ref = makeRef('TPI');
    const snapshot = { id: plan.id, name: plan.name, insurer: plan.insurer, region: plan.region, coverage: plan.coverage, benefits: plan.benefits };
    run(`INSERT INTO insurance_policies(ref, user_id, plan_id, plan, status, trip, travellers, contact, amount, currency) VALUES(?,?,?,?,?,?,?,?,?,?)`,
      ref, ctx.user.id, plan.id, json(snapshot), 'pending_payment', json({ ...t, destination }), json(travellers), json(contact), amount, plan.currency);
    const created = policyView(one('SELECT * FROM insurance_policies WHERE ref = ?', ref), { withDetail: true });
    notify(ctx.user, 'Travel Insurance Application Received', `Your travel insurance application ${ref} (${plan.name}, ${t.startDate} to ${t.endDate}) has been received and is pending payment.`);
    emit('insurance.created', { ...created, customer: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email } });
    return { policy: created };
  });

  r.get('/api/insurance/policies', (ctx) => {
    requireUser(ctx);
    return { policies: all('SELECT * FROM insurance_policies WHERE user_id = ? ORDER BY id DESC LIMIT 200', ctx.user.id).map((t) => policyView(t)) };
  });

  const mine = (ctx) => {
    requireUser(ctx);
    return one('SELECT * FROM insurance_policies WHERE ref = ? AND user_id = ?', ctx.params.ref, ctx.user.id) || fail(404, 'No insurance policy was found with this reference.');
  };

  r.get('/api/insurance/policies/:ref', (ctx) => ({ policy: policyView(mine(ctx), { withDetail: true }) }));

  r.post('/api/insurance/policies/:ref/cancel', (ctx) => {
    const t = mine(ctx);
    if (t.status !== 'pending_payment') fail(400, 'Only applications pending payment may be withdrawn online. Please contact our office for assistance.');
    run(`UPDATE insurance_policies SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`, t.id);
    return { policy: policyView(one('SELECT * FROM insurance_policies WHERE id = ?', t.id), { withDetail: true }) };
  });

  // Files attached by staff (hotel vouchers, policy certificates): the owner or staff may open them
  r.get('/api/attachments/:id', (ctx) => {
    requireUser(ctx);
    const a = one('SELECT * FROM attachments WHERE id = ?', Number(ctx.params.id));
    const table = a && { hotel: 'hotel_bookings', insurance: 'insurance_policies', package: 'package_bookings' }[a.item_type];
    const owner = table ? one(`SELECT user_id FROM ${table} WHERE id = ?`, a.item_id) : null;
    if (!a || !owner || (owner.user_id !== ctx.user.id && !['staff', 'admin'].includes(ctx.user.role))) fail(404, 'The requested file was not found.');
    require('../lib/files').sendUpload(ctx.res, a);
    return ctx.HANDLED;
  });
};

module.exports.planView = planView;
module.exports.policyView = policyView;

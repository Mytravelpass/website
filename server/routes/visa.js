'use strict';
const { one, all, run, json, parse } = require('../db');
const { fail } = require('../lib/http');
const { requireUser } = require('../lib/auth');
const { makeRef, isEmail, isDate, str, todayISO } = require('../lib/util');
const { saveUpload, sendUpload } = require('../lib/files');
const { emit } = require('../lib/notify');
const { GENERAL_NOTES } = require('../lib/visa-catalogue');
const { IMMIGRATION_TYPES, IMMIGRATION_PROGRAMS } = require('../lib/immigration-catalogue');

// Splits a total fee into three sequential payments (30% / 40% / 30%), rounded to whole currency units so
// they always add up to exactly the total (the last phase absorbs any rounding remainder).
function buildPhasePlan(total) {
  const p1 = Math.round(total * 0.3);
  const p2 = Math.round(total * 0.4);
  const p3 = total - p1 - p2;
  return [
    { label: 'Application Fee', amount: p1 },
    { label: 'Processing Fee', amount: p2 },
    { label: 'Final Fee', amount: p3 },
  ];
}

function productView(p) {
  return {
    id: p.id, country: p.country, countryCode: p.country_code, flag: p.flag, visaType: p.visa_type,
    processingDays: p.processing_days, validity: p.validity, stay: p.stay, fee: p.fee, totalCost: p.total_cost, currency: p.currency,
    requirements: parse(p.requirements, []), notes: parse(p.notes, []), description: p.description, active: !!p.active, sort: p.sort,
    universities: parse(p.universities, []),
  };
}

function appView(a, { withDetail = false } = {}) {
  const p = one('SELECT * FROM visa_products WHERE id = ?', a.product_id);
  const v = {
    ref: a.ref, status: a.status, amount: a.amount, currency: a.currency,
    product: p ? productView(p) : null, applicant: parse(a.applicant, {}), travel: parse(a.travel, {}), university: parse(a.university, null),
    phase: a.phase || null, phasePlan: parse(a.phase_plan, null),
    createdAt: a.created_at, updatedAt: a.updated_at,
    packageRef: a.package_id ? one('SELECT ref FROM package_bookings WHERE id = ?', a.package_id)?.ref || null : null,
  };
  if (withDetail) {
    v.documents = all('SELECT id, doc_type, filename, mime, size, uploaded_by, created_at FROM visa_documents WHERE application_id = ? ORDER BY id', a.id);
    v.messages = all(`SELECT m.id, m.author_role, m.body, m.created_at, u.name AS author_name FROM messages m LEFT JOIN users u ON u.id = m.author_id
                      WHERE m.item_type = 'visa' AND m.item_id = ? ORDER BY m.id`, a.id);
    v.payments = all('SELECT ref, method, amount, currency, status, created_at FROM payments WHERE item_type = ? AND item_id = ? ORDER BY id DESC', 'visa', a.id);
  }
  return v;
}

function validateApplicant(a = {}) {
  const out = {
    fullName: str(a.fullName, 'Full name (as in passport)', { min: 3, max: 80 }),
    gender: ['M', 'F'].includes(a.gender) ? a.gender : fail(400, 'Please select gender.'),
    birthDate: isDate(a.birthDate) ? a.birthDate : fail(400, 'Date of birth is a mandatory field.'),
    nationality: /^[A-Z]{2}$/.test(a.nationality) ? a.nationality : fail(400, 'Nationality is a mandatory field.'),
    passportNumber: str(a.passportNumber, 'Passport number', { min: 5, max: 20 }).toUpperCase(),
    passportExpiry: isDate(a.passportExpiry) ? a.passportExpiry : fail(400, 'Passport expiry date is a mandatory field.'),
    occupation: str(a.occupation, 'Occupation', { required: false, max: 80 }),
    email: String(a.email || '').trim().toLowerCase(),
    phone: str(a.phone, 'Phone', { min: 7, max: 20 }),
    city: str(a.city, 'City', { required: false, max: 60 }),
  };
  if (!isEmail(out.email)) fail(400, 'Please enter a valid email address.');
  if (out.passportExpiry <= todayISO()) fail(400, 'The passport has expired. A valid passport is required.');
  return out;
}

module.exports = (r) => {
  r.get('/api/visa/products', () => ({
    products: all('SELECT * FROM visa_products WHERE active = 1 ORDER BY sort, country, fee').map(productView),
  }));

  // Immigration: a Visa subsection covering long-term immigration routes (skilled, investment, business,
  // family, work-to-residency) rather than short-stay visas. Informational only - see immigration-catalogue.js.
  r.get('/api/visa/immigration', () => ({ types: IMMIGRATION_TYPES, programs: IMMIGRATION_PROGRAMS }));

  r.get('/api/visa/products/:id', (ctx) => {
    const p = one('SELECT * FROM visa_products WHERE id = ? AND active = 1', Number(ctx.params.id));
    if (!p) fail(404, 'The requested visa was not found.');
    return { product: productView(p), generalNotes: GENERAL_NOTES };
  });

  r.post('/api/visa/applications', (ctx) => {
    requireUser(ctx);
    const p = one('SELECT * FROM visa_products WHERE id = ? AND active = 1', Number(ctx.body.productId));
    if (!p) fail(404, 'This visa service is currently unavailable.');
    const applicant = validateApplicant(ctx.body.applicant);
    const t = ctx.body.travel || {};
    const travel = {
      travelDate: isDate(t.travelDate) && t.travelDate >= todayISO() ? t.travelDate : fail(400, 'Please select the intended date of travel.'),
      purpose: str(t.purpose, 'Purpose of travel', { max: 60 }),
      notes: str(t.notes, 'Notes', { required: false, max: 1000 }),
    };
    // The chosen university, if any, is looked up server-side from the product's own shortlist rather
    // than trusted from the client, so a submitted name/program/cost can never be tampered with.
    const universities = parse(p.universities, []);
    const university = ctx.body.university ? universities.find((x) => x.name === ctx.body.university) || null : null;
    // A university application is paid in three phases (an application fee to start the file, a processing
    // fee once documents are in, and a final fee before submission) rather than one lump payment, so the
    // customer sees their file move forward at each step. All three still add up to our own service fee
    // only - never the student's tuition - split 30/40/30 and rounded so the parts always sum exactly.
    const phasePlan = university ? buildPhasePlan(p.fee) : null;
    const ref = makeRef('TPV');
    run('INSERT INTO visa_applications(ref, user_id, product_id, status, applicant, travel, university, phase, phase_plan, amount, currency) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      ref, ctx.user.id, p.id, 'awaiting_payment', json(applicant), json(travel), university ? json(university) : null,
      phasePlan ? 1 : null, phasePlan ? json(phasePlan) : null, phasePlan ? phasePlan[0].amount : p.fee, p.currency);
    const created = appView(one('SELECT * FROM visa_applications WHERE ref = ?', ref), { withDetail: true });
    emit('visa.created', { ref, product: created.product, applicant: created.applicant, travel: created.travel, amount: created.amount, currency: created.currency });
    return { application: created };
  });

  r.get('/api/visa/applications', (ctx) => {
    requireUser(ctx);
    return { applications: all('SELECT * FROM visa_applications WHERE user_id = ? ORDER BY id DESC LIMIT 200', ctx.user.id).map((a) => appView(a)) };
  });

  const mine = (ctx) => {
    requireUser(ctx);
    const a = one('SELECT * FROM visa_applications WHERE ref = ? AND user_id = ?', ctx.params.ref, ctx.user.id);
    if (!a) fail(404, 'No application was found with this reference.');
    return a;
  };

  r.get('/api/visa/applications/:ref', (ctx) => ({ application: appView(mine(ctx), { withDetail: true }) }));

  r.post('/api/visa/applications/:ref/documents', (ctx) => {
    const a = mine(ctx);
    if (['approved', 'rejected', 'cancelled'].includes(a.status)) fail(400, 'This application is closed and can no longer be modified.');
    const docType = str(ctx.body.docType, 'Document type', { max: 40 });
    const f = saveUpload(ctx.body);
    run('INSERT INTO visa_documents(application_id, doc_type, filename, stored_name, mime, size) VALUES(?,?,?,?,?,?)', a.id, docType, f.filename, f.stored, f.mime, f.size);
    if (a.status === 'documents_required') {
      run(`UPDATE visa_applications SET status = 'in_review', updated_at = datetime('now') WHERE id = ?`, a.id);
    }
    return { application: appView(one('SELECT * FROM visa_applications WHERE id = ?', a.id), { withDetail: true }) };
  });

  r.delete('/api/visa/applications/:ref/documents/:id', (ctx) => {
    const a = mine(ctx);
    if (!['awaiting_payment', 'payment_review', 'documents_required', 'package_pending'].includes(a.status)) fail(400, 'Documents can no longer be removed at this stage, as the application is already being processed.');
    run(`DELETE FROM visa_documents WHERE id = ? AND application_id = ? AND uploaded_by = 'customer'`, Number(ctx.params.id), a.id);
    return { application: appView(a, { withDetail: true }) };
  });

  r.post('/api/visa/applications/:ref/messages', (ctx) => {
    const a = mine(ctx);
    const body = str(ctx.body.body, 'Message', { max: 2000 });
    run('INSERT INTO messages(item_type, item_id, author_id, author_role, body) VALUES(?,?,?,?,?)', 'visa', a.id, ctx.user.id, 'customer', body);
    return { application: appView(a, { withDetail: true }) };
  });

  r.post('/api/visa/applications/:ref/cancel', (ctx) => {
    const a = mine(ctx);
    if (a.package_id) fail(400, 'This application forms part of a tour and cannot be withdrawn separately. Cancel the tour order instead.');
    if (a.status !== 'awaiting_payment') fail(400, 'Only applications pending payment can be withdrawn.');
    run(`UPDATE visa_applications SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`, a.id);
    return { application: appView(one('SELECT * FROM visa_applications WHERE id = ?', a.id), { withDetail: true }) };
  });

  // Download a document: the owner or staff
  r.get('/api/visa/documents/:id', (ctx) => {
    requireUser(ctx);
    const d = one(`SELECT d.*, a.user_id FROM visa_documents d JOIN visa_applications a ON a.id = d.application_id WHERE d.id = ?`, Number(ctx.params.id));
    if (!d || (d.user_id !== ctx.user.id && !['staff', 'admin'].includes(ctx.user.role))) fail(404, 'The requested file was not found.');
    sendUpload(ctx.res, d);
    return ctx.HANDLED;
  });
};

module.exports.appView = appView;
module.exports.productView = productView;

'use strict';
// Admin: hotel bookings, hotel reservation requests, travel insurance policies and plans.
const { one, all, run, json, parse } = require('../db');
const { fail } = require('../lib/http');
const { requireStaff, requireAdmin, requirePerm } = require('../lib/auth');
const { str, round } = require('../lib/util');
const { saveUpload } = require('../lib/files');
const { notify, notifyDocument, emit } = require('../lib/notify');
const { publicDocUrl } = require('../lib/doclinks');
const H = require('../providers/hotels');
const { hotelView } = require('./hotels');
const { planView, policyView } = require('./insurance');
const Pay = require('./payments');

const HOTEL_STATUSES = ['quote_requested', 'pending_payment', 'payment_review', 'paid', 'confirmed', 'cancelled', 'failed'];
const POLICY_STATUSES = ['pending_payment', 'payment_review', 'paid', 'issued', 'cancelled', 'failed'];
const like = (q) => `%${String(q || '').trim()}%`;
const customer = (id) => one('SELECT id, name, email, phone FROM users WHERE id = ?', id);
const userRow = (id) => one('SELECT * FROM users WHERE id = ?', id);
const paymentsFor = (type, id) => all('SELECT * FROM payments WHERE item_type = ? AND item_id = ? ORDER BY id DESC', type, id)
  .map((p) => ({ ...Pay.view(p), details: parse(p.details, {}) }));

// Saves the uploaded file, then — for the kinds a customer actually needs to carry with them —
// emails and WhatsApps it to them straight away (the public, no-login link lib/doclinks.js makes,
// so Twilio can fetch the file itself). ownerUserId is the booking/policy's customer.
function attach(ctx, itemType, itemId, defaultLabel, ownerUserId, sendLabel) {
  const f = saveUpload(ctx.body);
  const label = str(ctx.body.label || defaultLabel, 'Document label', { max: 60 });
  const { lastInsertRowid } = run('INSERT INTO attachments(item_type, item_id, label, filename, stored_name, mime, size) VALUES(?,?,?,?,?,?,?)',
    itemType, itemId, label, f.filename, f.stored, f.mime, f.size);
  if (sendLabel && ownerUserId) {
    notifyDocument(userRow(ownerUserId), sendLabel, `Your ${label.toLowerCase()} is attached. Please keep it for your trip.`, publicDocUrl('attachment', lastInsertRowid));
  }
  return lastInsertRowid;
}

module.exports = (r) => {
  // ---------- Hotels ----------
  const adminHotel = (h) => ({ ...hotelView(h, { withDetail: true }), customer: customer(h.user_id), adminNotes: h.admin_notes, baseAmount: h.base_amount, markupAmount: h.markup_amount, providerData: parse(h.provider_data, {}), supplierEnabled: !!h.provider && h.provider !== 'manual' && H.isEnabled(h.provider) });
  const getHotel = (ref) => one('SELECT * FROM hotel_bookings WHERE ref = ?', ref) || fail(404, 'No hotel booking was found with this reference.');

  r.get('/api/admin/hotels', (ctx) => {
    requirePerm(ctx, 'hotels');
    const status = ctx.query.get('status') || null, q = ctx.query.get('q') || null;
    const rows = all(`SELECT h.* FROM hotel_bookings h JOIN users u ON u.id = h.user_id
      WHERE (? IS NULL OR h.status = ?) AND (? IS NULL OR h.ref LIKE ? OR h.supplier_ref LIKE ? OR u.email LIKE ? OR u.name LIKE ? OR h.hotel LIKE ?)
      ORDER BY h.id DESC LIMIT 300`, status, status, q, like(q), like(q), like(q), like(q), like(q));
    return { bookings: rows.map((h) => ({ ...hotelView(h), customer: customer(h.user_id) })) };
  });

  r.get('/api/admin/hotels/:ref', (ctx) => {
    requirePerm(ctx, 'hotels');
    const h = getHotel(ctx.params.ref);
    return { booking: adminHotel(h), payments: paymentsFor('hotel', h.id) };
  });

  r.patch('/api/admin/hotels/:ref', (ctx) => {
    requirePerm(ctx, 'hotels');
    const h = getHotel(ctx.params.ref);
    const status = ctx.body.status ?? h.status;
    if (!HOTEL_STATUSES.includes(status)) fail(400, 'Invalid status');
    const supplierRef = ctx.body.supplierRef !== undefined ? str(ctx.body.supplierRef, 'Confirmation number', { required: false, max: 60 }) || null : h.supplier_ref;
    if (status === 'confirmed' && !supplierRef) fail(400, 'Enter the hotel confirmation number before marking the booking as confirmed.');
    const notes = ctx.body.adminNotes !== undefined ? str(ctx.body.adminNotes, 'Notes', { required: false, max: 4000 }) : h.admin_notes;
    run(`UPDATE hotel_bookings SET status = ?, supplier_ref = ?, admin_notes = ?, updated_at = datetime('now') WHERE id = ?`, status, supplierRef, notes, h.id);
    if (status !== h.status) {
      const label = status === 'confirmed' ? `confirmed. Hotel confirmation number: ${supplierRef}` : status.replace(/_/g, ' ');
      notify(userRow(h.user_id), status === 'confirmed' ? 'Hotel Reservation Confirmed' : 'Hotel Booking Status Update', `The status of hotel booking ${h.ref} has been updated to: ${label}.`);
      emit('hotel.status_changed', { ref: h.ref, from: h.status, to: status, supplierRef });
    }
    return { booking: adminHotel(getHotel(h.ref)) };
  });

  // Quotation for a Hotel Reservation Request: the customer can then pay online
  r.post('/api/admin/hotels/:ref/quote', (ctx) => {
    requirePerm(ctx, 'hotels');
    const h = getHotel(ctx.params.ref);
    if (h.kind !== 'request') fail(400, 'Quotations apply to hotel reservation requests only.');
    if (!['quote_requested', 'pending_payment'].includes(h.status)) fail(400, 'A quotation can only be issued before payment is received.');
    const b = ctx.body;
    const amount = Number(b.amount);
    if (!(amount > 0)) fail(400, 'Enter the total amount payable by the customer.');
    const hotel = { ...parse(h.hotel, {}),
      name: str(b.hotelName, 'Hotel name', { max: 120 }),
      stars: Number(b.stars) >= 1 && Number(b.stars) <= 5 ? Number(b.stars) : null,
      address: str(b.address, 'Hotel address', { required: false, max: 200 }),
      room: str(b.room, 'Room type', { max: 80 }),
      board: str(b.board, 'Meal plan', { max: 60 }),
      cancellation: str(b.cancellation, 'Cancellation policy', { max: 300 }),
      refundable: b.refundable === true || b.refundable === 'true',
    };
    const note = str(b.note, 'Note to customer', { required: false, max: 1000 });
    const cost = Number(b.cost) >= 0 && b.cost !== '' && b.cost != null ? Number(b.cost) : amount;
    run(`UPDATE hotel_bookings SET hotel = ?, status = 'pending_payment', base_amount = ?, markup_amount = ?, total_amount = ?, admin_notes = COALESCE(admin_notes, '') || ?, updated_at = datetime('now') WHERE id = ?`,
      json(hotel), cost, round(amount - cost), round(amount), note ? `\nQuotation note: ${note}` : '', h.id);
    notify(userRow(h.user_id), 'Hotel Quotation Issued', `A quotation for your hotel reservation request ${h.ref} has been issued: ${hotel.name}, ${hotel.room}, ${hotel.board}. Amount payable: ${h.currency} ${round(amount)}.${note ? ' ' + note : ''} Please make payment to confirm the reservation.`);
    emit('hotel.quoted', { ref: h.ref, hotel, amount: round(amount), currency: h.currency });
    return { booking: adminHotel(getHotel(h.ref)) };
  });

  // Books the room with the supplier (e.g. Hotelbeds) after the customer has paid
  r.post('/api/admin/hotels/:ref/confirm', async (ctx) => {
    requirePerm(ctx, 'hotels');
    const h = getHotel(ctx.params.ref);
    if (h.status !== 'paid') fail(400, 'Only paid bookings can be confirmed with the supplier.');
    if (!h.provider || h.provider === 'manual') fail(400, 'This booking has no online supplier. Reserve it directly with the hotel and enter the confirmation number.');
    if (!H.isEnabled(h.provider)) fail(400, `This booking came from ${h.provider}, which is switched off in Integrations. Switch it back on or confirm manually.`);
    const result = await H.byName(h.provider).book({
      booking: { ...h, provider_data: parse(h.provider_data, {}) }, guests: parse(h.guests, []), stay: { ...parse(h.stay, {}) }, requests: h.requests,
    });
    run(`UPDATE hotel_bookings SET status = 'confirmed', supplier_ref = ?, provider_data = ?, updated_at = datetime('now') WHERE id = ?`, result.supplierRef, json(result.providerData || parse(h.provider_data, {})), h.id);
    notify(userRow(h.user_id), 'Hotel Reservation Confirmed', `Your hotel reservation ${h.ref} has been confirmed. Hotel confirmation number: ${result.supplierRef}.`);
    emit('hotel.confirmed', { ref: h.ref, supplierRef: result.supplierRef });
    return { booking: adminHotel(getHotel(h.ref)) };
  });

  r.post('/api/admin/hotels/:ref/cancel', async (ctx) => {
    requirePerm(ctx, 'hotels');
    const h = getHotel(ctx.params.ref);
    if (h.status === 'cancelled') fail(400, 'Already cancelled');
    if (h.status === 'confirmed' && ctx.body.inProvider !== false && h.provider && h.provider !== 'manual' && H.isEnabled(h.provider)) {
      await H.byName(h.provider).cancel({ booking: { ...h, provider_data: parse(h.provider_data, {}) } });
    }
    run(`UPDATE hotel_bookings SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`, h.id);
    notify(userRow(h.user_id), 'Hotel Booking Cancellation Notice', `Hotel booking ${h.ref} has been cancelled.`);
    emit('hotel.cancelled', { ref: h.ref, by: 'staff' });
    return { booking: adminHotel(getHotel(h.ref)) };
  });

  r.post('/api/admin/hotels/:ref/attachments', (ctx) => {
    requirePerm(ctx, 'hotels');
    const h = getHotel(ctx.params.ref);
    attach(ctx, 'hotel', h.id, 'Hotel Voucher', h.user_id, 'Hotel Voucher');
    return { booking: adminHotel(getHotel(h.ref)) };
  });

  // ---------- Insurance policies ----------
  const adminPolicy = (t) => ({ ...policyView(t, { withDetail: true }), customer: customer(t.user_id), adminNotes: t.admin_notes });
  const getPolicy = (ref) => one('SELECT * FROM insurance_policies WHERE ref = ?', ref) || fail(404, 'No insurance policy was found with this reference.');

  r.get('/api/admin/insurance', (ctx) => {
    requirePerm(ctx, 'insurance');
    const status = ctx.query.get('status') || null, q = ctx.query.get('q') || null;
    // Traveller details are stored sealed, so the text search runs here after opening them, not in SQL.
    const rows = all(`SELECT t.*, u.email AS u_email, u.name AS u_name FROM insurance_policies t JOIN users u ON u.id = t.user_id
      WHERE (? IS NULL OR t.status = ?) ORDER BY t.id DESC LIMIT 3000`, status, status)
      .filter((t) => !q || [t.ref, t.policy_number, t.u_email, t.u_name, JSON.stringify(parse(t.travellers, []))].some((x) => String(x || '').toLowerCase().includes(q.toLowerCase()))).slice(0, 300);
    return { policies: rows.map((t) => ({ ...policyView(t), customer: customer(t.user_id) })) };
  });

  r.get('/api/admin/insurance/:ref', (ctx) => {
    requirePerm(ctx, 'insurance');
    const t = getPolicy(ctx.params.ref);
    return { policy: adminPolicy(t), payments: paymentsFor('insurance', t.id) };
  });

  r.patch('/api/admin/insurance/:ref', (ctx) => {
    requirePerm(ctx, 'insurance');
    const t = getPolicy(ctx.params.ref);
    const status = ctx.body.status ?? t.status;
    if (!POLICY_STATUSES.includes(status)) fail(400, 'Invalid status');
    const policyNumber = ctx.body.policyNumber !== undefined ? str(ctx.body.policyNumber, 'Policy number', { required: false, max: 60 }) || null : t.policy_number;
    if (status === 'issued' && !policyNumber) fail(400, 'Enter the policy number before marking the policy as issued.');
    const notes = ctx.body.adminNotes !== undefined ? str(ctx.body.adminNotes, 'Notes', { required: false, max: 4000 }) : t.admin_notes;
    run(`UPDATE insurance_policies SET status = ?, policy_number = ?, admin_notes = ?, updated_at = datetime('now') WHERE id = ?`, status, policyNumber, notes, t.id);
    if (status !== t.status) {
      notify(userRow(t.user_id), status === 'issued' ? 'Travel Insurance Policy Issued' : 'Travel Insurance Status Update',
        status === 'issued' ? `Your travel insurance policy for application ${t.ref} has been issued. Policy number: ${policyNumber}. The policy certificate is available in My Bookings.` : `The status of travel insurance application ${t.ref} has been updated to: ${status.replace(/_/g, ' ')}.`);
      emit('insurance.status_changed', { ref: t.ref, from: t.status, to: status, policyNumber });
    }
    return { policy: adminPolicy(getPolicy(t.ref)) };
  });

  r.post('/api/admin/insurance/:ref/attachments', (ctx) => {
    requirePerm(ctx, 'insurance');
    const t = getPolicy(ctx.params.ref);
    attach(ctx, 'insurance', t.id, 'Policy Certificate', t.user_id, 'Travel Insurance Policy Certificate');
    return { policy: adminPolicy(getPolicy(t.ref)) };
  });

  // ---------- Insurance plans ----------
  function planInput(b) {
    const bands = (Array.isArray(b.bands) ? b.bands : []).map(([d, p]) => [Math.round(Number(d)), Number(p)]).filter(([d, p]) => d > 0 && p >= 0).sort((x, y) => x[0] - y[0]);
    if (!bands.length) fail(400, 'Add at least one premium band, e.g. 7 days = 2500.');
    const seniorAge = Number(b.seniorAge) || 0, seniorPercent = Number(b.seniorPercent) || 0, maxAge = Number(b.maxAge) || 0;
    if (seniorPercent < 0 || seniorPercent > 500) fail(400, 'Senior loading must be between 0% and 500%.');
    return [
      str(b.name, 'Plan name', { max: 100 }),
      str(b.insurer, 'Insurer', { required: false, max: 100 }),
      str(b.region, 'Area of cover', { required: false, max: 100 }),
      str(b.coverage, 'Headline cover', { required: false, max: 160 }),
      json((Array.isArray(b.benefits) ? b.benefits : []).map((x) => String(x).trim().slice(0, 160)).filter(Boolean).slice(0, 20)),
      json({ bands, seniorAge, seniorPercent, maxAge }),
      /^[A-Z]{3}$/.test(b.currency) ? b.currency : fail(400, 'Currency must be 3 letters'),
      str(b.description, 'Description', { required: false, max: 2000 }),
      b.active === false ? 0 : 1,
      Number(b.sort) || 0,
    ];
  }
  r.get('/api/admin/insurance-plans', (ctx) => { requireStaff(ctx); requireAdmin(ctx); return { plans: all('SELECT * FROM insurance_plans ORDER BY sort, id').map(planView) }; });
  r.post('/api/admin/insurance-plans', (ctx) => {
    requireAdmin(ctx);
    const { lastInsertRowid } = run('INSERT INTO insurance_plans(name, insurer, region, coverage, benefits, pricing, currency, description, active, sort) VALUES(?,?,?,?,?,?,?,?,?,?)', ...planInput(ctx.body));
    return { plan: planView(one('SELECT * FROM insurance_plans WHERE id = ?', lastInsertRowid)) };
  });
  r.put('/api/admin/insurance-plans/:id', (ctx) => {
    requireAdmin(ctx);
    const id = Number(ctx.params.id);
    if (!one('SELECT id FROM insurance_plans WHERE id = ?', id)) fail(404, 'Not found');
    run('UPDATE insurance_plans SET name=?, insurer=?, region=?, coverage=?, benefits=?, pricing=?, currency=?, description=?, active=?, sort=? WHERE id = ?', ...planInput(ctx.body), id);
    return { plan: planView(one('SELECT * FROM insurance_plans WHERE id = ?', id)) };
  });
  r.delete('/api/admin/insurance-plans/:id', (ctx) => {
    requireAdmin(ctx);
    run('UPDATE insurance_plans SET active = 0 WHERE id = ?', Number(ctx.params.id));
    return { ok: true };
  });
};

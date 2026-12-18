'use strict';
const { one, all, run, json, parse, getSetting, setSetting } = require('../db');
const { fail } = require('../lib/http');
const { requireStaff, requireAdmin, publicUser, requirePerm, canUse, AREAS, AREA_LABELS, areaList } = require('../lib/auth');
const { str } = require('../lib/util');
const { saveUpload } = require('../lib/files');
const { notify, emit } = require('../lib/notify');
const F = require('../providers/flights');
const H = require('../providers/hotels');
const { bookingView } = require('./flights');
const { appView, productView } = require('./visa');
const Pay = require('./payments');

const BOOKING_STATUSES = ['pending_payment', 'payment_review', 'paid', 'ticketed', 'cancelled', 'failed'];
const VISA_STATUSES = ['awaiting_payment', 'payment_review', 'package_pending', 'submitted', 'in_review', 'documents_required', 'processing', 'approved', 'rejected', 'cancelled'];
const VISA_LABEL = {
  submitted: 'Submitted', in_review: 'Under Review', documents_required: 'Documents Required', processing: 'In Process',
  approved: 'Approved', rejected: 'Rejected', cancelled: 'Withdrawn', awaiting_payment: 'Payment Pending', payment_review: 'Payment Under Verification', package_pending: 'Awaiting Package Payment',
};

function adminBooking(b) {
  const u = one('SELECT id, name, email, phone FROM users WHERE id = ?', b.user_id);
  return { ...bookingView(b), id: b.id, customer: u, adminNotes: b.admin_notes, baseAmount: b.base_amount, markupAmount: b.markup_amount, providerData: parse(b.provider_data, {}) };
}

function paymentAdminView(p) {
  const u = one('SELECT id, name, email FROM users WHERE id = ?', p.user_id);
  const it = Pay.ITEMS[p.item_type];
  const item = it ? one(`SELECT ref FROM ${it.table} WHERE id = ?`, p.item_id) : null;
  return { ...Pay.view(p), itemRef: item?.ref, customer: u, details: parse(p.details, {}) };
}

function like(q) { return `%${String(q || '').trim()}%`; }

const I = require('../lib/integrations');
const N = require('../lib/notify');
const P = require('../providers/payments');
const fs = require('fs');
const path = require('path');
const os = require('os');
const config = require('../config');
const { db } = require('../db');

function dirSize(dir) {
  let total = 0, files = 0;
  try { for (const f of fs.readdirSync(dir)) { const st = fs.statSync(path.join(dir, f)); if (st.isFile()) { total += st.size; files += 1; } } } catch {}
  return { bytes: total, files };
}

module.exports = (r) => {
  // ---- Integrations (admin only) ----
  r.get('/api/admin/integrations', (ctx) => { requireAdmin(ctx); return { sections: I.describe(), activeFlights: F.getProvider().label, paymentMethods: P.enabled().map((m) => m.info().label) }; });

  r.put('/api/admin/integrations/:id', (ctx) => {
    requireAdmin(ctx);
    I.save(ctx.params.id, ctx.body.values || {});
    return { sections: I.describe(), activeFlights: F.getProvider().label, paymentMethods: P.enabled().map((m) => m.info().label) };
  });

  r.post('/api/admin/integrations/:id/test', async (ctx) => {
    requireAdmin(ctx);
    const id = ctx.params.id;
    try {
      let message;
      if (id === 'hotels') {
        const names = H.enabledNames();
        const out = await Promise.allSettled(names.map((n) => H.byName(n).ping()));
        const lines = out.map((r, i) => `${H.byName(names[i]).label}: ${r.status === 'fulfilled' ? r.value : '✕ ' + r.reason.message}`);
        return { ok: out.every((r) => r.status === 'fulfilled'), message: lines.join('  ·  ') };
      }
      if (id === 'hotelbeds') {
        message = await H.byName('hotelbeds').ping();
      } else if (['flights', 'travelport_json', 'travelport_uapi', 'duffel'].includes(id)) {
        if (id === 'flights') {
          const out = await Promise.allSettled(F.enabledNames().map((n) => F.byName(n).ping()));
          const lines = out.map((r, i) => `${F.byName(F.enabledNames()[i]).label}: ${r.status === 'fulfilled' ? r.value : '✕ ' + r.reason.message}`);
          return { ok: out.every((r) => r.status === 'fulfilled'), message: lines.join('  ·  ') };
        }
        message = await F.byName(id).ping();
      } else if (id === 'stripe') {
        if (!I.get('stripe').secretKey) fail(400, 'Add the Stripe secret key first');
        message = await P.all.stripe.ping();
      } else if (id === 'email') {
        const res = await N.sendEmail(ctx.user.email, `Test email · ${config.appName}`, 'Your email integration is working.');
        if (res.skipped) fail(400, 'Choose a provider and add the API key and From address first');
        message = `Test email sent to ${ctx.user.email}.`;
      } else if (id === 'sms') {
        const phone = String(ctx.body.phone || ctx.user.phone || '');
        if (!phone) fail(400, 'Enter a phone number to send the test to');
        const res = await N.sendText(phone, `${config.appName}: your SMS/WhatsApp integration is working.`);
        if (res.skipped) fail(400, 'Choose Twilio, add the SID, token and sender number, and use a valid phone number');
        message = `Test message sent to ${phone}.`;
      } else if (id === 'botcheck') {
        message = await require('../lib/botcheck').ping();
      } else if (id === 'backup_storage') {
        message = await require('../lib/offsite').ping();
      } else if (id === 'monitoring') {
        message = await require('../lib/monitor').ping();
      } else if (id === 'document_ocr') {
        message = await require('../providers/documents').ping();
      } else if (id === 'webhooks') {
        const res = await N.postWebhook('test.ping', { message: 'Webhook test from the admin panel' });
        if (res.skipped) fail(400, 'Add a webhook URL first');
        message = 'Test event delivered (your server answered with success).';
      } else fail(400, 'This integration has no test');
      return { ok: true, message };
    } catch (e) {
      if (e.status && e.status < 500 && !/Travelport|Hotelbeds/.test(e.message)) throw e;
      return { ok: false, message: e.message };
    }
  });

  // ---- Audit log (admin only) ----
  r.get('/api/admin/audit', (ctx) => {
    requireAdmin(ctx);
    return { entries: require('../lib/audit').recent({ limit: ctx.query.get('limit'), action: ctx.query.get('action'), before: ctx.query.get('before') }) };
  });

  // ---- System: where it runs, storage, backups (admin only) ----
  r.get('/api/admin/system', (ctx) => {
    requireAdmin(ctx);
    const dbBytes = ['', '-wal'].reduce((s, x) => { try { return s + fs.statSync(config.dbFile + x).size; } catch { return s; } }, 0);
    return {
      app: { name: config.appName, url: config.appUrl, node: process.version, uptimeSec: Math.round(process.uptime()), startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString() },
      host: { hostname: os.hostname(), platform: `${os.type()} ${os.release()}`, cpus: os.cpus().length, memoryMB: Math.round(os.totalmem() / 1048576), freeMemoryMB: Math.round(os.freemem() / 1048576), loadAvg: os.loadavg().map((x) => Math.round(x * 100) / 100), container: fs.existsSync('/.dockerenv') },
      storage: { dataDir: config.dataDir, databaseBytes: dbBytes, uploads: dirSize(config.uploadDir) },
      counts: { users: one('SELECT COUNT(*) n FROM users').n, bookings: one('SELECT COUNT(*) n FROM bookings').n, hotelBookings: one('SELECT COUNT(*) n FROM hotel_bookings').n, insurancePolicies: one('SELECT COUNT(*) n FROM insurance_policies').n, visaApplications: one('SELECT COUNT(*) n FROM visa_applications').n, payments: one('SELECT COUNT(*) n FROM payments').n },
    };
  });

  // Consistent copy of the live database (safe while the app is running)
  r.get('/api/admin/system/backup', (ctx) => {
    requireAdmin(ctx);
    const tmp = path.join(os.tmpdir(), `mtp-backup-${Date.now()}.db`);
    db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`);
    const name = `mytravelpass-backup-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.db`;
    ctx.res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' });
    const stream = fs.createReadStream(tmp);
    stream.pipe(ctx.res);
    stream.on('close', () => fs.unlink(tmp, () => {}));
    return ctx.HANDLED;
  });

  r.get('/api/admin/stats', (ctx) => {
    requireStaff(ctx);
    const n = (sql, ...a) => one(sql, ...a)?.n || 0;
    return {
      bookings: {
        total: n('SELECT COUNT(*) n FROM bookings'),
        awaitingTicket: n(`SELECT COUNT(*) n FROM bookings WHERE status = 'paid'`),
        pendingPayment: n(`SELECT COUNT(*) n FROM bookings WHERE status IN ('pending_payment','payment_review')`),
      },
      visa: {
        total: n('SELECT COUNT(*) n FROM visa_applications'),
        open: n(`SELECT COUNT(*) n FROM visa_applications WHERE status IN ('submitted','in_review','documents_required','processing')`),
        newToday: n(`SELECT COUNT(*) n FROM visa_applications WHERE date(created_at) = date('now')`),
      },
      hotels: {
        total: n('SELECT COUNT(*) n FROM hotel_bookings'),
        toConfirm: n(`SELECT COUNT(*) n FROM hotel_bookings WHERE status = 'paid'`),
        toQuote: n(`SELECT COUNT(*) n FROM hotel_bookings WHERE status = 'quote_requested'`),
      },
      insurance: {
        total: n('SELECT COUNT(*) n FROM insurance_policies'),
        toIssue: n(`SELECT COUNT(*) n FROM insurance_policies WHERE status = 'paid'`),
      },
      packages: {
        total: n('SELECT COUNT(*) n FROM package_bookings'),
        toConfirm: n(`SELECT COUNT(*) n FROM package_bookings WHERE status IN ('paid','in_progress','visa_processing')`),
      },
      paymentsToReview: n(`SELECT COUNT(*) n FROM payments WHERE status = 'review'`),
      revenue30d: !(canUse(ctx.user, 'payments') || canUse(ctx.user, 'accounts')) ? [] : all(`SELECT currency, ROUND(SUM(amount), 2) AS amount FROM payments WHERE status = 'paid' AND created_at >= datetime('now','-30 days') GROUP BY currency`),
      customers: n(`SELECT COUNT(*) n FROM users WHERE role = 'customer'`),
      provider: F.getProvider().label,
      hotelProvider: H.info().label,
    };
  });

  // ---- Accounts (administrators only; the calculations are done in app/js/accounts-calc.js) ----
  const ACCOUNT_SALES = [
    ['Flight', 'bookings', 'ref, status, created_at, base_amount, markup_amount, total_amount, currency, provider'],
    ['Hotel', 'hotel_bookings', 'ref, status, created_at, base_amount, markup_amount, total_amount, currency, provider'],
    ['Tour', 'package_bookings', 'ref, status, created_at, NULL AS base_amount, NULL AS markup_amount, total_amount, currency, NULL AS provider'],
  ];
  const PROVIDER_NAMES = { mystifly: 'Mystifly', travelport: 'Travelport', duffel: 'Duffel', hotelbeds: 'Hotelbeds', manual: 'Direct hotel quotation', mock: 'Sample supplier' };
  const TAX_DEFAULT = { rate: 5, basis: 'margin' };
  const taxSetting = () => { const t = getSetting('salesTax', TAX_DEFAULT); return { rate: Number(t.rate) >= 0 ? Number(t.rate) : 5, basis: t.basis === 'full' ? 'full' : 'margin' }; };
  r.get('/api/admin/accounts', (ctx) => {
    requirePerm(ctx, 'accounts');
    require('../lib/audit').audit(ctx, 'admin.accounts_view', ctx.url.pathname);
    const override = new Map(all('SELECT ref, supplier FROM sale_suppliers').map((x) => [x.ref, x.supplier]));
    const sales = ACCOUNT_SALES.flatMap(([type, table, cols]) => all(`SELECT ${cols} FROM ${table}`).map((x) => ({
      supplier: override.get(x.ref) || PROVIDER_NAMES[x.provider] || (x.provider ? String(x.provider) : 'Unassigned'),
      type, ref: x.ref, status: x.status, date: String(x.created_at || '').slice(0, 10), currency: x.currency,
      total: Number(x.total_amount) || 0, cost: x.base_amount == null ? null : Number(x.base_amount) || 0,
    })));
    const payments = all('SELECT id, kind, ref, amount, note, paid_at FROM account_payments ORDER BY id DESC');
    // Approved and paid vendor invoices are payables too: they join the vendor's own account.
    const { vendorId } = require('./vendors');
    const bills = all(`SELECT i.id, i.invoice_no, i.amount, i.currency, i.status, i.created_at, i.vendor_user_id, u.name FROM vendor_invoices i JOIN users u ON u.id = i.vendor_user_id WHERE i.status IN ('approved','paid')`)
      .map((x) => ({ ref: `${x.invoice_no}`, head: `${x.name} (${vendorId(x.vendor_user_id)})`, amount: x.amount, currency: x.currency, date: String(x.created_at).slice(0, 10), status: x.status }));
    return { sales, payments, tax: taxSetting(), bills, currency: 'PKR' };
  });
  // Move a sale to another supplier's account (e.g. a ticket bought from a consolidator). An empty name goes back to the booking's own supplier.
  r.put('/api/admin/accounts/supplier', (ctx) => {
    requirePerm(ctx, 'accounts');
    const ref = str(ctx.body.ref, 'Reference', { max: 40 });
    const name = str(ctx.body.supplier, 'Supplier', { required: false, max: 60 });
    if (!name) run('DELETE FROM sale_suppliers WHERE ref = ?', ref);
    else run('INSERT INTO sale_suppliers(ref, supplier) VALUES(?,?) ON CONFLICT(ref) DO UPDATE SET supplier = excluded.supplier', ref, name);
    return { ok: true };
  });
  r.put('/api/admin/accounts/tax', (ctx) => {
    requireStaff(ctx); requireAdmin(ctx);
    const rate = Number(ctx.body.rate), basis = ctx.body.basis;
    if (!(rate >= 0 && rate <= 25)) fail(400, 'Tax rate must be between 0 and 25%');
    if (!['margin', 'full'].includes(basis)) fail(400, 'Choose whether tax applies to the service charge or the full price');
    setSetting('salesTax', { rate, basis });
    return { tax: taxSetting() };
  });
  r.post('/api/admin/accounts/payments', (ctx) => {
    requirePerm(ctx, 'accounts');
    const kind = ctx.body.kind, amount = Number(ctx.body.amount), ref = str(ctx.body.ref, kind === 'supplier_head' ? 'Supplier' : 'Reference', { max: 60 });
    if (!['supplier', 'supplier_head', 'tax'].includes(kind)) fail(400, 'Payment type must be supplier, supplier_head or tax');
    if (!(amount > 0) || amount > 1e9) fail(400, 'Enter an amount above zero');
    if (kind === 'tax' && !/^\d{4}-\d{2}$/.test(ref)) fail(400, 'Tax payments are recorded by month (YYYY-MM)');
    const paidAt = /^\d{4}-\d{2}-\d{2}$/.test(ctx.body.paidAt || '') ? ctx.body.paidAt : new Date().toISOString().slice(0, 10);
    run('INSERT INTO account_payments(kind, ref, amount, note, paid_at, by_user) VALUES(?,?,?,?,?,?)', kind, ref, Math.round(amount * 100) / 100, str(ctx.body.note, 'Note', { required: false, max: 200 }) || null, paidAt, ctx.user.id);
    return { payments: all('SELECT id, kind, ref, amount, note, paid_at FROM account_payments ORDER BY id DESC') };
  });
  r.delete('/api/admin/accounts/payments/:id', (ctx) => {
    requirePerm(ctx, 'accounts');
    run('DELETE FROM account_payments WHERE id = ?', Number(ctx.params.id));
    return { payments: all('SELECT id, kind, ref, amount, note, paid_at FROM account_payments ORDER BY id DESC') };
  });

  // ---- Order alerts: work waiting for this person's departments (the portal polls this and rings for anything new) ----
  r.get('/api/admin/alerts', (ctx) => {
    requireStaff(ctx);
    const can = (area) => canUse(ctx.user, area);
    const items = [];
    const add = (area, kind, ref, label, link, at) => { if (can(area)) items.push({ key: `${kind}:${ref}`, area, ref, label, link, at: String(at || '') }); };
    for (const x of all(`SELECT ref, created_at FROM bookings WHERE status = 'paid' ORDER BY id DESC LIMIT 50`)) add('bookings', 'flight', x.ref, `Flight ${x.ref} is paid: issue the ticket`, `/admin/bookings/${x.ref}`, x.created_at);
    for (const x of all(`SELECT ref, status, created_at FROM hotel_bookings WHERE status IN ('quote_requested','paid') ORDER BY id DESC LIMIT 50`)) add('hotels', 'hotel', x.ref, x.status === 'paid' ? `Hotel ${x.ref} is paid: confirm it` : `Hotel request ${x.ref}: send the quotation`, `/admin/hotels/${x.ref}`, x.created_at);
    for (const x of all(`SELECT ref, created_at FROM package_bookings WHERE status = 'paid' ORDER BY id DESC LIMIT 50`)) add('tours', 'tour', x.ref, `Tour ${x.ref} is paid: book the services`, `/admin/packages/${x.ref}`, x.created_at);
    for (const x of all(`SELECT ref, created_at FROM insurance_policies WHERE status = 'paid' ORDER BY id DESC LIMIT 50`)) add('insurance', 'policy', x.ref, `Insurance ${x.ref} is paid: issue the policy`, `/admin/insurance/${x.ref}`, x.created_at);
    for (const x of all(`SELECT ref, created_at FROM payments WHERE status = 'review' ORDER BY id DESC LIMIT 50`)) add('payments', 'payment', x.ref, `Payment ${x.ref} needs checking`, '/admin/payments?status=review', x.created_at);
    for (const x of all(`SELECT * FROM visa_applications WHERE status = 'submitted' ORDER BY id DESC LIMIT 100`)) add(visaArea(x), 'visa', x.ref, `New visa file ${x.ref} is paid: start work`, `/admin/visa/${x.ref}`, x.created_at);
    for (const x of all(`SELECT i.id, i.invoice_no, i.created_at, u.name FROM vendor_invoices i JOIN users u ON u.id = i.vendor_user_id WHERE i.status = 'submitted' ORDER BY i.id DESC LIMIT 50`)) add('accounts', 'invoice', String(x.id), `Vendor invoice ${x.invoice_no} from ${x.name}: review`, '/admin/vendor-invoices?status=submitted', x.created_at);
    for (const x of all(`SELECT ref, created_at, category_title FROM partner_applications WHERE status = 'new' ORDER BY id DESC LIMIT 50`)) add('content', 'partner', x.ref, `New partner application ${x.ref} (${x.category_title}): review`, `/admin/partners/${x.ref}`, x.created_at);
    items.sort((a, b) => b.at.localeCompare(a.at));
    return { items };
  });

  // ---- Bookings ----
  r.get('/api/admin/bookings', (ctx) => {
    requirePerm(ctx, 'bookings');
    const status = ctx.query.get('status');
    const q = ctx.query.get('q');
    const rows = all(`SELECT b.* FROM bookings b JOIN users u ON u.id = b.user_id
      WHERE (? IS NULL OR b.status = ?) AND (? IS NULL OR b.ref LIKE ? OR b.pnr LIKE ? OR u.email LIKE ? OR u.name LIKE ?)
      ORDER BY b.id DESC LIMIT 300`, status || null, status || null, q || null, like(q), like(q), like(q), like(q));
    return { bookings: rows.map(adminBooking) };
  });

  const getBooking = (ref) => one('SELECT * FROM bookings WHERE ref = ?', ref) || fail(404, 'No booking was found with this reference.');

  r.get('/api/admin/bookings/:ref', (ctx) => {
    requirePerm(ctx, 'bookings');
    const b = getBooking(ctx.params.ref);
    const payments = all('SELECT * FROM payments WHERE item_type = ? AND item_id = ? ORDER BY id DESC', 'booking', b.id).map(paymentAdminView);
    return { booking: adminBooking(b), payments };
  });

  r.patch('/api/admin/bookings/:ref', (ctx) => {
    requirePerm(ctx, 'bookings');
    const b = getBooking(ctx.params.ref);
    const body = ctx.body;
    const status = body.status ?? b.status;
    if (!BOOKING_STATUSES.includes(status)) fail(400, 'Invalid status');
    let tickets = parse(b.ticket_numbers, []);
    if (Array.isArray(body.ticketNumbers)) tickets = body.ticketNumbers.map((t) => String(t).replace(/[^\dA-Za-z-]/g, '')).filter(Boolean);
    if (status === 'ticketed' && !tickets.length) fail(400, 'Add the ticket numbers before marking as ticketed');
    const notes = body.adminNotes !== undefined ? str(body.adminNotes, 'Notes', { required: false, max: 4000 }) : b.admin_notes;
    run(`UPDATE bookings SET status = ?, ticket_numbers = ?, admin_notes = ?, updated_at = datetime('now') WHERE id = ?`, status, json(tickets), notes, b.id);
    if (status !== b.status) {
      notify(one('SELECT * FROM users WHERE id = ?', b.user_id), 'Booking Status Update', `The status of booking ${b.ref} has been updated to: ${status.replace(/_/g, ' ')}.`);
      emit('booking.status_changed', { ref: b.ref, pnr: b.pnr, from: b.status, to: status, ticketNumbers: tickets });
    }
    return { booking: adminBooking(getBooking(b.ref)) };
  });

  r.post('/api/admin/bookings/:ref/ticket', async (ctx) => {
    requirePerm(ctx, 'bookings');
    const b = getBooking(ctx.params.ref);
    if (b.status !== 'paid') fail(400, 'Only paid bookings can be ticketed');
    if (!F.isEnabled(b.provider)) fail(400, `This booking came from ${b.provider}, which is switched off in Integrations. Switch it back on or ticket manually.`);
    const result = await F.getProvider().ticket({ booking: { ...b, provider_data: parse(b.provider_data, {}) }, passengers: parse(b.passengers, []) });
    run(`UPDATE bookings SET status = 'ticketed', ticket_numbers = ?, pnr = COALESCE(?, pnr), updated_at = datetime('now') WHERE id = ?`, json(result.ticketNumbers), result.pnr || null, b.id);
    notify(one('SELECT * FROM users WHERE id = ?', b.user_id), 'Electronic Ticket Issued', `Electronic tickets for booking ${b.ref} have been issued.`);
    emit('booking.ticketed', { ref: b.ref, pnr: b.pnr, ticketNumbers: result.ticketNumbers });
    return { booking: adminBooking(getBooking(b.ref)) };
  });

  r.post('/api/admin/bookings/:ref/cancel', async (ctx) => {
    requirePerm(ctx, 'bookings');
    const b = getBooking(ctx.params.ref);
    if (['cancelled'].includes(b.status)) fail(400, 'Already cancelled');
    if (ctx.body.inProvider !== false && F.isEnabled(b.provider)) {
      await F.getProvider().cancel({ booking: { ...b, provider_data: parse(b.provider_data, {}) } });
    }
    run(`UPDATE bookings SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`, b.id);
    notify(one('SELECT * FROM users WHERE id = ?', b.user_id), 'Booking Cancellation Notice', `Booking ${b.ref} has been cancelled.`);
    emit('booking.cancelled', { ref: b.ref, pnr: b.pnr });
    return { booking: adminBooking(getBooking(b.ref)) };
  });

  // ---- Visa applications ----
  // Visa files are split between the visit-visa and student-visa teams by the listing they were made from (student listings carry universities).
  const visaArea = (a) => { const p = one('SELECT universities FROM visa_products WHERE id = ?', a.product_id); return parse(p?.universities, []).length ? 'visa_student' : 'visa_visit'; };
  const visaGuard = (ctx, a) => { if (!canUse(ctx.user, visaArea(a))) fail(403, 'Your account does not have access to this visa file.'); };
  r.get('/api/admin/visa', (ctx) => {
    requireStaff(ctx);
    if (!canUse(ctx.user, 'visa_visit') && !canUse(ctx.user, 'visa_student')) fail(403, 'Your account does not have access to this area.');
    const status = ctx.query.get('status');
    const q = ctx.query.get('q');
    // The applicant's details are stored sealed, so the text search runs here after opening them, not in SQL.
    const rows = all(`SELECT a.*, u.email AS u_email FROM visa_applications a JOIN users u ON u.id = a.user_id
      WHERE (? IS NULL OR a.status = ?) ORDER BY a.id DESC LIMIT 3000`, status || null, status || null)
      .filter((a) => canUse(ctx.user, visaArea(a)))
      .filter((a) => !q || [a.ref, a.u_email, JSON.stringify(parse(a.applicant, {}))].some((x) => String(x || '').toLowerCase().includes(q.toLowerCase()))).slice(0, 300);
    return { applications: rows.map((a) => ({ ...appView(a), customer: one('SELECT id, name, email, phone FROM users WHERE id = ?', a.user_id) })) };
  });

  const getApp = (ref) => one('SELECT * FROM visa_applications WHERE ref = ?', ref) || fail(404, 'No application was found with this reference.');

  r.get('/api/admin/visa/:ref', (ctx) => {
    requireStaff(ctx);
    const a = getApp(ctx.params.ref);
    visaGuard(ctx, a);
    const v = appView(a, { withDetail: true });
    v.payments = all('SELECT * FROM payments WHERE item_type = ? AND item_id = ? ORDER BY id DESC', 'visa', a.id).map(paymentAdminView);
    v.customer = one('SELECT id, name, email, phone FROM users WHERE id = ?', a.user_id);
    return { application: v };
  });

  r.patch('/api/admin/visa/:ref', (ctx) => {
    requireStaff(ctx);
    const a = getApp(ctx.params.ref);
    const status = ctx.body.status;
    if (!VISA_STATUSES.includes(status)) fail(400, 'Invalid status');
    run(`UPDATE visa_applications SET status = ?, updated_at = datetime('now') WHERE id = ?`, status, a.id);
    const note = str(ctx.body.message, 'Message', { required: false, max: 2000 });
    const body = `Application status updated to: ${VISA_LABEL[status]}.${note ? ' ' + note : ''}`;
    run('INSERT INTO messages(item_type, item_id, author_id, author_role, body) VALUES(?,?,?,?,?)', 'visa', a.id, ctx.user.id, 'staff', body);
    notify(one('SELECT * FROM users WHERE id = ?', a.user_id), 'Visa Application Status Update', `${a.ref}: ${body}`);
    emit('visa.status_changed', { ref: a.ref, from: a.status, to: status, message: note });
    return { ok: true };
  });

  r.post('/api/admin/visa/:ref/messages', (ctx) => {
    requireStaff(ctx);
    const a = getApp(ctx.params.ref);
    visaGuard(ctx, a);
    const body = str(ctx.body.body, 'Message', { max: 2000 });
    run('INSERT INTO messages(item_type, item_id, author_id, author_role, body) VALUES(?,?,?,?,?)', 'visa', a.id, ctx.user.id, 'staff', body);
    notify(one('SELECT * FROM users WHERE id = ?', a.user_id), 'New Correspondence: Visa Application', body);
    return { ok: true };
  });

  // Staff can attach files for the customer, e.g. the issued e-visa — sent to them straight away
  // by email and WhatsApp, not just left to collect in My Bookings.
  r.post('/api/admin/visa/:ref/documents', (ctx) => {
    requireStaff(ctx);
    const a = getApp(ctx.params.ref);
    visaGuard(ctx, a);
    const f = saveUpload(ctx.body);
    const docType = str(ctx.body.docType || 'issued_visa', 'Document type', { max: 40 });
    const { lastInsertRowid } = run(`INSERT INTO visa_documents(application_id, doc_type, filename, stored_name, mime, size, uploaded_by) VALUES(?,?,?,?,?,?,'staff')`,
      a.id, docType, f.filename, f.stored, f.mime, f.size);
    N.notifyDocument(one('SELECT * FROM users WHERE id = ?', a.user_id), 'Your Visa Document Is Ready',
      `A document for your visa application ${a.ref} (${docType.replace(/_/g, ' ')}) is attached. Please keep it for your trip.`,
      require('../lib/doclinks').publicDocUrl('visa', lastInsertRowid));
    return { ok: true };
  });

  // ---- Payments ----
  r.get('/api/admin/payments', (ctx) => {
    requirePerm(ctx, 'payments');
    const status = ctx.query.get('status');
    return { payments: all('SELECT * FROM payments WHERE (? IS NULL OR status = ?) ORDER BY id DESC LIMIT 300', status || null, status || null).map(paymentAdminView) };
  });

  r.post('/api/admin/payments/:ref/approve', (ctx) => {
    requirePerm(ctx, 'payments');
    const p = one('SELECT * FROM payments WHERE ref = ?', ctx.params.ref) || fail(404, 'No payment was found with this reference.');
    if (!['review', 'pending'].includes(p.status)) fail(400, 'Payment is not awaiting review');
    return { payment: paymentAdminView(Pay.markPaid(p.ref)) };
  });

  r.post('/api/admin/payments/:ref/reject', (ctx) => {
    requirePerm(ctx, 'payments');
    const p = one('SELECT * FROM payments WHERE ref = ?', ctx.params.ref) || fail(404, 'No payment was found with this reference.');
    if (p.status === 'paid') fail(400, 'Paid payments must be refunded through the gateway');
    return { payment: paymentAdminView(Pay.markFailed(p.ref)) };
  });

  // Uploaded bank slip
  r.get('/api/admin/payments/:ref/slip', (ctx) => {
    requirePerm(ctx, 'payments');
    const p = one('SELECT * FROM payments WHERE ref = ?', ctx.params.ref) || fail(404, 'No payment was found with this reference.');
    const slip = parse(p.details, {}).slip;
    if (!slip) fail(404, 'No slip uploaded');
    require('../lib/files').sendUpload(ctx.res, { stored_name: slip.stored, filename: slip.filename, mime: slip.mime });
    return ctx.HANDLED;
  });

  // ---- Visa products (admin) ----
  function productInput(b) {
    const reqs = Array.isArray(b.requirements) ? b.requirements : [];
    return [
      str(b.country, 'Country', { max: 60 }),
      /^[A-Z]{2}$/.test(b.countryCode) ? b.countryCode : fail(400, 'Country code must be 2 letters, e.g. AE'),
      str(b.flag, 'Flag', { required: false, max: 8 }),
      str(b.visaType, 'Visa type', { max: 80 }),
      str(b.processingDays, 'Processing time', { required: false, max: 40 }),
      str(b.validity, 'Validity', { required: false, max: 40 }),
      str(b.stay, 'Stay', { required: false, max: 40 }),
      Number(b.fee) >= 0 ? Number(b.fee) : fail(400, 'Fee is invalid'),
      /^[A-Z]{3}$/.test(b.currency) ? b.currency : fail(400, 'Currency must be 3 letters'),
      json(reqs.map((x) => ({
        key: String(x.key || x.label).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40),
        label: String(x.label || '').trim().slice(0, 120),
        required: x.required !== false,
        details: (Array.isArray(x.details) ? x.details : []).map((d) => String(d).trim().slice(0, 400)).filter(Boolean).slice(0, 25),
      })).filter((x) => x.label).slice(0, 40)),
      json((Array.isArray(b.notes) ? b.notes : []).map((d) => String(d).trim().slice(0, 500)).filter(Boolean).slice(0, 20)),
      str(b.description, 'Description', { required: false, max: 2000 }),
      b.active === false ? 0 : 1,
      Number(b.sort) || 0,
    ];
  }
  r.get('/api/admin/visa-products', (ctx) => { requireStaff(ctx); requireAdmin(ctx); return { products: all('SELECT * FROM visa_products ORDER BY sort, country').map(productView) }; });
  r.post('/api/admin/visa-products', (ctx) => {
    requireAdmin(ctx);
    const { lastInsertRowid } = run(`INSERT INTO visa_products(country, country_code, flag, visa_type, processing_days, validity, stay, fee, currency, requirements, notes, description, active, sort)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, ...productInput(ctx.body));
    return { product: productView(one('SELECT * FROM visa_products WHERE id = ?', lastInsertRowid)) };
  });
  r.put('/api/admin/visa-products/:id', (ctx) => {
    requireAdmin(ctx);
    const id = Number(ctx.params.id);
    if (!one('SELECT id FROM visa_products WHERE id = ?', id)) fail(404, 'Not found');
    run(`UPDATE visa_products SET country=?, country_code=?, flag=?, visa_type=?, processing_days=?, validity=?, stay=?, fee=?, currency=?, requirements=?, notes=?, description=?, active=?, sort=? WHERE id = ?`, ...productInput(ctx.body), id);
    return { product: productView(one('SELECT * FROM visa_products WHERE id = ?', id)) };
  });
  r.delete('/api/admin/visa-products/:id', (ctx) => {
    requireAdmin(ctx);
    // Keep history intact: hide instead of deleting
    run('UPDATE visa_products SET active = 0 WHERE id = ?', Number(ctx.params.id));
    return { ok: true };
  });

  // ---- Settings & users ----
  r.get('/api/admin/settings', (ctx) => { requireStaff(ctx); requireAdmin(ctx); return { markup: getSetting('markup', { percent: 0, fixed: 0 }), hotelMarkup: getSetting('hotelMarkup', { percent: 0, fixed: 0 }) }; });
  r.put('/api/admin/settings', (ctx) => {
    requireAdmin(ctx);
    const read = (m = {}, label) => {
      const percent = Number(m.percent), fixed = Number(m.fixed);
      if (!(percent >= 0 && percent <= 50) || !(fixed >= 0)) fail(400, `${label} markup must be 0–50% and a non-negative fixed amount`);
      return { percent, fixed };
    };
    const markup = read(ctx.body.markup, 'Flight');
    setSetting('markup', markup);
    const hotelMarkup = ctx.body.hotelMarkup ? read(ctx.body.hotelMarkup, 'Hotel') : getSetting('hotelMarkup', { percent: 0, fixed: 0 });
    setSetting('hotelMarkup', hotelMarkup);
    return { markup, hotelMarkup };
  });

  r.get('/api/admin/users', (ctx) => {
    requireAdmin(ctx);
    const q = ctx.query.get('q');
    return { users: all(`SELECT * FROM users WHERE (? IS NULL OR email LIKE ? OR name LIKE ?) ORDER BY id DESC LIMIT 300`, q || null, like(q), like(q)).map(publicUser) };
  });
  r.patch('/api/admin/users/:id', (ctx) => {
    requireAdmin(ctx);
    const role = ctx.body.role;
    if (!['customer', 'staff', 'admin', 'vendor'].includes(role)) fail(400, 'Invalid role');
    if (Number(ctx.params.id) === ctx.user.id) fail(400, 'You cannot change your own role');
    run('UPDATE users SET role = ? WHERE id = ?', role, Number(ctx.params.id));
    return { ok: true };
  });
  r.put('/api/admin/users/:id/areas', (ctx) => {
    requireStaff(ctx); requireAdmin(ctx);
    const list = Array.isArray(ctx.body.areas) ? [...new Set(ctx.body.areas)] : fail(400, 'Choose the areas this person may use');
    if (list.some((a) => !AREAS.includes(a))) fail(400, 'Unknown area');
    const u = one('SELECT id, role FROM users WHERE id = ?', Number(ctx.params.id)) || fail(404, 'No such user');
    if (u.role !== 'staff') fail(400, 'Areas are set only for staff accounts');
    run('UPDATE users SET perms = ? WHERE id = ?', JSON.stringify(list), u.id);
    return { areas: list };
  });
  r.get('/api/admin/areas', (ctx) => { requireStaff(ctx); requireAdmin(ctx); return { areas: AREAS.map((id) => ({ id, label: AREA_LABELS[id] })) }; });
};

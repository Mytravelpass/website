'use strict';
// Vendor portal: suppliers sign in with their own vendor login, see only their own invoices, and upload scanned invoices.
// The accountants (staff with the Accounts area, and administrators) review them in Admin > Vendor invoices.
const { one, all, run } = require('../db');
const { fail } = require('../lib/http');
const { requireUser, requirePerm } = require('../lib/auth');
const { str } = require('../lib/util');
const { saveUpload, sendUpload } = require('../lib/files');

const STATUSES = ['submitted', 'approved', 'rejected', 'paid'];
const vendorId = (id) => `V-${String(id).padStart(4, '0')}`;
const requireVendor = (ctx) => { requireUser(ctx); if (ctx.user.role !== 'vendor') fail(403, 'This page is for vendor accounts.'); };
const view = (r, withVendor) => ({
  id: r.id, invoiceNo: r.invoice_no, amount: r.amount, currency: r.currency, note: r.note, status: r.status, reviewNote: r.review_note,
  filename: r.filename, createdAt: r.created_at, reviewedAt: r.reviewed_at,
  ...(withVendor ? { vendorId: vendorId(r.vendor_user_id), vendorName: r.vendor_name, vendorEmail: r.vendor_email } : {}),
});

module.exports = (r) => {
  r.get('/api/vendor/me', (ctx) => { requireVendor(ctx); return { vendorId: vendorId(ctx.user.id), name: ctx.user.name }; });
  r.get('/api/vendor/invoices', (ctx) => {
    requireVendor(ctx);
    return { vendorId: vendorId(ctx.user.id), invoices: all('SELECT * FROM vendor_invoices WHERE vendor_user_id = ? ORDER BY id DESC', ctx.user.id).map((x) => view(x)) };
  });
  r.post('/api/vendor/invoices', (ctx) => {
    requireVendor(ctx);
    const invoiceNo = str(ctx.body.invoiceNo, 'Invoice number', { max: 60 });
    const amount = Number(ctx.body.amount);
    if (!(amount > 0) || amount > 1e10) fail(400, 'Enter the invoice amount');
    const currency = ['PKR', 'USD', 'GBP', 'EUR', 'AED', 'SAR'].includes(ctx.body.currency) ? ctx.body.currency : 'PKR';
    const note = str(ctx.body.note, 'Note', { required: false, max: 300 });
    if (one('SELECT id FROM vendor_invoices WHERE vendor_user_id = ? AND invoice_no = ?', ctx.user.id, invoiceNo)) fail(409, 'You have already uploaded an invoice with this number.');
    const f = saveUpload(ctx.body.file || {});
    const { lastInsertRowid } = run('INSERT INTO vendor_invoices(vendor_user_id, invoice_no, amount, currency, note, filename, stored_name, mime, size) VALUES(?,?,?,?,?,?,?,?,?)',
      ctx.user.id, invoiceNo, Math.round(amount * 100) / 100, currency, note || null, f.filename, f.stored, f.mime, f.size);
    return { id: lastInsertRowid };
  });
  r.get('/api/vendor/invoices/:id/file', (ctx) => {
    requireVendor(ctx);
    const x = one('SELECT * FROM vendor_invoices WHERE id = ? AND vendor_user_id = ?', Number(ctx.params.id), ctx.user.id) || fail(404, 'Not found');
    sendUpload(ctx.res, x); return ctx.HANDLED;
  });

  // Accountants
  const rows = () => all(`SELECT i.*, u.name AS vendor_name, u.email AS vendor_email FROM vendor_invoices i JOIN users u ON u.id = i.vendor_user_id ORDER BY i.id DESC`);
  r.get('/api/admin/vendor-invoices', (ctx) => {
    requirePerm(ctx, 'accounts');
    const st = ctx.query.get('status');
    return { invoices: rows().filter((x) => !st || x.status === st).map((x) => view(x, true)) };
  });
  r.get('/api/admin/vendor-invoices/:id/file', (ctx) => {
    requirePerm(ctx, 'accounts');
    const x = one('SELECT * FROM vendor_invoices WHERE id = ?', Number(ctx.params.id)) || fail(404, 'Not found');
    sendUpload(ctx.res, x); return ctx.HANDLED;
  });
  r.post('/api/admin/vendor-invoices/:id/status', (ctx) => {
    requirePerm(ctx, 'accounts');
    const status = ctx.body.status;
    if (!STATUSES.includes(status) || status === 'submitted') fail(400, 'Choose approved, rejected or paid');
    const x = one('SELECT * FROM vendor_invoices WHERE id = ?', Number(ctx.params.id)) || fail(404, 'Not found');
    if (x.status === 'paid') fail(409, 'This invoice is already marked paid.');
    if (status === 'paid' && x.status !== 'approved') fail(409, 'Approve the invoice before marking it paid.');
    const reviewNote = str(ctx.body.reviewNote, 'Note', { required: false, max: 300 });
    if (status === 'rejected' && !reviewNote) fail(400, 'Tell the vendor why the invoice was rejected');
    run(`UPDATE vendor_invoices SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?`, status, reviewNote || null, ctx.user.id, x.id);
    if (status === 'paid') { // the payment goes into the vendor's account, so the balance owed to them comes down
      const v = one('SELECT name FROM users WHERE id = ?', x.vendor_user_id);
      if (x.currency === 'PKR') run(`INSERT INTO account_payments(kind, ref, amount, note, by_user) VALUES('supplier_head', ?, ?, ?, ?)`, `${v.name} (${vendorId(x.vendor_user_id)})`, x.amount, `Invoice ${x.invoice_no}`, ctx.user.id);
    }
    return { ok: true };
  });
};
module.exports.vendorId = vendorId;

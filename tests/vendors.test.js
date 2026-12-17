'use strict';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mtp-ven-'));
const db = require('../server/db');
const A = require('../server/lib/auth');
const routes = [];
const router = new Proxy({}, { get: (_, m) => (p, fn) => routes.push([m.toUpperCase(), p, fn]) });
require('../server/routes/vendors')(router);
const V = require('../server/routes/vendors');
const call = (m, p, ctx) => routes.find((r) => r[0] === m && r[1] === p)[2]({ body: {}, params: {}, query: new URLSearchParams(), ...ctx });
const PDF = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 invoice').toString('base64');
const mkUser = (email, role, perms) => db.run('INSERT INTO users(name,email,password_hash,role,perms) VALUES(?,?,?,?,?)', email, email, 'x', role, perms || null).lastInsertRowid;

test('Vendor IDs are fixed-width and one per account', () => {
  assert.strictEqual(V.vendorId(7), 'V-0007');
  assert.strictEqual(V.vendorId(1234), 'V-1234');
});

test('Only vendors can use the vendor portal; vendors cannot enter staff areas', () => {
  const vendor = { id: mkUser('v1@x', 'vendor'), role: 'vendor' };
  const customer = { id: mkUser('c1@x', 'customer'), role: 'customer' };
  assert.doesNotThrow(() => call('GET', '/api/vendor/invoices', { user: vendor }));
  assert.throws(() => call('GET', '/api/vendor/invoices', { user: customer }), /vendor accounts/);
  assert.throws(() => call('GET', '/api/vendor/invoices', { user: null }), /Authentication/);
  assert.throws(() => A.requireStaff({ user: vendor }), /authorised staff/);
  assert.ok(!A.canUse({ role: 'vendor', perms: '["accounts"]' }, 'accounts'));
  assert.throws(() => call('GET', '/api/admin/vendor-invoices', { user: vendor }), /authorised staff/);
});

test('A vendor uploads an invoice, sees only their own, and the accountant reviews it', () => {
  const v1 = { id: mkUser('v2@x', 'vendor'), role: 'vendor' };
  const v2 = { id: mkUser('v3@x', 'vendor'), role: 'vendor' };
  const acct = { id: mkUser('a1@x', 'staff', '["accounts","payments"]'), role: 'staff', perms: '["accounts","payments"]' };
  const visaOnly = { id: mkUser('a2@x', 'staff', '["visa_visit"]'), role: 'staff', perms: '["visa_visit"]' };
  const up = (user, no) => call('POST', '/api/vendor/invoices', { user, body: { invoiceNo: no, amount: '15000.50', currency: 'PKR', file: { filename: 'inv.pdf', mime: 'application/pdf', data: PDF } } });
  const { id } = up(v1, 'INV-1');
  assert.throws(() => up(v1, 'INV-1'), /already uploaded/, 'a vendor cannot upload the same number twice');
  up(v2, 'INV-1'); // another vendor may use the same number
  assert.strictEqual(call('GET', '/api/vendor/invoices', { user: v1 }).invoices.length, 1);
  assert.throws(() => call('POST', '/api/vendor/invoices', { user: v1, body: { invoiceNo: 'X', amount: '0', file: {} } }), /amount/);
  assert.throws(() => up(v1, ''), /./);
  // accountants see everything; other departments see nothing
  assert.strictEqual(call('GET', '/api/admin/vendor-invoices', { user: acct }).invoices.length, 2);
  assert.throws(() => call('GET', '/api/admin/vendor-invoices', { user: visaOnly }), /does not have access/);
  // review rules
  assert.throws(() => call('POST', '/api/admin/vendor-invoices/:id/status', { user: acct, params: { id }, body: { status: 'rejected' } }), /why/);
  assert.throws(() => call('POST', '/api/admin/vendor-invoices/:id/status', { user: acct, params: { id }, body: { status: 'paid' } }), /Approve the invoice/);
  call('POST', '/api/admin/vendor-invoices/:id/status', { user: acct, params: { id }, body: { status: 'approved' } });
  call('POST', '/api/admin/vendor-invoices/:id/status', { user: acct, params: { id }, body: { status: 'paid' } });
  assert.strictEqual(db.one("SELECT amount FROM account_payments WHERE kind = 'supplier_head' AND note = 'Invoice INV-1'").amount, 15000.5, 'paying an invoice records the payment');
  assert.throws(() => call('POST', '/api/admin/vendor-invoices/:id/status', { user: acct, params: { id }, body: { status: 'approved' } }), /already marked paid/);
  assert.strictEqual(call('GET', '/api/vendor/invoices', { user: v1 }).invoices[0].status, 'paid');
  // a vendor cannot open another vendor's file
  assert.throws(() => call('GET', '/api/vendor/invoices/:id/file', { user: v2, params: { id } }), /Not found/);
  const stored = db.one('SELECT stored_name FROM vendor_invoices WHERE id = ?', id).stored_name;
  assert.ok(!fs.readFileSync(path.join(process.env.DATA_DIR, 'uploads', stored)).includes('%PDF'), 'stored scan is encrypted');
});

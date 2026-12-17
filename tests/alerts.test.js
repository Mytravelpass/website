'use strict';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mtp-alert-'));
const db = require('../server/db');
const routes = [];
const router = new Proxy({}, { get: (_, m) => (p, fn) => routes.push([m.toUpperCase(), p, fn]) });
require('../server/routes/admin')(router);
const alerts = (user) => routes.find((r) => r[0] === 'GET' && r[1] === '/api/admin/alerts')[2]({ user, body: {}, params: {}, query: new URLSearchParams() }).items;
const mk = (email, role, perms) => { const id = db.run('INSERT INTO users(name,email,password_hash,role,perms) VALUES(?,?,?,?,?)', email, email, 'x', role, perms || null).lastInsertRowid; return { id, role, perms: perms || null }; };

test('Work that needs a person rings only for the departments that handle it', () => {
  const cust = mk('c@x', 'customer');
  const visit = db.run(`INSERT INTO visa_products(country, country_code, visa_type, fee, currency, requirements) VALUES('Turkey','TR','Tourist',1,'PKR','[]')`).lastInsertRowid;
  const student = db.run(`INSERT INTO visa_products(country, country_code, visa_type, fee, currency, requirements, universities) VALUES('UK','GB','Student',1,'PKR','[]','[{"name":"Uni"}]')`).lastInsertRowid;
  const app = (ref, pid, status) => db.run(`INSERT INTO visa_applications(ref, user_id, product_id, status, applicant, travel, amount, currency) VALUES(?,?,?,?,'{}','{}',1,'PKR')`, ref, cust.id, pid, status);
  app('V-PAID-VISIT', visit, 'submitted'); app('V-PAID-STUDENT', student, 'submitted'); app('V-UNPAID', visit, 'awaiting_payment');
  db.run(`INSERT INTO payments(ref, user_id, item_type, item_id, method, amount, currency, status) VALUES('P-SLIP', ?, 'visa', 1, 'bank_transfer', 100, 'PKR', 'review')`, cust.id);
  db.run(`INSERT INTO vendor_invoices(vendor_user_id, invoice_no, amount, filename, stored_name, mime, size) VALUES(?, 'INV-9', 5, 'a.pdf', 'x', 'application/pdf', 1)`, cust.id);

  const visitAgent = mk('a@x', 'staff', '["visa_visit"]'), studentAgent = mk('b@x', 'staff', '["visa_student"]'), accountant = mk('d@x', 'staff', '["accounts","payments"]');
  const refs = (u) => alerts(u).map((i) => i.ref).sort();
  assert.deepStrictEqual(refs(visitAgent), ['V-PAID-VISIT'], 'the visit-visa team hears only paid visit visas');
  assert.deepStrictEqual(refs(studentAgent), ['V-PAID-STUDENT']);
  assert.deepStrictEqual(refs(accountant), [String(db.one('SELECT id FROM vendor_invoices').id), 'P-SLIP'].sort(), 'the accountant hears the bank slip and the vendor invoice');
  assert.strictEqual(refs(mk('e@x', 'staff', null)).length, 0, 'a staff account with no areas hears nothing');
  assert.strictEqual(alerts(mk('f@x', 'admin')).length, 4, 'an administrator hears everything');
  assert.ok(!refs(accountant).includes('V-UNPAID'), 'an unpaid visa never rings');
  // once someone starts work the item leaves the list, so it stops ringing for everyone else
  db.run(`UPDATE visa_applications SET status = 'in_review' WHERE ref = 'V-PAID-VISIT'`);
  assert.deepStrictEqual(refs(visitAgent), []);
  assert.throws(() => routes.find((r) => r[1] === '/api/admin/alerts')[2]({ user: cust, body: {}, params: {}, query: new URLSearchParams() }), /authorised staff/);
});

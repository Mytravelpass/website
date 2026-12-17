'use strict';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mtp-sec-'));
const vault = require('../server/lib/vault');
const totp = require('../server/lib/totp');
const db = require('../server/db');
const M = require('../server/lib/maintenance');
const { sealExisting } = require('../server/lib/seal-migrate');
const A = require('../server/lib/auth');

test('Sealed data is unreadable without the key and round-trips with it', () => {
  const s = db.sjson({ passport: 'AB1234567', cnic: '42101-1234567-1' });
  assert.ok(vault.isSealed(s)); assert.ok(!s.includes('AB1234567')); assert.ok(!s.includes('42101'));
  assert.deepStrictEqual(db.parse(s), { passport: 'AB1234567', cnic: '42101-1234567-1' });
  assert.deepStrictEqual(db.parse('{"a":1}'), { a: 1 }, 'older plain values still read');
  const tampered = s.slice(0, -4) + 'AAAA';
  assert.strictEqual(db.parse(tampered, 'bad'), 'bad', 'a changed value is refused');
});

test('Files are sealed and opened', () => {
  const b = Buffer.from('%PDF-1.4 passport scan');
  const f = vault.sealBuffer(b);
  assert.ok(!f.includes(b)); assert.ok(vault.isSealedBuffer(f));
  assert.deepStrictEqual(vault.openBuffer(f), b);
  assert.deepStrictEqual(vault.openBuffer(b), b, 'older plain files still open');
});

test('Key rotation: data sealed with the old key opens with it as the previous key and is re-sealed', () => {
  const oldKey = process.env.ENCRYPTION_KEY;
  process.env.ENCRYPTION_KEY = 'old-key-for-test'; vault.reload();
  const s = vault.seal('secret');
  process.env.ENCRYPTION_KEY = 'new-key-for-test'; process.env.ENCRYPTION_KEY_PREVIOUS = 'old-key-for-test'; vault.reload();
  assert.strictEqual(vault.open(s), 'secret'); assert.ok(vault.needsReseal(s));
  const again = vault.seal(vault.open(s)); assert.ok(!vault.needsReseal(again));
  delete process.env.ENCRYPTION_KEY_PREVIOUS; vault.reload();
  assert.throws(() => vault.open(s));
  if (oldKey === undefined) delete process.env.ENCRYPTION_KEY; else process.env.ENCRYPTION_KEY = oldKey; vault.reload();
});

test('Existing plain records are sealed by the migration', () => {
  db.run("INSERT INTO users(name, email, password_hash, role) VALUES('T','t@example.test','x','customer')");
  const uid = db.one("SELECT id FROM users WHERE email='t@example.test'").id;
  db.db.exec('PRAGMA foreign_keys = OFF');
  db.run("INSERT INTO insurance_policies(ref, user_id, plan_id, plan, status, trip, travellers, contact, amount, currency) VALUES('R1',?,1,'{}','pending_payment','{}',?,?,1,'PKR')", uid, '[{"passport":"ZZ999"}]', '{"phone":"0300"}');
  const r = sealExisting();
  assert.ok(r.rows >= 2);
  const raw = db.one("SELECT travellers, contact FROM insurance_policies WHERE ref='R1'");
  assert.ok(vault.isSealed(raw.travellers) && !raw.travellers.includes('ZZ999'));
  assert.deepStrictEqual(db.parse(raw.travellers), [{ passport: 'ZZ999' }]);
  assert.strictEqual(sealExisting().rows, 0, 'running again changes nothing');
});

test('Two-step codes follow RFC 6238 and cannot be replayed', () => {
  assert.strictEqual(totp.codeAt('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082');
  const secret = totp.newSecret(), now = Date.now();
  const code = totp.codeAt(secret, totp.stepNow(now));
  const step = totp.verify(secret, code, now);
  assert.ok(step);
  assert.strictEqual(totp.verify(secret, code, now, step), null, 'the same code is refused twice');
});

test('Staff may use only the areas an administrator gave them; administrators keep everything', () => {
  assert.ok(A.canUse({ role: 'admin' }, 'accounts'));
  assert.ok(!A.canUse({ role: 'staff', perms: null }, 'payments'), 'staff with no areas see nothing');
  assert.ok(!A.canUse({ role: 'staff', perms: '[]' }, 'payments'));
  assert.ok(!A.canUse({ role: 'staff', perms: 'not json' }, 'payments'));
  assert.ok(A.canUse({ role: 'staff', perms: '["visa_visit"]' }, 'visa_visit'));
  assert.ok(!A.canUse({ role: 'staff', perms: '["visa_visit"]' }, 'visa_student'));
  assert.ok(!A.canUse({ role: 'staff', perms: '["visa_visit"]' }, 'payments'));
  // an accountant: accounts and payments only
  const acc = { role: 'staff', perms: '["accounts","payments"]' };
  assert.ok(A.canUse(acc, 'accounts') && A.canUse(acc, 'payments'));
  assert.ok(!A.canUse(acc, 'bookings') && !A.canUse(acc, 'visa_visit') && !A.canUse(acc, 'tours'));
  assert.ok(!A.canUse({ role: 'customer', perms: '["accounts"]' }, 'accounts'), 'customers never');
  assert.ok(!A.canUse({ role: 'staff', perms: '["made_up"]' }, 'made_up'), 'unknown areas are ignored');
});

test('Backups are encrypted, restore-tested, and old visa documents are deleted on schedule', () => {
  const f = M.backupNow();
  assert.ok(vault.isSealedBuffer(fs.readFileSync(f)), 'backup file is encrypted');
  const t = M.verifyLatestBackup();
  assert.ok(t.ok, JSON.stringify(t));
  const uid = db.one("SELECT id FROM users WHERE email='t@example.test'").id;
  const pid = { id: 1 };
  {
    const cfg = require('../server/config');
    fs.mkdirSync(cfg.uploadDir, { recursive: true });
    fs.writeFileSync(path.join(cfg.uploadDir, 'old.bin'), 'x');
    db.run("INSERT INTO visa_applications(ref,user_id,product_id,status,applicant,travel,amount,currency,created_at,updated_at) VALUES('V1',?,?,'approved','{}','{}',1,'PKR','2020-01-01','2020-01-01')", uid, pid.id);
    const aid = db.one("SELECT id FROM visa_applications WHERE ref='V1'").id;
    db.run("INSERT INTO visa_documents(application_id,doc_type,filename,stored_name,mime,size) VALUES(?,?,?,?,?,?)", aid, 'passport', 'p.pdf', 'old.bin', 'application/pdf', 1);
    const r = M.applyRetention();
    assert.strictEqual(r.visaDocuments, 1);
    assert.ok(!fs.existsSync(path.join(cfg.uploadDir, 'old.bin')));
  }
});

test('A passport photo scanned for auto-fill is swept up if the application form is never finished', () => {
  const uid = db.one("SELECT id FROM users WHERE email='t@example.test'").id;
  const cfg = require('../server/config');
  fs.mkdirSync(cfg.uploadDir, { recursive: true });
  fs.writeFileSync(path.join(cfg.uploadDir, 'orphan-scan.bin'), 'x');
  db.run("INSERT INTO visa_passport_scans(user_id,filename,stored_name,mime,size,created_at) VALUES(?,?,?,?,?,?)",
    uid, 'passport.jpg', 'orphan-scan.bin', 'image/jpeg', 1, '2020-01-01');
  const r = M.applyRetention();
  assert.strictEqual(r.passportScans, 1);
  assert.ok(!fs.existsSync(path.join(cfg.uploadDir, 'orphan-scan.bin')));
  assert.strictEqual(db.all('SELECT * FROM visa_passport_scans').length, 0);
});

test('Every sensitive write uses the sealed helper', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'server/routes', f), 'utf8');
  for (const [f, re] of [['flights.js', /\bjson\((passengers|contact)\)/], ['visa.js', /\bjson\((applicant|travel)\)/], ['hotels.js', /\bjson\((guests|contact)\)/],
    ['insurance.js', /\bjson\((travellers|contact)\)/], ['packages.js', /\bjson\((travellers|contact|applicant|travel)\)/], ['transport.js', /\bjson\((travellers|contact)\)/]]) {
    assert.ok(!re.test(read(f)), `${f} stores personal data without sealing it`);
  }
});

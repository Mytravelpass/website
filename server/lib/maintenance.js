'use strict';
// Scheduled housekeeping: encrypted backups, retention deletion, audit-log trimming. Started once from server/index.js.
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { db, one, all, run, parse } = require('../db');
const vault = require('./vault');
const { audit } = require('./audit');

const DAY = 86400000;
const backupDir = () => path.join(config.dataDir, 'backups');
const KEEP_DAILY = 14, KEEP_WEEKLY = 8;

// Retention periods promised in the privacy policy.
const RETENTION = {
  visaDocumentsMonths: 12,    // visa documents deleted 12 months after the application closes
  bookingRecordsYears: 6,     // booking and payment records kept 6 years, then personal details are erased
  auditDays: 730,             // security log kept 2 years
};

function backupNow() {
  fs.mkdirSync(backupDir(), { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const tmp = path.join(backupDir(), `.tmp-${stamp}.db`);
  if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`);
  const out = path.join(backupDir(), `backup-${stamp}.db.vault`);
  fs.writeFileSync(out, vault.sealBuffer(fs.readFileSync(tmp)), { mode: 0o600 }); // the backup file is encrypted too
  fs.unlinkSync(tmp);
  prune();
  return out;
}

function prune() {
  const files = fs.readdirSync(backupDir()).filter((f) => f.endsWith('.vault')).sort().reverse();
  const keep = new Set(files.slice(0, KEEP_DAILY));
  const weeks = new Set();
  for (const f of files) { const d = f.slice(7, 17); const wk = Math.floor(new Date(d).getTime() / (7 * DAY)); if (!weeks.has(wk) && weeks.size < KEEP_WEEKLY) { weeks.add(wk); keep.add(f); } }
  for (const f of files) if (!keep.has(f)) fs.unlinkSync(path.join(backupDir(), f));
}

// Restore test: opens the newest backup into a scratch database and checks it reads and that its tables match.
function verifyLatestBackup() {
  if (!fs.existsSync(backupDir())) return { ok: false, reason: 'No backups yet.' };
  const files = fs.readdirSync(backupDir()).filter((f) => f.endsWith('.vault')).sort();
  if (!files.length) return { ok: false, reason: 'No backups yet.' };
  const latest = files[files.length - 1];
  const scratch = path.join(backupDir(), '.restore-test.db');
  try {
    fs.writeFileSync(scratch, vault.openBuffer(fs.readFileSync(path.join(backupDir(), latest))), { mode: 0o600 });
    const { DatabaseSync } = require('node:sqlite');
    const t = new DatabaseSync(scratch, { readOnly: true });
    const integrity = t.prepare('PRAGMA integrity_check').get();
    const counts = {};
    for (const tbl of ['users', 'bookings', 'visa_applications', 'hotel_bookings', 'package_bookings']) counts[tbl] = t.prepare(`SELECT COUNT(*) n FROM ${tbl}`).get().n;
    t.close();
    const ok = Object.values(integrity)[0] === 'ok';
    setSetting('backup.lastRestoreTest', JSON.stringify({ at: new Date().toISOString(), file: latest, ok, counts }));
    return { ok, file: latest, counts };
  } catch (e) {
    setSetting('backup.lastRestoreTest', JSON.stringify({ at: new Date().toISOString(), file: latest, ok: false, error: e.message }));
    return { ok: false, file: latest, reason: e.message };
  } finally { try { fs.unlinkSync(scratch); } catch {} }
}
const { setSetting } = require('../db');

// Retention: erase what the privacy policy says we no longer keep.
function applyRetention(now = new Date()) {
  const out = { visaDocuments: 0, bookings: 0, audit: 0, passportScans: 0 };
  const cut = (ms) => new Date(now.getTime() - ms).toISOString();
  const visaCut = cut(RETENTION.visaDocumentsMonths * 30.44 * DAY);
  const docs = all(`SELECT d.id, d.stored_name FROM visa_documents d JOIN visa_applications a ON a.id = d.application_id
                    WHERE a.status IN ('approved','rejected','cancelled','completed','refused','closed') AND COALESCE(a.updated_at, a.created_at) < ?`, visaCut);
  for (const d of docs) {
    try { fs.unlinkSync(path.join(config.uploadDir, path.basename(d.stored_name))); } catch {}
    run('DELETE FROM visa_documents WHERE id = ?', d.id);
    out.visaDocuments += 1;
  }
  // A passport photo scanned to auto-fill the apply form is handed over into visa_documents as soon as
  // the application is created (server/routes/visa.js). One left here means the customer scanned a
  // passport and never finished the form - there is no application for it to belong to, so it is not
  // covered by the visaDocuments retention above and is swept up on its own after a couple of days.
  const scanCut = cut(2 * DAY);
  const scans = all('SELECT id, stored_name FROM visa_passport_scans WHERE created_at < ?', scanCut);
  for (const s of scans) {
    try { fs.unlinkSync(path.join(config.uploadDir, path.basename(s.stored_name))); } catch {}
    run('DELETE FROM visa_passport_scans WHERE id = ?', s.id);
    out.passportScans += 1;
  }
  // Booking records past six years: keep the reference and amounts for accounts, erase the people.
  const bookCut = cut(RETENTION.bookingRecordsYears * 365.25 * DAY);
  const erase = vault.seal(JSON.stringify({ erased: true }));
  for (const [table, cols] of [['bookings', ['passengers', 'contact']], ['hotel_bookings', ['guests', 'contact']], ['insurance_policies', ['travellers', 'contact']],
    ['package_bookings', ['travellers', 'contact']], ['transport_bookings', ['travellers', 'contact']], ['visa_applications', ['applicant', 'travel']]]) {
    const rows = all(`SELECT id FROM ${table} WHERE created_at < ? AND ${cols[0]} NOT LIKE '%erased%'`, bookCut).length;
    if (rows) { run(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE created_at < ?`, ...cols.map(() => erase), bookCut); out.bookings += rows; }
  }
  run('DELETE FROM audit_log WHERE at < ?', cut(RETENTION.auditDays * DAY));
  if (out.visaDocuments || out.bookings || out.passportScans) audit(null, 'system.retention', null, out, { actor: 'system', role: 'system' });
  return out;
}

function start() {
  if (process.env.NODE_ENV === 'test' || process.env.MAINTENANCE === '0') return;
  const daily = () => {
    try {
      const file = backupNow();
      require('./offsite').upload(file).catch((e) => { console.error('[offsite backup]', e.message); require('./monitor').capture(e, 'offsite backup'); });
    } catch (e) { console.error('[backup]', e.message); require('./monitor').capture(e, 'backup'); }
    try { applyRetention(); } catch (e) { console.error('[retention]', e.message); }
    if (new Date().getUTCDay() === 0) try { verifyLatestBackup(); } catch (e) { console.error('[restore-test]', e.message); } // weekly restore test
  };
  setTimeout(daily, 60 * 1000).unref();
  setInterval(daily, DAY).unref();
}

module.exports = { start, backupNow, verifyLatestBackup, applyRetention, prune, RETENTION, backupDir };

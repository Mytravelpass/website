'use strict';
// Seals personal data that was saved before encryption at rest existed, and re-seals everything with the
// current key after a key rotation. Safe to run again and again: values already sealed with the current key are skipped.
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { all, run, transaction } = require('../db');
const vault = require('./vault');

const COLUMNS = {
  bookings: ['passengers', 'contact'],
  visa_applications: ['applicant', 'travel'],
  hotel_bookings: ['guests', 'contact'],
  insurance_policies: ['travellers', 'contact'],
  package_bookings: ['travellers', 'contact'],
  transport_bookings: ['travellers', 'contact'],
};

function sealExisting() {
  const out = { rows: 0, files: 0 };
  transaction(() => {
    for (const [table, cols] of Object.entries(COLUMNS)) {
      for (const col of cols) {
        for (const r of all(`SELECT id, ${col} AS v FROM ${table} WHERE ${col} IS NOT NULL`)) {
          if (vault.isSealed(r.v) && !vault.needsReseal(r.v)) continue;
          run(`UPDATE ${table} SET ${col} = ? WHERE id = ?`, vault.seal(vault.open(r.v)), r.id);
          out.rows += 1;
        }
      }
    }
  });
  if (fs.existsSync(config.uploadDir)) {
    for (const name of fs.readdirSync(config.uploadDir)) {
      const f = path.join(config.uploadDir, name);
      if (!fs.statSync(f).isFile()) continue;
      const buf = fs.readFileSync(f);
      if (vault.isSealedBuffer(buf)) {
        const id = buf.subarray(9, 17).toString();
        if (id === vault.currentKeyId()) continue;
      }
      fs.writeFileSync(f + '.tmp', vault.sealBuffer(vault.openBuffer(buf)), { mode: 0o600 });
      fs.renameSync(f + '.tmp', f);
      out.files += 1;
    }
  }
  return out;
}

module.exports = { sealExisting, COLUMNS };

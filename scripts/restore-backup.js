'use strict';
// Restore: node scripts/restore-backup.js <backup-file.db.vault>   (stop the server first; needs the same ENCRYPTION_KEY)
const fs = require('fs');
const config = require('../server/config');
const vault = require('../server/lib/vault');
const f = process.argv[2];
if (!f || !fs.existsSync(f)) { console.error('Give the path of a backup file (…/data/backups/backup-….db.vault).'); process.exit(1); }
const plain = vault.openBuffer(fs.readFileSync(f));
if (fs.existsSync(config.dbFile)) fs.copyFileSync(config.dbFile, config.dbFile + '.before-restore');
for (const x of ['-wal', '-shm']) try { fs.unlinkSync(config.dbFile + x); } catch {}
fs.writeFileSync(config.dbFile, plain, { mode: 0o600 });
console.log('Restored. The previous database was kept as', config.dbFile + '.before-restore');

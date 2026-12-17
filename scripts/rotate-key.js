'use strict';
// Key rotation. 1) Set ENCRYPTION_KEY_PREVIOUS to the old key and ENCRYPTION_KEY to the new one. 2) Run: node scripts/rotate-key.js
// Every record, uploaded file and integration secret is re-sealed with the new key. 3) Remove ENCRYPTION_KEY_PREVIOUS.
const { sealExisting } = require('../server/lib/seal-migrate');
console.log('Re-sealing with the current key…');
console.log(sealExisting());

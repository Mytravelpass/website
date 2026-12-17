'use strict';
// Encryption at rest for personal data (passports, CNICs, traveller and contact details, uploaded documents).
// AES-256-GCM. The key comes from ENCRYPTION_KEY (required in production); ENCRYPTION_KEY_PREVIOUS lets you
// rotate: new data is written with the current key, old data is still read with the previous one until
// `node scripts/rotate-key.js` has re-sealed everything.
const crypto = require('crypto');
const config = require('../config');

const deriveKey = (secret) => crypto.scryptSync(String(secret), 'mtp-data-vault', 32);
const keyId = (key) => crypto.createHash('sha256').update(key).digest('hex').slice(0, 8);

function ring() {
  const current = deriveKey(process.env.ENCRYPTION_KEY || config.sessionSecret);
  const keys = [current];
  if (process.env.ENCRYPTION_KEY_PREVIOUS) keys.push(deriveKey(process.env.ENCRYPTION_KEY_PREVIOUS));
  return keys;
}
let KEYS = ring();
const reload = () => { KEYS = ring(); }; // for tests and key rotation

const PREFIX = 'vault1:';
const FILE_MAGIC = Buffer.from('MTPVAULT1');

const isSealed = (v) => typeof v === 'string' && v.startsWith(PREFIX);

function seal(text) {
  const key = KEYS[0];
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return `${PREFIX}${keyId(key)}:${iv.toString('base64')}:${c.getAuthTag().toString('base64')}:${enc.toString('base64')}`;
}

function openWith(key, iv, tag, data) {
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]);
}

function open(v) {
  if (!isSealed(v)) return v; // plain legacy value
  const [, id, iv, tag, data] = v.split(':');
  for (const key of KEYS) {
    if (keyId(key) !== id) continue;
    return openWith(key, Buffer.from(iv, 'base64'), Buffer.from(tag, 'base64'), Buffer.from(data, 'base64')).toString('utf8');
  }
  throw new Error('This data was sealed with a key that is not configured (ENCRYPTION_KEY / ENCRYPTION_KEY_PREVIOUS).');
}
const sealJson = (v) => (v == null ? null : seal(JSON.stringify(v)));
const needsReseal = (v) => isSealed(v) && v.split(':')[1] !== keyId(KEYS[0]);

// Files: MAGIC | key id (8) | iv (12) | tag (16) | ciphertext
function sealBuffer(buf) {
  const key = KEYS[0];
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([FILE_MAGIC, Buffer.from(keyId(key)), iv, c.getAuthTag(), enc]);
}
const isSealedBuffer = (b) => b.length > FILE_MAGIC.length + 36 && b.subarray(0, FILE_MAGIC.length).equals(FILE_MAGIC);
function openBuffer(b) {
  if (!isSealedBuffer(b)) return b; // plain legacy file
  let o = FILE_MAGIC.length;
  const id = b.subarray(o, o + 8).toString(); o += 8;
  const iv = b.subarray(o, o + 12); o += 12;
  const tag = b.subarray(o, o + 16); o += 16;
  for (const key of KEYS) if (keyId(key) === id) return openWith(key, iv, tag, b.subarray(o));
  throw new Error('This file was sealed with a key that is not configured.');
}

const currentKeyId = () => keyId(KEYS[0]);

module.exports = { currentKeyId, seal, open, sealJson, isSealed, needsReseal, sealBuffer, openBuffer, isSealedBuffer, reload };

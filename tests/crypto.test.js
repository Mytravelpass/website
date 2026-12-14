'use strict';
// Crypto payment addresses: a single wrong character sends a customer's money somewhere else, so every address is checked.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const C = require('../server/providers/payments/crypto');

const BTC_ALPH = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const XRP_ALPH = 'rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz';
function b58(s, alph) {
  let n = 0n;
  for (const ch of s) { const i = alph.indexOf(ch); assert.ok(i >= 0, `invalid character ${ch} in ${s}`); n = n * 58n + BigInt(i); }
  let hex = n.toString(16); if (hex.length % 2) hex = '0' + hex;
  const lead = s.length - s.replace(new RegExp(`^${alph[0]}+`), '').length;
  return Buffer.concat([Buffer.alloc(lead), n ? Buffer.from(hex, 'hex') : Buffer.alloc(0)]);
}
const sha = (b) => crypto.createHash('sha256').update(b).digest();
function checksumOk(s, alph) { const d = b58(s, alph); const body = d.subarray(0, -4); return sha(sha(body)).subarray(0, 4).equals(d.subarray(-4)); }
const coin = (id) => C.COINS.find((c) => c.id === id);

test('crypto: exact addresses, networks and XRP memo', () => {
  assert.deepStrictEqual(C.COINS.map((c) => [c.id, c.network, c.address, c.memo || '']), [
    ['btc', 'Bitcoin', '14FxGNoooJrCKXKV5dyJwMh9RDkjkh3PKb', ''],
    ['eth', 'Ethereum (ERC20)', '0x3e783d71afb9552497b095cb8b18e9626e338306', ''],
    ['sol', 'Solana', '5ALFRSiUoK9zy4Vs2zUK5NSpEsdFq77LenHa2BsHmXAM', ''],
    ['xrp', 'XRP Ledger', 'rNxp4h8apvRis6mJf9Sh8C6iRxfrDWN7AV', '504834965'],
  ]);
});

test('crypto: addresses are valid for their networks', () => {
  assert.ok(checksumOk(coin('btc').address, BTC_ALPH), 'BTC checksum');
  assert.ok(checksumOk(coin('xrp').address, XRP_ALPH), 'XRP checksum');
  assert.match(coin('eth').address, /^0x[0-9a-f]{40}$/);
  assert.strictEqual(b58(coin('sol').address, BTC_ALPH).length, 32, 'SOL is a 32-byte key');
  assert.match(coin('xrp').memo, /^\d{1,10}$/);
});

test('crypto: demo server copy matches the server exactly', () => {
  const src = fs.readFileSync(path.join(__dirname, '../demo/demo-server.js'), 'utf8');
  const start = src.indexOf('const CRYPTO_COINS = [');
  assert.ok(start >= 0, 'CRYPTO_COINS missing from demo-server.js');
  const demo = new Function(`${src.slice(start, src.indexOf('];', start) + 2)}; return CRYPTO_COINS;`)();
  assert.deepStrictEqual(demo, C.COINS);
});

test('crypto: a QR code for every address and the XRP memo', () => {
  for (const c of C.COINS) {
    for (const f of [c.id, ...(c.memo ? [`${c.id}-memo`] : [])]) assert.ok(fs.existsSync(path.join(__dirname, `../app/img/pay/${f}.svg`)), `app/img/pay/${f}.svg`);
  }
});

test('crypto: 2% fee', () => {
  assert.strictEqual(C.feeOf(100000), 2000);
  assert.strictEqual(C.feeOf(12345), 246.9);
  assert.strictEqual(C.info().surcharge, 0.02);
});

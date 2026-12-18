'use strict';
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mtp-protect-'));
const db = require('../server/db');
const I = require('../server/lib/integrations');
const botcheck = require('../server/lib/botcheck');
const offsite = require('../server/lib/offsite');
const monitor = require('../server/lib/monitor');

const reply = (data, ok = true, status = 200) => async () => ({ ok, status, json: async () => data });

test('Bot protection is off until its keys are saved, then a missing or rejected check stops the request', async () => {
  assert.strictEqual(botcheck.enabled(), false);
  assert.strictEqual(botcheck.publicInfo(), null);
  await botcheck.check({ body: {}, ip: '1.1.1.1' }); // off: passes without a token

  I.save('botcheck', { provider: 'turnstile', siteKey: 'site-key-1', secretKey: 'secret-key-1' });
  assert.deepStrictEqual(botcheck.publicInfo(), { provider: 'turnstile', siteKey: 'site-key-1' }, 'only the public site key reaches the browser');
  await assert.rejects(botcheck.check({ body: {}, ip: '1.1.1.1' }), /complete the security check/);
  await assert.rejects(botcheck.check({ body: { botToken: 'bad' }, ip: '1.1.1.1' }, reply({ success: false })), /did not pass/);
  await assert.rejects(botcheck.check({ body: { botToken: 't' }, ip: '1.1.1.1' }, async () => { throw new Error('network'); }), /could not be completed/);

  let sent;
  await botcheck.check({ body: { botToken: 'good' }, ip: '9.9.9.9' }, async (url, opts) => { sent = { url, body: String(opts.body) }; return { ok: true, json: async () => ({ success: true }) }; });
  assert.strictEqual(sent.url, botcheck.VERIFY_URL);
  assert.match(sent.body, /secret=secret-key-1/); assert.match(sent.body, /response=good/); assert.match(sent.body, /remoteip=9\.9\.9\.9/);
  assert.ok(!JSON.stringify(I.describe().find((s) => s.id === 'botcheck')).includes('secret-key-1'), 'the secret key is never sent back to the admin screen');
  I.save('botcheck', { provider: 'none' });
});

test('Sign-up, sign-in and both public application forms are behind the check', () => {
  const src = (f) => fs.readFileSync(path.join(__dirname, '../server/routes', f), 'utf8');
  for (const [file, route] of [['auth.js', "/api/auth/register'"], ['auth.js', "/api/auth/login'"], ['partners.js', "r.post('/api/partners/applications'"], ['careers.js', "r.post('/api/careers/applications'"]]) {
    const s = src(file); const at = s.indexOf(route);
    assert.ok(at > 0 && /botcheck['")]*\)?\.check\(ctx\)/.test(s.slice(at, at + 400)), `${route} checks for bots before doing anything else`);
  }
});

test('Off-server backup: the upload is signed correctly and its result is recorded', async () => {
  // AWS's published Signature Version 4 example for S3 (PUT object) uses these keys; the signing key chain must match theirs.
  const s = { bucket: 'examplebucket', region: 'us-east-1', accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', endpoint: 'https://s3.amazonaws.com' };
  const body = Buffer.from('hello');
  const req = offsite.signedPut(s, 'backups/backup-1.db.vault', body, new Date('2013-05-24T00:00:00Z'));
  assert.strictEqual(req.url, 'https://s3.amazonaws.com/examplebucket/backups/backup-1.db.vault');
  assert.strictEqual(req.headers['x-amz-date'], '20130524T000000Z');
  assert.strictEqual(req.headers['x-amz-content-sha256'], crypto.createHash('sha256').update(body).digest('hex'));
  assert.match(req.headers.Authorization, /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20130524\/us-east-1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
  // the signature is reproducible from the documented algorithm
  const h = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
  const canonical = ['PUT', '/examplebucket/backups/backup-1.db.vault', '', 'host:s3.amazonaws.com', `x-amz-content-sha256:${req.headers['x-amz-content-sha256']}`, 'x-amz-date:20130524T000000Z', '', 'host;x-amz-content-sha256;x-amz-date', req.headers['x-amz-content-sha256']].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', '20130524T000000Z', '20130524/us-east-1/s3/aws4_request', crypto.createHash('sha256').update(canonical).digest('hex')].join('\n');
  const key = h(h(h(h('AWS4' + s.secretAccessKey, '20130524'), 'us-east-1'), 's3'), 'aws4_request');
  assert.ok(req.headers.Authorization.endsWith(crypto.createHmac('sha256', key).update(toSign).digest('hex')));

  const file = path.join(process.env.DATA_DIR, 'backup-2026-12-18-10-00.db.vault');
  fs.writeFileSync(file, 'sealed-bytes');
  assert.deepStrictEqual(await offsite.upload(file), { skipped: true }, 'off by default: nothing leaves the server');

  I.save('backup_storage', { provider: 's3', endpoint: 'https://acc.r2.cloudflarestorage.com', bucket: 'mtp', accessKeyId: 'AK', secretAccessKey: 'SK', prefix: 'daily' });
  let put;
  const r = await offsite.upload(file, async (url, opts) => { put = { url, method: opts.method, body: String(opts.body) }; return { ok: true, status: 200 }; });
  assert.deepStrictEqual(r, { ok: true, file: 'backup-2026-12-18-10-00.db.vault' });
  assert.strictEqual(put.url, 'https://acc.r2.cloudflarestorage.com/mtp/daily/backup-2026-12-18-10-00.db.vault');
  assert.strictEqual(put.method, 'PUT'); assert.strictEqual(put.body, 'sealed-bytes', 'the already-encrypted backup is sent as it is');
  assert.strictEqual(JSON.parse(db.getSetting('backup.lastOffsite')).ok, true);

  await assert.rejects(offsite.upload(file, async () => ({ ok: false, status: 403 })), /403/);
  const last = JSON.parse(db.getSetting('backup.lastOffsite'));
  assert.strictEqual(last.ok, false); assert.match(last.error, /403/);
  I.save('backup_storage', { provider: 'none' });
});

test('Error reporting sends the error and the route, and nothing about the customer', async () => {
  assert.deepStrictEqual(await monitor.capture(new Error('x'), 'GET /api/x'), { skipped: true }, 'off until a DSN is saved');
  assert.strictEqual(monitor.parseDsn('not a dsn'), null);
  assert.deepStrictEqual(monitor.parseDsn('https://abc123@o1.ingest.sentry.io/42'), { key: 'abc123', endpoint: 'https://o1.ingest.sentry.io/api/42/envelope/', dsn: 'https://abc123@o1.ingest.sentry.io/42' });

  I.save('monitoring', { dsn: 'https://abc123@o1.ingest.sentry.io/42' });
  let sent;
  const r = await monitor.capture(new Error('Database is locked'), 'POST /api/bookings', async (url, opts) => { sent = { url, headers: opts.headers, body: opts.body }; return { ok: true }; });
  assert.deepStrictEqual(r, { ok: true });
  assert.strictEqual(sent.url, 'https://o1.ingest.sentry.io/api/42/envelope/');
  assert.match(sent.headers['X-Sentry-Auth'], /sentry_key=abc123/);
  const [, , event] = sent.body.split('\n').map((l) => JSON.parse(l));
  assert.strictEqual(event.exception.values[0].value, 'Database is locked');
  assert.strictEqual(event.transaction, 'POST /api/bookings');
  assert.deepStrictEqual(Object.keys(event).sort(), ['environment', 'event_id', 'exception', 'level', 'platform', 'server_name', 'timestamp', 'transaction'], 'no request, user, cookie or body fields are ever included');
  assert.deepStrictEqual(await monitor.capture(new Error('x'), 'y', async () => { throw new Error('down'); }), { ok: false }, 'a reporting failure never throws');
  I.save('monitoring', { dsn: '__clear__' });
});

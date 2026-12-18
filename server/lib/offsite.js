'use strict';
// Off-server copies of the daily backup. Each backup file is already encrypted (vault.sealBuffer), so what is
// stored outside is unreadable without ENCRYPTION_KEY. Works with any S3-compatible storage (Amazon S3,
// Cloudflare R2, Backblaze B2, Wasabi): Admin › Integrations › Security › Off-server backups. Off by default.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { fetchWithTimeout } = require('./net');

const settings = () => { try { return require('./integrations').get('backup_storage'); } catch { return {}; } };
const enabled = () => { const s = settings(); return s.provider === 's3' && !!s.bucket && !!s.accessKeyId && !!s.secretAccessKey; };
const sha256 = (d) => crypto.createHash('sha256').update(d).digest('hex');
const hmac = (key, d) => crypto.createHmac('sha256', key).update(d).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

// AWS Signature Version 4 for a single PUT. Path-style addressing (endpoint/bucket/key) works on S3, R2, B2 and Wasabi.
function signedPut(s, key, body, now = new Date()) {
  const region = s.region || 'auto';
  const base = (s.endpoint || `https://s3.${region}.amazonaws.com`).replace(/\/+$/, '');
  const url = new URL(`${base}/${enc(s.bucket)}/${key.split('/').map(enc).join('/')}`);
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amzDate.slice(0, 8);
  const payloadHash = sha256(body);
  const headers = { host: url.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
  const signedHeaders = Object.keys(headers).sort().join(';');
  const canonical = ['PUT', url.pathname, '', ...Object.keys(headers).sort().map((h) => `${h}:${headers[h]}`), '', signedHeaders, payloadHash].join('\n');
  const scope = `${day}/${region}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonical)].join('\n');
  const kSigning = hmac(hmac(hmac(hmac('AWS4' + s.secretAccessKey, day), region), 's3'), 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(toSign).digest('hex');
  return {
    url: url.toString(),
    headers: { 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate, 'Content-Type': 'application/octet-stream',
      Authorization: `AWS4-HMAC-SHA256 Credential=${s.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}` },
  };
}

async function put(key, body, fetcher = fetchWithTimeout) {
  const s = settings();
  const req = signedPut(s, key, body);
  const res = await fetcher(req.url, { method: 'PUT', headers: req.headers, body }, 120000, 'Backup storage');
  if (!res.ok) throw new Error(`Backup storage answered ${res.status}`);
  return req.url;
}

// Copies one backup file out. Records the result in settings so Admin can show when the last copy left the server.
async function upload(file, fetcher) {
  if (!enabled()) return { skipped: true };
  const { setSetting } = require('../db');
  const name = path.basename(file);
  const prefix = String(settings().prefix || 'backups').replace(/^\/+|\/+$/g, '');
  try {
    await put(`${prefix}/${name}`, fs.readFileSync(file), fetcher);
    setSetting('backup.lastOffsite', JSON.stringify({ at: new Date().toISOString(), file: name, ok: true }));
    return { ok: true, file: name };
  } catch (e) {
    setSetting('backup.lastOffsite', JSON.stringify({ at: new Date().toISOString(), file: name, ok: false, error: e.message }));
    throw e;
  }
}

async function ping() {
  if (!enabled()) throw Object.assign(new Error('Choose S3-compatible storage and add the bucket, access key and secret first'), { status: 400 });
  const prefix = String(settings().prefix || 'backups').replace(/^\/+|\/+$/g, '');
  await put(`${prefix}/connection-test.txt`, Buffer.from(`Connection test ${new Date().toISOString()}\n`));
  return `A test file was written to ${settings().bucket}/${prefix}. Backups will be copied there each day.`;
}

module.exports = { enabled, upload, ping, signedPut };

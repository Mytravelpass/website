'use strict';
// Stores uploaded documents (passport scans, photos, bank slips). Files arrive base64-encoded in JSON.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const { fail } = require('./http');
const vault = require('./vault');

fs.mkdirSync(config.uploadDir, { recursive: true });

const MAX_BYTES = 8 * 1024 * 1024;
const TYPES = {
  'application/pdf': { ext: 'pdf', magic: (b) => b.slice(0, 4).toString() === '%PDF' },
  'image/jpeg': { ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 },
  'image/png': { ext: 'png', magic: (b) => b.slice(1, 4).toString() === 'PNG' },
  'image/webp': { ext: 'webp', magic: (b) => b.slice(8, 12).toString() === 'WEBP' },
};

function saveUpload({ filename, mime, data }) {
  const t = TYPES[mime];
  if (!t) fail(400, 'Only PDF, JPG, PNG or WEBP files are accepted.');
  if (typeof data !== 'string') fail(400, 'No file data was received.');
  const buf = Buffer.from(data.replace(/^data:[^,]*,/, ''), 'base64');
  if (!buf.length) fail(400, 'The selected file is empty.');
  if (buf.length > MAX_BYTES) fail(413, 'The file exceeds the maximum permitted size of 8 MB.');
  if (!t.magic(buf)) fail(400, 'The file content does not match its file type.');
  const stored = `${crypto.randomUUID()}.${t.ext}`;
  fs.writeFileSync(path.join(config.uploadDir, stored), vault.sealBuffer(buf), { mode: 0o600 }); // encrypted at rest
  const safeName = String(filename || `document.${t.ext}`).replace(/[^\w.\- ]+/g, '_').slice(0, 120);
  return { stored, filename: safeName, mime, size: buf.length };
}

function sendUpload(res, doc) {
  const file = path.join(config.uploadDir, path.basename(doc.stored_name));
  if (!fs.existsSync(file)) fail(404, 'The requested file was not found.');
  const body = vault.openBuffer(fs.readFileSync(file));
  res.writeHead(200, {
    'Content-Type': doc.mime,
    'Content-Length': body.length,
    'Content-Disposition': `inline; filename="${doc.filename.replace(/"/g, '')}"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

module.exports = { saveUpload, sendUpload, MAX_BYTES };

'use strict';
// Signed, no-login links to a customer's own documents (hotel vouchers, insurance certificates,
// issued visas). Used to send a document to WhatsApp: Twilio has to fetch the file itself, so it
// cannot use the normal session-protected download routes. A link only ever opens the one document
// it was made for — the id and kind are part of what gets signed, so a link cannot be edited to
// reach a different booking — and it expires (default 180 days, enough to still be useful at the
// airport months later without staying valid forever).
const crypto = require('crypto');
const { one } = require('../db');
const { fail } = require('./http');
const { sendUpload } = require('./files');
const cfg = require('../config');

function sign(kind, id, exp) {
  return crypto.createHmac('sha256', cfg.sessionSecret).update(`doc:${kind}:${id}:${exp}`).digest('base64url');
}

// Build a public URL for a document. kind is 'attachment' (hotel voucher / insurance certificate /
// package document) or 'visa' (an issued visa in visa_documents).
function publicDocUrl(kind, id, ttlDays = 180) {
  const exp = Date.now() + ttlDays * 86400000;
  const sig = sign(kind, id, exp);
  return `${cfg.appUrl.replace(/\/$/, '')}/api/doc/${kind}/${id}?exp=${exp}&sig=${sig}`;
}

function registerPublicDocRoute(r) {
  r.get('/api/doc/:kind/:id', (ctx) => {
    const { kind, id } = ctx.params;
    const exp = Number(ctx.query.get('exp'));
    const sig = String(ctx.query.get('sig') || '');
    if (!exp || exp < Date.now()) fail(410, 'This link has expired.');
    const expected = sign(kind, id, exp);
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) fail(404, 'The requested file was not found.');
    let doc;
    if (kind === 'attachment') doc = one('SELECT * FROM attachments WHERE id = ?', Number(id));
    else if (kind === 'visa') doc = one('SELECT * FROM visa_documents WHERE id = ?', Number(id));
    if (!doc) fail(404, 'The requested file was not found.');
    sendUpload(ctx.res, doc);
    return ctx.HANDLED;
  });
}

module.exports = { publicDocUrl, registerPublicDocRoute };

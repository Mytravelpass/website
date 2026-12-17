'use strict';
/*
 * Document scanning providers (currently just passport MRZ auto-fill for the visa application
 * form). Which provider is active is chosen in Admin › Integrations › Passport scan (auto-fill).
 */
const I = require('../../lib/integrations');
const mrz = require('../../lib/mrz');

const all = {
  google_vision: require('./google-vision'),
};

function current() {
  const id = I.get('document_ocr').provider;
  return all[id] || null;
}

function isEnabled() { return !!current(); }

// Returns the parsed, checksum-verified MRZ fields, or null when OCR is off, not yet configured,
// or the photo's MRZ could not be read - never a guess built from unverified printed text.
async function scanPassport(base64Image) {
  const p = current();
  if (!p) return null;
  const text = await p.scanPassportText(base64Image);
  if (!text) return null;
  return mrz.findAndParse(text);
}

async function ping() {
  const p = current();
  if (!p) throw new Error('Choose a provider first');
  return p.ping();
}

module.exports = { scanPassport, isEnabled, ping };

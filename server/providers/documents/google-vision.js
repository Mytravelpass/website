'use strict';
// Google Cloud Vision: reads the text on a passport photo so server/lib/mrz.js can parse the MRZ
// lines. The image is sent to Google over HTTPS for this one request and is never written to disk
// here (server/routes/visa.js's scan endpoint discards it once this returns) - only the parsed,
// already-checksum-verified fields ever reach the application record, and only after the customer
// has reviewed them on the form.
const I = require('../../lib/integrations');
const { fetchWithTimeout, UpstreamError } = require('../../lib/net');

async function annotate(base64Image, apiKey) {
  const res = await fetchWithTimeout(
    `https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ image: { content: base64Image }, features: [{ type: 'DOCUMENT_TEXT_DETECTION' }] }] }),
    },
    15000,
    'Document scanning',
  );
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new UpstreamError(data?.error?.message || `Google Vision returned ${res.status}`, res.status >= 500 ? 502 : 400);
  const first = data?.responses?.[0];
  if (first?.error) throw new UpstreamError(first.error.message || 'Document scanning failed', 502);
  return first?.fullTextAnnotation?.text || '';
}

// A 1x1 PNG, just to confirm the API key is valid (and the Cloud Vision API is enabled on it) -
// no real passport photo is needed to test the connection.
const BLANK_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

async function ping() {
  const { apiKey } = I.get('document_ocr');
  if (!apiKey) throw new Error('Add the Google Cloud Vision API key first');
  await annotate(BLANK_PNG, apiKey);
  return 'Connected to Google Cloud Vision.';
}

// Returns the raw recognised text, or '' if OCR is on but no key is set yet.
async function scanPassportText(base64Image) {
  const { apiKey } = I.get('document_ocr');
  if (!apiKey) return '';
  return annotate(base64Image, apiKey);
}

module.exports = { scanPassportText, ping };

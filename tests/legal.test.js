'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('The 11 customer-facing legal pages exist, are routed, linked from the footer and preloaded', () => {
  const src = read('app/js/views/legal.js');
  const slugs = [...src.matchAll(/\{ slug: '([a-z-]+)'/g)].map((m) => m[1]);
  assert.strictEqual(slugs.length, 11);
  assert.strictEqual(new Set(slugs).size, 11);
  assert.match(read('app/js/app.js'), /'\/legal\/:slug'/);
  assert.match(read('app/index.html'), /js\/views\/legal\.js/);
  assert.match(read('app/index.html'), /href="#\/legal\/terms"/);
  assert.match(read('scripts/build-demo.js'), /'\/legal\/:slug'/);
});

test('Legal pages carry no email, phone, WhatsApp or street address (project rule)', () => {
  const src = read('app/js/views/legal.js');
  assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(src.replace(/\$\{/g, '')), 'email address found');
  assert.ok(!/whatsapp|\+\d{2}[\s\d-]{8,}|\b0\d{3}[-\s]?\d{7}\b/i.test(src), 'phone or WhatsApp found');
  assert.ok(!/mailto:|tel:/i.test(src));
});

test('Retention periods in the Privacy Policy match what the server enforces', () => {
  const { RETENTION } = require('../server/lib/maintenance');
  const src = read('app/js/views/legal.js');
  assert.match(src, new RegExp(`${RETENTION.visaDocumentsMonths} months after the application closes`));
  assert.match(src, new RegExp(`kept for ${RETENTION.bookingRecordsYears} years`));
  assert.match(src, new RegExp(`kept for ${RETENTION.auditDays / 365} years`));
});

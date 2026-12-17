'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

test('Every service clip listed for the home page exists in app/video and is small enough for phones', () => {
  const src = fs.readFileSync(path.join(root, 'app/js/videos.js'), 'utf8');
  const files = [...src.matchAll(/^\s*[a-z]+: '(video\/[^']+\.mp4)'/gm)].map((m) => m[1]);
  for (const f of files) {
    const p = path.join(root, 'app', f);
    assert.ok(fs.existsSync(p), `${f} is listed but missing`);
    assert.ok(fs.statSync(p).size < 6 * 1024 * 1024, `${f} is over 6 MB; shrink it`);
  }
  assert.match(fs.readFileSync(path.join(root, 'app/index.html'), 'utf8'), /js\/videos\.js/);
});

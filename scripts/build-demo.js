#!/usr/bin/env node
'use strict';
// Builds the demonstration website: the real app (app/) with an in-browser stand-in for the server and sample data.
// It needs no server, so it can be published on GitHub Pages or any static host.
//   node scripts/build-demo.js [output folder]            demonstration with the admin login shown (default: dist-demo)
//   node scripts/build-demo.js --public [output folder]   public website: your company details (demo/site.json), domain (CNAME)
//   node scripts/build-demo.js --refresh-data             only refresh demo/demo-data.js from the server code
const fs = require('fs');
const path = require('path');
const { servicesSource, refreshData, ROOT } = require('./demo-gen');

const DEMO = path.join(ROOT, 'demo');
const dataFile = path.join(DEMO, 'demo-data.js');
fs.writeFileSync(dataFile, refreshData(fs.readFileSync(dataFile, 'utf8')));
if (process.argv.includes('--refresh-data')) { console.log('demo/demo-data.js refreshed'); process.exit(0); }

const PUBLIC = process.argv.includes('--public');
const OUT = path.resolve(ROOT, process.argv.slice(2).find((a) => !a.startsWith('--')) || (PUBLIC ? 'dist-site' : 'dist-demo'));
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'app'), OUT, { recursive: true, filter: (src) => !src.endsWith('manifest.webmanifest') });
fs.copyFileSync(path.join(DEMO, 'api.js'), path.join(OUT, 'js/api.js'));
let server = fs.readFileSync(path.join(DEMO, 'demo-server.js'), 'utf8');
if (PUBLIC) {
  const site = JSON.parse(fs.readFileSync(path.join(DEMO, 'site.json'), 'utf8'));
  const line = server.split('\n').find((l) => l.startsWith('const SITE = '));
  if (!line) throw new Error('demo-server.js: SITE line not found');
  server = server.replace(line, `const SITE = ${JSON.stringify(site)};`);
}
fs.writeFileSync(path.join(OUT, 'js/demo-server.js'), server);
fs.copyFileSync(dataFile, path.join(OUT, 'js/demo-data.js'));
fs.writeFileSync(path.join(OUT, 'js/demo-services.js'), servicesSource());

let html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
if (!PUBLIC) {
const swap = (a, b) => { if (!html.includes(a)) throw new Error(`index.html: cannot find ${a.slice(0, 60)}`); html = html.replace(a, b); };
swap('<title>My Travel Pass</title>', '<title>My Travel Pass demo</title>\n  <meta name="claude:search" content="A working demo of the My Travel Pass travel agency app. Search and book sample flights and hotels, plan tour packages within a budget, request hotel quotations, buy travel insurance, apply for visas with document upload, check official travel requirements, pay with a test payment, and manage everything in the staff admin panel.">');
swap('<div id="demo-banner" class="demo-banner" hidden>Demonstration mode: sample data only. No reservations are made.</div>',
  '<div id="demo-banner" class="demo-banner" hidden>Demonstration mode: sample data only. Administrator login: admin@travelpass.local / ChangeMe123! · <button id="reset-demo" class="link" style="font-size:14.5px;padding:0">Reset Demonstration</button></div>');
swap('<script type="module" src="js/app.js"></script>',
  '<script type="module" src="js/app.js"></script>\n  <script type="module">import { resetDemo } from \'./js/demo-server.js\'; document.getElementById(\'reset-demo\').onclick = () => { resetDemo(); try { localStorage.removeItem(\'tp_token\'); } catch {} location.hash = \'/\'; location.reload(); };</script>');
}
html = html.split('\n').filter((l) => !l.includes('manifest.webmanifest')).join('\n');
if (PUBLIC && fs.existsSync(path.join(ROOT, 'CNAME'))) fs.copyFileSync(path.join(ROOT, 'CNAME'), path.join(OUT, 'CNAME'));
fs.writeFileSync(path.join(OUT, 'index.html'), html);
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
const count = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(path.join(d, e.name)) : 1), 0);
console.log(`${PUBLIC ? 'Public website' : 'Demonstration website'} built in ${path.relative(ROOT, OUT) || '.'}/ (${count(OUT)} files)`);

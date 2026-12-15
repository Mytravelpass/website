'use strict';
// The visitor's country, worked out by the server from the connection's IP address. It is never taken
// from anything the browser sends, so it cannot be changed by editing the page: bookings use this.
//
// Where it comes from, in order:
//   1. a country header set by a proxy in front of the site, when GEO_HEADER names it (e.g. GEO_HEADER=cf-ipcountry
//      behind Cloudflare). Only set this if every request really passes through that proxy.
//   2. DB-IP's free "IP to Country Lite" database (CC BY 4.0, https://db-ip.com), downloaded by the server into
//      DATA_DIR on start and refreshed monthly. No account or key is needed.
// A VPN shows the VPN's country: no IP-based method can see past that.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const net = require('net');
const config = require('../config');
const { fetchWithTimeout } = require('./net');

const FILE = path.join(config.dataDir, 'geoip-country.csv');
const MAX_AGE = 35 * 86400000;
const log = (...a) => console.log('[geo]', ...a);

let v4 = null; // { start: Uint32Array, end: Uint32Array, cc: Uint16Array }
let v6 = null; // { start: BigInt[], end: BigInt[], cc: Uint16Array }
let codes = [];

function ip4(s) { const p = s.split('.').map(Number); return p.length === 4 && p.every((n) => n >= 0 && n <= 255) ? ((p[0] * 16777216) + (p[1] << 16) + (p[2] << 8) + p[3]) >>> 0 : null; }
function ip6(s) {
  if (!net.isIPv6(s)) return null;
  const m = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/); // e.g. ::ffff:1.2.3.4
  if (m) { const n = ip4(m[2]); if (n == null) return null; s = `${m[1]}${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`; }
  const [h, t] = s.includes('::') ? s.split('::') : [s, null];
  const hp = h ? h.split(':') : [], tp = t ? t.split(':') : [];
  const parts = [...hp, ...(t === null ? [] : Array(8 - hp.length - tp.length).fill('0')), ...tp];
  if (parts.length !== 8) return null;
  return parts.reduce((n, x) => (n << 16n) + BigInt(parseInt(x || '0', 16)), 0n);
}

// Loads "start,end,CC" lines (the DB-IP CSV format)
function load(text) {
  const c4 = [], c6 = [], idx = new Map();
  const code = (cc) => { if (!idx.has(cc)) { idx.set(cc, codes.length); codes.push(cc); } return idx.get(cc); };
  codes = [];
  for (const line of text.split('\n')) {
    const [a, b, cc] = line.trim().replace(/"/g, '').split(',');
    if (!cc || !/^[A-Z]{2}$/.test(cc)) continue;
    if (a.includes(':')) { const s = ip6(a), e = ip6(b); if (s != null && e != null) c6.push([s, e, code(cc)]); }
    else { const s = ip4(a), e = ip4(b); if (s != null && e != null) c4.push([s, e, code(cc)]); }
  }
  c4.sort((x, y) => x[0] - y[0]); c6.sort((x, y) => (x[0] < y[0] ? -1 : 1));
  v4 = { start: Uint32Array.from(c4, (r) => r[0]), end: Uint32Array.from(c4, (r) => r[1]), cc: Uint16Array.from(c4, (r) => r[2]) };
  v6 = { start: c6.map((r) => r[0]), end: c6.map((r) => r[1]), cc: Uint16Array.from(c6, (r) => r[2]) };
  return c4.length + c6.length;
}

function search(t, n) {
  if (!t || !t.start.length) return null;
  let lo = 0, hi = t.start.length - 1, at = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (t.start[mid] <= n) { at = mid; lo = mid + 1; } else hi = mid - 1; }
  return at >= 0 && n <= t.end[at] ? codes[t.cc[at]] : null;
}

// The country (ISO code, e.g. "US") for an IP address, or null when unknown (private address, database not loaded)
function lookup(ip) {
  if (!ip) return null;
  const s = String(ip).trim().replace(/^::ffff:(?=\d+\.)/, '');
  if (s.includes('.') && !s.includes(':')) { const n = ip4(s); return n == null ? null : search(v4, n); }
  const n = ip6(s); return n == null ? null : search(v6, n);
}

// The client's address. Behind a proxy (Render), the proxy adds the real address as the LAST X-Forwarded-For
// entry; earlier entries can be written by the client itself, so they are never trusted.
function clientIp(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean);
  return xff.length ? xff[xff.length - 1] : req.socket?.remoteAddress || '';
}

function countryOf(req) {
  const h = process.env.GEO_HEADER;
  if (h) { const v = String(req.headers[h.toLowerCase()] || '').toUpperCase(); if (/^[A-Z]{2}$/.test(v) && v !== 'XX' && v !== 'T1') return v; }
  return lookup(clientIp(req));
}

async function download() {
  const now = new Date();
  for (const back of [0, 1]) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    const url = `https://download.db-ip.com/free/dbip-country-lite-${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}.csv.gz`;
    try {
      const res = await fetchWithTimeout(url, {}, 60000, 'The IP country database');
      if (!res.ok) continue;
      const text = zlib.gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8');
      const rows = load(text);
      if (rows < 1000) continue;
      fs.writeFileSync(FILE, text);
      log(`IP country database updated (${rows} ranges)`);
      return true;
    } catch (e) { log('download failed:', e.message); }
  }
  return false;
}

function start() {
  try {
    if (fs.existsSync(FILE)) log(`IP country database loaded (${load(fs.readFileSync(FILE, 'utf8'))} ranges)`);
  } catch (e) { log('could not read the IP country database:', e.message); }
  const stale = () => !fs.existsSync(FILE) || Date.now() - fs.statSync(FILE).mtimeMs > MAX_AGE;
  if (stale()) setTimeout(() => download(), 5000).unref();
  setInterval(() => { if (stale()) download(); }, 86400000).unref();
}

const loaded = () => !!(v4 && v4.start.length);

module.exports = { start, countryOf, clientIp, lookup, load, loaded };

import { countryPhotoUrl, PANEL_PHOTO, panelPhotoUrl, photoTint, countryTint } from './landmarks.js';
import { videoTag } from './videos.js';
// Visuals for flights and hotels.
// Airlines: a tail-fin badge with the airline code in a colour close to the airline's own. When the supplier sends
// an official logo URL (offer.logoUrl or segment.logoUrl), that is shown instead.
// Hotels: real photos from the supplier (hotel.images, e.g. the Hotelbeds Content API). Hotels without photos
// (the sample hotels on the preview website) get an original illustration, marked as such.
import { esc } from './ui.js';
import { state } from './api.js';

const AIRLINE_COLOURS = {
  EK: '#C8102E', QR: '#5C0632', EY: '#8C6D3F', TK: '#C70A0C', PK: '#00684A', FZ: '#1C4F8C', SV: '#00573F', G9: '#D7262F',
  GF: '#7A1F3D', WY: '#9A7B4F', PA: '#1E4FA3', ER: '#14325C', PF: '#0F7A3F', '9P': '#5B2A86', BA: '#1C3F94', LH: '#0A1D3D',
  AF: '#002157', KL: '#00A1DE', SQ: '#F99F1C', CX: '#00645A', MH: '#0A2D74', TG: '#5C2483', UL: '#7A1E3A', AI: '#C8102E',
};
const OUTDATED_LOGOS = new Set(['PF']);
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const svgUri = (svg) => `data:image/svg+xml,${encodeURIComponent(svg.replace(/\s{2,}/g, ' '))}`;

export function airlineMark(code, { logoUrl = '', name = '' } = {}) {
  const c = String(code || '').toUpperCase().slice(0, 3);
  const pattern = state.config?.airlineLogoUrl;
  // codes reused by a newer airline, where the logo service still shows the old one (PF: AirSial, was Primera Air)
  if (!logoUrl && pattern && /^[A-Z0-9]{2,3}$/.test(c) && !OUTDATED_LOGOS.has(c)) logoUrl = pattern.replace('{code}', c);
  if (logoUrl) return `<span class="air-mark air-logo" data-code="${esc(c)}"><img src="${esc(logoUrl)}" alt="${esc(name || c)}" loading="lazy"></span>`;
  const col = AIRLINE_COLOURS[c] || `hsl(${hash(c) % 360} 55% 32%)`;
  return `<span class="air-mark" style="--air:${col}" aria-label="${esc(name || c)}"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M27 4 L36 4 L22 36 L9 36 Z" fill="rgba(255,255,255,.16)"/></svg><b>${esc(c)}</b></span>`;
}

// ---------------- hotel illustrations ----------------
const SKIES = [
  ['#FBD3A6', '#F59E7A', '#7A5AA6'], // dawn
  ['#BFE3FF', '#7CC3F2', '#2E7CC2'], // day
  ['#FFC9A0', '#E8796B', '#3B3F7C'], // dusk
  ['#22406E', '#16305A', '#0B1F3F'], // night
];
const WALLS = ['#EDE7DD', '#E4E8EF', '#F2E9DC', '#DCE3EA', '#EFE4D6'];

function facade(h, r) {
  const [a, b, c] = SKIES[r % 4], wall = WALLS[(r >>> 3) % WALLS.length], night = r % 4 === 3;
  const floors = 4 + (Number(h.stars) || 3) * 2 + ((r >>> 5) % 3), cols = 5 + ((r >>> 7) % 4), w = 220 + ((r >>> 9) % 5) * 30, x0 = 60 + ((r >>> 12) % 7) * 40;
  const awning = ['#E5472A', '#2E7CC2', '#3E7B5F', '#C9A227', '#7A4FA0'][(r >>> 15) % 5], second = (r >>> 18) % 2 === 0;
  const fh = Math.min(26, 300 / floors), top = 340 - floors * fh;
  let win = '';
  for (let f = 0; f < floors; f++) for (let k = 0; k < cols; k++) {
    const lit = ((r >>> ((f * cols + k) % 24)) & 3) === 0 || night;
    win += `<rect x="${x0 + 14 + k * ((w - 28) / cols)}" y="${top + 8 + f * fh}" width="${(w - 28) / cols - 8}" height="${fh - 10}" rx="2" fill="${lit ? '#FFD98A' : night ? '#2B3F63' : '#9FB6CC'}" opacity="${lit ? 0.95 : 0.85}"/>`;
  }
  const palm = (x) => `<g transform="translate(${x} 250)"><path d="M0 110 C 4 70 2 40 8 0" stroke="#5B4636" stroke-width="7" fill="none"/><g fill="#2F6B4F"><path d="M8 0 C-30 -8 -50 10 -58 24 C-30 8 -10 8 8 2Z"/><path d="M8 0 C40 -10 62 6 70 22 C40 8 22 8 8 2Z"/><path d="M8 0 C-6 -30 10 -46 26 -50 C14 -30 12 -14 10 2Z"/><path d="M8 0 C26 -26 50 -26 60 -18 C40 -14 24 -8 10 2Z"/></g></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs>
    <rect width="640" height="400" fill="url(#s)"/>${night ? '<circle cx="520" cy="70" r="22" fill="#F4EBD0" opacity=".9"/>' : `<circle cx="${480 + (r % 90)}" cy="${80 + (r % 40)}" r="34" fill="#FFF4D6" opacity=".85"/>`}
    <path d="M0 330 L60 300 L110 316 L150 290 L190 310 L250 296 L320 318 L400 292 L470 312 L540 288 L640 308 L640 400 L0 400Z" fill="#0B2545" opacity=".18"/>
    <rect x="${x0}" y="${top}" width="${w}" height="${340 - top}" fill="${wall}"/><rect x="${x0}" y="${top - 8}" width="${w}" height="10" fill="#0B2545" opacity=".35"/>${win}
    <rect x="${x0 + w / 2 - 34}" y="300" width="68" height="40" rx="3" fill="#0B2545" opacity=".75"/><rect x="${x0 - 20}" y="296" width="${w + 40}" height="6" fill="${awning}" opacity=".9"/>
    ${second ? `<rect x="${(x0 + w + 30) % 600}" y="${top + 60}" width="110" height="${280 - top}" fill="${WALLS[(r >>> 20) % WALLS.length]}" opacity=".9"/>` : ''}
    <rect y="340" width="640" height="60" fill="#3A4A5E"/><rect y="340" width="640" height="6" fill="#C9D3DE"/>${(r >>> 22) % 2 ? palm(x0 - 40) : ''}${(r >>> 23) % 2 ? palm(Math.min(600, x0 + w + 20)) : ''}</svg>`;
}
function pool(h, r) {
  const [a, b] = SKIES[(r >>> 2) % 3], wall = WALLS[r % WALLS.length];
  let loungers = '';
  for (let i = 0; i < 4; i++) loungers += `<g transform="translate(${70 + i * 130} 330)"><rect width="78" height="10" rx="4" fill="#FFFFFF"/><rect x="56" y="-14" width="26" height="10" rx="4" fill="#FFFFFF" transform="rotate(-24 56 -4)"/><rect x="30" y="-60" width="4" height="60" fill="#8A6A4A"/><path d="M2 -60 Q32 -84 62 -60Z" fill="${i % 2 ? '#E5472A' : '#F3EDE2'}"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5FD0E6"/><stop offset="1" stop-color="#1F8FB8"/></linearGradient></defs>
    <rect width="640" height="400" fill="url(#s)"/><rect x="0" y="90" width="640" height="150" fill="${wall}"/>${Array.from({ length: 9 }, (_, i) => `<rect x="${30 + i * 68}" y="112" width="44" height="34" rx="3" fill="#9FB6CC"/><rect x="${30 + i * 68}" y="170" width="44" height="34" rx="3" fill="#9FB6CC"/>`).join('')}
    <rect y="238" width="640" height="162" fill="#EFE6D8"/><path d="M60 252 L580 252 L620 312 L20 312Z" fill="url(#w)"/><path d="M90 268 Q 180 260 260 270 T 420 268 T 560 272" stroke="#FFFFFF" stroke-opacity=".45" stroke-width="3" fill="none"/>${loungers}</svg>`;
}
function room(h, r) {
  const [a, b, c] = SKIES[r % 4], wall = WALLS[(r >>> 4) % WALLS.length], accent = ['#E5472A', '#2E7CC2', '#3E7B5F', '#9A7B4F'][(r >>> 6) % 4];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs>
    <rect width="640" height="400" fill="${wall}"/><rect x="360" y="50" width="230" height="190" rx="6" fill="url(#s)"/>
    <path d="M360 200 L390 170 L410 186 L440 150 L470 176 L500 160 L540 182 L590 166 L590 240 L360 240Z" fill="${b}" opacity=".7"/><rect x="360" y="50" width="230" height="190" rx="6" fill="none" stroke="#FFFFFF" stroke-width="8"/><rect x="471" y="50" width="8" height="190" fill="#FFFFFF"/>
    <rect y="300" width="640" height="100" fill="#B89B7A"/><rect x="40" y="150" width="270" height="70" rx="10" fill="#6E5A47"/>
    <rect x="30" y="215" width="300" height="90" rx="12" fill="#FFFFFF"/><rect x="30" y="250" width="300" height="55" rx="10" fill="${accent}" opacity=".85"/>
    <rect x="52" y="190" width="90" height="38" rx="14" fill="#F4F1EC"/><rect x="160" y="190" width="90" height="38" rx="14" fill="#F4F1EC"/>
    <rect x="320" y="250" width="44" height="56" rx="4" fill="#8A6F55"/><path d="M330 214 L356 214 L350 248 L336 248Z" fill="#FFE7B0"/><rect x="341" y="230" width="4" height="20" fill="#8A6F55"/></svg>`;
}
function skyline(h, r) {
  const [a, b, c] = SKIES[2 + (r % 2)];
  let towers = '';
  for (let i = 0; i < 14; i++) { const w = 26 + ((r >>> i) % 4) * 10, hgt = 60 + ((r >>> (i + 3)) % 7) * 22; towers += `<rect x="${i * 46}" y="${300 - hgt}" width="${w}" height="${hgt}" fill="#0B2545" opacity="${0.55 + (i % 3) * 0.15}"/>`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset=".7" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs>
    <rect width="640" height="400" fill="url(#s)"/>${towers}<rect y="300" width="640" height="100" fill="#13263F"/>
    <rect y="292" width="640" height="10" fill="#C9D3DE" opacity=".9"/>${Array.from({ length: 17 }, (_, i) => `<rect x="${i * 40}" y="300" width="4" height="60" fill="#C9D3DE" opacity=".8"/>`).join('')}<rect y="356" width="640" height="6" fill="#C9D3DE" opacity=".8"/>
    <g transform="translate(470 318)"><rect width="110" height="10" rx="5" fill="#F3EDE2"/><rect x="14" y="10" width="6" height="40" fill="#F3EDE2"/><rect x="90" y="10" width="6" height="40" fill="#F3EDE2"/><circle cx="30" cy="-4" r="9" fill="#E5472A"/></g></svg>`;
}
const SCENES = [facade, pool, room, skyline];

// Up to `n` pictures for a hotel: the supplier's photos, otherwise illustrations
export function hotelPictures(h, n = 4) {
  if (Array.isArray(h.images) && h.images.length) return h.images.slice(0, n).map((src) => ({ src, photo: true }));
  const r = hash(`${h.name}|${h.stars}`);
  // the first picture is usually the building; the rest show the pool, a room and the view
  const first = r % 5 < 3 ? 0 : 1 + (r % 3);
  const order = [first, ...[0, 1, 2, 3].filter((x) => x !== first)];
  return Array.from({ length: n }, (_, i) => ({ src: svgUri(SCENES[order[i % 4]](h, hash(`${h.name}#${i}`))), photo: false }));
}
export function hotelImage(h, { cls = 'hotel-img' } = {}) {
  const [p] = hotelPictures(h, 1);
  return `<figure class="${cls}"><img src="${esc(p.src)}" alt="${esc(h.name)}" loading="lazy">${p.photo ? '' : '<figcaption>Illustration</figcaption>'}</figure>`;
}
export function hotelGallery(h) {
  const pics = hotelPictures(h, 4);
  return `<div class="hotel-gallery">${pics.map((p, i) => `<figure class="${i ? '' : 'main'}"><img src="${esc(p.src)}" alt="${esc(h.name)}${i ? ` (${i + 1})` : ''}" loading="lazy"></figure>`).join('')}
    ${pics[0] && !pics[0].photo ? '<span class="gallery-note">Illustrations. Photos of the hotel are shown when booking opens.</span>' : ''}</div>`;
}

// ---------------- countries and excursions ----------------
const sky = (id, top, mid, bot) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".65" stop-color="${mid}"/><stop offset="1" stop-color="${bot}"/></linearGradient></defs><rect width="640" height="360" fill="url(#${id})"/>`;
const SKY_SETS = [['#2A4F86', '#5E86BF', '#F2B48A'], ['#7FB8E6', '#B9DCF4', '#F4E3C6'], ['#3B2F6B', '#C1607A', '#F6B77E'], ['#0E2547', '#1F3F70', '#3F6AA0']];
const city = (r, col = '#0B2545', base = 300, n = 16) => { let t = ''; for (let i = 0; i < n; i++) { const w = 22 + ((r >>> i) % 4) * 8, h = 40 + ((r >>> (i + 2)) % 6) * 18; t += `<rect x="${i * 42 - 6}" y="${base - h}" width="${w}" height="${h}" fill="${col}" opacity="${0.5 + (i % 3) * 0.15}"/>`; } return t; };
const water = (y, c1 = '#2B6CA3', c2 = '#173F66') => `<defs><linearGradient id="wt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect y="${y}" width="640" height="${360 - y}" fill="url(#wt)"/><path d="M0 ${y + 18} Q 80 ${y + 12} 160 ${y + 18} T 320 ${y + 18} T 480 ${y + 18} T 640 ${y + 18}" stroke="#FFFFFF" stroke-opacity=".25" stroke-width="2" fill="none"/>`;
const dunes = (y, c = '#E3B47A', d = '#C98F55') => `<path d="M0 ${y} Q 120 ${y - 40} 260 ${y} T 520 ${y - 10} T 640 ${y - 20} L640 360 L0 360Z" fill="${c}"/><path d="M0 ${y + 40} Q 160 ${y + 5} 330 ${y + 38} T 640 ${y + 30} L640 360 L0 360Z" fill="${d}"/>`;
const mountains = (y, c1 = '#43617F', c2 = '#2B4561') => `<path d="M0 ${y} L90 ${y - 120} L160 ${y - 60} L250 ${y - 170} L340 ${y - 70} L420 ${y - 140} L520 ${y - 50} L640 ${y - 110} L640 360 L0 360Z" fill="${c1}"/><path d="M250 ${y - 170} L222 ${y - 128} L240 ${y - 134} L256 ${y - 120} L272 ${y - 136} Z" fill="#FFFFFF" opacity=".85"/><path d="M0 ${y + 30} L120 ${y - 40} L230 ${y + 10} L360 ${y - 50} L480 ${y + 5} L640 ${y - 30} L640 360 L0 360Z" fill="${c2}"/>`;
const sunOrMoon = (r, night) => night ? '<circle cx="540" cy="70" r="20" fill="#F4EBD0" opacity=".9"/>' : `<circle cx="${470 + (r % 110)}" cy="${70 + (r % 30)}" r="30" fill="#FFF1CF" opacity=".85"/>`;
const L = { // landmarks, drawn as simple silhouettes (x is the centre)
  burj: (x, b, c) => `<path d="M${x} ${b - 250} L${x + 4} ${b - 200} L${x + 10} ${b - 150} L${x + 16} ${b - 90} L${x + 24} ${b - 40} L${x + 30} ${b} L${x - 30} ${b} L${x - 24} ${b - 40} L${x - 16} ${b - 90} L${x - 10} ${b - 150} L${x - 4} ${b - 200}Z" fill="${c}"/>`,
  petronas: (x, b, c) => [x - 40, x + 40].map((t) => `<path d="M${t} ${b - 230} L${t + 4} ${b - 190} L${t + 18} ${b - 170} L${t + 22} ${b} L${t - 22} ${b} L${t - 18} ${b - 170} L${t - 4} ${b - 190}Z" fill="${c}"/>`).join('') + `<rect x="${x - 22}" y="${b - 120}" width="44" height="8" fill="${c}"/>`,
  bigben: (x, b, c) => `<rect x="${x - 18}" y="${b - 200}" width="36" height="200" fill="${c}"/><path d="M${x - 22} ${b - 200} L${x} ${b - 250} L${x + 22} ${b - 200}Z" fill="${c}"/><circle cx="${x}" cy="${b - 172}" r="11" fill="#F4E3B5"/><rect x="${x + 30}" y="${b - 80}" width="160" height="80" fill="${c}"/><rect x="${x - 190}" y="${b - 70}" width="160" height="70" fill="${c}"/>`,
  eiffel: (x, b, c) => `<path d="M${x} ${b - 250} L${x + 8} ${b - 160} L${x + 22} ${b - 90} L${x + 60} ${b} L${x + 38} ${b} Q ${x} ${b - 50} ${x - 38} ${b} L${x - 60} ${b} L${x - 22} ${b - 90} L${x - 8} ${b - 160}Z" fill="${c}"/><rect x="${x - 28}" y="${b - 92}" width="56" height="6" fill="${c}"/><rect x="${x - 15}" y="${b - 162}" width="30" height="5" fill="${c}"/>`,
  flames: (x, b, c) => [[-60, 150], [0, 190], [60, 140]].map(([dx, h]) => `<path d="M${x + dx - 22} ${b} L${x + dx - 22} ${b - h * 0.55} Q ${x + dx - 18} ${b - h} ${x + dx + 6} ${b - h} Q ${x + dx + 22} ${b - h * 0.7} ${x + dx + 22} ${b - h * 0.45} L${x + dx + 22} ${b}Z" fill="${c}"/>`).join(''),
  domes: (x, b, c) => `<path d="M${x - 90} ${b - 60} Q ${x} ${b - 160} ${x + 90} ${b - 60}Z" fill="${c}"/><rect x="${x - 110}" y="${b - 60}" width="220" height="60" fill="${c}"/>${[-130, -75, 75, 130].map((dx) => `<rect x="${x + dx - 4}" y="${b - 190 + Math.abs(dx) / 3}" width="8" height="${190 - Math.abs(dx) / 3}" fill="${c}"/><path d="M${x + dx - 5} ${b - 190 + Math.abs(dx) / 3} L${x + dx} ${b - 214 + Math.abs(dx) / 3} L${x + dx + 5} ${b - 190 + Math.abs(dx) / 3}Z" fill="${c}"/>`).join('')}<path d="M${x - 40} ${b - 90} Q ${x - 15} ${b - 130} ${x + 10} ${b - 90}Z" fill="${c}"/>`,
  stupa: (x, b, c) => `<path d="M${x} ${b - 210} L${x + 10} ${b - 150} Q ${x + 50} ${b - 110} ${x + 60} ${b - 50} L${x + 80} ${b} L${x - 80} ${b} L${x - 60} ${b - 50} Q ${x - 50} ${b - 110} ${x - 10} ${b - 150}Z" fill="${c}"/>`,
  cntower: (x, b, c) => `<rect x="${x - 5}" y="${b - 240}" width="10" height="240" fill="${c}"/><ellipse cx="${x}" cy="${b - 160}" rx="22" ry="12" fill="${c}"/><path d="M${x - 16} ${b} L${x - 6} ${b - 150} L${x + 6} ${b - 150} L${x + 16} ${b}Z" fill="${c}"/>`,
  dhow: (x, b, c) => `<path d="M${x - 50} ${b} L${x + 50} ${b} L${x + 36} ${b + 16} L${x - 40} ${b + 16}Z" fill="${c}"/><path d="M${x - 4} ${b - 90} L${x - 4} ${b} L${x - 54} ${b - 6}Z" fill="#F4EBD8"/><rect x="${x - 5}" y="${b - 92}" width="3" height="92" fill="${c}"/>`,
  palm: (x, b, c) => `<path d="M${x} ${b} C ${x + 4} ${b - 50} ${x + 2} ${b - 80} ${x + 8} ${b - 110}" stroke="${c}" stroke-width="6" fill="none"/><g fill="${c}"><path d="M${x + 8} ${b - 110} c-38 -6 -56 12 -62 24 c26 -16 46 -16 62 -22z"/><path d="M${x + 8} ${b - 110} c38 -8 58 8 64 22 c-28 -14 -46 -14 -64 -20z"/><path d="M${x + 8} ${b - 110} c-4 -28 10 -42 26 -46 c-12 18 -14 32 -24 46z"/></g>`,
};
const SCENE_BY_COUNTRY = {
  AE: (r) => sky('s', ...SKY_SETS[2]) + sunOrMoon(r) + city(r, '#2A2340', 300) + L.burj(330, 300, '#1E1A33') + water(300, '#C17A6A', '#4A3550') + L.dhow(140, 312, '#1E1A33'),
  QA: (r) => sky('s', ...SKY_SETS[0]) + city(r, '#16243C', 290) + L.dhow(470, 300, '#0F1B2E') + water(296, '#3E6FA8', '#1D3B63'),
  SA: (r) => sky('s', ...SKY_SETS[1]) + sunOrMoon(r) + dunes(270) + L.palm(150, 300, '#3F4A2F') + L.palm(500, 290, '#3F4A2F') + city(r, '#4A5A6E', 262, 6).replace(/x="(\d+)/g, (m, n) => `x="${Number(n) + 380}`),
  TR: (r) => sky('s', ...SKY_SETS[2]) + sunOrMoon(r) + L.domes(320, 290, '#2B2240') + water(290, '#B5706F', '#3B2C4A'),
  AZ: (r) => sky('s', ...SKY_SETS[3]) + sunOrMoon(r, true) + city(r, '#16304F', 300) + L.flames(330, 300, '#F08A3C') + water(300, '#1E3A60', '#0D2038'),
  MY: (r) => sky('s', ...SKY_SETS[0]) + city(r, '#1A2D4A', 310) + L.petronas(330, 310, '#C9D4E2') + `<rect y="310" width="640" height="50" fill="#13233A"/>`,
  TH: (r) => sky('s', ...SKY_SETS[2]) + sunOrMoon(r) + L.stupa(330, 290, '#C9893F') + L.stupa(190, 290, '#A86F33').replace(/210/g, '150') + water(290, '#B36B57', '#4D2F3E') + L.dhow(470, 304, '#2E2030'),
  GB: (r) => sky('s', '#8EA9C8', '#C9D6E4', '#E8E2D6') + L.bigben(320, 290, '#3A4658') + water(290, '#6E8299', '#3B4A5E'),
  EU: (r) => sky('s', ...SKY_SETS[1]) + sunOrMoon(r) + city(r, '#6D7F95', 300) + L.eiffel(330, 300, '#3B4658') + `<rect y="300" width="640" height="60" fill="#8FA36B"/>`,
  FR: (r) => SCENE_BY_COUNTRY.EU(r),
  CA: (r) => sky('s', ...SKY_SETS[1]) + mountains(300, '#5B7A96', '#3D5A75') + L.cntower(470, 310, '#26384D') + water(310, '#3F6E95', '#22425F'),
  US: (r) => sky('s', ...SKY_SETS[0]) + city(r, '#12223A', 300, 18) + water(300, '#365F92', '#1A3255'),
  PK: (r) => sky('s', ...SKY_SETS[1]) + sunOrMoon(r) + mountains(300, '#4F6E8C', '#2F4C66') + `<rect y="300" width="640" height="60" fill="#5E7A45"/>`,
};
function genericCountry(code, r) {
  const k = r % 4, set = SKY_SETS[(r >>> 3) % 4];
  if (k === 0) return sky('s', ...set) + sunOrMoon(r) + mountains(300) + water(300, '#4E7EA8', '#23466A');
  if (k === 1) return sky('s', ...SKY_SETS[1]) + sunOrMoon(r) + water(220, '#3FA6C9', '#1D6E99') + `<path d="M0 290 Q 200 250 400 280 T 640 270 L640 360 L0 360Z" fill="#EAD9B6"/>` + L.palm(520, 290, '#2F5A3E') + L.palm(90, 300, '#2F5A3E');
  if (k === 2) return sky('s', ...SKY_SETS[2]) + sunOrMoon(r) + dunes(270) + L.palm(470, 290, '#4A3A2A');
  return sky('s', ...set) + sunOrMoon(r, set === SKY_SETS[3]) + city(r, '#13233A', 300, 18) + water(300, '#2E5A8A', '#152F52');
}
const wrap = (inner) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice">${inner}</svg>`);

export function countryPictureSrc(code) {
  const c = String(code || '').toUpperCase(), r = hash(c);
  return wrap((SCENE_BY_COUNTRY[c] || ((x) => genericCountry(c, x)))(r));
}
// `eager`: for a small, known-visible set of photos (the Popular Visas grid, filled in right after the home
// page itself has rendered) - loaded as soon as they're added to the page instead of waiting on scroll
// position, so the whole row of photos appears together rather than one by one as the visitor scrolls to them.
export function countryPicture(code, name, { cls = 'country-img', eager = false, sizes = '(max-width: 700px) 100vw, 720px' } = {}) {
  const photo = countryPhotoUrl(code);
  const loadAttr = eager ? '' : ' loading="lazy"';
  if (!photo) return `<figure class="${cls}"><img src="${esc(countryPictureSrc(code))}" alt="${esc(name || code)}"${loadAttr}></figure>`;
  // a real photograph; if it cannot load, the illustration takes its place
  return `<figure class="${cls} is-photo" style="background-color:${countryTint(code)}"><img src="${esc(photo)}" srcset="${esc(countryPhotoUrl(code, 480))} 480w, ${esc(countryPhotoUrl(code, 640))} 640w, ${esc(countryPhotoUrl(code, 960))} 960w, ${esc(photo)} 1280w" sizes="${sizes}" alt="${esc(name || code)}"${loadAttr} decoding="async" data-fallback="${esc(countryPictureSrc(code))}"></figure>`;
}

// Home panel picture: a large modern-city photo for the service when one is set, otherwise the country picture.
// There are only a handful of these on the home page, and every one of them is part of its main visual identity
// (not a long, scroll-past list), so unlike most photos on the site they load as soon as the page does rather
// than waiting for the visitor to scroll near them - unloaded panels popping into view one at a time while
// scrolling reads as a slow page even when the rest of it is instant. `priority`, used for the first panel only,
// tells the browser to fetch that one ahead of other images still competing for bandwidth at page load.
export function panelPicture(key, code, name, priority = false) {
  const P = PANEL_PHOTO[key];
  const fp = priority ? ' fetchpriority="high"' : '';
  if (!P) {
    const big = countryPhotoUrl(code, 2800);
    if (!big) return countryPicture(code, name, { cls: 'ap-img', eager: true });
    return `<figure class="ap-img is-photo" style="background-color:${countryTint(code)}"><img src="${esc(countryPhotoUrl(code, 1920))}" srcset="${esc(countryPhotoUrl(code, 960))} 960w, ${esc(countryPhotoUrl(code, 1920))} 1920w, ${esc(big)} 2800w" sizes="100vw" alt="${esc(name || code)}" decoding="async"${fp} data-fallback="${esc(countryPictureSrc(code))}"></figure>`;
  }
  return `<figure class="ap-img is-photo" style="background-color:${photoTint(P.id)}"><img src="${esc(panelPhotoUrl(P.id, 1920))}" srcset="${esc(panelPhotoUrl(P.id, 960))} 960w, ${esc(panelPhotoUrl(P.id, 1920))} 1920w, ${esc(panelPhotoUrl(P.id, 2800))} 2800w" sizes="100vw" alt="${esc(P.alt)}" style="object-position:${P.pos}" decoding="async"${fp} data-fallback="${esc(countryPictureSrc(code))}"></figure>`;
}

// Excursions: a scene that matches what the excursion is (desert, water, mountains, culture, city)
export function tourPictureSrc(t, countryCode) {
  const n = `${t.name} ${t.description || ''}`.toLowerCase(), r = hash(t.name);
  if (/city tour|old city|heritage|temple|palace|mosque|museum|souk|market|bazaar/.test(n)) return wrap((SCENE_BY_COUNTRY[countryCode] || ((x) => genericCountry(countryCode, x)))(r));
  if (/desert|safari|dune|camel/.test(n)) return wrap(sky('s', ...SKY_SETS[2]) + sunOrMoon(r) + dunes(240) + `<g transform="translate(300 238)"><rect width="90" height="30" rx="8" fill="#F4EBD8"/><rect x="14" y="-18" width="52" height="22" rx="6" fill="#F4EBD8"/><circle cx="20" cy="32" r="10" fill="#2B2B2B"/><circle cx="72" cy="32" r="10" fill="#2B2B2B"/></g>`);
  if (/cruise|dhow|boat|marina|island|snorkel|beach|sea|lake|river/.test(n)) return wrap(sky('s', ...SKY_SETS[(r % 2) * 2]) + sunOrMoon(r) + city(r, '#1C2D48', 230) + water(230) + L.dhow(320, 270, '#1B2235'));
  if (/mountain|valley|chair lift|cable|hill|glacier|pass|hunza|swat|skardu|murree|nature/.test(n)) return wrap(sky('s', ...SKY_SETS[1]) + sunOrMoon(r) + mountains(290) + water(300, '#5D8FB3', '#2F5878'));
  if (/burj|tower|top|observation|deck/.test(n)) return wrap(sky('s', ...SKY_SETS[3]) + sunOrMoon(r, true) + city(r, '#1A3155', 320) + L.burj(330, 330, '#C9D4E2'));
  if (/cultural|evening|music|show|dinner|performance/.test(n)) return wrap(`<rect width="640" height="360" fill="#1A1430"/>${[120, 320, 520].map((x, i) => `<path d="M${x} 0 L${x - 90} 300 L${x + 90} 300Z" fill="${['#E5472A', '#F2B44C', '#5B8FD9'][i]}" opacity=".18"/>`).join('')}<rect y="300" width="640" height="60" fill="#2B1E3F"/><rect x="200" y="250" width="240" height="50" rx="6" fill="#3B2A55"/>${[230, 290, 350, 410].map((x) => `<circle cx="${x}" cy="236" r="12" fill="#F4E3C6"/><rect x="${x - 10}" y="246" width="20" height="40" rx="8" fill="#F4E3C6"/>`).join('')}`);
  return countryPictureSrc(countryCode);
}
export function tourPicture(t, countryCode, { cls = 'tour-img' } = {}) {
  return `<figure class="${cls}"><img src="${esc(tourPictureSrc(t, countryCode))}" alt="${esc(t.name)}" loading="lazy"></figure>`;
}

// A logo that fails to load falls back to the airline badge
if (typeof document !== 'undefined' && !window.__airLogoFallback) {
  window.__airLogoFallback = true;
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img?.tagName !== 'IMG') return;
    // a country photograph that cannot load is replaced by its illustration
    if (img.dataset.fallback) { const f = img.dataset.fallback; img.removeAttribute('data-fallback'); img.removeAttribute('srcset'); img.src = f; img.closest('figure')?.classList.remove('is-photo'); return; }
    const box = img.closest('.air-logo');
    if (!box) return;
    box.outerHTML = airlineMarkBadge(box.dataset.code);
  }, true);
}
function airlineMarkBadge(code) {
  const c = String(code || '').toUpperCase().slice(0, 3), col = AIRLINE_COLOURS[c] || `hsl(${hash(c) % 360} 55% 32%)`;
  return `<span class="air-mark" style="--air:${col}"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M27 4 L36 4 L22 36 L9 36 Z" fill="rgba(255,255,255,.16)"/></svg><b>${esc(c)}</b></span>`;
}

// Home page: a photograph that fills a service card or the hero. `key` is a PANEL_PHOTO entry, otherwise the country's photo is used.
// `sizes` tells the browser how wide the picture is shown, so a small card never downloads the full-width file.
export function cardPicture(key, code, alt, { sizes = '100vw', cls = 'svc-img', priority = false, pos = '', video = false, poster = '' } = {}) {
  const P = PANEL_PHOTO[key];
  const url = (w) => (P ? panelPhotoUrl(P.id, w) : countryPhotoUrl(code, w));
  if (!P && !countryPhotoUrl(code)) return countryPicture(code, alt, { cls, eager: priority });
  const tint = P ? photoTint(P.id) : countryTint(code);
  const at = pos || (P && P.pos) || '';
  const pan = P && P.pan ? ['d', 't', 'm'].map((k) => `;--pw-${k}:${P.pan[k][0]};--px-${k}:${P.pan[k][1]};--pt-${k}:${P.pan[k][2]}`).join('') : '';
  const veil = P ? `${P.veil ? `;--veil:${P.veil}` : ''}${P.veilPhone ? `;--veil-m:${P.veilPhone}` : ''}` : '';
  // The clip stands in for the picture entirely (no photo underneath): skip the photo markup and its pan/min-height
  // figures (both are tuned to the photo's own composition, not the clip's), but keep the veil, which is still
  // doing the same job of keeping the title readable whatever is behind it.
  if (video === 'only') return `<figure class="${cls}" style="background-color:${tint}${veil}">${videoTag(key, { poster, only: true })}</figure>`;
  const more = P ? `${P.minH ? `;--min-h:${P.minH}` : ''}${P.minHPhone ? `;--min-h-m:${P.minHPhone}` : ''}${veil}${pan}` : '';
  if (P && P.pan) cls += ' is-pan';
  if (P && P.sizes) sizes = P.sizes;
  return `<figure class="${cls} is-photo" style="background-color:${tint}${at ? `;--pos:${at}` : ''}${more}"><img src="${esc(url(1280))}" srcset="${[640, 960, 1280, 1920, 2560].map((w) => `${esc(url(w))} ${w}w`).join(', ')}" sizes="${sizes}" alt="${esc(alt)}"${priority ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" data-fallback="${esc(countryPictureSrc(code))}">${video === true ? videoTag(key) : ''}</figure>`;
}

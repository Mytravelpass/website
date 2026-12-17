import { icon } from './icons.js';
// Small UI helpers: escaping, formatting, toasts, sheets, loading states.
import { state } from './api.js';
import { regionCurrency } from './region.js';
import { playSound } from './sound.js';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// Display currency: prices are charged in PKR; other currencies are shown as approximations (≈) at the configured rate.
// Unless the visitor picks one, it follows the country they are connecting from (USD in the United States, and so on).
export const displayCurrency = () => { try { return localStorage.getItem('mtp.currency') || regionCurrency(); } catch { return regionCurrency(); } };
export function money(amount, currency, { exact = false } = {}) {
  const cur = currency || state.config?.currency || 'PKR';
  const show = exact ? cur : displayCurrency(), rate = state.config?.fx?.rates?.[show];
  if (cur === 'PKR' && show !== 'PKR' && rate && Number.isFinite(Number(amount))) {
    try { return '≈ ' + new Intl.NumberFormat('en-GB', { style: 'currency', currency: show, maximumFractionDigits: 0 }).format(Number(amount) / rate); } catch { /* fall through to PKR */ }
  }
  try { return new Intl.NumberFormat('en-PK', { style: 'currency', currency: cur, maximumFractionDigits: cur === 'PKR' ? 0 : 2 }).format(amount); }
  catch { return `${cur} ${Number(amount).toLocaleString()}`; }
}

const pad = (n) => String(n).padStart(2, '0');
// Flight times are local airport times without a zone: never shift them.
export const time = (iso) => (iso ? iso.slice(11, 16) : '');
export function date(iso, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
}
export function dateTime(sqlOrIso) {
  if (!sqlOrIso) return '';
  const d = new Date(sqlOrIso.includes('T') ? sqlOrIso : sqlOrIso.replace(' ', 'T') + 'Z');
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
// "KHI → DXB", "KHI ⇄ DXB" (return) or "KHI → DXB → IST → KHI" (multi-city)
export function routeText(slices = []) {
  if (!slices.length) return '';
  if (slices.length === 2 && slices[1].origin === slices[0].destination && slices[1].destination === slices[0].origin) return `${slices[0].origin} ⇄ ${slices[0].destination}`;
  const codes = [slices[0].origin];
  slices.forEach((s, i) => { if (i > 0 && s.origin !== codes[codes.length - 1]) codes.push(s.origin); codes.push(s.destination); });
  return codes.join(' → ');
}
export const duration = (min) => `${Math.floor(min / 60)}h ${pad(min % 60)}m`;
export const dayDiff = (a, b) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86400000);
export function todayISO(offsetDays = 0) {
  const d = new Date(); d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Native <input type="date"> shows its text in the visitor's own browser language (not the page's), which for
// most browsers is US English - MM/DD/YYYY. Pakistan, like most of the world, writes dates dd/mm/yyyy, and there
// is no HTML attribute that changes the native picker's text (the `lang` attribute does not affect it). So we keep
// the native input (for its calendar, keyboard entry and the min/max it enforces), make its own text invisible,
// and draw our own dd/mm/yyyy label on top that stays in sync as the value changes.
//
// The label is a SIBLING of the input, never a wrapper: an earlier version wrapped the input in a <span>, which
// moved it out from under "label.field > input" and the like - the selectors that pad a field's input to clear
// its own floating label - so that padding was lost and the label and the date overlapped. Position, size, padding
// and font are all copied from the real input at runtime, since every one of them varies by page and by breakpoint
// (and a window resize can cross one) - in particular the input's own box is sometimes shorter than its <label>
// (the label stretches to match a taller neighbour), so pinning the overlay to the label's own edges would
// stretch it past the input it is supposed to sit on. Matching the input's offsetTop/Left/Width/Height instead
// of just filling the positioned ancestor keeps the overlay exactly on the input, whatever sits around it.
// Call this once after any screen that contains a date field is rendered (app.js calls it for every route).
const dmy = (iso) => { const [y, m, d] = String(iso || '').split('-'); return y && m && d && d.length === 2 ? `${d}/${m}/${y}` : ''; };
const dateFields = new Map();
function syncDateField(input, shown) {
  const cs = getComputedStyle(input);
  shown.style.left = `${input.offsetLeft}px`; shown.style.top = `${input.offsetTop}px`;
  shown.style.width = `${input.offsetWidth}px`; shown.style.height = `${input.offsetHeight}px`;
  shown.style.boxSizing = cs.boxSizing;
  shown.style.padding = `${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`;
  shown.style.fontFamily = cs.fontFamily; shown.style.fontSize = cs.fontSize;
  shown.style.fontWeight = cs.fontWeight; shown.style.letterSpacing = cs.letterSpacing; shown.style.lineHeight = cs.lineHeight;
  const t = dmy(input.value);
  shown.textContent = t || 'dd/mm/yyyy';
  shown.classList.toggle('is-empty', !t);
}
export function enhanceDateFields(root = document) {
  $$('input[type="date"]', root).forEach((input) => {
    if (input.dataset.dateFmt) return; // already enhanced
    input.dataset.dateFmt = '1';
    const parent = input.parentElement;
    if (getComputedStyle(parent).position === 'static') parent.classList.add('date-anchor');
    const shown = document.createElement('span'); shown.className = 'date-fmt'; shown.setAttribute('aria-hidden', 'true');
    input.insertAdjacentElement('afterend', shown);
    const sync = () => syncDateField(input, shown);
    input.addEventListener('input', sync);
    input.addEventListener('change', sync);
    sync();
    dateFields.set(input, shown);
  });
}
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    dateFields.forEach((shown, input) => { if (input.isConnected) syncDateField(input, shown); else dateFields.delete(input); });
  }, 150);
});

export function toast(msg, kind = 'info') {
  document.querySelectorAll('.toast').forEach((old) => old.remove());
  const t = document.createElement('div');
  t.className = `toast toast-${kind}`;
  t.setAttribute('role', 'status');
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, kind === 'error' ? 5000 : 3000);
  playSound(kind === 'success' ? 'success' : kind === 'error' ? 'error' : 'notification');
}

// Bottom sheet / modal. Returns { el, close }.
export function sheet(html, { onClose } = {}) {
  const prevFocus = document.activeElement;
  const wrap = document.createElement('div');
  wrap.className = 'sheet-backdrop';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1"><button class="sheet-close" aria-label="Close">×</button>${html}</div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const panel = wrap.querySelector('.sheet');
  requestAnimationFrame(() => { wrap.classList.add('open'); (panel.querySelector('[autofocus], input, select, textarea, button:not(.sheet-close)') || panel).focus({ preventScroll: true }); });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    wrap.classList.remove('open');
    document.body.classList.remove('no-scroll');
    document.removeEventListener('keydown', onKey, true);
    setTimeout(() => wrap.remove(), 250);
    if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus({ preventScroll: true });
    onClose && onClose();
  };
  // Escape closes; Tab is kept inside the sheet while it's open (basic focus trap).
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const focusable = [...panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', onKey, true);
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.classList.contains('sheet-close')) close(); });
  return { el: panel, close };
}

export function confirmSheet(message, { ok = 'Confirm', danger = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const s = sheet(`<p class="sheet-msg">${esc(message)}</p><div class="row gap"><button class="btn btn-ghost grow" data-no>Go Back</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'} grow" data-yes>${esc(ok)}</button></div>`,
      { onClose: () => { if (!answered) resolve(false); } });
    s.el.querySelector('[data-yes]').onclick = () => { answered = true; resolve(true); s.close(); };
    s.el.querySelector('[data-no]').onclick = () => { answered = true; resolve(false); s.close(); };
  });
}

// Disables a button and shows a spinner while an async task runs
export async function busy(btn, fn) {
  if (!btn) return fn();
  const label = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>';
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = label; }
}

export const loading = (text = 'Loading…') => `<div class="loading"><span class="spinner dark"></span><span>${esc(text)}</span></div>`;
export const empty = (title, text, action = '', ic = 'plane') => `<div class="empty"><div class="empty-icon">${icon(ic)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
export const errorBox = (msg) => `<div class="alert alert-error">${esc(msg)}</div>`;

export function formData(form) {
  const out = {};
  for (const [k, v] of new FormData(form).entries()) if (typeof v === 'string') out[k] = v.trim();
  return out;
}

export function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(new Error('Could not read the file'));
    r.readAsDataURL(file);
  });
}

// Shrinks large photos before upload (keeps PDFs as they are)
export async function prepareUpload(file) {
  if (file.size > 8 * 1024 * 1024 && !file.type.startsWith('image/')) throw new Error('File is larger than 8 MB');
  if (file.type.startsWith('image/') && file.size > 1.5 * 1024 * 1024) {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 2200 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', 0.85).split(',')[1];
    return { filename: file.name.replace(/\.\w+$/, '') + '.jpg', mime: 'image/jpeg', data };
  }
  return { filename: file.name, mime: file.type, data: await readFileAsBase64(file) };
}

export const STATUS = {
  pending_payment: ['Payment Pending', 'warn'], payment_review: ['Payment Under Verification', 'warn'], paid: ['Paid – Ticketing in Progress', 'info'],
  ticketed: ['Ticket Issued', 'ok'], cancelled: ['Cancelled', 'muted'], failed: ['Failed', 'bad'],
  awaiting_payment: ['Payment Pending', 'warn'], submitted: ['Submitted', 'info'], in_review: ['Under Review', 'info'],
  documents_required: ['Documents Required', 'warn'], processing: ['In Process', 'info'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'],
  pending: ['Pending', 'warn'], review: ['Under Verification', 'warn'],
  quote_requested: ['Quotation Pending', 'warn'], confirmed: ['Confirmed', 'ok'], issued: ['Policy Issued', 'ok'],
  package_pending: ['Awaiting Package Payment', 'warn'], in_progress: ['Arrangements in Progress', 'info'], completed: ['Completed', 'ok'],
};
// Same status, different meaning per service (e.g. "paid" for a hotel means confirmation is in progress)
const STATUS_BY_KIND = {
  hotel: { paid: ['Paid – Confirmation in Progress', 'info'] },
  insurance: { paid: ['Paid – Issuance in Progress', 'info'] },
  package: { paid: ['Paid – Under Review', 'info'], confirmed: ['Tour Confirmed', 'ok'], visa_payment_pending: ['Visa Payment Pending', 'warn'], visa_processing: ['Visa in Process', 'info'], visa_approved: ['Visa Approved – Pay Balance', 'ok'] },
  partner: { new: ['New', 'info'], reviewing: ['Under Review', 'warn'] },
};
const PAY_STATUS = { pending: ['Pending', 'warn'], review: ['Under Verification', 'warn'], paid: ['Paid', 'ok'], failed: ['Failed', 'bad'], refunded: ['Refunded', 'muted'] };
export const payBadge = (s) => { const [label, kind] = PAY_STATUS[s] || [s, 'muted']; return `<span class="badge badge-${kind}">${esc(label)}</span>`; };
export const statusLabel = (s, kind) => (STATUS_BY_KIND[kind]?.[s] || STATUS[s] || [s, 'muted'])[0];
export const badge = (s, kindOf) => { const [label, kind] = STATUS_BY_KIND[kindOf]?.[s] || STATUS[s] || [s, 'muted']; return `<span class="badge badge-${kind}">${esc(label)}</span>`; };
export const stars = (n) => (n ? `<span class="stars" role="img" aria-label="${n}-star hotel">${'★'.repeat(n)}</span>` : '');

// A location map built from plain OpenStreetMap tiles (free, no key) - no mapping library or extra script needed.
// Markup only: an empty placeholder sized by CSS. mountStaticMaps() fills it in at its real on-screen size,
// laying out tiles at their native 256px (never stretched, so they stay sharp) with a pin at the exact point.
export function staticMap(lat, lng, label = 'Location') {
  if (lat == null || lng == null) return '';
  return `<div class="static-map" data-map-lat="${lat}" data-map-lng="${lng}" role="img" aria-label="Map showing the location of ${esc(label)}"></div>
  <p class="map-attrib small muted">Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</p>`;
}

// Call once after inserting HTML from staticMap() into the page (e.g. after setting view.innerHTML).
export function mountStaticMaps(root = document) {
  $$('.static-map[data-map-lat]', root).forEach((el) => {
    const zoom = 16, tileSize = 256, n = 2 ** zoom;
    const lat = Number(el.dataset.mapLat), lng = Number(el.dataset.mapLng);
    const latRad = (lat * Math.PI) / 180;
    const xTile = ((lng + 180) / 360) * n;
    const yTile = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    const render = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      // World-pixel coordinate of the box's top-left corner, with the point centred in the box.
      const originX = xTile * tileSize - w / 2, originY = yTile * tileSize - h / 2;
      const txStart = Math.floor(originX / tileSize), txEnd = Math.floor((originX + w) / tileSize);
      const tyStart = Math.floor(originY / tileSize), tyEnd = Math.floor((originY + h) / tileSize);
      let html = '';
      for (let ty = tyStart; ty <= tyEnd; ty++) {
        if (ty < 0 || ty >= n) continue;
        for (let tx = txStart; tx <= txEnd; tx++) {
          const wrapped = ((tx % n) + n) % n; // tiles wrap around the date line
          const left = Math.round(tx * tileSize - originX), top = Math.round(ty * tileSize - originY);
          html += `<img src="https://tile.openstreetmap.org/${zoom}/${wrapped}/${ty}.png" width="${tileSize}" height="${tileSize}" style="left:${left}px;top:${top}px" alt="" loading="eager">`;
        }
      }
      html += `<div class="static-map-pin" style="left:${w / 2}px;top:${h / 2}px">${icon('pin')}</div>`;
      el.innerHTML = html;
    };
    render();
    new ResizeObserver(render).observe(el);
  });
}
export function nightsBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }
export function addDays(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

export const COUNTRIES = [
  ['PK', 'Pakistan'], ['AE', 'United Arab Emirates'], ['SA', 'Saudi Arabia'], ['GB', 'United Kingdom'], ['US', 'United States'], ['CA', 'Canada'],
  ['AF', 'Afghanistan'], ['AU', 'Australia'], ['AZ', 'Azerbaijan'], ['BD', 'Bangladesh'], ['BH', 'Bahrain'], ['CN', 'China'], ['DE', 'Germany'],
  ['EG', 'Egypt'], ['ES', 'Spain'], ['FR', 'France'], ['GR', 'Greece'], ['ID', 'Indonesia'], ['IN', 'India'], ['IQ', 'Iraq'], ['IR', 'Iran'],
  ['IT', 'Italy'], ['JO', 'Jordan'], ['JP', 'Japan'], ['KW', 'Kuwait'], ['LK', 'Sri Lanka'], ['MY', 'Malaysia'], ['NL', 'Netherlands'],
  ['NO', 'Norway'], ['NZ', 'New Zealand'], ['OM', 'Oman'], ['QA', 'Qatar'], ['SE', 'Sweden'], ['SG', 'Singapore'], ['TH', 'Thailand'],
  ['TR', 'Turkey'], ['UZ', 'Uzbekistan'], ['ZA', 'South Africa'],
];
export const countryOptions = (selected = 'PK') => COUNTRIES.map(([c, n]) => `<option value="${c}"${c === selected ? ' selected' : ''}>${esc(n)}</option>`).join('');

// ---- official page furniture: breadcrumb trail and numbered progress through a service ----
// crumbs([['Visa', '#/visa'], ['Turkey']]) → Home › Visa › Turkey (last item is the current page)
export function crumbs(items) {
  const all = [['Home', '#/'], ...items];
  return `<nav class="crumbs" aria-label="Breadcrumb"><ol>${all.map(([label, href], i) => `<li>${href && i < all.length - 1 ? `<a href="${href}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`}</li>`).join('')}</ol></nav>`;
}
const FLOWS = {
  flight: ['Select Flight', 'Passenger Details', 'Payment', 'E-Ticket Issued'],
  hotel: ['Select Hotel', 'Select Room', 'Guest Details', 'Payment'],
  insurance: ['Select Plan', 'Traveller Details', 'Payment', 'Policy Issued'],
  visa: ['Visa Requirements', 'Applicant Details', 'Supporting Documents', 'Payment'],
  package: ['Select Package', 'Traveller Details', 'Payment', 'Documents and Confirmation'],
  transport: ['Select Ticket', 'Traveller Details', 'Payment', 'Booking Confirmed'],
};
// progress('visa', 2) → "Step 2 of 4 · Applicant Details" with the four stages
export function progress(flow, n) {
  const list = FLOWS[flow] || [];
  if (!list[n - 1]) return '';
  return `<div class="progress-steps" role="group" aria-label="Application progress"><p class="ps-caption">Step ${n} of ${list.length}<span>${esc(list[n - 1])}</span></p>
    <ol>${list.map((s, i) => `<li class="${i + 1 < n ? 'done' : i + 1 === n ? 'now' : ''}"${i + 1 === n ? ' aria-current="step"' : ''}><b>${i + 1 < n ? '✓' : i + 1}</b><span>${esc(s)}</span></li>`).join('')}</ol></div>`;
}

// Reverse clock: how long a ticket or hotel price is still held. Updates every second while the element is on
// screen, turns amber in the last 5 minutes and calls onExpire once at zero.
export function countdown(el, until, onExpire) {
  if (!el) return;
  const end = typeof until === 'number' ? until : Date.parse(until);
  if (!end) return;
  const tick = () => {
    if (!document.contains(el)) { clearInterval(timer); return; }
    const left = Math.max(0, end - Date.now());
    const s = Math.floor(left / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    el.textContent = h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    el.setAttribute('datetime', `PT${s}S`);
    el.classList.toggle('clock-low', left > 0 && left < 5 * 60000);
    el.classList.toggle('clock-out', left === 0);
    if (!left) { clearInterval(timer); if (onExpire) onExpire(); }
  };
  const timer = setInterval(tick, 1000);
  tick();
}

// Trip timeline: what has happened and what comes next, from booking to the flight home.
// items: [{ title, when (text), done (bool), note }]
export function timeline(items, title = 'Your Trip Timeline') {
  const next = items.findIndex((x) => !x.done);
  return `<div class="card trip-timeline"><h4>${esc(title)}</h4><ol>${items.map((x, i) => `<li class="${x.done ? 'done' : ''} ${i === next ? 'next' : ''}">
    <span class="tl-dot" aria-hidden="true"></span><div><strong>${esc(x.title)}</strong>${x.when ? `<small>${esc(x.when)}</small>` : ''}${x.note ? `<p>${esc(x.note)}</p>` : ''}</div></li>`).join('')}</ol></div>`;
}

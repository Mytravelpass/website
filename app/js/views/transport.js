import { icon } from '../icons.js';
import { api, state } from '../api.js';
import { $, $$, esc, money, date, dateTime, todayISO, toast, sheet, busy, loading, empty, errorBox, badge, payBadge, crumbs, progress } from '../ui.js';
import { go, needLogin } from '../nav.js';

const KEY = 'tp_tsearch';
const CATEGORIES = [
  ['excursion', 'Excursions'],
  ['domestic_bus', 'Domestic Bus'],
  ['international_bus', 'International Bus'],
  ['rail', 'Rail'],
];
function defaults() { return { category: 'excursion', from: '', to: '', travelDate: todayISO(7), adult: 1, child: 0 }; }
function saved() { try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch { return null; } }
const save = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
const travellersText = (s) => { const n = s.adult + s.child; return `${n} traveller${n > 1 ? 's' : ''}${s.child ? ` (${s.child} child)` : ''}`; };

function productCard(p, s) {
  const q = new URLSearchParams({ product: p.id, date: s.travelDate, adult: s.adult, child: s.child });
  return `<div class="card plan-card">
    <div class="plan-head"><div><h3>${esc(p.name)}</h3><small>${esc(p.operator || '')}${p.classLabel ? ` · ${esc(p.classLabel)}` : ''}</small></div>
      <div class="plan-price"><strong>${money(p.priceAdult, p.currency)}</strong><small>per adult${p.duration ? ` · ${esc(p.duration)}` : ''}</small></div></div>
    <p class="plan-cover">${icon('clock', 'sm')}<span>${esc(p.frequency || '')}</span></p>
    ${p.description ? `<p class="muted small">${esc(p.description)}</p>` : ''}
    ${p.notes ? `<div class="alert alert-warn">${esc(p.notes)}</div>` : ''}
    <div class="plan-foot"><small class="muted">${esc(p.origin)}${p.origin !== p.destination ? ` → ${esc(p.destination)}` : ''}</small>
      <a class="btn btn-primary" href="#/tickets/book?${q}">Book</a></div>
  </div>`;
}

export async function home(view, _p, query) {
  const s = { ...defaults(), ...(saved() || {}) };
  if (query?.get('category') && CATEGORIES.some(([k]) => k === query.get('category'))) s.category = query.get('category');
  if (s.travelDate < todayISO()) s.travelDate = todayISO(7);
  view.innerHTML = `
  <section class="hero hero-travel">
    <div class="hero-inner">
      <span class="overline">Tickets</span>
      <h1>Excursions, Bus and Rail Tickets</h1>
      <p>Book standalone excursions, domestic and international bus routes, and rail tickets — no flight or hotel required.</p>
    </div>
  </section>
  <div class="page page-overlap">
    <div class="seg seg-tabs" role="tablist" aria-label="Ticket category">${CATEGORIES.map(([k, l]) => `<button type="button" role="tab" data-cat="${k}" class="${s.category === k ? 'on' : ''}" aria-selected="${s.category === k}">${l}</button>`).join('')}</div>
    <form class="card search-card" id="tsearch" novalidate>
      <div class="search-grid">
        <label class="field"><small>From (optional)</small><input name="from" value="${esc(s.from)}" placeholder="e.g. Lahore"></label>
        <label class="field"><small>To (optional)</small><input name="to" value="${esc(s.to)}" placeholder="e.g. Islamabad"></label>
        <label class="field"><small>Travel Date</small><input type="date" name="travelDate" value="${s.travelDate}" min="${todayISO()}" required></label>
        <button type="button" class="field-btn pax-btn" data-trav><small>Travellers</small><span id="trav-label"></span></button>
        <button class="btn btn-primary btn-lg search-go" type="submit">${icon('search')}<span>Search</span></button>
      </div>
    </form>
    <section class="section">
      <div class="section-head"><h2>Available Tickets</h2></div>
      <div id="results">${loading('Searching…')}</div>
    </section>
  </div>`;
  const form = $('#tsearch', view);
  const label = () => { $('#trav-label', view).textContent = travellersText(s); };
  const results = async () => {
    const el = $('#results', view);
    el.innerHTML = loading('Searching…');
    try {
      const q = new URLSearchParams({ category: s.category }); if (s.from) q.set('from', s.from); if (s.to) q.set('to', s.to);
      const d = await api(`/api/transport/products?${q}`);
      el.innerHTML = d.products.length ? `<div class="plan-grid">${d.products.map((p) => productCard(p, s)).join('')}</div>`
        : empty('No Tickets Available', 'No tickets match the selected route or category at the moment.', '', 'ticket');
    } catch (e) { el.innerHTML = errorBox(e.message); }
  };
  label(); results();
  $$('[data-cat]', view).forEach((b) => { b.onclick = () => { s.category = b.dataset.cat; save(s); $$('[data-cat]', view).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); }); results(); }; });
  $('[data-trav]', view).onclick = () => travellerSheet(s, () => { save(s); label(); });
  form.addEventListener('change', (e) => { if (e.target.name === 'from' || e.target.name === 'to' || e.target.name === 'travelDate') { s[e.target.name] = e.target.value; save(s); } });
  form.addEventListener('submit', (e) => { e.preventDefault(); save(s); results(); });
}

function travellerSheet(s, onDone) {
  const row = (k, label) => `<div class="stepper-row"><div><strong>${label}</strong></div><div class="stepper"><button type="button" data-dec="${k}" aria-label="Fewer ${label}">−</button><span data-val="${k}">${s[k]}</span><button type="button" data-inc="${k}" aria-label="More ${label}">+</button></div></div>`;
  const sh = sheet(`<h3>Travellers</h3>${row('adult', 'Adults')}${row('child', 'Children')}<button class="btn btn-primary block mt" data-done>Confirm</button>`, { onClose: onDone });
  sh.el.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const k = t.dataset.inc || t.dataset.dec;
    if (k) {
      const next = s[k] + (t.dataset.inc ? 1 : -1);
      if (next < 0 || (t.dataset.inc && s.adult + s.child >= 9)) return t.dataset.inc ? toast('A maximum of nine (9) travellers may be booked at a time.') : null;
      if (!t.dataset.inc && k === 'adult' && s.adult + s.child <= 1) return;
      s[k] = next;
      $$('[data-val]', sh.el).forEach((v) => { v.textContent = s[v.dataset.val]; });
    }
    if (t.dataset.done !== undefined) sh.close();
  });
}

// ---------------- Booking ----------------
const DRAFT = (k) => `tp_ticket_${k}`;
export async function book(view, _p, params) {
  const productId = Number(params.get('product'));
  const travelDate = params.get('date');
  const adult = Number(params.get('adult') || 1);
  const child = Number(params.get('child') || 0);
  const n = adult + child;
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  let p;
  try { ({ product: p } = await api(`/api/transport/products/${productId}`)); }
  catch (e) { view.innerHTML = `<div class="page">${empty('Ticket Not Available', e.message, '<a class="btn btn-primary" href="#/tickets">Return to Tickets</a>', 'ticket')}</div>`; return; }
  const total = adult * p.priceAdult + child * p.priceChild;
  const draftKey = DRAFT(params.toString());
  let dr = {};
  try { dr = JSON.parse(sessionStorage.getItem(draftKey)) || {}; } catch {}
  const u = state.user;
  const c = dr.contact || {};
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['Tickets', '#/tickets'], ['Booking']])}
    <div class="results-head"><a href="#/tickets" class="back" aria-label="Back">‹</a><div><h2>Ticket Booking</h2><small>${esc(p.name)}</small></div></div>
    ${progress('transport', 2)}
    <div class="card"><h4>${esc(p.name)}</h4>
      <p class="plan-cover">${icon('clock', 'sm')}<span>${esc(p.duration || '')}${p.frequency ? ` · ${esc(p.frequency)}` : ''}</span></p>
      <div class="kv"><span>Route</span><span>${esc(p.origin)}${p.origin !== p.destination ? ` → ${esc(p.destination)}` : ''}</span></div>
      <div class="kv"><span>Travel Date</span><span>${date(travelDate, { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
      <div class="kv"><span>Travellers</span><span>${n} (${adult} adult${adult > 1 ? 's' : ''}${child ? `, ${child} child` : ''})</span></div>
      ${p.operator ? `<div class="kv"><span>Operator</span><span>${esc(p.operator)}</span></div>` : ''}
      ${p.notes ? `<div class="alert alert-warn mt">${esc(p.notes)}</div>` : ''}
    </div>
    <form id="t-form" novalidate>
      ${Array.from({ length: n }, (_, i) => { const t = dr.travellers?.[i] || {}; const type = i < adult ? 'adult' : 'child'; return `<fieldset class="card trav" data-i="${i}" data-type="${type}"><legend>Traveller ${i + 1}${type === 'child' ? ' · Child' : ''}</legend>
        <div class="grid-2"><label class="field"><small>Given Name(s)</small><input name="firstName" value="${esc(t.firstName)}" required></label>
        <label class="field"><small>Surname</small><input name="lastName" value="${esc(t.lastName)}" required></label></div>
      </fieldset>`; }).join('')}
      <fieldset class="card"><legend>Contact Information</legend>
        <label class="field"><small>Full Name</small><input name="c_name" value="${esc(c.name || u?.name || '')}" autocomplete="name" required></label>
        <div class="grid-2"><label class="field"><small>Email Address</small><input type="email" name="c_email" value="${esc(c.email || u?.email || '')}" autocomplete="email" required></label>
        <label class="field"><small>Mobile Number</small><input type="tel" name="c_phone" value="${esc(c.phone || u?.phone || '')}" autocomplete="tel" placeholder="+92 300 1234567" required></label></div>
      </fieldset>
      <div class="paybar"><div><small>Total Amount</small><strong>${money(total, p.currency)}</strong></div>
        <button class="btn btn-primary btn-lg" type="submit">${state.user ? 'Proceed to Payment' : 'Log In to Continue'}</button></div>
    </form></div>`;

  const form = $('#t-form', view);
  const collect = () => ({
    travellers: $$('.trav', form).map((fs) => ({ firstName: fs.firstName.value.trim(), lastName: fs.lastName.value.trim(), type: fs.dataset.type })),
    contact: { name: form.c_name.value.trim(), email: form.c_email.value.trim(), phone: form.c_phone.value.trim() },
  });
  form.addEventListener('input', () => sessionStorage.setItem(draftKey, JSON.stringify(collect())));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = collect();
    sessionStorage.setItem(draftKey, JSON.stringify(data));
    if (!state.user) return needLogin();
    const missing = [...form.querySelectorAll('[required]')].find((el) => !el.value.trim());
    if (missing) { missing.focus(); return toast('Please complete all mandatory fields.', 'error'); }
    await busy(e.submitter, async () => {
      try {
        const { booking } = await api('/api/transport/bookings', { method: 'POST', body: { productId, travelDate, ...data } });
        sessionStorage.removeItem(draftKey);
        toast('Booking received. Payment is required to confirm it.', 'success');
        go(`/pay/transport/${booking.ref}`, { replace: true });
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

// ---------------- Booking detail (customer) ----------------
export async function booking(view, { ref }) {
  if (!state.user) return needLogin();
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  const { booking: t } = await api(`/api/transport/bookings/${encodeURIComponent(ref)}`);
  const longDate = (x) => date(x, { day: 'numeric', month: 'short', year: 'numeric' });
  const alerts = {
    pending_payment: 'Payment is required to confirm this booking.',
    payment_review: 'Your bank transfer is being verified.',
    paid: 'Payment received. Your booking is being confirmed.',
    confirmed: 'Your booking is confirmed.',
  };
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['My Bookings', '#/trips'], [`Ticket ${t.ref}`]])}
    <div class="results-head"><a href="#/trips" class="back" aria-label="Back">‹</a><div><h2>Ticket ${esc(t.ref)}</h2><small>Booked on ${dateTime(t.createdAt)}</small></div>${badge(t.status, 'transport')}</div>
    ${alerts[t.status] ? `<div class="alert ${t.status === 'pending_payment' ? 'alert-warn' : 'alert-info'}">${esc(alerts[t.status])}</div>` : ''}
    <div class="card"><h4>${esc(t.product.name)}</h4>
      <div class="kv"><span>Route</span><span>${esc(t.product.origin)}${t.product.origin !== t.product.destination ? ` → ${esc(t.product.destination)}` : ''}</span></div>
      <div class="kv"><span>Travel Date</span><span>${longDate(t.travelDate)}</span></div>
      ${t.product.operator ? `<div class="kv"><span>Operator</span><span>${esc(t.product.operator)}</span></div>` : ''}
    </div>
    <div class="card"><h4>Travellers</h4>${t.travellers.map((x) => `<div class="kv"><span>${esc(x.firstName)} ${esc(x.lastName)}<br><small class="muted">${x.type === 'child' ? 'Child' : 'Adult'}</small></span></div>`).join('')}</div>
    <div class="card"><h4>Payment Details</h4><div class="kv total"><span>Total Amount</span><span>${money(t.amount, t.currency)}</span></div></div>
    ${t.status === 'pending_payment' ? `<div class="paybar"><div><small>Amount Payable</small><strong>${money(t.amount, t.currency)}</strong></div><a class="btn btn-primary btn-lg" href="#/pay/transport/${t.ref}">Make Payment</a></div>` : ''}
  </div>`;
}

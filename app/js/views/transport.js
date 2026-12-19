// Excursions (excursions, attractions, cruises, events), Transfers (airport transfers, car rental, domestic and
// international bus, rail, ferry, eSIM). Each category is its own page (#/car-rental, #/rail, ...) on one shared screen;
// #/things-to-do and #/getting-around open the section on its first (or last used) category.
import { icon } from '../icons.js';
import { api, state } from '../api.js';
import { $, $$, esc, money, date, dateTime, todayISO, toast, sheet, busy, loading, empty, errorBox, badge, crumbs, progress } from '../ui.js';
import { go, needLogin } from '../nav.js';
import { region, regionCode, localFirst } from '../region.js';

const KEY = 'tp_tsearch';
let CATS = null, GROUPS = null;
async function categories() {
  if (!CATS) ({ categories: CATS, groups: GROUPS } = await api('/api/transport/categories'));
  return CATS;
}
// Warms the categories cache ahead of time (app.js calls this once, while the browser is idle, right after the
// home page first renders) so the first visit to Excursions, Transfers, Cruises, Rail, Buses or eSIM in a session
// doesn't have to wait on this request - it is already in hand by the time the visitor clicks through.
export const prefetch = categories;
// which section a category belongs to (used by My Bookings without a server call)
// the heading above each list of results, in plain words
const LIST_HEAD = { car_rental: 'Available Cars', cruise: 'Available Cruises', airport_transfer: 'Available Transfers', domestic_bus: 'Available Bus Tickets', international_bus: 'Available International Bus Tickets', rail: 'Available Rail Tickets', ferry: 'Available Ferry Tickets', esim: 'Available eSIMs' };
export const sectionOf = (category) => (['excursion', 'attraction', 'event'].includes(category) ? 'Excursions' : { cruise: 'Cruises', ferry: 'Cruises', rail: 'Rail', domestic_bus: 'Buses', international_bus: 'Buses', esim: 'eSIM' }[category] || 'Transfers');
// how a category is priced (matches the products in server/lib/transport-catalogue.js)
export const unitOf = (category) => ({ car_rental: 'vehicle_day', airport_transfer: 'vehicle', cruise: 'cabin' }[category] || 'person');
const isVehicle = (unit) => unit === 'vehicle' || unit === 'vehicle_day';

// Same arithmetic as ticketQuote() on the server, for showing totals while choosing
export function quote(p, s) {
  const unit = p.unit || 'person';
  if (isVehicle(unit)) { const q = Math.max(1, s.quantity || 1), d = unit === 'vehicle_day' ? Math.max(1, s.days || 1) : 1; return p.priceAdult * q * d; }
  if (unit === 'cabin') { const c = p.details?.cabins?.[s.cabin || 0]; return (c ? c.price : p.priceAdult) * Math.max(1, s.quantity || 1); }
  return (s.adult || 0) * p.priceAdult + (s.child || 0) * p.priceChild;
}
export function priceLabel(p) {
  if (p.unit === 'vehicle_day') return 'per vehicle per day';
  if (p.unit === 'vehicle') return 'per vehicle';
  if (p.unit === 'cabin') return 'per cabin, whole cruise';
  if (p.category === 'esim') return 'per eSIM';
  return p.priceChild === p.priceAdult ? 'per person' : 'per adult';
}
export function optionsText(o = {}, category) {
  if (o.unit === 'vehicle_day') return `${o.quantity} vehicle${o.quantity > 1 ? 's' : ''} · ${o.days} day${o.days > 1 ? 's' : ''}`;
  if (o.unit === 'vehicle') return `${o.quantity} vehicle${o.quantity > 1 ? 's' : ''}`;
  const n = (o.adult || 0) + (o.child || 0);
  if (o.unit === 'cabin') return `${o.quantity} ${o.cabinType ? o.cabinType + ' ' : ''}cabin${o.quantity > 1 ? 's' : ''} · ${n} guest${n > 1 ? 's' : ''}`;
  if (category === 'esim') return `${n} eSIM${n > 1 ? 's' : ''}`;
  return `${n} traveller${n > 1 ? 's' : ''}${o.child ? ` (${o.child} child${o.child > 1 ? 'ren' : ''})` : ''}`;
}
const routeText = (p) => (p.origin === p.destination ? p.origin : `${p.origin} → ${p.destination}`);

function defaults() { return { category: 'excursion', q: {}, travelDate: todayISO(7), adult: 1, child: 0, quantity: 1, days: 1 }; }
function saved() { try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch { return null; } }
const save = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
function countText(s) {
  const unit = unitOf(s.category);
  if (isVehicle(unit)) return optionsText({ unit, quantity: s.quantity, days: s.days });
  if (unit === 'cabin') return optionsText({ unit, quantity: s.quantity, adult: s.adult, child: s.child });
  return optionsText({ unit, adult: s.adult, child: s.child }, s.category);
}

function productCard(p, s) {
  const q = new URLSearchParams({ product: p.id, date: s.travelDate, adult: s.adult, child: s.child, quantity: s.quantity, days: s.days });
  const total = quote(p, s);
  return `<div class="card plan-card">
    <div class="plan-head"><div><h3>${esc(p.name)}</h3><small>${esc(routeText(p))}${p.classLabel ? ` · ${esc(p.classLabel)}` : ''}</small></div>
      <div class="plan-price">${p.unit === 'cabin' ? '<small>from</small>' : ''}<strong>${money(p.priceAdult, p.currency)}</strong><small>${esc(priceLabel(p))}${p.unit === 'person' && p.priceChild !== p.priceAdult && p.priceChild > 0 ? ` · child ${money(p.priceChild, p.currency)}` : ''}</small></div></div>
    <p class="plan-cover">${icon('clock', 'sm')}<span>${esc([p.duration, p.frequency].filter(Boolean).join(' · '))}</span></p>
    ${p.details?.ports ? `<p class="plan-cover cruise-ports">${icon('pin', 'sm')}<span>${esc(p.details.ports.join(' → '))}</span></p>` : ''}
    ${p.description ? `<p class="muted small">${esc(p.description)}</p>` : ''}
    ${p.notes ? `<div class="alert alert-warn">${esc(p.notes)}</div>` : ''}
    <div class="plan-foot"><small class="muted">${esc(p.operator || '')}</small>
      <span class="plan-total"><small class="muted">${esc(countText(s))}: </small>${p.unit === 'cabin' ? '<small class="muted">from </small>' : ''}<strong>${money(total, p.currency)}</strong></span>
      <a class="btn btn-primary" href="#/tickets/book?${q}">Book</a></div>
  </div>`;
}

export async function home(view, _p, query) {
  view.innerHTML = `<div class="page">${loading()}</div>`;
  const all = await categories();
  const s = { ...defaults(), ...(saved() || {}) };
  const route = { '/tickets': '/things-to-do', '/transport': '/getting-around' }[view.dataset.route] || view.dataset.route; // earlier addresses
  const byPath = all.find((c) => c.path === route);
  const byQuery = all.find((c) => c.key === query?.get('category'));
  const group = GROUPS.find((g) => g.path === route) || GROUPS.find((g) => g.key === (byPath || byQuery)?.group) || GROUPS[0];
  const cats = all.filter((c) => c.group === group.key);
  s.category = (byPath || (byQuery?.group === group.key && byQuery) || cats.find((c) => c.key === s.category) || cats[0]).key;
  const cat = cats.find((c) => c.key === s.category);
  // car rental must always be booked at least 24 hours before pick-up; every other category can be booked from today
  const minDate = cat.key === 'car_rental' ? todayISO(1) : todayISO();
  if (!s.travelDate || s.travelDate < minDate) s.travelDate = cat.key === 'car_rental' ? todayISO(8) : todayISO(7);
  // the search words belong to one category: a city typed for attractions must not empty the cruise list
  s.q = s.q || {};
  const text = s.q[cat.key] || (s.q[cat.key] = { city: '', from: '', to: '' });
  const unit = unitOf(cat.key);
  view.innerHTML = `
  <section class="hero hero-travel">
    <div class="hero-inner">
      <span class="overline">${esc(group.label)}</span>
      <h1>${esc(cat.title)}</h1>
      <p>${esc(cat.note)}</p>
    </div>
  </section>
  <div class="page page-overlap">
    <form class="card search-card" id="tsearch" novalidate>
      <div class="chips ticket-cats" role="tablist" aria-label="${esc(group.label)}"${cats.length < 2 ? ' hidden' : ''}>${cats.map((c) => `<a class="chip ${c.key === cat.key ? 'active' : ''}" role="tab" aria-selected="${c.key === cat.key}" href="#${c.path}">${icon(c.icon, 'sm')} ${esc(c.label)}</a>`).join('')}</div>
      <div class="search-grid ticket-grid">
        ${cat.search === 'route'
          ? `<label class="field"><small>From</small><input name="from" value="${esc(text.from)}" placeholder="Any city"></label>
             <label class="field"><small>To</small><input name="to" value="${esc(text.to)}" placeholder="Any city"></label>`
          : `<label class="field"><small>${esc(cat.searchLabel || (cat.key === 'esim' ? 'Country' : 'City'))}</small><input name="city" value="${esc(text.city)}" placeholder="${cat.key === 'esim' ? 'Any country' : cat.key === 'cruise' ? 'Any port' : 'Any city'}"></label>`}
        <label class="field"><small>${esc(cat.dateLabel)}</small><input type="date" name="travelDate" value="${s.travelDate}" min="${minDate}" required></label>
        <button type="button" class="field-btn pax-btn" data-count><small>${isVehicle(unit) ? (unit === 'vehicle_day' ? 'Vehicles and Days' : 'Vehicles') : unit === 'cabin' ? 'Cabins and Guests' : cat.key === 'esim' ? 'eSIMs' : 'Travellers'}</small><span id="count-label"></span></button>
        <button class="btn btn-primary btn-lg search-go" type="submit">${icon('search')}<span>Search</span></button>
      </div>
      ${cat.key === 'car_rental' ? '<p class="muted small">Car rental must be booked at least 24 hours before pick-up.</p>' : ''}
    </form>
    <section class="section">
      <div class="section-head"><h2>${esc(LIST_HEAD[cat.key] || 'Available ' + cat.label)}. <span class="h2-more">Taxes and charges included.</span></h2></div>
      <div id="results">${loading('Searching…')}</div>
    </section>
  </div>`;
  const form = $('#tsearch', view);
  const label = () => { $('#count-label', view).textContent = countText(s); };
  const results = async () => {
    const el = $('#results', view);
    el.innerHTML = loading('Searching…');
    try {
      const q = new URLSearchParams({ category: cat.key });
      const asked = cat.search === 'route' ? [text.from, text.to].filter(Boolean).join(' to ') : text.city;
      if (cat.search === 'route') { if (text.from) q.set('from', text.from); if (text.to) q.set('to', text.to); } else if (text.city) q.set('city', text.city);
      let d = await api(`/api/transport/products?${q}`);
      let none = '';
      if (!d.products.length && asked) { // nothing for that search: say so and show everything rather than an empty page
        d = await api(`/api/transport/products?category=${cat.key}`);
        if (d.products.length) none = `<div class="alert alert-info">Nothing found for \u201c${esc(asked)}\u201d yet. Here is everything available in ${esc(cat.label)}.</div>`;
      }
      const list = localFirst(d.products), local = list.filter((p) => p.countries?.includes(regionCode())).length;
      el.innerHTML = list.length ? `${none}${local && local < list.length && region().name ? `<p class="muted small local-note">${icon('pin', 'sm')} Options in ${esc(region().name)} are shown first.</p>` : ''}<div class="plan-grid">${list.map((p) => productCard(p, s)).join('')}</div>`
        : empty(`No ${cat.label} Found`, 'Nothing matches that search yet. Try another city, or clear the search to see everything available.', '', cat.icon);
    } catch (e) { el.innerHTML = errorBox(e.message); }
  };
  label(); save(s); results();
  // on a phone the category row scrolls sideways: bring the chosen one into view
  { const row = $('.ticket-cats', view), on = $('.ticket-cats .chip.active', view); if (row && on) row.scrollLeft = Math.max(0, on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2); }
  $('[data-count]', view).onclick = () => countSheet(s, unit, cat, () => { save(s); label(); results(); });
  form.addEventListener('change', (e) => {
    const n = e.target.name;
    if (['from', 'to', 'city'].includes(n)) text[n] = e.target.value.trim();
    else if (n === 'travelDate') {
      if (e.target.value < minDate) { e.target.value = minDate; toast(cat.key === 'car_rental' ? 'Car rental must be booked at least 24 hours before pick-up.' : 'Please select a date from today onwards.'); }
      s.travelDate = e.target.value;
    }
    save(s);
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); ['from', 'to', 'city'].forEach((n) => { if (form[n]) text[n] = form[n].value.trim(); }); if (s.travelDate < minDate) s.travelDate = minDate; save(s); results(); });
}

function countSheet(s, unit, cat, onDone) {
  const row = (k, lab, hint = '') => `<div class="stepper-row"><div><strong>${lab}</strong>${hint ? `<small>${hint}</small>` : ''}</div><div class="stepper"><button type="button" data-dec="${k}" aria-label="Fewer ${lab}">−</button><span data-val="${k}">${s[k]}</span><button type="button" data-inc="${k}" aria-label="More ${lab}">+</button></div></div>`;
  const rows = isVehicle(unit)
    ? row('quantity', 'Vehicles', 'Check the passenger limit on each vehicle') + (unit === 'vehicle_day' ? row('days', 'Days') : '')
    : unit === 'cabin' ? row('quantity', 'Cabins', 'Most cabins sleep 2; balconies 3, suites 4') + row('adult', 'Adults', 'Aged 12 and over') + row('child', 'Children', 'Aged 2 to 11')
    : cat.key === 'esim' ? row('adult', 'eSIMs', 'One for each phone') : row('adult', 'Adults', 'Aged 12 and over') + row('child', 'Children', 'Aged 2 to 11');
  const max = { adult: 9, child: 8, quantity: 5, days: 30 };
  const sh = sheet(`<h3>${isVehicle(unit) ? 'Vehicles' : unit === 'cabin' ? 'Cabins and Guests' : cat.key === 'esim' ? 'eSIMs' : 'Travellers'}</h3>${rows}<button class="btn btn-primary block mt" data-done>Confirm</button>`, { onClose: onDone });
  sh.el.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const k = t.dataset.inc || t.dataset.dec;
    if (k) {
      const next = s[k] + (t.dataset.inc ? 1 : -1);
      const min = k === 'child' ? 0 : 1;
      if (next < min) return;
      if (next > max[k] || (['adult', 'child'].includes(k) && t.dataset.inc && s.adult + s.child >= 9)) return toast(k === 'days' ? 'Car rental can be booked for up to 30 days.' : k === 'quantity' ? `Up to five (5) ${unit === 'cabin' ? 'cabins' : 'vehicles'} can be booked at a time.` : 'Up to nine (9) can be booked at a time.');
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
  const int = (k, d, lo, hi) => Math.min(hi, Math.max(lo, Math.floor(Number(params.get(k))) || d));
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  let p;
  try { ({ product: p } = await api(`/api/transport/products/${productId}`)); }
  catch (e) { view.innerHTML = `<div class="page">${empty('Ticket Not Available', e.message, '<a class="btn btn-primary" href="#/things-to-do">See Excursions</a>', 'ticket')}</div>`; return; }
  // car rental must always be booked at least 24 hours before pick-up; every other category can be booked from today
  const minDate = p.category === 'car_rental' ? todayISO(1) : todayISO();
  const travelDate = params.get('date') && params.get('date') >= minDate ? params.get('date') : (p.category === 'car_rental' ? todayISO(8) : todayISO(7));
  const cats = await categories();
  const cat = cats.find((c) => c.key === p.category) || { label: sectionOf(p.category), path: '/things-to-do', dateLabel: 'Date' };
  const group = GROUPS.find((g) => g.key === cat.group) || GROUPS[0];
  // one booking screen serves both sections: highlight the section this ticket belongs to
  $$('.tabbar a, .topnav a').forEach((a) => a.classList.toggle('active', a.dataset.tab === group.key));
  $$('.subnav a').forEach((a) => a.classList.toggle('active', a.dataset.sub === group.path));
  const vehicle = isVehicle(p.unit);
  const s = { adult: int('adult', 1, 1, 9), child: int('child', 0, 0, 8), quantity: int('quantity', 1, 1, 5), days: int('days', 1, 1, 30) };
  if (!vehicle && s.adult + s.child > 9) s.child = 9 - s.adult;
  // cruises: start on the lowest-priced cabin type that sleeps everyone in the chosen number of cabins
  const cabins = p.details?.cabins || [];
  const guests = s.adult + s.child;
  if (p.unit === 'cabin') { const fit = cabins.findIndex((c) => c.guests * s.quantity >= guests); s.cabin = fit >= 0 ? fit : cabins.length - 1; }
  const total = quote(p, s);
  const people = vehicle ? [{ type: 'adult', label: 'Lead Passenger' }]
    : Array.from({ length: s.adult + s.child }, (_, i) => ({ type: i < s.adult ? 'adult' : 'child', label: p.category === 'esim' ? `eSIM ${i + 1} · Holder` : `${p.unit === 'cabin' ? 'Guest' : 'Traveller'} ${i + 1}${i >= s.adult ? ' · Child' : ''}` }));
  const draftKey = DRAFT(params.toString());
  let dr = {};
  try { dr = JSON.parse(sessionStorage.getItem(draftKey)) || {}; } catch {}
  const u = state.user;
  const c = dr.contact || {};
  view.innerHTML = `<div class="page narrow">
    ${crumbs([[group.label, `#${group.path}`], ...(cat.label === group.label ? [] : [[cat.label, `#${cat.path}`]]), ['Booking']])}
    <div class="results-head"><a href="#${cat.path}" class="back" aria-label="Back">‹</a><div><h2>${esc(cat.one || cat.label)} Booking</h2><small>${esc(p.name)}</small></div></div>
    ${progress('transport', 2)}
    <div class="card"><h4>${esc(p.name)}</h4>
      <p class="plan-cover">${icon('clock', 'sm')}<span>${esc([p.duration, p.frequency].filter(Boolean).join(' · '))}</span></p>
      <div class="kv"><span>${p.origin === p.destination ? 'Location' : 'Route'}</span><span>${esc(routeText(p))}</span></div>
      ${p.classLabel ? `<div class="kv"><span>Type</span><span>${esc(p.classLabel)}</span></div>` : ''}
      <div class="kv"><span>${esc(cat.dateLabel)}</span><span>${date(travelDate, { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
      ${p.details?.ports ? `<div class="kv"><span>Itinerary</span><span>${esc(p.details.ports.join(' → '))}</span></div>` : ''}
      <div class="kv"><span>Booking For</span><span id="booking-for">${esc(optionsText({ unit: p.unit, ...s, cabinType: cabins[s.cabin]?.type }, p.category))}</span></div>
      ${p.unit === 'cabin' ? '' : `<div class="kv"><span>Price</span><span>${money(p.priceAdult, p.currency)} ${esc(priceLabel(p))}</span></div>`}
      ${p.notes ? `<div class="alert alert-warn mt">${esc(p.notes)}</div>` : ''}
    </div>
    <form id="t-form" novalidate>
      ${p.unit === 'cabin' ? `<fieldset class="card"><legend>Cabin Type</legend><p class="hint">Price per cabin for the whole ${esc(String(p.details.nights))}-night cruise. ${s.quantity > 1 ? `You are booking ${s.quantity} cabins.` : ''}</p>
        ${cabins.map((c, i) => `<label class="card method cabin-opt"><input type="radio" name="cabin" value="${i}" ${i === s.cabin ? 'checked' : ''} ${c.guests * s.quantity < guests ? 'disabled' : ''}>
          <div><strong>${esc(c.type)}</strong><small>${esc(c.note)} · sleeps up to ${c.guests}${c.guests * s.quantity < guests ? ' (too small for your group)' : ''}</small></div><span class="price">${money(c.price, p.currency)}</span></label>`).join('')}
      </fieldset>` : ''}
      ${people.map((x, i) => { const t = dr.travellers?.[i] || {}; return `<fieldset class="card trav" data-type="${x.type}"><legend>${esc(x.label)}</legend>
        <p class="hint">${p.category === 'esim' ? 'The name of the person who will use this eSIM.' : 'Enter names exactly as they appear in the passport or CNIC.'}</p>
        <div class="grid-2"><label class="field"><small>Given Name(s)</small><input name="firstName" value="${esc(t.firstName)}" required></label>
        <label class="field"><small>Surname</small><input name="lastName" value="${esc(t.lastName)}" required></label></div>
      </fieldset>`; }).join('')}
      <fieldset class="card"><legend>Contact Information</legend><p class="hint">Your tickets and booking confirmation will be sent to these details.</p>
        <label class="field"><small>Full Name</small><input name="c_name" value="${esc(c.name || u?.name || '')}" autocomplete="name" required></label>
        <div class="grid-2"><label class="field"><small>Email Address</small><input type="email" name="c_email" value="${esc(c.email || u?.email || '')}" autocomplete="email" required></label>
        <label class="field"><small>Mobile Number</small><input type="tel" name="c_phone" value="${esc(c.phone || u?.phone || '')}" autocomplete="tel" placeholder="With country code" required></label></div>
      </fieldset>
      <div class="paybar"><div><small>Total Amount</small><strong id="t-total">${money(total, p.currency)}</strong></div>
        <button class="btn btn-primary btn-lg" type="submit">${state.user ? 'Proceed to Payment' : 'Log In to Continue'}</button></div>
    </form></div>`;

  const form = $('#t-form', view);
  const collect = () => ({
    travellers: $$('.trav', form).map((fs) => ({ firstName: fs.querySelector('[name=firstName]').value.trim(), lastName: fs.querySelector('[name=lastName]').value.trim(), type: fs.dataset.type })),
    contact: { name: form.c_name.value.trim(), email: form.c_email.value.trim(), phone: form.c_phone.value.trim() },
  });
  form.addEventListener('input', () => { try { sessionStorage.setItem(draftKey, JSON.stringify(collect())); } catch {} });
  form.addEventListener('change', (e) => {
    if (e.target.name !== 'cabin') return;
    s.cabin = Number(e.target.value);
    $('#t-total', view).textContent = money(quote(p, s), p.currency);
    $('#booking-for', view).textContent = optionsText({ unit: p.unit, ...s, cabinType: cabins[s.cabin]?.type }, p.category);
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = collect();
    try { sessionStorage.setItem(draftKey, JSON.stringify(data)); } catch {}
    if (!state.user) return needLogin();
    const missing = [...form.querySelectorAll('[required]')].find((el) => !el.value.trim());
    if (missing) { missing.focus(); return toast('Please complete all mandatory fields.', 'error'); }
    await busy(e.submitter, async () => {
      try {
        const { booking } = await api('/api/transport/bookings', { method: 'POST', body: { productId, travelDate, quantity: s.quantity, days: s.days, cabin: s.cabin, ...data } });
        try { sessionStorage.removeItem(draftKey); } catch {}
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
  const cats = await categories();
  const cat = cats.find((c) => c.key === t.product.category) || { label: 'Ticket', dateLabel: 'Date' };
  const longDate = (x) => date(x, { day: 'numeric', month: 'short', year: 'numeric' });
  const alerts = {
    pending_payment: 'Payment is required to confirm this booking.',
    payment_review: 'Your payment is being verified.',
    confirmed: 'Payment received. Your booking is confirmed; tickets and vouchers will appear here.',
  };
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['My Bookings', '#/trips'], [`${cat.one || cat.label} ${t.ref}`]])}
    <div class="results-head"><a href="#/trips" class="back" aria-label="Back">‹</a><div><h2>${esc(cat.one || cat.label)} ${esc(t.ref)}</h2><small>Booked on ${dateTime(t.createdAt)}</small></div>${badge(t.status, 'transport')}</div>
    ${alerts[t.status] ? `<div class="alert ${t.status === 'pending_payment' ? 'alert-warn' : 'alert-info'}">${esc(alerts[t.status])}</div>` : ''}
    <div class="card"><h4>${esc(t.product.name)}</h4>
      <div class="kv"><span>${t.product.origin === t.product.destination ? 'Location' : 'Route'}</span><span>${esc(routeText(t.product))}</span></div>
      <div class="kv"><span>${esc(cat.dateLabel)}</span><span>${longDate(t.travelDate)}</span></div>
      ${t.product.ports ? `<div class="kv"><span>Itinerary</span><span>${esc(t.product.ports.join(' → '))}</span></div>` : ''}
      <div class="kv"><span>Booking For</span><span>${esc(optionsText(t.options, t.product.category))}</span></div>
      ${t.product.operator ? `<div class="kv"><span>Operator</span><span>${esc(t.product.operator)}</span></div>` : ''}
      ${t.product.notes ? `<div class="alert alert-warn mt">${esc(t.product.notes)}</div>` : ''}
    </div>
    <div class="card"><h4>${isVehicle(t.options?.unit) ? 'Lead Passenger' : t.options?.unit === 'cabin' ? 'Guests' : 'Travellers'}</h4>${t.travellers.map((x) => `<div class="kv"><span>${esc(x.firstName)} ${esc(x.lastName)}</span><span class="muted">${x.type === 'child' ? 'Child' : isVehicle(t.options?.unit) ? '' : 'Adult'}</span></div>`).join('')}</div>
    <div class="card"><h4>Payment Details</h4><div class="kv total"><span>Total Amount</span><span>${money(t.amount, t.currency)}</span></div></div>
    ${t.status === 'pending_payment' ? '<button class="link danger block-center" id="cancel-t">Withdraw Booking</button>' : ''}
    ${t.status === 'pending_payment' ? `<div class="paybar"><div><small>Amount Payable</small><strong>${money(t.amount, t.currency)}</strong></div><a class="btn btn-primary btn-lg" href="#/pay/transport/${t.ref}">Make Payment</a></div>` : ''}
  </div>`;
  $('#cancel-t', view)?.addEventListener('click', async (e) => {
    await busy(e.target, async () => {
      try { await api(`/api/transport/bookings/${t.ref}/cancel`, { method: 'POST' }); toast('The booking has been withdrawn.'); booking(view, { ref }); }
      catch (err) { toast(err.message, 'error'); }
    });
  });
}

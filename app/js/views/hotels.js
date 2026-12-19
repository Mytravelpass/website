import { icon } from '../icons.js';
import { hotelImage, hotelGallery } from '../art.js';
import { api, state, openFile } from '../api.js';
import { $, $$, esc, money, date, dateTime, todayISO, addDays, nightsBetween, toast, sheet, busy, loading, empty, errorBox, badge, payBadge, stars, confirmSheet, crumbs, progress, countdown, staticMap, mountStaticMaps, enhanceDateFields } from '../ui.js';
import { go, needLogin } from '../nav.js';
import { addRecent, getRecents, clearRecents } from '../recents.js';

const SEARCH_KEY = 'tp_hsearch';
const POPULAR = [['LON', 'London', 'United Kingdom'], ['NYC', 'New York', 'United States'], ['TOR', 'Toronto', 'Canada'], ['PAR', 'Paris', 'France'], ['ROM', 'Rome', 'Italy'], ['BCN', 'Barcelona', 'Spain'], ['IST', 'Istanbul', 'Turkey'], ['DXB', 'Dubai', 'United Arab Emirates']];
const cityCache = new Map();
let lastSearch = null;
let searchCtrl = null;

function defaults() {
  return { city: { code: 'NYC', city: 'New York', country: 'United States' }, checkIn: todayISO(14), checkOut: todayISO(18), rooms: 1, adults: 2, children: 0, childAges: [] };
}
function saved() { try { return JSON.parse(sessionStorage.getItem(SEARCH_KEY)) || null; } catch { return null; } }
const save = (s) => { try { sessionStorage.setItem(SEARCH_KEY, JSON.stringify(s)); } catch {} };
const guestsText = (q) => {
  const g = (q.adults + q.children) * q.rooms;
  return `${q.rooms}\u00a0room${q.rooms > 1 ? 's' : ''} · ${g}\u00a0guest${g > 1 ? 's' : ''}`; // non-breaking inside each part, so a narrow box breaks at the dot
};
const toQuery = (s) => new URLSearchParams({ city: s.city.code, checkIn: s.checkIn, checkOut: s.checkOut, rooms: s.rooms, adults: s.adults, children: s.children, ages: s.childAges.slice(0, s.children).join('.') });

// ---------------- Search ----------------
export async function home(view) {
  const s = { ...defaults(), ...(saved() || {}) };
  if (s.checkIn < todayISO()) { s.checkIn = todayISO(14); s.checkOut = todayISO(18); }
  view.innerHTML = `
  <section class="hero hero-travel">
    <div class="hero-inner">
      <span class="overline">Hotel Reservation Service</span>
      <h1>Search and Reserve Hotels</h1>
      <p>Choose the room. We show its rate, meal plan and cancellation terms in full, and confirm it with the hotel.</p>
    </div>
  </section>
  <div class="page page-overlap">
    <form class="card search-card" id="hsearch" novalidate>
      <div class="search-grid">
        <button type="button" class="field-btn dest-btn" data-city><small>Destination</small><strong>${esc(s.city.city)}</strong><span>${esc(s.city.country)}</span></button>
        <div class="dates">
          <label class="field"><small>Check-in Date</small><input type="date" name="checkIn" value="${s.checkIn}" min="${todayISO()}" required></label>
          <label class="field"><small>Check-out Date</small><input type="date" name="checkOut" value="${s.checkOut}" min="${addDays(s.checkIn, 1)}" required></label>
        </div>
        <button type="button" class="field-btn pax-btn" data-occ><small>Rooms & Guests</small><span id="occ-label"></span></button>
        <button class="btn btn-primary btn-lg search-go" type="submit">${icon('search')}<span>Search Hotels</span></button>
      </div>
      <p class="muted small nights-note" id="nights-note"></p>
    </form>

    ${getRecents('hotels').length ? `<section class="section">
      <div class="section-head"><h2>Recently Searched.</h2><button type="button" class="link small" id="clear-recent">Clear</button></div>
      <div class="routes">${getRecents('hotels').map((r, i) => `<button type="button" class="route" data-recent="${i}" aria-label="Search ${esc(r.label)}">
        <span class="r-main"><span class="r-cities">${esc(r.label)}</span><span class="r-codes">${esc(r.sub)}</span></span>
        <span class="r-go">${icon('clock', 'sm')}<span aria-hidden="true">→</span></span>
      </button>`).join('')}</div>
    </section>` : ''}

    <section class="section">
      <div class="section-head"><h2>Popular Destinations. <span class="h2-more">Rates for your dates.</span></h2></div>
      <div class="routes">${POPULAR.map(([code, city, country]) => `<button type="button" class="route" data-dest="${code}" aria-label="Search hotels in ${esc(city)}">
        <span class="r-main"><span class="r-cities">${esc(city)}</span><span class="r-codes">${esc(country)}</span></span>
        <span class="r-go">View Hotels<span aria-hidden="true">→</span></span></button>`).join('')}</div>
    </section>


    <section class="section features">
      <div><span class="fi">${icon('lock')}</span><h4>Secure Payment Processing</h4><p>Payments may be made by card or bank transfer. Card details are entered on a secure payment page and are not stored by My Travel Pass.</p></div>
      <div><span class="fi">${icon('check')}</span><h4>Confirmed Reservations</h4><p>Reservations are confirmed with the hotel upon receipt of payment. The hotel confirmation number and voucher are provided under My Bookings.</p></div>
      <div><span class="fi">${icon('doc')}</span><h4>Cancellation Terms Up Front</h4><p>Every room shows whether it can be cancelled free of charge, and until when, before you choose.</p></div>
    </section>
  </div>`;

  const form = $('#hsearch', view);
  const label = () => {
    $('#occ-label', view).textContent = guestsText(s);
    const n = nightsBetween(s.checkIn, s.checkOut);
    $('#nights-note', view).textContent = n > 0 ? `Duration of stay: ${n} night${n > 1 ? 's' : ''}` : '';
  };
  label();
  form.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'checkIn') {
      s.checkIn = t.value;
      form.checkOut.min = addDays(s.checkIn, 1);
      if (s.checkOut <= s.checkIn) { s.checkOut = addDays(s.checkIn, 3); form.checkOut.value = s.checkOut; }
    }
    if (t.name === 'checkOut') s.checkOut = t.value;
    save(s); label();
  });
  $('[data-city]', view).onclick = () => pickCity((c) => { s.city = c; save(s); home(view); });
  $('[data-occ]', view).onclick = () => occupancySheet(s, () => { save(s); label(); });
  $$('[data-dest]', view).forEach((b) => { b.onclick = () => {
    const [code, city, country] = POPULAR.find((p) => p[0] === b.dataset.dest);
    s.city = { code, city, country }; save(s);
    addRecent('hotels', { label: city, sub: `${date(s.checkIn)} – ${date(s.checkOut)}`, href: `#/hotels/results?${toQuery(s)}` });
    go(`/hotels/results?${toQuery(s)}`);
  }; });
  $$('[data-recent]', view).forEach((b) => { b.onclick = () => go(getRecents('hotels')[Number(b.dataset.recent)].href); });
  $('#clear-recent', view)?.addEventListener('click', () => { clearRecents('hotels'); home(view); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!s.checkIn || !s.checkOut) return toast('Please select the check-in and check-out dates.', 'error');
    if (s.checkOut <= s.checkIn) return toast('The check-out date must be after the check-in date.', 'error');
    if (nightsBetween(s.checkIn, s.checkOut) > 30) return toast('A maximum stay of thirty (30) nights can be reserved at a time. For a longer stay, please make a second reservation.', 'error');
    save(s);
    addRecent('hotels', { label: s.city.city, sub: `${date(s.checkIn)} – ${date(s.checkOut)}`, href: `#/hotels/results?${toQuery(s)}` });
    go(`/hotels/results?${toQuery(s)}`);
  });
  enhanceDateFields(view); // the redraws above call home(view) directly, without going through the router
}

function pickCity(onPick) {
  const s = sheet(`<h3>Select Destination</h3><input class="input" type="search" placeholder="Enter city or country" aria-label="Search destinations"><div class="airport-list"></div>`);
  const input = $('input', s.el), list = $('.airport-list', s.el);
  let t, seq = 0;
  const search = async () => {
    const q = input.value.trim().toLowerCase();
    const mine = ++seq;
    try {
      const res = cityCache.get(q) || (await api(`/api/hotels/cities?q=${encodeURIComponent(q)}`)).cities;
      cityCache.set(q, res);
      if (mine !== seq) return;
      list.innerHTML = res.map((c) => `<button type="button" class="airport" data-code="${c.code}"><strong>${esc(c.city)}</strong><small>${esc(c.country)}</small></button>`).join('') || '<p class="muted pad">No matching destination was found.</p>';
      $$('.airport', list).forEach((b) => { b.onclick = () => { const c = res.find((x) => x.code === b.dataset.code); onPick({ code: c.code, city: c.city, country: c.country }); s.close(); }; });
    } catch (e) { list.innerHTML = errorBox(e.message); }
  };
  $('a', s.el).addEventListener('click', () => s.close());
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(search, 150); });
  search();
  setTimeout(() => input.focus(), 250);
}

function occupancySheet(s, onDone) {
  const row = (k, label, hint) => `<div class="stepper-row"><div><strong>${label}</strong><small>${hint}</small></div><div class="stepper"><button type="button" data-dec="${k}" aria-label="Fewer ${label}">−</button><span data-val="${k}">${s[k]}</span><button type="button" data-inc="${k}" aria-label="More ${label}">+</button></div></div>`;
  const ages = () => Array.from({ length: s.children }, (_, i) => `<label class="field"><small>Age of Child ${i + 1}</small><select data-age="${i}">${Array.from({ length: 18 }, (_, a) => `<option value="${a}" ${Number(s.childAges[i] ?? 8) === a ? 'selected' : ''}>${a} year${a === 1 ? '' : 's'}</option>`).join('')}</select></label>`).join('');
  const sh = sheet(`<h3>Rooms & Guests</h3>${row('rooms', 'Rooms', 'Maximum 4 rooms')}${row('adults', 'Adults per room', '18+ years')}${row('children', 'Children per room', '0–17 years')}
    <div class="grid-2 mt" id="ages">${ages()}</div>
    <p class="muted small">The same occupancy applies to each room. For different room combinations, please make a separate reservation for each.</p>
    <button class="btn btn-primary block mt" data-done>Confirm</button>`, { onClose: onDone });
  const limits = { rooms: [1, 4], adults: [1, 4], children: [0, 3] };
  sh.el.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const k = t.dataset.inc || t.dataset.dec;
    if (k) {
      const next = s[k] + (t.dataset.inc ? 1 : -1);
      if (next < limits[k][0] || next > limits[k][1]) return;
      s[k] = next;
      while (s.childAges.length < s.children) s.childAges.push(8);
      $$('[data-val]', sh.el).forEach((v) => { v.textContent = s[v.dataset.val]; });
      if (k === 'children') $('#ages', sh.el).innerHTML = ages();
    }
    if (t.dataset.done !== undefined) sh.close();
  });
  sh.el.addEventListener('change', (e) => { if (e.target.dataset.age) s.childAges[Number(e.target.dataset.age)] = Number(e.target.value); });
}

// ---------------- Results ----------------
const skeletons = (n) => Array.from({ length: n }, () => `<div class="card hotel-card skeleton" aria-hidden="true"><div class="hc-main"><div class="sk sk-line w60"></div><div class="sk sk-line w40"></div><div class="sk sk-line w30"></div></div><div class="hc-price"><div class="sk sk-block"></div></div></div>`).join('');

export function hotelCard(h, nights) {
  return `<a class="card hotel-card" href="#/hotel/${h.id}">
    ${hotelImage(h, { cls: 'hc-img' })}
    <div class="hc-main">
      <div class="hc-head"><h3>${esc(h.name)}</h3>${stars(h.stars)}</div>
      <p class="hc-loc">${icon('pin', 'sm')}<span>${esc(h.area ? `${h.area}, ${h.city}` : h.city)}${h.distance ? ` · ${esc(h.distance)}` : ''}</span></p>
      <div class="hc-tags">${(h.boards || []).map((b) => `<span class="tag">${esc(b)}</span>`).join('')}${h.freeCancellation ? '<span class="badge badge-ok">Free Cancellation</span>' : ''}</div>
      ${h.amenities?.length ? `<p class="hc-amen">${esc(h.amenities.slice(0, 4).join(' · '))}</p>` : ''}
    </div>
    <div class="hc-price"><small>From</small><strong>${money(h.minPrice, h.currency)}</strong><small>Total for ${nights} night${nights > 1 ? 's' : ''}</small><span class="btn btn-primary btn-sm">View Rooms</span></div>
  </a>`;
}

export async function results(view, _p, params, alive) {
  const q = {
    city: params.get('city'), checkIn: params.get('checkIn'), checkOut: params.get('checkOut'),
    rooms: Number(params.get('rooms') || 1), adults: Number(params.get('adults') || 2), children: Number(params.get('children') || 0),
    childAges: (params.get('ages') || '').split('.').filter((x) => x !== '').map(Number),
  };
  if (!q.city || !q.checkIn || !q.checkOut) return go('/hotels', { replace: true }); // opened without a search
  const key = params.toString();
  const nights = nightsBetween(q.checkIn, q.checkOut);
  const cityName = (saved()?.city?.code === q.city ? saved().city.city : null) || POPULAR.find((p) => p[0] === q.city)?.[1] || q.city;
  view.innerHTML = `<div class="page">
    ${crumbs([['Hotels', '#/hotels'], ['Search Results']])}
    <div class="results-head">
      <a href="#/hotels" class="back" aria-label="Modify search">‹</a>
      <div><h2 id="hcity">${esc(cityName)}</h2><small>${date(q.checkIn)} – ${date(q.checkOut)} · ${nights} night${nights > 1 ? 's' : ''} · ${guestsText(q)}</small></div>
      <a href="#/hotels" class="btn btn-ghost btn-sm">Modify Search</a>
    </div>
    ${progress('hotel', 1)}
    <div class="chips sticky-chips" id="hsort">
      <button class="chip active" data-sort="price">Lowest Price</button><button class="chip" data-sort="stars">Highest Star Rating</button><button class="chip" data-sort="dist">Nearest</button>
      <button class="chip" data-filter="free">Free Cancellation</button><button class="chip" data-star="5">5 Star</button><button class="chip" data-star="4">4 Star</button><button class="chip" data-star="3">3 Star and below</button>
    </div>
    <div id="hlist"><p class="muted small searching">${icon('search', 'sm')} Retrieving hotel availability. Please wait…</p>${skeletons(4)}</div></div>`;

  let hotels, landmark = '';
  if (lastSearch && lastSearch.key === key && Date.now() - lastSearch.at < 25 * 60000) ({ hotels } = lastSearch);
  else {
    searchCtrl?.abort();
    searchCtrl = new AbortController();
    const ctrl = searchCtrl;
    const leave = () => { if (!alive()) ctrl.abort(); };
    window.addEventListener('hashchange', leave, { once: true });
    try {
      const d = await api('/api/hotels/search', { method: 'POST', body: q, signal: ctrl.signal });
      hotels = d.hotels;
      if (d.partial) toast('Some suppliers did not respond within the allotted time. Available results are displayed.');
      lastSearch = { key, hotels, at: Date.now(), cityName: d.query.cityName };
    } catch (e) {
      if (e.cancelled || !alive()) return;
      $('#hlist', view).innerHTML = `${errorBox(e.message)}<button class="btn btn-primary" id="retry">Retry</button>`;
      $('#retry', view).onclick = () => results(view, _p, params, alive);
      return;
    } finally { window.removeEventListener('hashchange', leave); }
  }
  if (!alive()) return;
  if (lastSearch?.cityName) $('#hcity', view).textContent = lastSearch.cityName;
  landmark = (hotels.find((h) => h.distance)?.distance || '').replace(/^[\d.,]+\s*k?m from /, '');
  if (landmark) $('[data-sort="dist"]', view).textContent = `Nearest to ${landmark}`;
  let sort = 'price', free = false;
  const starSet = new Set();
  const draw = () => {
    let list = hotels.filter((h) => (!free || h.freeCancellation) && (!starSet.size || starSet.has(h.stars >= 5 ? '5' : h.stars === 4 ? '4' : '3')));
    list = [...list].sort(sort === 'stars' ? (a, b) => b.stars - a.stars || a.minPrice - b.minPrice : sort === 'dist' ? (a, b) => (a.distanceMeters ?? 1e9) - (b.distanceMeters ?? 1e9) : (a, b) => a.minPrice - b.minPrice);
    $('#hlist', view).innerHTML = list.length
      ? `<p class="muted small">${list.length} propert${list.length > 1 ? 'ies' : 'y'} found. All rates are inclusive of applicable taxes and charges.${state.config?.enquiryMode ? ' These are sample rates while online booking is being set up.' : ''}</p>${list.map((h) => hotelCard(h, nights)).join('')}`
      : empty('No Hotels Available', hotels.length ? 'No hotels match the selected filters. Please revise the filters.' : 'No availability was found for the selected dates. Please revise the dates or submit a Hotel Reservation Request.', 'hotel');
  };
  draw();
  $('#hsort', view).addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.sort) { sort = b.dataset.sort; $$('[data-sort]', view).forEach((c) => c.classList.toggle('active', c === b)); }
    if (b.dataset.filter) { free = !free; b.classList.toggle('active', free); }
    if (b.dataset.star) { starSet.has(b.dataset.star) ? starSet.delete(b.dataset.star) : starSet.add(b.dataset.star); b.classList.toggle('active'); }
    draw();
  });
}

// ---------------- Hotel and rooms ----------------
export async function detail(view, { id }) {
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  let d;
  try { d = await api(`/api/hotels/hotel/${encodeURIComponent(id)}`); }
  catch (e) { view.innerHTML = `<div class="page">${empty('Search Results Expired', e.message, '<a class="btn btn-primary" href="#/hotels">New Search</a>', 'hotel')}</div>`; return; }
  const { hotel: h, query: q } = d;
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['Hotels', '#/hotels'], ['Search Results', 'javascript:history.back()'], ['Hotel Details']])}
    <div class="results-head"><a href="javascript:history.back()" class="back" aria-label="Back">‹</a><div><h2>${esc(h.name)}</h2><small>${stars(h.stars)} ${esc(h.address || h.city)}</small></div></div>
    ${progress('hotel', 2)}
    ${hotelGallery(h)}
    <div class="card"><div class="facts">
      <div><small>Check-in Date</small><strong>${date(q.checkIn)}</strong></div>
      <div><small>Check-out Date</small><strong>${date(q.checkOut)}</strong></div>
      <div><small>Duration of Stay</small><strong>${q.nights} night${q.nights > 1 ? 's' : ''}</strong></div>
      <div><small>Rooms & Guests</small><strong>${guestsText(q)}</strong></div>
    </div>
    ${h.distance ? `<p class="hc-loc mt">${icon('pin', 'sm')}<span>${esc(h.distance)}</span></p>` : ''}
    ${h.amenities?.length ? `<div class="hc-tags mt">${h.amenities.map((a) => `<span class="tag">${esc(a)}</span>`).join('')}</div>` : ''}</div>
    ${h.latitude != null ? `<div class="card mt">${staticMap(h.latitude, h.longitude, h.name)}</div>` : ''}
    <h3 class="mt">Available Rooms</h3>
    ${h.rooms.map((r) => `<div class="card room-card"><h4>${esc(r.name)}</h4>
      ${r.rates.map((rt) => `<div class="rate-row">
        <div class="rate-info"><strong>${esc(rt.board)}</strong><small class="${rt.refundable ? 'ok-text' : 'warn-text'}">${esc(rt.refundable ? `Free cancellation until ${date(rt.freeCancelUntil, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Non-refundable')}</small></div>
        <div class="rate-price"><strong>${money(rt.price.total, rt.price.currency)}</strong><small>${money(rt.price.perNight, rt.price.currency)} per night</small></div>
        <a class="btn btn-primary btn-sm" href="#/hotel-rate/${rt.id}">Select</a>
      </div>`).join('')}</div>`).join('')}
    <p class="muted small">All rates are for the total stay and are inclusive of applicable taxes and charges. Local city or tourism taxes, where applicable, may be payable directly at the hotel.</p>
  </div>`;
  mountStaticMaps(view);
}

// ---------------- Review + guest details ----------------
const DRAFT_KEY = (id) => `tp_hguest_${id}`;
const titleSelect = (sel) => `<select name="title" required>${['MR', 'MRS', 'MS', 'MISS', 'MSTR'].map((t) => `<option ${sel === t ? 'selected' : ''}>${t}</option>`).join('')}</select>`;

export async function review(view, { id }, _q, alive) {
  view.innerHTML = `<div class="page">${loading('Verifying the current rate with the hotel. Please wait…')}</div>`;
  let d;
  try { d = await api(`/api/hotels/rates/${encodeURIComponent(id)}/price`, { method: 'POST' }); }
  catch (e) {
    if (!alive()) return;
    view.innerHTML = `<div class="page">${empty('Rate No Longer Available', e.message, '<a class="btn btn-primary" href="#/hotels">New Search</a>', 'hotel')}</div>`;
    return;
  }
  if (!alive()) return;
  const { hotel: h, rate, query: q, priceChanged } = d;
  let draft = {};
  try { draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY(id))) || {}; } catch {}
  const u = state.user;
  const dc = draft.contact || {};
  const contact = { name: dc.name || u?.name || '', email: dc.email || u?.email || '', phone: dc.phone || u?.phone || '' };
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['Hotels', '#/hotels'], ['Hotel Details', 'javascript:history.back()'], ['Reservation Review']])}
    <div class="results-head"><a href="javascript:history.back()" class="back" aria-label="Back">‹</a><div><h2>Reservation Review</h2><small>${esc(h.name)}</small></div></div>
    ${progress('hotel', 3)}
    ${priceChanged ? '<div class="alert alert-warn">Please note: the hotel has revised this rate. The updated amount is shown below.</div>' : ''}
    <div class="card"><h4>${esc(h.name)} ${stars(h.stars)}</h4><p class="hc-loc">${icon('pin', 'sm')}<span>${esc(h.address || h.city)}${h.distance ? ` · ${esc(h.distance)}` : ''}</span></p>
      <div class="kv"><span>Room Type</span><span>${esc(rate.room)}</span></div>
      <div class="kv"><span>Meal Plan</span><span>${esc(rate.board)}</span></div>
      <div class="kv"><span>Check-in Date</span><span>${date(q.checkIn, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
      <div class="kv"><span>Check-out Date</span><span>${date(q.checkOut, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
      <div class="kv"><span>Duration of Stay</span><span>${q.nights} night${q.nights > 1 ? 's' : ''}</span></div>
      <div class="kv"><span>Rooms & Guests</span><span>${guestsText(q)}${q.children ? ` (${q.adults} adult${q.adults > 1 ? 's' : ''}, ${q.children} child${q.children > 1 ? 'ren' : ''} per room)` : ''}</span></div>
      <h4 class="mt">Cancellation Policy</h4><p class="small ${rate.refundable ? 'ok-text' : 'warn-text'}">${esc(rate.cancellation)}</p>
      ${rate.remarks ? `<p class="muted small">${esc(rate.remarks)}</p>` : ''}
    </div>
    <div class="card fare"><h4>Price Summary</h4>
      <div class="kv"><span>Room charges (${q.nights} night${q.nights > 1 ? 's' : ''} × ${q.rooms} room${q.rooms > 1 ? 's' : ''})</span><span>${money(rate.price.total, rate.price.currency)}</span></div>
      <div class="kv total"><span>Total Amount</span><span>${money(rate.price.total, rate.price.currency)}</span></div>
      <p class="muted small">Inclusive of applicable taxes and charges. Local city or tourism taxes, where applicable, may be payable directly at the hotel.</p>
    </div>
    <form id="guest-form" novalidate>
      ${Array.from({ length: q.rooms }, (_, i) => { const g = draft.guests?.[i] || {}; return `<fieldset class="card guest" data-i="${i}"><legend>Room ${i + 1} · Lead Guest</legend>
        <p class="hint">Names must be entered exactly as they appear in the passport.</p>
        <div class="grid-3"><label class="field"><small>Title</small>${titleSelect(g.title)}</label>
        <label class="field"><small>Given Name(s)</small><input name="firstName" value="${esc(g.firstName)}" autocomplete="given-name" required></label>
        <label class="field"><small>Surname</small><input name="lastName" value="${esc(g.lastName)}" autocomplete="family-name" required></label></div></fieldset>`; }).join('')}
      <fieldset class="card"><legend>Contact Information</legend><p class="hint">The booking confirmation and hotel voucher will be sent to these details.</p>
        <label class="field"><small>Full Name</small><input name="c_name" value="${esc(contact.name)}" autocomplete="name" required></label>
        <div class="grid-2"><label class="field"><small>Email Address</small><input type="email" name="c_email" value="${esc(contact.email)}" autocomplete="email" required></label>
        <label class="field"><small>Mobile Number</small><input type="tel" name="c_phone" value="${esc(contact.phone)}" autocomplete="tel" placeholder="With country code" required></label></div>
      </fieldset>
      <fieldset class="card"><legend>Special Requests (optional)</legend><p class="hint">Special requests are subject to availability and cannot be guaranteed by the hotel.</p>
        <label class="field"><small>Requests</small><textarea name="requests" rows="3" placeholder="e.g. Adjoining rooms, high floor, late check-in">${esc(draft.requests || '')}</textarea></label>
      </fieldset>
      <div class="paybar"><div><small>Total Amount</small><strong>${money(rate.price.total, rate.price.currency)}</strong></div>
        <button class="btn btn-primary btn-lg" type="submit">${state.user ? 'Proceed to Payment' : 'Log In to Continue'}</button></div>
    </form></div>`;

  const form = $('#guest-form', view);
  const collect = () => ({
    guests: $$('.guest', form).map((fs) => ({ title: $('[name=title]', fs).value, firstName: $('[name=firstName]', fs).value.trim(), lastName: $('[name=lastName]', fs).value.trim() })),
    contact: { name: form.c_name.value.trim(), email: form.c_email.value.trim(), phone: form.c_phone.value.trim() },
    requests: form.requests.value.trim(),
  });
  form.addEventListener('input', () => sessionStorage.setItem(DRAFT_KEY(id), JSON.stringify(collect())));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = collect();
    sessionStorage.setItem(DRAFT_KEY(id), JSON.stringify(data));
    if (!state.user) return needLogin();
    const missing = [...form.querySelectorAll('[required]')].find((el) => !el.value.trim());
    if (missing) { missing.focus(); return toast('Please complete all mandatory fields.', 'error'); }
    await busy(e.submitter, async () => {
      try {
        const { booking } = await api('/api/hotels/bookings', { method: 'POST', body: { rateId: id, ...data } });
        sessionStorage.removeItem(DRAFT_KEY(id));
        toast('Booking received. Payment is required to confirm the reservation with the hotel.', 'success');
        go(`/pay/hotel/${booking.ref}`, { replace: true });
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

// ---------------- Hotel Reservation Request ----------------
const REQ_DRAFT = 'tp_hrequest';
export async function request(view) {
  let d = {};
  try { d = JSON.parse(sessionStorage.getItem(REQ_DRAFT)) || {}; } catch {}
  const s = saved() || defaults();
  const u = state.user;
  const v = (k, def = '') => esc(d[k] ?? def);
  const opt = (list, sel) => list.map((x) => `<option ${sel === x ? 'selected' : ''}>${esc(x)}</option>`).join('');
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['Hotels', '#/hotels'], ['Reservation Request']])}
    <div class="results-head"><a href="#/hotels" class="back" aria-label="Back">‹</a><div><h2>Hotel Reservation Request</h2><small>Quotation by our Reservations Desk</small></div></div>
    <div class="alert alert-info">Please submit your accommodation requirements below. Our Reservations Desk will source suitable accommodation and issue a quotation, which may then be paid online to confirm the reservation.</div>
    <form id="hreq" novalidate>
      <fieldset class="card"><legend>Accommodation Details</legend>
        <div class="grid-2"><label class="field"><small>Destination City</small><input name="city" value="${v('city', d.city ?? s.city?.city ?? '')}" placeholder="e.g. Dubai" required></label>
        <label class="field"><small>Preferred Hotel (optional)</small><input name="hotelName" value="${v('hotelName')}" placeholder="Hotel name or preferred area"></label></div>
        <div class="grid-2"><label class="field"><small>Check-in Date</small><input type="date" name="checkIn" value="${v('checkIn', s.checkIn)}" min="${todayISO()}" required></label>
        <label class="field"><small>Check-out Date</small><input type="date" name="checkOut" value="${v('checkOut', s.checkOut)}" min="${todayISO(1)}" required></label></div>
        <div class="grid-3"><label class="field"><small>Rooms</small><input type="number" name="rooms" min="1" max="9" value="${v('rooms', 1)}" required></label>
        <label class="field"><small>Adults</small><input type="number" name="adults" min="1" max="30" value="${v('adults', 2)}" required></label>
        <label class="field"><small>Children</small><input type="number" name="children" min="0" max="20" value="${v('children', 0)}"></label></div>
        <div class="grid-2"><label class="field"><small>Room Type</small><select name="roomType">${opt(['No preference', 'Standard Room', 'Deluxe Room', 'Family Room', 'Suite'], d.roomType)}</select></label>
        <label class="field"><small>Meal Plan</small><select name="board">${opt(['No preference', 'Room Only', 'Bed & Breakfast', 'Half Board', 'Full Board'], d.board)}</select></label></div>
        <label class="field"><small>Budget per Night (optional)</small><input name="budget" value="${v('budget')}" placeholder="e.g. PKR 25,000 per room"></label>
      </fieldset>
      <fieldset class="card"><legend>Lead Guest</legend><p class="hint">Names must be entered exactly as they appear in the passport.</p>
        <div class="grid-3"><label class="field"><small>Title</small>${titleSelect(d.title)}</label>
        <label class="field"><small>Given Name(s)</small><input name="firstName" value="${v('firstName')}" required></label>
        <label class="field"><small>Surname</small><input name="lastName" value="${v('lastName')}" required></label></div>
      </fieldset>
      <fieldset class="card"><legend>Contact Information</legend>
        <label class="field"><small>Full Name</small><input name="c_name" value="${v('c_name', u?.name || '')}" autocomplete="name" required></label>
        <div class="grid-2"><label class="field"><small>Email Address</small><input type="email" name="c_email" value="${v('c_email', u?.email || '')}" autocomplete="email" required></label>
        <label class="field"><small>Mobile Number</small><input type="tel" name="c_phone" value="${v('c_phone', u?.phone || '')}" autocomplete="tel" placeholder="With country code" required></label></div>
      </fieldset>
      <fieldset class="card"><legend>Additional Requirements (optional)</legend>
        <label class="field"><small>Details</small><textarea name="notes" rows="4" placeholder="e.g. sea view, connecting rooms, wheelchair access">${v('notes')}</textarea></label>
      </fieldset>
      <button class="btn btn-primary btn-lg block" type="submit">${state.user ? 'Submit Request' : 'Log In to Continue'}</button>
    </form></div>`;
  const form = $('#hreq', view);
  const collect = () => Object.fromEntries([...new FormData(form).entries()].map(([k, x]) => [k, String(x).trim()]));
  form.addEventListener('input', () => sessionStorage.setItem(REQ_DRAFT, JSON.stringify(collect())));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = collect();
    sessionStorage.setItem(REQ_DRAFT, JSON.stringify(f));
    if (!state.user) return needLogin();
    const missing = [...form.querySelectorAll('[required]')].find((el) => !el.value.trim());
    if (missing) { missing.focus(); return toast('Please complete all mandatory fields.', 'error'); }
    if (f.checkOut <= f.checkIn) return toast('The check-out date must be after the check-in date.', 'error');
    await busy(e.submitter, async () => {
      try {
        const { booking } = await api('/api/hotels/requests', { method: 'POST', body: {
          city: f.city, hotelName: f.hotelName, checkIn: f.checkIn, checkOut: f.checkOut, rooms: Number(f.rooms), adults: Number(f.adults), children: Number(f.children || 0),
          roomType: f.roomType, board: f.board, budget: f.budget, notes: f.notes,
          guest: { title: f.title, firstName: f.firstName, lastName: f.lastName }, contact: { name: f.c_name, email: f.c_email, phone: f.c_phone },
        } });
        sessionStorage.removeItem(REQ_DRAFT);
        toast('Your request has been submitted. A quotation will be issued by our Reservations Desk.', 'success');
        go(`/hotel-booking/${booking.ref}`, { replace: true });
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

// ---------------- Booking detail (customer) ----------------
export async function booking(view, { ref }) {
  if (!state.user) return needLogin();
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  const { booking: b } = await api(`/api/hotels/bookings/${encodeURIComponent(ref)}`);
  const h = b.hotel, st = b.stay;
  const longDate = (x) => date(x, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const alerts = {
    quote_requested: 'Your request is under review by our Reservations Desk. A quotation will be issued and notified to you shortly.',
    pending_payment: b.kind === 'request' ? 'A quotation has been issued for your request. Payment is required to confirm the reservation.' : 'Payment is required to confirm this reservation. Room rates are subject to availability until payment is received.',
    payment_review: 'Your bank transfer is being verified.',
    paid: 'Payment received. Your reservation is being confirmed with the hotel. The confirmation number will be available shortly.',
    confirmed: 'Your reservation is confirmed. Please present the hotel voucher and your passport at check-in.',
  };
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['My Bookings', '#/trips'], [`${b.kind === 'request' ? 'Hotel Request' : 'Hotel Booking'} ${b.ref}`]])}
    <div class="results-head"><a href="#/trips" class="back" aria-label="Back">‹</a><div><h2>${b.kind === 'request' ? 'Hotel Request' : 'Hotel Booking'} ${esc(b.ref)}</h2><small>Submitted on ${dateTime(b.createdAt)}</small></div>${badge(b.status, 'hotel')}</div>
    <div class="card pnr-card"><div><small>Hotel Confirmation Number</small><strong class="pnr${b.supplierRef ? '' : ' pnr-pending'}">${esc(b.supplierRef || 'Issued upon confirmation')}</strong></div></div>
    ${b.payBy ? `<div class="hold" id="payby">${icon('clock')}<p>Prices held for <time class="clock" id="payby-clock"></time>. Pay before the timer ends to keep this booking at these prices.</p></div>` : alerts[b.status] ? `<div class="alert ${['pending_payment', 'quote_requested'].includes(b.status) ? 'alert-warn' : 'alert-info'}">${esc(alerts[b.status])}</div>` : ''}
    <div class="card"><h4>${esc(h.name)} ${stars(h.stars)}</h4>
      ${h.address || h.distance ? `<p class="hc-loc">${icon('pin', 'sm')}<span>${esc(h.address || st.city)}${h.distance ? ` · ${esc(h.distance)}` : ''}</span></p>` : ''}
      ${h.requestedHotel && h.requestedHotel !== h.name ? `<div class="kv"><span>Requested Hotel</span><span>${esc(h.requestedHotel)}</span></div>` : ''}
      <div class="kv"><span>Destination</span><span>${esc(st.city)}</span></div>
      <div class="kv"><span>Room Type</span><span>${esc(h.room || '—')}</span></div>
      <div class="kv"><span>Meal Plan</span><span>${esc(h.board || '—')}</span></div>
      <div class="kv"><span>Check-in Date</span><span>${longDate(st.checkIn)}</span></div>
      <div class="kv"><span>Check-out Date</span><span>${longDate(st.checkOut)}</span></div>
      <div class="kv"><span>Duration of Stay</span><span>${st.nights} night${st.nights > 1 ? 's' : ''}</span></div>
      <div class="kv"><span>Rooms & Guests</span><span>${st.rooms} room${st.rooms > 1 ? 's' : ''}${b.kind === 'request' ? ` · ${st.adults} adult${st.adults > 1 ? 's' : ''}${st.children ? `, ${st.children} child${st.children > 1 ? 'ren' : ''}` : ''}` : ` · ${(st.adults + st.children) * st.rooms} guests`}</span></div>
      ${h.cancellation ? `<h4 class="mt">Cancellation Policy</h4><p class="small ${h.refundable ? 'ok-text' : 'warn-text'}">${esc(h.cancellation)}</p>` : ''}
    </div>
    <div class="card"><h4>Guests</h4>${b.guests.map((g, i) => `<div class="kv"><span>${esc(g.title)} ${esc(g.firstName)} ${esc(g.lastName)}</span><span class="muted small">${b.kind === 'request' ? 'Lead guest' : `Room ${i + 1}`}</span></div>`).join('')}
      ${b.requests ? `<h4 class="mt">${b.kind === 'request' ? 'Additional Requirements' : 'Special Requests'}</h4><p class="small">${esc(b.requests)}</p>` : ''}</div>
    ${b.attachments.length ? `<div class="card"><h4>Documents</h4>${b.attachments.map((a) => `<button class="doc" data-att="${a.id}">${icon('doc', 'sm')} ${esc(a.label)}<small>${esc(a.filename)} · ${dateTime(a.created_at)}</small></button>`).join('')}</div>` : ''}
    <div class="card"><h4>Payment Details</h4><div class="kv total"><span>Total Amount</span><span>${b.total > 0 ? money(b.total, b.currency) : 'Quotation pending'}</span></div>
      ${b.payments.map((p) => `<div class="kv"><span>${esc(p.method.replace('_', ' '))} · ${esc(p.ref)}</span><span>${payBadge(p.status)}</span></div>`).join('')}</div>
    ${['quote_requested', 'pending_payment'].includes(b.status) ? `<button class="link danger block-center" id="cancel-h">${b.kind === 'request' ? 'Withdraw Request' : 'Cancel Booking'}</button>` : ''}
    ${b.status === 'pending_payment' ? `<div class="paybar"><div><small>Amount Payable</small><strong>${money(b.total, b.currency)}</strong></div><a class="btn btn-primary btn-lg" href="#/pay/hotel/${b.ref}">Make Payment</a></div>` : ''}
  </div>`;
  $$('[data-att]', view).forEach((x) => { x.onclick = () => openFile(`/api/attachments/${x.dataset.att}`).catch((e) => toast(e.message, 'error')); });
  if (b.payBy) countdown($('#payby-clock', view), b.payBy, () => {
    const h = $('#payby', view); if (h) { h.classList.add('hold-out'); h.querySelector('p').textContent = 'The 30 minutes to pay have passed and the prices have been released. Please book again to see the current prices.'; }
    $$('.paybar a.btn', view).forEach((a) => { a.classList.add('disabled'); a.setAttribute('aria-disabled', 'true'); a.removeAttribute('href'); });
  });
  $('#cancel-h', view)?.addEventListener('click', async (e) => {
    if (!(await confirmSheet(b.kind === 'request' ? 'Are you sure you wish to withdraw this hotel reservation request?' : 'Are you sure you wish to cancel this hotel booking?', { ok: b.kind === 'request' ? 'Withdraw Request' : 'Cancel Booking', danger: true }))) return;
    await busy(e.target, async () => {
      try { await api(`/api/hotels/bookings/${b.ref}/cancel`, { method: 'POST' }); toast('The booking has been cancelled.'); booking(view, { ref }); }
      catch (err) { toast(err.message, 'error'); }
    });
  });
}

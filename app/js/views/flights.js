import { icon } from '../icons.js';
import { airlineMark } from '../art.js';
import { api, state } from '../api.js';
import { routeText, $, $$, esc, money, time, date, duration, dayDiff, todayISO, toast, sheet, busy, loading, empty, errorBox, formData, countryOptions, crumbs, progress, countdown } from '../ui.js';
import { go, needLogin } from '../nav.js';
import { addRecent, getRecents, clearRecents } from '../recents.js';
import { region, abroad } from '../region.js';

const SEARCH_KEY = 'tp_search';
const CABIN_LABEL = { Economy: 'Economy', PremiumEconomy: 'Premium Economy', Business: 'Business', First: 'First' };
const airportCache = new Map();
let lastSearch = null; // { key, query, offers }
let searchCtrl = null;   // lets a new search cancel the previous one
const HOME_ROUTES = [
  ['KHI', 'Karachi', 'JFK', 'New York'], ['LHE', 'Lahore', 'LHR', 'London'], ['ISB', 'Islamabad', 'YYZ', 'Toronto'], ['KHI', 'Karachi', 'CDG', 'Paris'],
  ['LHE', 'Lahore', 'FRA', 'Frankfurt'], ['ISB', 'Islamabad', 'LAX', 'Los Angeles'], ['KHI', 'Karachi', 'AMS', 'Amsterdam'], ['MUX', 'Multan', 'DXB', 'Dubai'],
];

// Visitors abroad are shown routes from their own country to Pakistan
const PK_CITIES = [['KHI', 'Karachi'], ['LHE', 'Lahore'], ['ISB', 'Islamabad'], ['PEW', 'Peshawar'], ['MUX', 'Multan'], ['SKT', 'Sialkot'], ['LYP', 'Faisalabad'], ['UET', 'Quetta']];
function popularRoutes() {
  const a = region().airport;
  return abroad() && a ? PK_CITIES.map(([c, n]) => [a[0], a[1], c, n]) : HOME_ROUTES;
}
function savedSearch() {
  try { return JSON.parse(sessionStorage.getItem(SEARCH_KEY)) || null; } catch { return null; }
}
function defaultSearch() {
  const a = region().airport;
  const [origin, destination] = abroad() && a ? [{ code: a[0], city: a[1] }, { code: 'LHE', city: 'Lahore' }] : [{ code: 'KHI', city: 'Karachi' }, { code: 'JFK', city: 'New York' }];
  return { trip: 'return', origin, destination, departDate: todayISO(7), returnDate: todayISO(14), adults: 1, children: 0, infants: 0, cabin: 'Economy' };
}

// ---------------- Home / search ----------------
export async function home(view, _p, q) {
  const s = { ...defaultSearch(), ...(savedSearch() || {}) };
  const want = q?.get?.('trip');
  // links like #/?trip=multi open the form on that trip type (only on navigation, not on redraws)
  if (['multi', 'oneway', 'return'].includes(want)) s.trip = want;
  if (s.departDate < todayISO()) { s.departDate = todayISO(7); s.returnDate = todayISO(14); }
  if (!Array.isArray(s.legs) || s.legs.length < 2) s.legs = defaultLegs(s);
  s.legs.forEach((l, i) => { if (!l.date || l.date < todayISO()) l.date = todayISO(7 + i * 5); });
  const multi = s.trip === 'multi';
  const legRow = (l, i) => `<div class="leg" data-leg="${i}">
      <div class="leg-no">Flight ${i + 1}</div>
      <div class="od od-leg">
        <button type="button" class="field-btn" data-leg-pick="${i}:origin"><small>From</small><strong>${esc(l.origin.code)}</strong><span>${esc(l.origin.city)}</span></button>
        <span class="leg-arrow" aria-hidden="true">→</span>
        <button type="button" class="field-btn" data-leg-pick="${i}:destination"><small>To</small><strong>${esc(l.destination.code)}</strong><span>${esc(l.destination.city)}</span></button>
      </div>
      <label class="field leg-date"><small>Travel Date</small><input type="date" data-leg-date="${i}" value="${l.date}" min="${i ? s.legs[i - 1].date : todayISO()}" required></label>
      ${i >= 2 ? `<button type="button" class="leg-remove" data-leg-remove="${i}" aria-label="Remove flight ${i + 1}">×</button>` : '<span class="leg-remove-space"></span>'}
    </div>`;

  view.innerHTML = `
  <section class="hero hero-travel">
    <div class="hero-inner">
      <span class="overline">Flight Reservation Service</span>
      <h1>Your whole trip, in one place</h1>
      <p>Flights, hotels, your own tour, visas, travel insurance, things to do and transport, with the full price shown before you book.</p>
    </div>
  </section>
  <div class="page page-overlap">
    <form class="card search-card" id="search" novalidate>
      <div class="seg" role="radiogroup" aria-label="Trip type">
        <label><input type="radio" name="trip" value="return" ${s.trip === 'return' ? 'checked' : ''}><span>Return</span></label>
        <label><input type="radio" name="trip" value="oneway" ${s.trip === 'oneway' ? 'checked' : ''}><span>One-Way</span></label>
        <label><input type="radio" name="trip" value="multi" ${multi ? 'checked' : ''}><span>Multi-City</span></label>
      </div>
      ${multi ? `
      <div class="legs">${s.legs.map(legRow).join('')}
        ${s.legs.length < 6 ? `<button type="button" class="add-leg" data-add-leg>+ Add Flight Segment</button>` : '<p class="muted small">A maximum of six (6) flight segments may be added per itinerary.</p>'}
      </div>
      <div class="search-grid multi-foot">
        <button type="button" class="field-btn pax-btn" data-pax><small>Passengers & Cabin Class</small><span id="pax-label"></span></button>
        <button class="btn btn-primary btn-lg search-go" type="submit">${icon('search')}<span>Search Flights</span></button>
      </div>` : `
      <div class="search-grid">
        <div class="od">
          <button type="button" class="field-btn" data-pick="origin"><small>From</small><strong>${esc(s.origin.code)}</strong><span>${esc(s.origin.city)}</span></button>
          <button type="button" class="swap" aria-label="Swap origin and destination">${icon('swap')}</button>
          <button type="button" class="field-btn" data-pick="destination"><small>To</small><strong>${esc(s.destination.code)}</strong><span>${esc(s.destination.city)}</span></button>
        </div>
        <div class="dates">
          <label class="field"><small>Departure Date</small><input type="date" name="departDate" value="${s.departDate}" min="${todayISO()}" required></label>
          <label class="field" id="ret-field" ${s.trip === 'oneway' ? 'hidden' : ''}><small>Return Date</small><input type="date" name="returnDate" value="${s.returnDate}" min="${s.departDate}"></label>
        </div>
        <button type="button" class="field-btn pax-btn" data-pax><small>Passengers & Cabin Class</small><span id="pax-label"></span></button>
        <button class="btn btn-primary btn-lg search-go" type="submit">${icon('search')}<span>Search Flights</span></button>
      </div>`}
    </form>

    ${getRecents('flights').length ? `<section class="section">
      <div class="section-head"><h2>Recently Searched</h2><button type="button" class="link small" id="clear-recent">Clear</button></div>
      <div class="routes">${getRecents('flights').map((r, i) => `<button type="button" class="route" data-recent="${i}" aria-label="Search ${esc(r.label)}">
        <span class="r-main"><span class="r-cities">${esc(r.label)}</span><span class="r-codes">${esc(r.sub)}</span></span>
        <span class="r-go">${icon('clock', 'sm')}<span aria-hidden="true">→</span></span>
      </button>`).join('')}</div>
    </section>` : ''}

    <section class="section services" aria-label="Everything for your trip">
      <div class="services-grid">
        <a class="service" href="#/hotels"><span class="fi">${icon('hotel')}</span><strong>Hotels</strong><small>Every room and its cancellation terms</small></a>
        <a class="service" href="#/packages"><span class="fi">${icon('sparkle')}</span><strong>Make Your Tour</strong><small>Flights, hotels and excursions, step by step</small></a>
        <a class="service" href="#/visa"><span class="fi">${icon('passport')}</span><strong>Visa</strong><small>Document checklists and online applications</small></a>
        <a class="service" href="#/insurance"><span class="fi">${icon('shield')}</span><strong>Travel Insurance</strong><small>Medical, repatriation and disruption cover</small></a>
      </div>
    </section>

    <section class="section services" aria-labelledby="tickets-head">
      <div class="section-head"><h2 id="tickets-head">Things to Do and Getting Around</h2></div>
      <div class="services-grid">
        <a class="service" href="#/excursions"><span class="fi">${icon('compass')}</span><strong>Excursions</strong><small>Day trips, guided walks and activities</small></a>
        <a class="service" href="#/attractions"><span class="fi">${icon('star')}</span><strong>Attractions</strong><small>Landmarks, museums and theme parks</small></a>
        <a class="service" href="#/cruises"><span class="fi">${icon('cruise')}</span><strong>Cruises</strong><small>Multi-night cruises, cabin of your choice</small></a>
        <a class="service" href="#/events"><span class="fi">${icon('ticket')}</span><strong>Events</strong><small>Matches, concerts and festivals</small></a>
        <a class="service" href="#/car-rental"><span class="fi">${icon('car')}</span><strong>Car Rental</strong><small>With a driver or self-drive, per day</small></a>
        <a class="service" href="#/airport-transfers"><span class="fi">${icon('plane')}</span><strong>Airport Transfers</strong><small>Private car between airport and hotel</small></a>
        <a class="service" href="#/bus"><span class="fi">${icon('bus')}</span><strong>Bus Tickets</strong><small>Intercity and cross-border coaches</small></a>
        <a class="service" href="#/rail"><span class="fi">${icon('train')}</span><strong>Rail</strong><small>Intercity and high-speed trains</small></a>
        <a class="service" href="#/ferry"><span class="fi">${icon('ship')}</span><strong>Ferry</strong><small>Island and coastal crossings</small></a>
        <a class="service" href="#/esim"><span class="fi">${icon('sim')}</span><strong>Travel eSIM</strong><small>Mobile data before you land</small></a>
        <a class="service" href="#/news"><span class="fi">${icon('news')}</span><strong>Travel News</strong><small>Advisories, airlines and visa updates</small></a>
        <a class="service" href="#/news?tab=guide"><span class="fi">${icon('guide')}</span><strong>Safe Travel Guide</strong><small>Travel abroad safely and respectfully</small></a>
      </div>
    </section>

    <section class="section">
      <div class="section-head"><h2>Frequently Searched Routes</h2><span class="muted small">Fares are displayed for the dates selected above.</span></div>
      <div class="routes">${popularRoutes().map(([o, oc, d, dc], i) => `<button type="button" class="route" data-route="${i}" aria-label="Search flights ${esc(oc)} to ${esc(dc)}">
        <span class="r-main"><span class="r-cities">${esc(oc)}<span class="r-to">to</span>${esc(dc)}</span><span class="r-codes">${o} — ${d}</span></span>
        <span class="r-go">View Fares<span aria-hidden="true">→</span></span>
      </button>`).join('')}</div>
    </section>

    <section class="section features">
      <div><span class="fi">${icon('lock')}</span><h4>Secure Payment Processing</h4><p>Payments may be made by card or bank transfer. Card details are entered on a secure payment page and are not stored by My Travel Pass.</p></div>
      <div><span class="fi">${icon('ticket')}</span><h4>Immediate Reservation</h4><p>Seats are reserved with the airline upon booking. The airline booking reference (PNR) is available under My Bookings.</p></div>
      <div><span class="fi">${icon('doc')}</span><h4>Clear Fare Rules</h4><p>Baggage, change and refund conditions are shown with every fare before you book.</p></div>
    </section>

    <section class="section pay-mc" aria-labelledby="pay-mc-title">
      <div class="section-head"><h2 id="pay-mc-title">Ways to Pay</h2>${state.config?.enquiryMode ? '<span class="pill-soon">Opening with online booking</span>' : ''}</div>
      <p class="muted pay-mc-lead">Pay for flights, hotels, tours, visas and insurance with a card issued anywhere in the world, or by bank transfer.</p>
      <div class="pay-ways"><span>Visa</span><span>Mastercard</span><span>Debit cards</span><span>Credit cards</span><span>Bank transfer</span></div>
      <div class="pay-mc-grid">
        <div><span class="fi">${icon('card')}</span><h4>Full Price Up Front</h4><p>Every total includes taxes and charges and is shown before you book. Nothing is added at payment.</p></div>
        <div><span class="fi">${icon('lock')}</span><h4>Secure Payment Page</h4><p>Card details are entered on the bank's secure page and confirmed by your bank. We never see or store your card number.</p></div>
        <div><span class="fi">${icon('clock')}</span><h4>Prices Locked When You Pay</h4><p>Once paid, everything is booked at the prices shown straight away, so they cannot rise afterwards.</p></div>
        <div><span class="fi">${icon('shield')}</span><h4>A Registered Company</h4><p>My Travel Pass (SMC-Private) Limited is registered with the SECP. Answers to common questions are in our <a href="#/help">Help Centre</a>.</p></div>
      </div>
    </section>
  </div>`;

  const form = $('#search', view);
  const paxLabel = () => {
    const n = s.adults + s.children + s.infants;
    $('#pax-label', view).textContent = `${n} passenger${n > 1 ? 's' : ''} · ${CABIN_LABEL[s.cabin]}`;
  };
  paxLabel();
  const save = () => { try { sessionStorage.setItem(SEARCH_KEY, JSON.stringify(s)); } catch {} };
  const redraw = () => { save(); home(view); };

  form.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'trip') {
      if (t.value === 'multi' && s.trip !== 'multi') {
        // start the multi-city plan from what's already in the form
        s.legs = [{ origin: s.origin, destination: s.destination, date: s.departDate }, { origin: s.destination, destination: s.legs[1]?.destination?.code !== s.destination.code ? s.legs[1].destination : { code: 'IST', city: 'Istanbul' }, date: s.returnDate > s.departDate ? s.returnDate : todayISO(14) }];
      }
      s.trip = t.value; return redraw();
    }
    if (t.dataset.legDate) {
      const i = Number(t.dataset.legDate);
      s.legs[i].date = t.value;
      for (let j = i + 1; j < s.legs.length; j++) if (s.legs[j].date < t.value) s.legs[j].date = t.value;
      return redraw();
    }
    if (t.name === 'departDate') {
      s.departDate = t.value;
      const r = form.returnDate; r.min = s.departDate;
      if (r.value < s.departDate) { r.value = s.departDate; s.returnDate = s.departDate; }
    }
    if (t.name === 'returnDate') s.returnDate = t.value;
    save();
  });
  $('.swap', view)?.addEventListener('click', () => { [s.origin, s.destination] = [s.destination, s.origin]; redraw(); });
  $$('[data-pick]', view).forEach((b) => { b.onclick = () => pickAirport(b.dataset.pick === 'origin' ? 'Select Origin' : 'Select Destination', (a) => { s[b.dataset.pick] = { code: a.code, city: a.city }; redraw(); }); });
  $$('[data-leg-pick]', view).forEach((b) => { b.onclick = () => {
    const [i, side] = b.dataset.legPick.split(':');
    pickAirport(`Segment ${Number(i) + 1}: ${side === 'origin' ? 'Select Origin' : 'Select Destination'}`, (a) => {
      s.legs[i][side] = { code: a.code, city: a.city };
      // the next flight usually starts where this one lands
      const next = s.legs[Number(i) + 1];
      if (side === 'destination' && next && next.origin.code === b.querySelector('strong').textContent) next.origin = { code: a.code, city: a.city };
      redraw();
    });
  }; });
  $('[data-add-leg]', view)?.addEventListener('click', () => {
    const last = s.legs[s.legs.length - 1];
    const d = new Date(last.date + 'T00:00:00'); d.setDate(d.getDate() + 5);
    const pad = (n) => String(n).padStart(2, '0');
    s.legs.push({ origin: last.destination, destination: s.legs[0].origin, date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` });
    redraw();
  });
  $$('[data-leg-remove]', view).forEach((b) => { b.onclick = () => { s.legs.splice(Number(b.dataset.legRemove), 1); redraw(); }; });
  $('[data-pax]', view).onclick = () => paxSheet(s, () => { paxLabel(); save(); });

  $$('[data-route]', view).forEach((b) => { b.onclick = () => {
    const [o, oc, d, dc] = popularRoutes()[Number(b.dataset.route)];
    s.origin = { code: o, city: oc }; s.destination = { code: d, city: dc };
    if (s.trip === 'multi') s.trip = 'return';
    save();
    addRecent('flights', { label: `${oc} → ${dc}`, sub: `${date(s.departDate)} · ${s.adults + s.children + s.infants} pax`, href: `#/flights?${simpleQuery(s)}` });
    go(`/flights?${simpleQuery(s)}`);
  }; });
  $$('[data-recent]', view).forEach((b) => { b.onclick = () => go(getRecents('flights')[Number(b.dataset.recent)].href); });
  $('#clear-recent', view)?.addEventListener('click', () => { clearRecents('flights'); home(view); });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (s.trip === 'multi') {
      const bad = s.legs.findIndex((l) => l.origin.code === l.destination.code);
      if (bad >= 0) return toast(`Segment ${bad + 1}: origin and destination cannot be the same.`, 'error');
      const order = s.legs.findIndex((l, i) => i > 0 && l.date < s.legs[i - 1].date);
      if (order >= 0) return toast(`Segment ${order + 1} cannot depart before segment ${order}.`, 'error');
      save();
      const q = new URLSearchParams({ legs: s.legs.map((l) => `${l.origin.code}.${l.destination.code}.${l.date}`).join('~'), adults: s.adults, children: s.children, infants: s.infants, cabin: s.cabin });
      addRecent('flights', { label: `${s.legs[0].origin.city} → ${s.legs[s.legs.length - 1].destination.city}`, sub: `${s.legs.length} flights · ${date(s.legs[0].date)}`, href: `#/flights?${q}` });
      return go(`/flights?${q}`);
    }
    if (s.origin.code === s.destination.code) return toast('Origin and destination cannot be the same.', 'error');
    if (!s.departDate) return toast('Please select a departure date.', 'error');
    save();
    addRecent('flights', { label: `${s.origin.city} → ${s.destination.city}`, sub: `${date(s.departDate)} · ${s.adults + s.children + s.infants} pax`, href: `#/flights?${simpleQuery(s)}` });
    go(`/flights?${simpleQuery(s)}`);
  });
}

function simpleQuery(s) {
  const q = new URLSearchParams({ origin: s.origin.code, destination: s.destination.code, departDate: s.departDate, adults: s.adults, children: s.children, infants: s.infants, cabin: s.cabin });
  if (s.trip === 'return') q.set('returnDate', s.returnDate);
  return q;
}

function defaultLegs(s) {
  return [
    { origin: s.origin, destination: s.destination, date: s.departDate },
    { origin: s.destination, destination: { code: 'IST', city: 'Istanbul' }, date: s.returnDate > s.departDate ? s.returnDate : todayISO(14) },
  ];
}

function pickAirport(title, onPick) {
  const s = sheet(`<h3>${esc(title)}</h3><input class="input" type="search" placeholder="Enter city or airport code" autofocus aria-label="Search airports"><div class="airport-list"></div>`);
  const input = $('input', s.el), list = $('.airport-list', s.el);
  let t, seq = 0;
  const search = async () => {
    const q = input.value.trim();
    const key = q.toLowerCase();
    const mine = ++seq;
    try {
      const res = airportCache.get(key) || (await api(`/api/airports?q=${encodeURIComponent(q)}`)).airports;
      airportCache.set(key, res);
      if (mine !== seq) return; // a newer search is already showing
      list.innerHTML = res.map((a) => `<button type="button" class="airport" data-code="${a.code}"><strong>${esc(a.city)}</strong> <span class="code">${a.code}</span><small>${esc(a.name)}, ${esc(a.country)}</small></button>`).join('') || '<p class="muted pad">No matching airport was found. Please enter the three-letter airport code.</p>';
      $$('.airport', list).forEach((b) => { b.onclick = () => { onPick(res.find((a) => a.code === b.dataset.code)); s.close(); }; });
    } catch (e) { list.innerHTML = errorBox(e.message); }
  };
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(search, 150); });
  search();
  setTimeout(() => input.focus(), 250);
}

function paxSheet(s, onDone) {
  const row = (k, label, hint) => `<div class="stepper-row"><div><strong>${label}</strong><small>${hint}</small></div><div class="stepper"><button type="button" data-dec="${k}" aria-label="Fewer ${label}">−</button><span data-val="${k}">${s[k]}</span><button type="button" data-inc="${k}" aria-label="More ${label}">+</button></div></div>`;
  const sh = sheet(`<h3>Passengers</h3>${row('adults', 'Adults', '12+ years')}${row('children', 'Children', '2–11 years')}${row('infants', 'Infants', 'Under 2 years (on lap)')}
    <h3 class="mt">Cabin Class</h3><div class="chips">${Object.entries(CABIN_LABEL).map(([k, v]) => `<button type="button" class="chip ${s.cabin === k ? 'active' : ''}" data-cabin="${k}">${v}</button>`).join('')}</div>
    <button class="btn btn-primary block mt" data-done>Confirm</button>`, { onClose: onDone });
  const limits = { adults: [1, 9], children: [0, 8], infants: [0, 4] };
  sh.el.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const k = t.dataset.inc || t.dataset.dec;
    if (k) {
      const next = s[k] + (t.dataset.inc ? 1 : -1);
      if (next < limits[k][0] || next > limits[k][1]) return;
      if (k !== 'infants' && t.dataset.inc && s.adults + s.children >= 9) return toast('A maximum of nine (9) passengers is permitted per booking.');
      if (k === 'infants' && next > s.adults) return toast('Each infant must be accompanied by an adult passenger.');
      s[k] = next;
      if (s.infants > s.adults) s.infants = s.adults;
      $$('[data-val]', sh.el).forEach((v) => { v.textContent = s[v.dataset.val]; });
    }
    if (t.dataset.cabin) { s.cabin = t.dataset.cabin; $$('[data-cabin]', sh.el).forEach((c) => c.classList.toggle('active', c === t)); }
    if (t.dataset.done !== undefined) sh.close();
  });
}

// ---------------- Results ----------------
const skeletons = (n) => Array.from({ length: n }, () => `<div class="card offer skeleton" aria-hidden="true"><div class="sk sk-line w40"></div><div class="sk-row"><div class="sk sk-block"></div><div class="sk sk-line w100"></div><div class="sk sk-block"></div></div><div class="sk-row"><div class="sk sk-block"></div><div class="sk sk-line w100"></div><div class="sk sk-block"></div></div><div class="sk sk-line w30 right"></div></div>`).join('');
function queryFrom(params) {
  const base = { adults: Number(params.get('adults') || 1), children: Number(params.get('children') || 0), infants: Number(params.get('infants') || 0), cabin: params.get('cabin') || 'Economy' };
  if (params.get('legs')) {
    return { ...base, legs: params.get('legs').split('~').map((x) => { const [origin, destination, date] = x.split('.'); return { origin, destination, date }; }) };
  }
  return { ...base, origin: params.get('origin'), destination: params.get('destination'), departDate: params.get('departDate'), returnDate: params.get('returnDate') || undefined };
}

const stopsText = (n) => (n === 0 ? 'Non-stop' : `${n} stop${n > 1 ? 's' : ''}`);

function sliceRow(sl) {
  const plus = dayDiff(sl.departAt, sl.arriveAt);
  const via = sl.segments.slice(0, -1).map((g) => g.destination).join(', ');
  return `<div class="slice">
    <div class="t"><strong>${time(sl.departAt)}</strong><small>${esc(sl.origin)}</small></div>
    <div class="path"><small>${duration(sl.durationMin)}</small><div class="line ${sl.stops ? 'has-stop' : ''}"></div><small class="${sl.stops ? 'warn-text' : 'ok-text'}">${stopsText(sl.stops)}${via ? ' · ' + esc(via) : ''}</small></div>
    <div class="t right"><strong>${time(sl.arriveAt)}${plus > 0 ? `<sup>+${plus}</sup>` : ''}</strong><small>${esc(sl.destination)}</small></div>
  </div>`;
}

export function offerCard(o, { link = true } = {}) {
  const airlines = [...new Set(o.slices.flatMap((s) => s.segments.map((g) => g.carrierName)))].join(' + ');
  const tag = link ? 'a' : 'div';
  return `<${tag} class="card offer" ${link ? `href="#/flight/${o.id}"` : ''}>
    <div class="offer-head"><span class="airline">${airlineMark(o.validatingCarrier, { logoUrl: o.logoUrl, name: airlines })}${esc(airlines)}</span>${o.refundable ? '<span class="badge badge-ok">Refundable</span>' : ''}</div>
    ${o.slices.map(sliceRow).join('')}
    <div class="offer-foot"><small>${esc(o.fareBrand || '')}${o.baggage ? ` · ${icon('bag', 'sm')} ${esc(o.baggage)}` : ''}</small><div class="price">${money(o.price.total, o.price.currency)}<small>Total fare</small></div></div>
  </${tag}>`;
}

export async function results(view, _p, params, alive) {
  if (!params.get('origin') && !params.get('legs') && !params.toString()) return go('/', { replace: true }); // opened without a search
  const q = queryFrom(params);
  const key = params.toString();
  const pax = q.adults + q.children + q.infants;
  view.innerHTML = `<div class="page">
    ${crumbs([['Flights', '#/'], ['Search Results']])}
    <div class="results-head">
      <a href="#/" class="back" aria-label="Change search">‹</a>
      <div><h2>${q.legs ? esc(q.legs.map((l) => l.origin).concat(q.legs[q.legs.length - 1].destination).join(' → ')) : `${esc(q.origin)} ${q.returnDate ? '⇄' : '→'} ${esc(q.destination)}`}</h2><small>${q.legs ? `${q.legs.length} flights · ${date(q.legs[0].date)} – ${date(q.legs[q.legs.length - 1].date)}` : `${date(q.departDate)}${q.returnDate ? ' – ' + date(q.returnDate) : ''}`} · ${pax} passenger${pax > 1 ? 's' : ''} · ${CABIN_LABEL[q.cabin] || q.cabin}</small></div>
      <a href="#/" class="btn btn-ghost btn-sm">Modify Search</a>
    </div>
    ${progress('flight', 1)}
    <div class="chips sticky-chips" id="sort">
      <button class="chip active" data-sort="price">Lowest Fare</button><button class="chip" data-sort="time">Shortest Duration</button><button class="chip" data-sort="dep">Earliest Departure</button><button class="chip" data-filter="direct">Non-Stop Only</button>
    </div>
    ${q.legs ? '' : '<div id="near" class="near-dates"><button type="button" class="btn btn-ghost btn-sm" id="near-go">' + icon('calendar', 'sm') + '<span>Compare fares on nearby dates</span></button></div>'}
    <div id="list"><p class="muted small searching">${icon('search', 'sm')} Retrieving available fares. Please wait…</p>${skeletons(4)}</div></div>`;

  let offers;
  if (lastSearch && lastSearch.key === key && Date.now() - lastSearch.at < 25 * 60000) offers = lastSearch.offers;
  else {
    searchCtrl?.abort();
    searchCtrl = new AbortController();
    const ctrl = searchCtrl;
    // stop the request if the customer leaves this page
    const leave = () => { if (!alive()) ctrl.abort(); };
    window.addEventListener('hashchange', leave, { once: true });
    try {
      const d = await api('/api/flights/search', { method: 'POST', body: q, signal: ctrl.signal });
      offers = d.offers;
      if (d.partial) toast('Some airlines did not respond within the allotted time. Available results are displayed.');
      lastSearch = { key, query: d.query, offers, at: Date.now() };
    } catch (e) {
      if (e.cancelled || !alive()) return;
      $('#list', view).innerHTML = `${errorBox(e.message)}<button class="btn btn-primary" id="retry">Retry</button>`;
      $('#retry', view).onclick = () => results(view, _p, params, alive);
      return;
    } finally { window.removeEventListener('hashchange', leave); }
  }
  if (!alive()) return;
  let sort = 'price', direct = false;
  const draw = () => {
    let list = offers.filter((o) => !direct || o.slices.every((s) => s.stops === 0));
    const total = (o) => o.slices.reduce((s, x) => s + x.durationMin, 0);
    list = [...list].sort(sort === 'price' ? (a, b) => a.price.total - b.price.total : sort === 'time' ? (a, b) => total(a) - total(b) : (a, b) => a.slices[0].departAt.localeCompare(b.slices[0].departAt));
    $('#list', view).innerHTML = list.length
      ? `<p class="muted small">${list.length} result${list.length > 1 ? 's' : ''} found. All fares are inclusive of applicable taxes and charges.</p>${list.map((o) => offerCard(o)).join('')}`
      : empty('No Flights Available', direct ? 'No non-stop flights are available. Please include connecting flights.' : 'No flights are available for the selected criteria. Please revise the dates or select an alternative airport.', '<a class="btn btn-primary" href="#/">Modify Search</a>');
  };
  draw();
  // nearby dates: the lowest fare three days either side, shifting the return by the same number of days
  const near = $('#near-go', view);
  if (near) near.onclick = async () => {
    const box = $('#near', view);
    const shift = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    const days = [-3, -2, -1, 0, 1, 2, 3].filter((n) => shift(q.departDate, n) >= todayISO(1));
    box.innerHTML = `<div class="near-strip">${days.map((n) => `<span class="near-day ${n === 0 ? 'on' : ''}" data-n="${n}"><small>${date(shift(q.departDate, n), { weekday: 'short', day: 'numeric', month: 'short' })}</small><strong>${n === 0 ? money(Math.min(...offers.map((o) => o.price.total))) : '…'}</strong></span>`).join('')}</div>`;
    for (const n of days.filter((x) => x !== 0)) {
      if (!alive()) return;
      const body = { ...q, departDate: shift(q.departDate, n), ...(q.returnDate ? { returnDate: shift(q.returnDate, n) } : {}) };
      const cell = box.querySelector(`[data-n="${n}"]`);
      try {
        const d = await api('/api/flights/search', { method: 'POST', body });
        const low = d.offers.length ? Math.min(...d.offers.map((o) => o.price.total)) : null;
        const ps = new URLSearchParams(params); ps.set('departDate', body.departDate); if (body.returnDate) ps.set('returnDate', body.returnDate);
        cell.outerHTML = `<a class="near-day" data-n="${n}" href="#/flights?${ps}"><small>${date(body.departDate, { weekday: 'short', day: 'numeric', month: 'short' })}</small><strong>${low == null ? 'No fares' : money(low)}</strong></a>`;
      } catch { cell.querySelector('strong').textContent = '—'; }
    }
  };
  $('#sort', view).addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.sort) { sort = b.dataset.sort; $$('[data-sort]', view).forEach((c) => c.classList.toggle('active', c === b)); }
    if (b.dataset.filter) { direct = !direct; b.classList.toggle('active', direct); }
    draw();
  });
}

// ---------------- Review + passenger details ----------------
const DRAFT_KEY = (id) => `tp_pax_${id}`;

function paxForm(i, type, d = {}, intl) {
  const titles = type === 'adult' ? ['MR', 'MRS', 'MS'] : ['MSTR', 'MISS'];
  const label = { adult: 'Adult', child: 'Child', infant: 'Infant' }[type];
  return `<fieldset class="card pax" data-i="${i}" data-type="${type}">
    <legend>Passenger ${i + 1} · ${label}</legend>
    <p class="hint">Names must be entered exactly as they appear in the passport.</p>
    <div class="grid-3">
      <label class="field"><small>Title</small><select name="title" required>${titles.map((t) => `<option ${d.title === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="field"><small>Given Name(s)</small><input name="firstName" value="${esc(d.firstName)}" autocomplete="given-name" required></label>
      <label class="field"><small>Surname</small><input name="lastName" value="${esc(d.lastName)}" autocomplete="family-name" required></label>
    </div>
    <div class="grid-2">
      <label class="field"><small>Gender</small><select name="gender"><option value="M" ${d.gender !== 'F' ? 'selected' : ''}>Male</option><option value="F" ${d.gender === 'F' ? 'selected' : ''}>Female</option></select></label>
      <label class="field"><small>Date of Birth</small><input type="date" name="birthDate" value="${esc(d.birthDate)}" max="${todayISO()}" required></label>
    </div>
    ${intl ? `<div class="grid-2">
      <label class="field"><small>Passport Number</small><input name="passportNumber" value="${esc(d.passportNumber)}" autocapitalize="characters" required></label>
      <label class="field"><small>Passport Expiry Date</small><input type="date" name="passportExpiry" value="${esc(d.passportExpiry)}" min="${todayISO()}" required></label>
      <label class="field"><small>Issuing Country</small><select name="passportCountry">${countryOptions(d.passportCountry || 'PK')}</select></label>
      <label class="field"><small>Nationality</small><select name="nationality">${countryOptions(d.nationality || 'PK')}</select></label>
    </div>` : `<label class="field"><small>CNIC / B-Form Number (optional)</small><input name="cnic" value="${esc(d.cnic)}" inputmode="numeric" placeholder="42101-1234567-1"></label>`}
  </fieldset>`;
}

// A per-flight detail card styled like a paper boarding pass: a navy header strip, large airport
// codes either side of the route line, a perforated "tear" between the summary and the stub, and
// a barcode-style flourish. Connections keep the existing segment-by-segment breakdown underneath,
// since a non-stop fare's single segment would just repeat what the pass already shows.
function boardingPass(sl, i, offer, query, paxCount) {
  const plus = dayDiff(sl.departAt, sl.arriveAt);
  const label = offer.slices.length > 2 || query.tripType === 'multi' ? `Flight ${i + 1}` : i === 0 ? 'Outbound Flight' : 'Return Flight';
  const first = sl.segments[0];
  const cabin = CABIN_LABEL[first.cabin] || first.cabin || CABIN_LABEL[query.cabin] || query.cabin;
  const sub = [duration(sl.durationMin), stopsText(sl.stops), sl.segments.length === 1 ? first.aircraft : ''].filter(Boolean).join(' · ');
  return `<div class="card itinerary boarding-pass">
    <div class="bp-strip">
      <span class="bp-airline">${airlineMark(first.carrier, { logoUrl: first.logoUrl, name: first.carrierName })}${esc(first.carrierName)}</span>
      <span class="bp-label">${esc(label)} · ${date(sl.departAt)}</span>
    </div>
    <div class="bp-main">
      <div class="bp-port"><strong>${esc(sl.origin)}</strong><span>${time(sl.departAt)}</span></div>
      <div class="bp-route" aria-hidden="true"><span class="bp-dot"></span><span class="bp-dash"></span>${icon('plane', 'sm')}<span class="bp-dash"></span><span class="bp-dot"></span></div>
      <div class="bp-port right"><strong>${esc(sl.destination)}</strong><span>${time(sl.arriveAt)}${plus > 0 ? `<sup title="Arrives the next day">+${plus}</sup>` : ''}</span></div>
    </div>
    <p class="bp-sub">${esc(sub)}</p>
    <div class="bp-cut" aria-hidden="true"><i></i><i></i></div>
    <div class="bp-stub">
      <div><small>Passenger${paxCount > 1 ? 's' : ''}</small><strong>${paxCount}</strong></div>
      <div><small>Class</small><strong>${esc(cabin || '')}</strong></div>
      <div><small>Flight No.</small><strong>${esc(sl.segments.map((g) => g.flightNumber).join(' / '))}</strong></div>
      <div class="bp-barcode" aria-hidden="true"></div>
    </div>
    ${sl.segments.length > 1 ? `<div class="bp-segs">${sl.segments.map((g, j) => `${j > 0 ? `<div class="layover">Connection at ${esc(g.origin)} · ${duration(Math.round((Date.parse(g.departAt) - Date.parse(sl.segments[j - 1].arriveAt)) / 60000))} layover</div>` : ''}
      <div class="seg-row"><div class="seg-times"><strong>${time(g.departAt)}</strong><span class="dot"></span><strong>${time(g.arriveAt)}${dayDiff(sl.departAt, g.arriveAt) > 0 ? `<sup class="next-day" title="Arrives the next day">+${dayDiff(sl.departAt, g.arriveAt)}</sup>` : ''}</strong></div>
      <div class="seg-info"><strong>${esc(g.origin)}</strong><small class="seg-air">${airlineMark(g.carrier, { logoUrl: g.logoUrl, name: g.carrierName })}${esc(g.carrierName)} · ${esc(g.flightNumber)}${g.aircraft ? ' · ' + esc(g.aircraft) : ''} · ${esc(CABIN_LABEL[g.cabin] || g.cabin || '')} · ${duration(g.durationMin)}</small><strong>${esc(g.destination)}</strong></div></div>`).join('')}</div>` : ''}
  </div>`;
}

export async function review(view, { id }, _q, alive) {
  view.innerHTML = `<div class="page">${loading('Verifying the current fare with the airline. Please wait…')}</div>`;
  let d;
  try { d = await api(`/api/flights/offers/${encodeURIComponent(id)}/price`, { method: 'POST' }); }
  catch (e) {
    if (!alive()) return;
    view.innerHTML = `<div class="page">${empty('Fare No Longer Available', e.message, '<a class="btn btn-primary" href="#/">New Search</a>')}</div>`;
    return;
  }
  if (!alive()) return;
  const { offer, query, priceChanged, international } = d;
  const types = [...Array(query.adults).fill('adult'), ...Array(query.children).fill('child'), ...Array(query.infants).fill('infant')];
  let draft = {};
  try { draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY(id))) || {}; } catch {}
  const u = state.user;
  // Draft may have been saved before sign-in, so fill any blanks from the account
  const dc = draft.contact || {};
  const contact = { name: dc.name || u?.name || '', email: dc.email || u?.email || '', phone: dc.phone || u?.phone || '' };

  view.innerHTML = `<div class="page narrow">
    ${crumbs([['Flights', '#/'], ['Search Results', 'javascript:history.back()'], ['Itinerary Review']])}
    <div class="results-head"><a href="javascript:history.back()" class="back" aria-label="Back">‹</a><div><h2>Itinerary Review</h2><small>${esc(routeText(offer.slices))}</small></div></div>
    ${progress('flight', 2)}
    ${priceChanged ? '<div class="alert alert-warn">Please note: the airline has revised this fare. The updated amount is shown below.</div>' : ''}
    ${offer.slices.map((sl, i) => boardingPass(sl, i, offer, query, types.length)).join('')}
    <div class="card fare"><h4>Fare Summary</h4>
      <div class="kv"><span>Base Fare</span><span>${money(offer.price.base, offer.price.currency)}</span></div>
      <div class="kv"><span>Taxes and Charges</span><span>${money(offer.price.taxes, offer.price.currency)}</span></div>
      <div class="kv total"><span>Total (${types.length} passenger${types.length > 1 ? 's' : ''})</span><span>${money(offer.price.total, offer.price.currency)}</span></div>
      <p class="muted small">${offer.baggage ? `Checked baggage allowance: ${esc(offer.baggage)}. ` : ''}${offer.refundable ? 'Refundable fare (airline penalties may apply).' : 'Airline fare rules and change fees apply.'}</p>
    </div>
    <form id="pax-form" novalidate>
      ${types.map((t, i) => paxForm(i, t, draft.passengers?.[i], international)).join('')}
      <fieldset class="card"><legend>Contact Information</legend><p class="hint">The booking confirmation and electronic tickets will be sent to these details.</p>
        <label class="field"><small>Full Name</small><input name="c_name" value="${esc(contact.name)}" autocomplete="name" required></label>
        <div class="grid-2"><label class="field"><small>Email</small><input type="email" name="c_email" value="${esc(contact.email)}" autocomplete="email" required></label>
        <label class="field"><small>Mobile Number</small><input type="tel" name="c_phone" value="${esc(contact.phone)}" autocomplete="tel" placeholder="+92 300 1234567" required></label></div>
      </fieldset>
      <div class="paybar"><div><small>Total</small><strong>${money(offer.price.total, offer.price.currency)}</strong></div>
        <button class="btn btn-primary btn-lg" type="submit">${state.user ? 'Proceed to Payment' : 'Log In to Continue'}</button></div>
    </form></div>`;

  const form = $('#pax-form', view);
  const collect = () => ({
    passengers: $$('.pax', form).map((fs) => {
      const o = { type: fs.dataset.type };
      $$('input,select', fs).forEach((el) => { o[el.name] = el.value.trim(); });
      return o;
    }),
    contact: { name: form.c_name.value.trim(), email: form.c_email.value.trim(), phone: form.c_phone.value.trim() },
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
        const { booking } = await api('/api/bookings', { method: 'POST', body: { offerId: id, ...data } });
        sessionStorage.removeItem(DRAFT_KEY(id));
        toast(booking.pnr ? `Reservation confirmed. PNR: ${booking.pnr}` : 'Booking received. Payment is required to confirm the reservation with the airline.', 'success');
        go(`/pay/booking/${booking.ref}`, { replace: true });
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

export { formData };

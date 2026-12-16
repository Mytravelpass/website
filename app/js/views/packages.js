import { icon } from '../icons.js';
import { hotelImage, airlineMark, countryPicture, tourPicture } from '../art.js';
import { api, state, openFile } from '../api.js';
import { $, $$, esc, money, time, date, dateTime, duration, todayISO, toast, busy, loading, empty, errorBox, badge, payBadge, stars, crumbs, progress, countryOptions, confirmSheet, countdown } from '../ui.js';
import { go, needLogin } from '../nav.js';

// Tour Packages: budget planner → package options (Economy to Premium) → package detail and traveller details → payment →
// order page with visa documents and confirmation by staff.
const FORM_KEY = 'tp_pkg_search';
const DRAFT_KEY = (id) => `tp_pkg_draft_${id}`;
let metaCache = null;
const getMeta = async () => (metaCache ||= await api('/api/packages/meta'));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const shortDate = (x) => date(x, { day: 'numeric', month: 'short', year: 'numeric' });
const longDate = (x) => date(x, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const paxText = (a, c) => `${plural(a, 'adult')}${c ? `, ${plural(c, 'child').replace('childs', 'children')}` : ''}`;
const regionText = (d) => (d.region === 'domestic' ? 'Pakistan' : d.country);
const TIER_ORDER = ['economy', 'standard', 'superior', 'premium'];

function savedForm() { try { return JSON.parse(sessionStorage.getItem(FORM_KEY)) || {}; } catch { return {}; } }
function defaults() { return { budget: 100000, origin: 'KHI', startDate: todayISO(35), nights: 5, adults: 2, children: 0, theme: '', region: '', scope: 'complete', destination: '' }; }

// ---------------- Planner form ----------------
export async function home(view) {
  view.innerHTML = `<div class="page">${loading()}</div>`;
  const m = await getMeta();
  const s = { ...defaults(), ...savedForm() };
  if (!s.startDate || s.startDate < todayISO(2)) s.startDate = todayISO(35);
  const opt = (list, sel) => list.map(([v, l]) => `<option value="${v}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  view.innerHTML = `
  <section class="hero hero-travel"><div class="hero-inner">
    <span class="overline">Tour Planner</span>
    <h1>Make Your Tour</h1>
    <p>Pick a country, your budget and dates. We put the whole trip together: flights, visa, hotel, then tours. Meals are not included.</p>
  </div></section>
  <div class="page page-overlap">
    <form class="card search-card pkg-form" id="pkg-form" novalidate>
      <fieldset class="scope-pick" aria-label="Package type">
        ${(m.scopes || []).map((sc) => `<label class="scope-opt"><input type="radio" name="scope" value="${sc.key}" ${s.scope === sc.key ? 'checked' : ''}>
          <span><strong>${esc(sc.label)}</strong><small>${esc(sc.note)}</small></span></label>`).join('')}
      </fieldset>
      <div class="pkg-grid">
        <label class="field pkg-dest"><small>Destination</small><select name="destination">
          <option value="">All featured destinations</option>
          <optgroup label="Featured">${m.destinations.map((d) => `<option value="${esc(d.key)}" ${s.destination === d.key ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</optgroup>
          ${(m.countries || []).length ? `<optgroup label="All countries">${m.countries.map((d) => `<option value="${esc(d.key)}" ${s.destination === d.key ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</optgroup>` : ''}
        </select></label>
        <label class="field pkg-budget"><small>Budget per Person (PKR)</small><input name="budget" inputmode="numeric" autocomplete="off" value="${fmt(s.budget)}" required aria-describedby="budget-help">
          <span class="help" id="budget-help">The amount each traveller wishes to spend in total, including flights, hotel, visa and tours.</span></label>
        <label class="field"><small>Departing From</small><select name="origin">${opt(m.departures.map((d) => [d.code, `${d.city} (${d.code})`]), s.origin)}</select></label>
        <label class="field"><small>Departure Date</small><input type="date" name="startDate" value="${s.startDate}" min="${todayISO(2)}" required></label>
        <label class="field"><small>Duration</small><select name="nights">${opt(range(2, 21).map((n) => [n, `${n} Nights / ${n + 1} Days`]), s.nights)}</select></label>
        <div class="field-pair">
          <label class="field"><small>Adults (12+)</small><select name="adults">${opt(range(1, 9).map((n) => [n, n]), s.adults)}</select></label>
          <label class="field"><small>Children (2–11)</small><select name="children">${opt(range(0, 4).map((n) => [n, n]), s.children)}</select></label>
        </div>
        <label class="field pkg-half" data-any-only><small>Region</small><select name="region">${opt([['', 'All Destinations'], ['international', 'International'], ['domestic', 'Within Pakistan']], s.region)}</select></label>
        <label class="field pkg-half" data-any-only><small>Type of Trip</small><select name="theme">${opt([['', 'Any'], ...m.themes.map((t) => [t.key, t.label])], s.theme)}</select></label>
      </div>
      <button class="btn btn-primary btn-lg block" type="submit">${icon('search')}<span>Make My Tour</span></button>
    </form>

    <section class="section"><div class="section-head"><h2>How It Works. <span class="h2-more">Six steps, one price.</span></h2></div>
      <ol class="how-steps">
        <li><b>1</b><div><h4>State Your Budget</h4><p>Enter the amount per person, departure city, travel dates and the number of travellers.</p></div></li>
        <li><b>2</b><div><h4>Compare Packages</h4><p>Packages within your budget are listed from Economy to Premium: a complete package, or flights, visa and hotel only.</p></div></li>
        <li><b>3</b><div><h4>Pay and Submit Documents</h4><p>Pay online and, for international travel, upload the visa documents for each traveller.</p></div></li>
        <li><b>4</b><div><h4>Confirmation by Our Team</h4><p>Our team verifies and confirms every arrangement and issues your travel documents.</p></div></li>
      </ol>
    </section>

    <section class="section"><div class="section-head"><h2>Featured Destinations</h2><span class="muted small">Package levels: ${m.tiers.map((t) => esc(t.label)).join(', ')}</span></div>
      <div class="dest-grid">${m.destinations.map((d) => `<div class="dest-item"><strong>${esc(d.name)}</strong>
        <small>${esc(regionText(d))} · ${d.minNights} to ${d.maxNights} nights${d.months.length ? ' · seasonal' : ''}</small><p>${esc(d.summary)}</p></div>`).join('')}</div>
      ${(m.countries || []).length ? `<p class="muted small mt">Packages are also available for ${m.countries.length} more countries: choose one under Destination.</p>` : ''}
    </section>
    <p class="inset-note">Package prices are calculated from current airline fares and hotel rates. Tours are paid in full when booked, and everything is booked as soon as the payment is received, so prices cannot rise.</p>
  </div>`;

  const form = $('#pkg-form', view);
  const budgetIn = form.budget;
  // Region and trip type only apply when searching all featured destinations
  const syncDest = () => { $$('[data-any-only]', form).forEach((el) => { el.hidden = !!form.destination.value; }); };
  form.destination.addEventListener('change', syncDest);
  syncDest();
  budgetIn.addEventListener('blur', () => { const n = Number(budgetIn.value.replace(/[^\d]/g, '')); if (n) budgetIn.value = fmt(n); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const budget = Number(String(f.budget).replace(/[^\d]/g, ''));
    if (!(budget >= 10000)) { budgetIn.focus(); return toast('Please enter a budget per person of at least Rs 10,000.', 'error'); }
    if (!f.startDate || f.startDate < todayISO()) { form.startDate.focus(); return toast('Please select a departure date.', 'error'); }
    if (Number(f.adults) + Number(f.children) > 9) return toast('A maximum of nine (9) travellers is permitted per package.', 'error');
    const s2 = { budget, origin: f.origin, startDate: f.startDate, nights: Number(f.nights), adults: Number(f.adults), children: Number(f.children), theme: f.destination ? '' : f.theme, region: f.destination ? '' : f.region, scope: f.scope === 'essentials' ? 'essentials' : 'complete', destination: f.destination || '' };
    try { sessionStorage.setItem(FORM_KEY, JSON.stringify(s2)); } catch {}
    const p = new URLSearchParams(Object.entries(s2).filter(([, v]) => v !== '' && v != null));
    go(`/packages/results?${p}`);
  });
}

// ---------------- Package options ----------------
function includes(p) {
  const tours = p.tours || [];
  const intl = p.destination.region === 'international';
  const rows = [
    ['plane', p.flight ? `Return flights · ${esc(p.flight.carrierName)} · ${p.flight.stops ? plural(p.flight.stops, 'stop') : 'Non-stop'}` : 'Road travel by private car with driver'],
    ['passport', p.visa ? `Visa: ${esc(p.visa.visaType)}` : p.visaByTeam ? 'Visa arranged by our team (quoted separately)' : intl ? 'No advance visa required' : 'No visa required (CNIC)'],
    ['hotel', p.stays.map((st) => `${plural(st.nights, 'night')} ${esc(st.cityName)}, ${st.hotel.stars}-star, ${st.board === 'Room Only' ? 'room only' : esc(st.board)}`).join('; ')],
    ['info', 'Meals not included'],
  ];
  if (p.scope !== 'essentials') {
    rows.push(['pin', tours.length ? `${plural(tours.length, 'excursion')}: ${esc(tours.slice(0, 2).join(', '))}${tours.length > 2 ? ` and ${tours.length - 2} more` : ''}` : (p.transfers ? 'Airport transfers; no excursions at this level' : 'No excursions at this level')]);
    rows.push(['guide', p.guide ? esc(p.guide) : 'Self-guided']);
  }
  if (p.insurance) rows.push(['shield', 'Travel insurance']);
  if (p.vaccinations) rows.push(['syringe', 'Vaccination assistance and certificates']);
  return `<ul class="pkg-incl">${rows.map(([ic, t]) => `<li>${icon(ic, 'sm')}<span>${t}</span></li>`).join('')}</ul>
    ${p.selfArranged?.length ? `<p class="pkg-self">You arrange: ${esc(p.selfArranged.join(', ').toLowerCase())}</p>` : ''}`;
}

// While the planner works: each part of the package appears as it is added, then the options are shown
const BUILD_STEPS = {
  complete: [['plane', 'Searching return flights'], ['passport', 'Arranging the visa'], ['hotel', 'Selecting hotels'], ['pin', 'Planning excursions and tours'],
    ['guide', 'Assigning your tour guide'], ['shield', 'Adding travel insurance'], ['syringe', 'Checking vaccinations'], ['sparkle', 'Comparing Economy to Premium']],
  essentials: [['plane', 'Searching return flights'], ['passport', 'Arranging the visa'], ['hotel', 'Selecting hotels'], ['sparkle', 'Comparing Economy to Premium']],
};
function builder(scope, where) {
  const steps = BUILD_STEPS[scope] || BUILD_STEPS.complete;
  return `<div class="card builder" role="status" aria-live="polite">
    <div class="builder-head"><span class="builder-orb" aria-hidden="true">${icon('suitcase')}</span>
      <div><h3>Building your packages</h3><p class="muted">${esc(where)}</p></div></div>
    <ol class="builder-steps">${steps.map(([ic, t], i) => `<li data-step="${i}"><span class="bs-ic">${icon(ic, 'sm')}</span><span class="bs-text">${esc(t)}</span><span class="bs-state" aria-hidden="true"></span></li>`).join('')}</ol>
    <div class="builder-bar" aria-hidden="true"><span></span></div>
  </div>`;
}
// Animates the steps; resolves when the animation has run its course (or immediately for reduced motion)
function runBuilder(root, alive) {
  const items = $$('.builder-steps li', root);
  const bar = $('.builder-bar span', root);
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const gap = reduced ? 0 : 420;
  let i = 0;
  return new Promise((resolve) => {
    const tick = () => {
      if (!alive()) return resolve();
      items.forEach((li, k) => { li.classList.toggle('done', k < i); li.classList.toggle('now', k === i); });
      if (bar) bar.style.width = `${Math.min(100, Math.round((i / items.length) * 100))}%`;
      if (i >= items.length) return resolve();
      i++;
      setTimeout(tick, gap);
    };
    tick();
  });
}
const finishBuilder = (root) => { $$('.builder-steps li', root).forEach((li) => { li.classList.remove('now'); li.classList.add('done'); }); const b = $('.builder-bar span', root); if (b) b.style.width = '100%'; };

function card(p, pax, best = false) {
  const diff = Math.round(Math.abs(p.budget.difference) / pax);
  return `<a class="card pkg-card${best ? ' is-best' : ''}" href="#/package/${p.id}">
    ${best ? '<span class="best-badge">Best Value</span>' : ''}
    <div class="pkg-top"><div><span class="pkg-region">${esc(regionText(p.destination))}</span><h3>${esc(p.destination.name)}</h3></div><span class="tier-tag tier-${p.tier}">${esc(p.tierLabel)}</span></div>
    ${includes(p)}
    <div class="pkg-bottom"><div class="pkg-price"><small>Price per person</small><strong>${money(p.price.perPerson, p.price.currency)}</strong><small>Total for ${plural(pax, 'traveller')}: ${money(p.price.total, p.price.currency)}</small></div>
      <span class="pkg-budget-note ${p.budget.within ? 'ok-text' : 'warn-text'}">${p.budget.within ? (diff ? `${money(diff)} per person within budget` : 'Matches your budget') : `${money(diff)} per person above budget`}</span></div>
  </a>`;
}

export async function results(view, _p, q, alive) {
  const s = { budget: Number(q.get('budget')), origin: q.get('origin'), startDate: q.get('startDate'), nights: Number(q.get('nights') || 5), adults: Number(q.get('adults') || 1), children: Number(q.get('children') || 0), theme: q.get('theme') || '', region: q.get('region') || '', scope: q.get('scope') === 'essentials' ? 'essentials' : 'complete', destination: q.get('destination') || '' };
  const head = (sub = '') => `${crumbs([['Make Your Tour', '#/packages'], ['Tour Options']])}
    <div class="results-head"><a href="#/packages" class="back" aria-label="Modify search">‹</a><div><h2>Tour Options</h2><small>${sub}</small></div><a href="#/packages" class="btn btn-ghost btn-sm">Modify Search</a></div>
    ${progress('package', 1)}`;
  const meta = await getMeta().catch(() => ({ destinations: [], countries: [] }));
  const picked = [...(meta.destinations || []), ...(meta.countries || [])].find((x) => x.key === s.destination);
  const where = `${picked ? esc(picked.name) : 'All featured destinations'} · ${paxText(s.adults, s.children)} · ${s.nights} nights`;
  view.innerHTML = `<div class="page">${head(`Budget ${money(s.budget || 0)} per person`)}${builder(s.scope, where)}</div>`;
  window.scrollTo(0, 0);
  const stage = $('.builder', view);
  let d;
  try {
    [d] = await Promise.all([api('/api/packages/search', { method: 'POST', body: s }), runBuilder(stage, alive)]);
  } catch (e) {
    if (!alive()) return;
    view.innerHTML = `<div class="page">${head()}${errorBox(e.message)}<div class="row gap"><a class="btn btn-primary" href="#/packages">Modify Search</a><button class="btn btn-ghost" type="button" id="pkg-retry">Try Again</button></div></div>`;
    $('#pkg-retry', view).onclick = () => results(view, _p, q, alive);
    return;
  }
  if (!alive()) return;
  finishBuilder(stage);
  await new Promise((r) => setTimeout(r, 250));
  if (!alive()) return;
  const Q = d.query, pax = Q.adults + Q.children;
  const sub = `${Q.scope === 'essentials' ? 'Flight + Visa + Hotel' : 'Complete Package'} · Budget ${money(Q.budget)} per person · ${paxText(Q.adults, Q.children)} · ${Q.nights} nights from ${esc(Q.originCity)} · ${shortDate(Q.startDate)}`;
  const byTier = Object.fromEntries(TIER_ORDER.map((k) => [k, d.packages.filter((p) => p.tier === k).sort((x, y) => x.price.perPerson - y.price.perPerson)]));
  const tiers = d.tiers.filter((t) => byTier[t.key].length);
  // one destination: show its four levels side by side instead of one section per level
  const single = new Set(d.packages.map((p) => p.destKey)).size === 1 && d.packages.length > 1;
  const SHOW = 6;
  view.innerHTML = `<div class="page">${head(sub)}
    ${d.packages.length ? `<div class="alert alert-info"><strong>${plural(d.packages.length, 'package')} within your budget</strong>, listed from the most economical to the most premium. ${Q.scope === 'essentials' ? 'Prices include flights, visa fees and hotel; everything else is arranged by you.' : 'Prices include every component shown on each package.'}</div>
      ${single ? '' : `<div class="chips" id="tier-chips" role="group" aria-label="Package level"><button type="button" class="chip active" data-tier="all">All Levels (${d.packages.length})</button>${tiers.map((t) => `<button type="button" class="chip" data-tier="${t.key}">${esc(t.label)} (${byTier[t.key].length})</button>`).join('')}</div>`}
      ${single ? `<div class="pkg-compare">${TIER_ORDER.flatMap((k) => byTier[k]).map((p, i) => card(p, pax, p.budget.within && i === TIER_ORDER.flatMap((k) => byTier[k]).findIndex((x) => x.budget.within && x.tier === 'standard'))).join('')}</div>` : tiers.map((t) => `<section class="tier-sec" data-tier-sec="${t.key}">
        <div class="tier-head"><h3><span class="tier-tag tier-${t.key}">${esc(t.label)}</span> ${esc(t.label)} Packages</h3><p>${esc(t.note)}</p></div>
        <div class="pkg-list">${byTier[t.key].map((p, i) => `<div class="pkg-cell" ${i >= SHOW ? 'hidden' : ''}>${card(p, pax, i === 0 && byTier[t.key].length > 1)}</div>`).join('')}</div>
        ${byTier[t.key].length > SHOW ? `<button type="button" class="btn btn-ghost btn-sm" data-more="${t.key}">Show all ${byTier[t.key].length} ${esc(t.label)} packages</button>` : ''}
      </section>`).join('')}`
    : (!d.above.length && d.notices.length && Q.destination)
      ? empty('Not Available for These Dates', d.notices.join(' '), '<a class="btn btn-primary" href="#/packages">Modify Search</a>', 'calendar')
      : (Q.destination && d.above.length) ? `<div class="alert alert-warn"><strong>No ${esc(d.above[0].destination?.name || 'tour')} package fits ${money(Q.budget)} per person</strong> for these dates. Every level is listed below from the most economical, with the amount above your budget. You can raise the budget or shorten the stay.</div>`
      : empty('No Package Within This Budget', `No complete package could be prepared within ${money(Q.budget)} per person for the selected dates. You may increase the budget, shorten the duration or change the travel dates.${d.above.length ? ' The closest options are shown below.' : ''}`, '<a class="btn btn-primary" href="#/packages">Modify Search</a>', 'suitcase')}
    ${d.above.length ? `<section class="tier-sec above-sec"><div class="tier-head"><h3>${Q.destination ? 'Options Above Your Budget' : 'Closest Options Above Your Budget'}</h3><p>${Q.destination ? 'Higher levels for this destination, from the most economical.' : 'Destinations for which no package fits the budget, with the most economical option for each.'}</p></div>
      <div class="pkg-list">${d.above.map((p) => `<div class="pkg-cell">${card(p, pax)}</div>`).join('')}</div></section>` : ''}
    ${d.notices.length ? `<details class="card notices"><summary>Destinations not included in these results (${d.notices.length})</summary><ul>${d.notices.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}
  </div>`;

  $$('#tier-chips .chip', view).forEach((c) => { c.onclick = () => {
    $$('#tier-chips .chip', view).forEach((x) => x.classList.toggle('active', x === c));
    $$('[data-tier-sec]', view).forEach((sec) => { sec.hidden = c.dataset.tier !== 'all' && sec.dataset.tierSec !== c.dataset.tier; });
  }; });
  $$('[data-more]', view).forEach((b) => { b.onclick = () => { $$(`[data-tier-sec="${b.dataset.more}"] .pkg-cell`, view).forEach((x) => { x.hidden = false; }); b.remove(); }; });
}

// ---------------- Package detail and traveller details ----------------
function sliceHtml(sl, label) {
  return `<div class="pkg-slice"><h5>${esc(label)} · ${longDate(sl.departAt)}</h5>
    ${sl.segments.map((g, j) => `${j > 0 ? `<div class="layover">Connection at ${esc(g.origin)} · ${duration(Math.round((Date.parse(g.departAt) - Date.parse(sl.segments[j - 1].arriveAt)) / 60000))} layover</div>` : ''}
    <div class="seg-row"><div class="seg-times"><strong>${time(g.departAt)}</strong><span class="dot"></span><strong>${time(g.arriveAt)}${g.arriveAt.slice(0, 10) > sl.departAt.slice(0, 10) ? '<sup class="next-day" title="Arrives the next day">+1</sup>' : ''}</strong></div>
    <div class="seg-info"><strong>${esc(g.origin)}</strong><small class="seg-air">${airlineMark(g.carrier, { logoUrl: g.logoUrl, name: g.carrierName })}${esc(g.carrierName || g.carrier)} · ${esc(g.flightNumber)} · ${duration(g.durationMin)}</small><strong>${esc(g.destination)}</strong></div></div>`).join('')}</div>`;
}
function itineraryHtml(days) {
  return `<ol class="itin">${days.map((d) => `<li><div class="itin-day"><strong>Day ${d.day}</strong><small>${date(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}</small></div>
    <div class="itin-body"><strong>${esc(d.title)}</strong><ul>${d.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    ${d.overnight ? `<p class="itin-night">${icon('hotel', 'sm')}<span>Overnight: ${esc(d.overnight)}</span></p>` : ''}</div></li>`).join('')}</ol>
    <p class="small muted">Meals are not included. Times are local and may change with airline schedules; final timings are confirmed with your travel documents.</p>`;
}
function priceHtml(p, pax) {
  const pr = p.price;
  const row = (k, v) => (v ? `<div class="kv"><span>${k}</span><span>${money(v, pr.currency)}</span></div>` : '');
  return `${row(p.flight ? `Return flights (${plural(pax, 'traveller')})` : '', pr.flights)}
    ${row(p.visa ? `Visa fees (${pax} × ${money(p.visa.feePerPerson, pr.currency)})` : '', pr.visa)}
    ${row('Hotel accommodation (room only)', pr.hotels)}${row('Excursions, tours and transfers', pr.tours)}${row(p.guide ? `Tour guide (${plural(p.guide.days, 'day')})` : '', pr.guide)}
    ${row('Travel insurance', pr.insurance)}
    ${row(p.vaccinations ? `Vaccination assistance (${pax} × ${money(p.vaccinations.feePerPerson, pr.currency)})` : '', pr.vaccinations)}${row('Service charges', pr.serviceCharge)}
    <div class="kv total"><span>Total for ${plural(pax, 'traveller')}</span><span>${money(pr.total, pr.currency)}</span></div>
    <div class="kv"><span>Price per person</span><span><strong>${money(pr.perPerson, pr.currency)}</strong></span></div>`;
}
function componentsHtml(p) {
  return `
    ${p.flight ? `<div class="card"><h4>Flights</h4>${p.flight.slices.map((sl, i) => sliceHtml(sl, i === 0 ? 'Outbound Flight' : 'Return Flight')).join('')}
      <p class="muted small">${p.flight.baggage ? `Checked baggage allowance: ${esc(p.flight.baggage)}. ` : ''}Economy class. Airline fare rules apply.</p></div>`
      : `<div class="card"><h4>${/road/i.test(p.transportNote || 'road') ? 'Ground Transport' : 'Flights'}</h4><p>${esc(p.transportNote || 'Travel by road.')}</p></div>`}
    <div class="card"><h4>Visa</h4>${p.visa ? `<div class="kv"><span>Visa</span><span>${esc(p.visa.country)}: ${esc(p.visa.visaType)}</span></div>
      <div class="kv"><span>Processing time</span><span>${esc(p.visa.processingDays || '')}</span></div><div class="kv"><span>Fee per person</span><span>${money(p.visa.feePerPerson)}</span></div>
      <p class="small mt">After booking, the documents required for the visa are uploaded for each traveller. <a href="#/visa/${p.visa.productId}">View the document checklist</a>.</p>`
      : `<p>${esc(p.visaNote || 'No visa is required for this package.')}</p>`}</div>
    <div class="card"><h4>Hotel Accommodation</h4>${p.stays.map((s) => s.own ? `<div class="pkg-stay"><h5>${esc(s.cityName)}: your own accommodation</h5><p class="muted small">${longDate(s.checkIn)} to ${longDate(s.checkOut)} · ${plural(s.nights, 'night')}. Arranged by you.</p></div>` : `<div class="pkg-stay">${hotelImage(s.hotel, { cls: 'pkg-stay-img' })}<h5>${esc(s.hotel.name)} ${stars(s.hotel.stars)}</h5>
      <p class="muted small">${esc(s.hotel.address || s.cityName)}${s.hotel.distance ? ` · ${esc(s.hotel.distance)}` : ''}</p>
      <div class="kv"><span>Check-in</span><span>${longDate(s.checkIn)}</span></div><div class="kv"><span>Check-out</span><span>${longDate(s.checkOut)}</span></div>
      <div class="kv"><span>Nights</span><span>${s.nights}</span></div><div class="kv"><span>Rooms</span><span>${s.rooms} × ${esc(s.room)}</span></div>
      <div class="kv"><span>Meals</span><span>${s.board === 'Room Only' ? 'Not included (room only)' : esc(s.board)}</span></div><div class="kv"><span>Cancellation</span><span>${esc(s.cancellation || '')}</span></div></div>`).join('')}</div>
    ${p.custom && p.selfArranged?.length ? `<div class="card self-card"><h4>Arranged by You</h4><p>You chose to arrange these yourself: ${esc(p.selfArranged.join(', ').toLowerCase())}.</p></div>` : ''}
    ${p.scope === 'essentials' ? `<div class="card self-card"><h4>Arranged by You</h4><p>This is a Flight + Visa + Hotel package. The following are not included and are arranged by you: ${esc((p.selfArranged || []).join(', ').toLowerCase())}.</p>
      <p class="small muted">Prefer everything taken care of? Search again and choose Complete Package.</p></div>` : `<div class="card"><h4>Excursions, Tours and Transfers</h4><ul class="tour-list">${p.tours.map((t) => `<li>${t.kind === 'transfer' ? '' : tourPicture(t, p.destination.region === 'domestic' ? 'PK' : p.destination.countryCode, { cls: 'tl-img' })}<div><strong>${esc(t.name)}</strong><span class="req-tag ${t.kind === 'transfer' ? '' : 'req-tag-must'}">${t.kind === 'transfer' ? 'Transfer' : 'Excursion'}</span></div>
      <small>${esc(t.duration || '')}${t.description ? ` · ${esc(t.description)}` : ''}</small></li>`).join('') || (p.custom ? '<li><small>No excursions or transport chosen.</small></li>' : '<li><small>No tours are included at this package level.</small></li>')}</ul></div>
    <div class="card"><h4>Tour Guide</h4>${p.guide ? `<div class="kv"><span>Guide</span><span>${esc(p.guide.label)}</span></div><p class="small muted">${esc(p.guide.detail || p.guide.description || '')}</p>` : (p.custom ? '<p>No private guide chosen. Excursions include their own local guide where stated.</p>' : '<p>Self-guided: no guide is included at the Economy level. A guide can be added on request.</p>')}</div>`}
    ${p.insurance ? `<div class="card"><h4>Travel Insurance</h4><div class="kv"><span>Plan</span><span>${esc(p.insurance.name)}</span></div>${p.insurance.coverage ? `<div class="kv"><span>Cover</span><span>${esc(p.insurance.coverage)}</span></div>` : ''}</div>` : ''}
    ${p.vaccinations ? `<div class="card"><h4>Vaccinations</h4><ul class="doc-details">${p.vaccinations.items.map((v) => `<li>${esc(v)}</li>`).join('')}</ul>
      <p class="small muted">${p.vaccinations.included ? 'Our team confirms the requirements for your dates, books the vaccination appointments and checks the certificates before travel.' : (p.custom ? 'Vaccination assistance was not chosen: please make sure these are in place before travel.' : 'Not included in a Flight + Visa + Hotel package: please make sure these are in place before travel.')}</p></div>` : ''}
`;
}
function travellerFields(i, type, d = {}, intl) {
  const titles = type === 'adult' ? ['MR', 'MRS', 'MS'] : ['MSTR', 'MISS'];
  return `<fieldset class="card pax" data-type="${type}">
    <legend>Traveller ${i + 1} · ${type === 'adult' ? 'Adult' : 'Child'}</legend>
    <p class="hint">Names must be entered exactly as they appear in the ${intl ? 'passport' : 'CNIC or B-Form'}.</p>
    <div class="grid-3">
      <label class="field"><small>Title</small><select name="title">${titles.map((t) => `<option ${d.title === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="field"><small>Given Name(s)</small><input name="firstName" value="${esc(d.firstName || '')}" autocomplete="given-name" required></label>
      <label class="field"><small>Surname</small><input name="lastName" value="${esc(d.lastName || '')}" autocomplete="family-name" required></label>
    </div>
    <div class="grid-2">
      <label class="field"><small>Gender</small><select name="gender"><option value="M" ${d.gender !== 'F' ? 'selected' : ''}>Male</option><option value="F" ${d.gender === 'F' ? 'selected' : ''}>Female</option></select></label>
      <label class="field"><small>Date of Birth</small><input type="date" name="birthDate" value="${esc(d.birthDate || '')}" max="${todayISO()}" required></label>
    </div>
    ${intl ? `<div class="grid-2">
      <label class="field"><small>Passport Number</small><input name="passportNumber" value="${esc(d.passportNumber || '')}" autocapitalize="characters" required></label>
      <label class="field"><small>Passport Expiry Date</small><input type="date" name="passportExpiry" value="${esc(d.passportExpiry || '')}" min="${todayISO()}" required></label>
      <label class="field"><small>Nationality</small><select name="nationality">${countryOptions(d.nationality || 'PK')}</select></label>
    </div>` : `<label class="field"><small>CNIC / B-Form Number (optional)</small><input name="cnic" value="${esc(d.cnic || '')}" inputmode="numeric" placeholder="42101-1234567-1"></label>`}
  </fieldset>`;
}

export async function detail(view, { id }, _q, alive) {
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  let d;
  try { d = await api(`/api/packages/options/${encodeURIComponent(id)}`); }
  catch (e) {
    if (!alive()) return;
    view.innerHTML = `<div class="page narrow">${empty('Package Option Expired', e.message, '<a class="btn btn-primary" href="#/packages">Perform a New Search</a>', 'suitcase')}</div>`;
    return;
  }
  if (!alive()) return;
  const p = d.package, pax = p.travellers.adults + p.travellers.children;
  const intl = p.destination.region === 'international';
  let draft = {};
  try { draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY(id))) || {}; } catch {}
  const u = state.user, dc = draft.contact || {};
  const contact = { name: dc.name || u?.name || '', email: dc.email || u?.email || '', phone: dc.phone || u?.phone || '' };
  const types = [...Array(p.travellers.adults).fill('adult'), ...Array(p.travellers.children).fill('child')];
  const diff = p.budget ? Math.round(Math.abs(p.budget.difference) / pax) : 0;
  const plan = p.payPlan || { stages: 1, first: p.price.total, balance: 0 }, twoStage = plan.stages === 2;

  view.innerHTML = `<div class="page narrow">
    ${crumbs([['Make Your Tour', '#/packages'], [p.custom ? 'Your Choices' : 'Tour Options', 'javascript:history.back()'], [`${p.destination.name} · ${p.tierLabel}`]])}
    <div class="results-head"><a href="javascript:history.back()" class="back" aria-label="Back">‹</a><div><h2>${esc(p.destination.name)}</h2><small>${esc(p.tierLabel)} · ${esc(p.scopeLabel || 'Complete Package')} · ${p.nights} nights · ${shortDate(p.startDate)} to ${shortDate(p.endDate)}</small></div><span class="tier-tag tier-${p.tier}">${esc(p.tierLabel)}</span></div>
    ${progress('package', 2)}
    ${countryPicture(p.destination.region === 'domestic' ? 'PK' : p.destination.countryCode, p.destination.name, { cls: 'visa-banner' })}
    <div class="card"><div class="facts">
      <div><small>${p.custom ? 'Tour' : 'Package Level'}</small><strong>${esc(p.custom ? 'Made by you' : p.tierLabel)}</strong></div><div><small>Duration</small><strong>${p.nights} Nights / ${p.nights + 1} Days</strong></div>
      <div><small>Travel Dates</small><strong>${shortDate(p.startDate)} to ${shortDate(p.endDate)}</strong></div><div><small>Travellers</small><strong>${paxText(p.travellers.adults, p.travellers.children)}</strong></div>
    </div>${p.destination.summary ? `<p class="visa-desc">${esc(p.destination.summary)}</p>` : ''}</div>
    <div class="card"><div class="row between"><h4>Package Price</h4><button type="button" class="btn btn-ghost btn-sm" id="pkg-share">${icon('chat', 'sm')} Share</button></div>${priceHtml(p, pax)}
      <p class="small muted">This is the full price for the components listed. Nothing is added at checkout.</p>
      ${twoStage ? `<div class="payplan"><h5>How you pay</h5>
        <div class="payplan-row"><b>1</b><div><strong>Now: visa and travel insurance</strong><small>An application number is assigned as soon as this is paid, and your visa is applied for.</small></div><span>${money(plan.first, p.price.currency)}</span></div>
        <div class="payplan-row"><b>2</b><div><strong>After your visa is approved: the balance</strong><small>We email you to congratulate you, with a link to pay for the flights, hotel and the rest of your tour.</small></div><span>${money(plan.balance, p.price.currency)}</span></div></div>` : ''}
      ${p.budget ? `<p class="small ${p.budget.within ? 'ok-text' : 'warn-text'}">${p.budget.within ? `${money(diff)} per person within your budget of ${money(p.budget.perPerson)}.` : `${money(diff)} per person above your budget of ${money(p.budget.perPerson)}.`}</p>` : ''}
      ${p.custom ? '<p class="small"><a class="link-arrow" href="javascript:history.back()">Change my choices</a></p>' : ''}</div>
    ${componentsHtml(p)}
    <div class="card"><h4>Day-by-Day Programme</h4>${itineraryHtml(p.itinerary)}</div>
    <div class="card"><h4>Cancellation and Changes</h4><p>Hotel cancellation terms are shown with each hotel above. Airline fare rules apply to the flights, and visa fees are not refundable once the application is submitted. Our team confirms the exact terms with you before anything is booked.</p></div>
    <div class="card"><h4>Important Information</h4><ul class="doc-details">${[...p.notes, ...d.generalNotes].map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>

    ${`
    <h3 class="mt">Traveller Details</h3>
    <form id="pkg-book" novalidate>
      ${types.map((t, i) => travellerFields(i, t, draft.travellers?.[i], intl)).join('')}
      <fieldset class="card"><legend>Contact Information</legend><p class="hint">Confirmations and correspondence regarding this package will be sent to these details.</p>
        <label class="field"><small>Full Name</small><input name="c_name" value="${esc(contact.name)}" autocomplete="name" required></label>
        <div class="grid-2"><label class="field"><small>Email</small><input type="email" name="c_email" value="${esc(contact.email)}" autocomplete="email" required></label>
        <label class="field"><small>Mobile Number</small><input type="tel" name="c_phone" value="${esc(contact.phone)}" autocomplete="tel" placeholder="With country code" required></label></div>
        <label class="field"><small>Special Requests (optional)</small><textarea name="requests" rows="3" placeholder="e.g. adjoining rooms, wheelchair assistance, dietary requirements">${esc(draft.requests || '')}</textarea></label>
      </fieldset>
      <label class="card declare"><input type="checkbox" name="declaration" ${draft.declaration ? 'checked' : ''} required>
        <span>I confirm that the details provided are correct. I understand that the tour is paid in full now and that My Travel Pass books everything as soon as my payment is received${intl && p.visa ? ', and that visa issuance is at the sole discretion of the embassy or issuing authority' : ''}.</span></label>
      ${twoStage ? `<div class="paybar"><div><small>Pay now: visa and travel insurance</small><strong>${money(plan.first, p.price.currency)}</strong></div>
        <button class="btn btn-primary btn-lg" type="submit">${state.user ? 'Proceed to Visa Payment' : 'Log In to Continue'}</button></div>`
    : `<div class="paybar"><div><small>Total for ${plural(pax, 'traveller')}</small><strong>${money(p.price.total, p.price.currency)}</strong></div>
        <button class="btn btn-primary btn-lg" type="submit">${state.user ? 'Proceed to Payment' : 'Log In to Continue'}</button></div>`}
    </form>`}</div>`;

  $('#pkg-share', view).onclick = async () => {
    const text = `${p.destination.name}: ${p.tierLabel} ${p.scopeLabel || 'package'}, ${p.nights} nights from ${shortDate(p.startDate)}, ${money(p.price.perPerson, p.price.currency)} per person. My Travel Pass`;
    try { if (navigator.share) { await navigator.share({ title: `${p.destination.name} package`, text }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${text} ${location.href}`); toast('Tour details copied. Paste them anywhere to share.'); } catch { toast('Sharing is not available in this browser.', 'error'); }
  };
  const form = $('#pkg-book', view);
  if (!form) return;
  const collect = () => ({
    travellers: $$('.pax', form).map((fs) => { const o = { type: fs.dataset.type }; $$('input,select', fs).forEach((el) => { o[el.name] = el.value.trim(); }); return o; }),
    contact: { name: form.c_name.value.trim(), email: form.c_email.value.trim(), phone: form.c_phone.value.trim() },
    requests: form.requests.value.trim(), declaration: form.declaration.checked,
  });
  const keep = () => { try { sessionStorage.setItem(DRAFT_KEY(id), JSON.stringify(collect())); } catch {} };
  form.addEventListener('input', keep);
  form.addEventListener('change', keep);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    keep();
    if (!state.user) return needLogin();
    const missing = [...form.querySelectorAll('input[required]:not([type=checkbox])')].find((el) => !el.value.trim());
    if (missing) { missing.focus(); return toast('Please complete all mandatory fields.', 'error'); }
    if (!form.declaration.checked) { form.declaration.focus(); return toast('Please confirm the declaration to proceed.', 'error'); }
    await busy(e.submitter, async () => {
      try {
        const { booking } = await api('/api/packages/bookings', { method: 'POST', body: { optionId: id, ...collect() } });
        sessionStorage.removeItem(DRAFT_KEY(id));
        toast(`Order ${booking.ref} received. Please proceed with the payment.`, 'success');
        go(`/pay/package/${booking.ref}`, { replace: true });
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

// ---------------- Order page (My Bookings) ----------------
function tracker(b) {
  const intl = b.visaApplications.length > 0;
  const paid = !['pending_payment', 'payment_review', 'cancelled'].includes(b.status) || b.payments.some((x) => x.status === 'paid');
  const docsDone = b.visaApplications.every((a) => a.uploaded >= a.mandatory);
  const confirmed = ['confirmed', 'completed'].includes(b.status);
  const twoStage = (b.package.payPlan || {}).stages === 2;
  const after = (st) => !['visa_payment_pending', 'cancelled'].includes(st);
  const steps = twoStage ? [
    ['Order Received', true],
    ['Visa and Insurance Paid', after(b.status)],
    ['Visa Approved', ['visa_approved', 'paid', 'in_progress', 'confirmed', 'completed'].includes(b.status)],
    ['Balance Paid', ['paid', 'in_progress', 'confirmed', 'completed'].includes(b.status)],
    ['Tour Confirmed', ['confirmed', 'completed'].includes(b.status)],
  ] : [
    ['Order Received', true],
    [b.status === 'payment_review' ? 'Payment Under Verification' : 'Payment Received', paid],
    ...(intl ? [['Visa Documents Submitted', docsDone]] : []),
    ['Booked by Our Team', ['in_progress', 'confirmed', 'completed'].includes(b.status)],
    ['Tour Confirmed', confirmed],
  ];
  const cur = steps.findIndex(([, done]) => !done);
  return `<ol class="tracker">${steps.map(([label, done], i) => `<li class="${done ? 'done' : i === cur ? 'now' : ''}"><b>${done ? '✓' : i + 1}</b><span>${esc(label)}</span></li>`).join('')}</ol>`;
}

export async function booking(view, { ref }) {
  if (!state.user) return needLogin();
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  const draw = (b, notes) => {
    const p = b.package, pax = p.travellers.adults + p.travellers.children;
    const outstanding = b.visaApplications.filter((a) => a.uploaded < a.mandatory && a.status !== 'cancelled');
    const open = b.status !== 'cancelled';
    const plan = p.payPlan || { stages: 1, first: b.total, balance: 0 };
    view.innerHTML = `<div class="page narrow">
      ${crumbs([['My Bookings', '#/trips'], [`Tour ${b.ref}`]])}
      <div class="results-head"><a href="#/trips" class="back" aria-label="Back">‹</a><div><h2>Tour ${esc(b.ref)}</h2><small>${esc(p.destination.name)} · ${esc(p.tierLabel)} · ${shortDate(b.startDate)} to ${shortDate(b.endDate)}</small></div>${badge(b.status, 'package')}</div>
      ${['pending_payment', 'visa_payment_pending', 'visa_approved'].includes(b.status) ? progress('package', 3) : ['paid', 'in_progress', 'payment_review', 'visa_processing'].includes(b.status) ? progress('package', 4) : ''}
      ${b.status === 'visa_payment_pending' ? `<div class="alert alert-warn"><strong>Step 1 of 2: visa and travel insurance.</strong> Pay ${money(plan.first, b.currency)} now. An application number is assigned as soon as it is paid and your visa is applied for. The balance of ${money(plan.balance, b.currency)} is paid only after your visa is approved.</div>` : ''}
      ${b.status === 'visa_processing' ? `<div class="alert alert-info"><strong>Visa application number: ${esc(p.applicationNo || b.ref)}</strong><br>Your visa and travel insurance are paid and the visa application is in process. Once your visa is approved, we email you with a link to pay the balance of ${money(plan.balance, b.currency)}.</div>` : ''}
      ${b.status === 'visa_approved' ? `<div class="alert alert-ok"><strong>Congratulations! Your visa has been approved.</strong> Pay the balance of ${money(plan.balance, b.currency)} to proceed with your flights, hotel and the rest of your tour.</div>` : ''}
      ${b.status === 'pending_payment' ? (b.payBy ? `<div class="hold" id="payby">${icon('clock')}<p>Prices held for <time class="clock" id="payby-clock"></time>. Pay before the timer ends to keep this booking at these prices.</p></div>` : '') + `<div class="alert alert-warn">Pay ${money(b.total, b.currency)} to place this order. As soon as your payment is received, we book your flights, hotel and the rest of your tour at the prices shown.</div>` : ''}
      ${b.status === 'payment_review' ? '<div class="alert alert-info">Your payment is being verified. You will be notified once it has been received.</div>' : ''}
      ${['paid', 'in_progress'].includes(b.status) ? `<div class="alert alert-info">Payment received. We are booking your ${p.flight ? 'flights, ' : ''}hotel and tours at the prices shown${p.visa ? ', and your visa is being applied for' : ''}. Your confirmations and travel documents appear here.</div>` : ''}
      ${['confirmed', 'completed'].includes(b.status) ? '<div class="alert alert-ok">Your tour has been confirmed. Travel documents issued by our team are available below.</div>' : ''}
      ${b.status === 'cancelled' ? '<div class="alert alert-info">This order has been cancelled.</div>' : ''}
      ${open && outstanding.length ? `<div class="alert alert-warn">Visa documents are outstanding for ${plural(outstanding.length, 'traveller')}. Please upload them using the links in the Visa Documents section below.</div>` : ''}
      <div class="card">${tracker(b)}</div>
      ${b.visaApplications.length ? `<div class="card"><h4>Visa Documents</h4><p class="hint">A visa application has been opened for each traveller. Upload the mandatory documents listed for each application.</p>
        ${b.visaApplications.map((a) => `<div class="visa-app-row"><div><strong>${esc(a.applicant)}</strong><small>Application ${esc(a.ref)} · ${a.uploaded} of ${a.mandatory} mandatory documents uploaded</small></div>
          <div class="row gap">${badge(a.status)}<a class="btn btn-ghost btn-sm" href="#/visa-app/${a.ref}">${a.uploaded < a.mandatory && open ? 'Upload Documents' : 'View Application'}</a></div></div>`).join('')}</div>` : ''}
      <div class="card"><h4>Confirmation Details</h4>
        <div class="kv"><span>Flight booking reference (PNR)</span><span>${p.flight ? (b.flightPnr ? `<strong>${esc(b.flightPnr)}</strong>` : '<span class="muted">To be issued by our team</span>') : 'Not applicable (road travel)'}</span></div>
        <div class="kv"><span>Hotel confirmation</span><span>${b.hotelConfirmation ? `<strong>${esc(b.hotelConfirmation)}</strong>` : '<span class="muted">To be issued by our team</span>'}</span></div>
        ${b.attachments.length ? `<h5 class="mt">Travel Documents</h5>${b.attachments.map((x) => `<button class="doc" data-att="${x.id}">${icon('doc', 'sm')} ${esc(x.label)}: ${esc(x.filename)}<small>${dateTime(x.created_at)}</small></button>`).join('')}` : '<p class="muted small mt">E-tickets, hotel vouchers and other travel documents will appear here once issued.</p>'}
      </div>
      <div class="card"><div class="row between"><h4>Package Price</h4><button type="button" class="btn btn-ghost btn-sm" id="pkg-share">${icon('chat', 'sm')} Share</button></div>${priceHtml(p, pax)}
      <p class="small muted">This is the full price for the components listed. Nothing is added at checkout.</p>
        ${b.payments.map((x) => `<div class="kv"><span>Payment ${esc(x.ref)} · ${esc(x.method)}</span><span>${payBadge(x.status)}</span></div>`).join('')}</div>
      ${componentsHtml(p)}
      <details class="card"><summary><strong>Day-by-Day Programme</strong></summary>${itineraryHtml(p.itinerary)}</details>
      <div class="card"><h4>Travellers</h4>${b.travellers.map((t, i) => `<div class="kv"><span>${i + 1}. ${esc(t.title)} ${esc(t.firstName)} ${esc(t.lastName)}</span><span class="muted small">${t.type === 'child' ? 'Child' : 'Adult'}${t.passportNumber ? ` · ${esc(t.passportNumber)}` : ''}</span></div>`).join('')}
        <p class="small mt">Contact: ${esc(b.contact.name)} · ${esc(b.contact.phone)} · ${esc(b.contact.email)}</p>${b.requests ? `<p class="small">Special requests: ${esc(b.requests)}</p>` : ''}</div>
      <details class="card"><summary><strong>Terms Applicable to This Package</strong></summary><ul class="doc-details">${[...p.notes, ...notes].map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>
      ${b.status === 'pending_payment' ? `<div class="paybar"><div><small>Amount Payable</small><strong>${money(b.total, b.currency)}</strong></div><a class="btn btn-primary btn-lg" href="#/pay/package/${b.ref}">Pay Now</a></div>
        <button class="link danger block-center" id="pcancel">Cancel Order</button>` : ''}
      ${b.status === 'visa_payment_pending' ? `<div class="paybar"><div><small>Visa and travel insurance</small><strong>${money(plan.first, b.currency)}</strong></div><a class="btn btn-primary btn-lg" href="#/pay/package/${b.ref}">Pay Visa and Insurance</a></div>
        <button class="link danger block-center" id="pcancel">Cancel Order</button>` : ''}
      ${b.status === 'visa_approved' ? `<div class="paybar"><div><small>Balance to proceed</small><strong>${money(plan.balance, b.currency)}</strong></div><a class="btn btn-primary btn-lg" href="#/pay/package/${b.ref}">Pay Balance</a></div>` : ''}
    </div>`;
    if (b.payBy) countdown($('#payby-clock', view), b.payBy, () => {
      const h = $('#payby', view); if (h) { h.classList.add('hold-out'); h.querySelector('p').textContent = 'The 30 minutes to pay have passed and the prices have been released. Please book again to see the current prices.'; }
      $$('.paybar a.btn', view).forEach((a) => { a.classList.add('disabled'); a.setAttribute('aria-disabled', 'true'); a.removeAttribute('href'); });
    });
    $$('[data-att]', view).forEach((x) => { x.onclick = () => openFile(`/api/attachments/${x.dataset.att}`).catch((e) => toast(e.message, 'error')); });
    $('#pmsg', view)?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = e.target.body.value.trim(); if (!body) return;
      await busy(e.submitter, async () => { try { const { booking: nb } = await api(`/api/packages/bookings/${b.ref}/messages`, { method: 'POST', body: { body } }); draw(nb, notes); toast('Your query has been submitted.', 'success'); } catch (err) { toast(err.message, 'error'); } });
    });
    $('#pcancel', view)?.addEventListener('click', async () => {
      if (!(await confirmSheet('Are you sure you wish to cancel this tour order? The related visa applications will also be withdrawn.', { ok: 'Cancel Order', danger: true }))) return;
      try { const { booking: nb } = await api(`/api/packages/bookings/${b.ref}/cancel`, { method: 'POST' }); draw(nb, notes); toast('The order has been cancelled.'); } catch (e) { toast(e.message, 'error'); }
    });
  };
  const { booking: b, generalNotes } = await api(`/api/packages/bookings/${encodeURIComponent(ref)}`);
  draw(b, generalNotes);
}

// Card for My Bookings
export function tripCard(b) {
  const p = b.package, by = b.payBy;
  return `<a class="card trip" href="#/package-booking/${b.ref}"><div class="trip-top"><span><span class="kind-tag">${icon('suitcase', 'sm')}Tour</span><strong>${esc(p.destination.name)} · ${esc(p.tierLabel)}</strong></span>${badge(b.status, 'package')}</div>
    <small>${shortDate(b.startDate)} – ${shortDate(b.endDate)} · ${p.nights} nights · ${paxText(p.travellers.adults, p.travellers.children)}</small>${by ? `<small class="trip-clock">${icon('clock', 'sm')} Pay within <time class="clock" data-payby="${esc(by)}"></time></small>` : ''}
    <div class="trip-bottom"><small class="muted">${esc(b.ref)}${b.flightPnr ? ` · PNR ${esc(b.flightPnr)}` : ''}</small><strong>${money(b.total, b.currency)}</strong></div></a>`;
}

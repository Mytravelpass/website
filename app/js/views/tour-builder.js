import { icon } from '../icons.js';
import { api } from '../api.js';
import { $, $$, esc, money, date, todayISO, toast, busy, loading, empty, errorBox, stars, crumbs, countdown } from '../ui.js';
import { go } from '../nav.js';
import { offerCard } from './flights.js';

// Make Your Tour: no ready-made tours. The customer puts the tour together step by step:
// 1 Destination → 2 Visa (required unless they already hold one) → 3 Flights → 4 Hotels (every hotel, for each city) →
// 5 Excursions (and a private guide) → 6 Getting Around → 7 Your Tour (required travel insurance, vaccination help).
// The server then composes the tour, and the tour page shows the price, the day-by-day itinerary and the traveller details.
const FORM_KEY = 'tp_tour_form';
const STEPS = [['visa', 'Visa', 'passport'], ['flights', 'Flights', 'plane'], ['hotels', 'Hotels', 'hotel'], ['tours', 'Excursions', 'pin'], ['transport', 'Getting Around', 'car'], ['review', 'Your Tour', 'sparkle']];
const MAX_LAYOVER_H = 8;
let metaCache = null;
const getMeta = async () => (metaCache ||= await api('/api/packages/meta'));
const plans = new Map(), flightLists = new Map(), hotelLists = new Map(), hotelRooms = new Map();
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const paxText = (a, c) => `${plural(a, 'adult')}${c ? `, ${c} ${c === 1 ? 'child' : 'children'}` : ''}`;
const shortDate = (x) => date(x, { day: 'numeric', month: 'short' });
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const opt = (list, sel) => list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`).join('');
const savedForm = () => { try { return JSON.parse(sessionStorage.getItem(FORM_KEY)) || {}; } catch { return {}; } };

// ---------------- Step 0: where, when and who ----------------
export async function home(view) {
  view.innerHTML = `<div class="page">${loading()}</div>`;
  let m;
  try { m = await getMeta(); } catch (e) { view.innerHTML = `<div class="page">${errorBox(e.message)}</div>`; return; }
  const s = { origin: 'KHI', startDate: todayISO(35), nights: 5, adults: 2, children: 0, destination: '', ...savedForm() };
  if (!s.startDate || s.startDate < todayISO(2)) s.startDate = todayISO(35);
  const destOpts = `<option value="">Choose a destination</option>
    <optgroup label="Featured">${m.destinations.map((d) => `<option value="${esc(d.key)}" ${s.destination === d.key ? 'selected' : ''}>${esc(d.name)}${d.region === 'domestic' ? ' (Pakistan)' : ''}</option>`).join('')}</optgroup>
    ${(m.countries || []).length ? `<optgroup label="All countries">${m.countries.map((d) => `<option value="${esc(d.key)}" ${s.destination === d.key ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</optgroup>` : ''}`;
  view.innerHTML = `
  <section class="hero hero-travel"><div class="hero-inner">
    <span class="overline">Tour Planner</span>
    <h1>Make Your Tour</h1>
    <p>Build your trip step by step: destination, visa, flights, hotels, excursions and how you get around. See the full itinerary and price before you book.</p>
  </div></section>
  <div class="page page-overlap">
    <form class="card search-card tb-form" id="tb-form" novalidate>
      <div class="tb-grid">
        <label class="field tb-dest"><small>Destination</small><select name="destination" required>${destOpts}</select></label>
        <label class="field"><small>Departing From</small><select name="origin">${opt(m.departures.map((d) => [d.code, `${d.city} (${d.code})`]), s.origin)}</select></label>
        <label class="field"><small>Departure Date</small><input type="date" name="startDate" value="${esc(s.startDate)}" min="${todayISO(2)}" required></label>
        <label class="field"><small>Duration</small><select name="nights">${opt(range(2, 21).map((n) => [n, `${n} Nights / ${n + 1} Days`]), s.nights)}</select></label>
        <label class="field"><small>Adults (12+)</small><select name="adults">${opt(range(1, 9).map((n) => [n, n]), s.adults)}</select></label>
        <label class="field"><small>Children (2–11)</small><select name="children">${opt(range(0, 4).map((n) => [n, n]), s.children)}</select></label>
      </div>
      <button class="btn btn-primary btn-lg block" type="submit">${icon('sparkle')}<span>Next: Visa</span></button>
    </form>

    <section class="section"><div class="section-head"><h2>How It Works</h2></div>
      <ol class="how-steps tb-how">
        ${[['Choose Your Destination', 'Any of our featured places or any country, with your dates and travellers.'],
    ['Visa', 'If you do not already hold a valid visa, choose the visa you need. It is required to travel.'],
    ['Choose Your Flight', 'Every available fare, with connections of under 8 hours. Or arrange your own.'],
    ['Choose Your Hotel', 'Pick from every available hotel and room in each city. Meals are not included.'],
    ['Add Excursions', 'Tick the tours you want, and add a private guide if you like.'],
    ['Getting Around, Then Review', 'Transfers, a car with driver or your own way; then the full itinerary and price.']]
    .map(([h, p], i) => `<li><b>${i + 1}</b><div><h4>${h}</h4><p>${p}</p></div></li>`).join('')}
      </ol>
    </section>
  </div>`;

  const form = $('#tb-form', view);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    if (!f.destination) { form.destination.focus(); return toast('Please choose a destination.', 'error'); }
    if (!f.startDate || f.startDate < todayISO()) { form.startDate.focus(); return toast('Please select a departure date.', 'error'); }
    if (Number(f.adults) + Number(f.children) > 9) return toast('A maximum of nine (9) travellers is permitted per tour.', 'error');
    const s2 = { destination: f.destination, origin: f.origin, startDate: f.startDate, nights: Number(f.nights), adults: Number(f.adults), children: Number(f.children) };
    try { sessionStorage.setItem(FORM_KEY, JSON.stringify(s2)); } catch {}
    go(`/packages/build?${new URLSearchParams({ ...s2, step: 'visa' })}`);
  });
}

// ---------------- Steps 1 to 5 ----------------
const keyOf = (t) => ['destination', 'origin', 'startDate', 'nights', 'adults', 'children'].map((k) => t[k]).join('|');
const pickKey = (k) => `tp_tour_pick_${k}`;
const loadPick = (k) => { try { return JSON.parse(sessionStorage.getItem(pickKey(k))) || {}; } catch { return {}; } };
const savePick = (k, p) => { try { sessionStorage.setItem(pickKey(k), JSON.stringify(p)); } catch {} };

export async function build(view, _p, params, alive) {
  const trip = { destination: params.get('destination') || '', origin: params.get('origin') || 'KHI', startDate: params.get('startDate') || '', nights: Number(params.get('nights') || 5),
    adults: Number(params.get('adults') || 1), children: Number(params.get('children') || 0) };
  const step = STEPS.some(([k]) => k === params.get('step')) ? params.get('step') : 'visa';
  if (!trip.destination || !trip.startDate) { go('/packages', { replace: true }); return; }
  const key = keyOf(trip);
  const base = new URLSearchParams(trip).toString();
  const to = (s) => go(`/packages/build?${base}&step=${s}`);

  view.innerHTML = `<div class="page">${loading('Preparing your tour…')}</div>`;
  let plan = plans.get(key);
  if (!plan) {
    try { plan = await api('/api/packages/plan', { method: 'POST', body: trip }); plans.set(key, plan); }
    catch (e) {
      if (!alive()) return;
      view.innerHTML = `<div class="page narrow">${empty('This Tour Cannot Be Made for These Dates', e.message, '<a class="btn btn-primary" href="#/packages">Change Dates or Destination</a>', 'calendar')}</div>`;
      return;
    }
  }
  if (!alive()) return;
  const pick = loadPick(key);
  pick.rates ||= plan.stays.map(() => null);
  if (pick.conveyance == null) pick.conveyance = plan.conveyance[0]?.key || 'none';
  if (pick.hasVisa == null) pick.hasVisa = false;
  if (pick.visaId == null && plan.visas.length) pick.visaId = plan.visas[0].id;
  pick.tourIds ||= [];
  const save = () => { savePick(key, pick); renderBar(); };
  const q = plan.query, n = q.adults + q.children;
  const idx = STEPS.findIndex(([k]) => k === step);
  const done = {
    visa: !plan.visas.length || pick.hasVisa || !!pick.visaId,
    flights: plan.roadTrip || pick.flight !== undefined,
    hotels: pick.rates.every((r) => r !== null),
    tours: idx > 3 || pick.toursSeen,
    transport: !!pick.conveyance && (idx > 4 || pick.transportSeen),
  };

  view.innerHTML = `<div class="page tb-page">
    ${crumbs([['Make Your Tour', '#/packages'], [plan.destination.name]])}
    <div class="results-head"><a href="#/packages" class="back" aria-label="Change trip">‹</a>
      <div><h2>${esc(plan.destination.name)}</h2><small>${shortDate(q.startDate)} to ${shortDate(q.endDate)} · ${q.nights} nights · ${paxText(q.adults, q.children)} · from ${esc(q.originCity)}</small></div>
      <a href="#/packages" class="btn btn-ghost btn-sm">Change Trip</a></div>
    <nav class="tb-steps" aria-label="Steps"><a class="tb-step done" href="#/packages"><span class="tb-num">${icon('check', 'sm')}</span><span class="tb-label">Destination</span></a>${STEPS.map(([k, label, ic], i) => {
    const reachable = i <= idx || STEPS.slice(0, i).every(([s2]) => done[s2] ?? true);
    return `<a class="tb-step ${i === idx ? 'on' : ''} ${i !== idx && (i < idx || done[k]) ? 'done' : ''}" ${reachable && i !== idx ? `href="#/packages/build?${base}&step=${k}"` : ''} ${i === idx ? 'aria-current="step"' : ''}>
        <span class="tb-num">${i !== idx && (i < idx || done[k]) ? icon('check', 'sm') : i + 2}</span><span class="tb-label">${label}</span></a>`;
  }).join('')}</nav>
    <div id="tb-body"></div>
    <div class="paybar tb-bar" id="tb-bar"></div>
  </div>`;
  const body = $('#tb-body', view);

  // running total of everything chosen so far
  function totals() {
    const t = { flight: pick.flight?.price || 0, hotels: pick.rates.reduce((a, r) => a + (r?.price || 0), 0),
      tours: plan.tours.filter((x) => pick.tourIds.includes(x.id)).reduce((a, x) => a + x.price, 0) };
    const sights = plan.tours.filter((x) => pick.tourIds.includes(x.id)).length;
    t.guide = pick.guide && sights ? plan.guidePerDay * sights : 0;
    t.transport = plan.conveyance.find((c) => c.key === pick.conveyance)?.price || 0;
    t.visa = pick.hasVisa ? 0 : plan.visas.find((v) => v.id === pick.visaId)?.total || 0;
    t.insurance = plan.insurance?.total || 0;
    t.vaccinations = pick.vaccinations && plan.vaccinations ? plan.vaccinations.total : 0;
    t.total = Object.values(t).reduce((a, b) => a + b, 0);
    return t;
  }
  const next = STEPS[idx + 1];
  function renderBar() {
    const t = totals();
    const ready = step === 'flights' ? done.flights || pick.flight !== undefined : step === 'hotels' ? pick.rates.every((r) => r !== null) : true;
    const holds = [pick.flight?.heldUntil && ['Ticket price held', pick.flight.heldUntil, 'flight'], ...pick.rates.map((r, i) => r?.heldUntil && [`${plan.stays.length > 1 ? `${plan.stays[i].cityName} room` : 'Room price'} held`, r.heldUntil, `rate-${i}`])].filter(Boolean);
    $('#tb-bar', view).innerHTML = `<div><small>Your tour so far · ${paxText(q.adults, q.children)}</small><strong>${money(t.total)}</strong>${holds.length ? `<span class="tb-holds">${holds.map(([l, , k]) => `<span>${l} <time class="clock" data-hold="${k}"></time></span>`).join('')}</span>` : ''}</div>
      ${next ? `<button class="btn btn-primary btn-lg" id="tb-next" ${ready ? '' : 'disabled'}>${step === 'transport' ? 'Review My Tour' : `<span class="tb-long">Next: </span>${next[1]}`}</button>`
    : '<button class="btn btn-primary btn-lg" id="tb-make"><span class="tb-long">See My Tour and Itinerary</span><span class="tb-short">See My Tour</span></button>'}`;
    holds.forEach(([, until, k]) => countdown($(`[data-hold="${k}"]`, view), until, () => {
      // a hold ran out: the choice has to be made again
      if (k === 'flight') { delete pick.flight; flightLists.delete(key); toast('The ticket price is no longer held. Please choose your flight again.', 'error'); }
      else { const i = Number(k.split('-')[1]); pick.rates[i] = null; hotelLists.delete(`${key}|${i}`); toast(`The room price in ${plan.stays[i].cityName} is no longer held. Please choose your room again.`, 'error'); }
      save();
    }));
    const nx = $('#tb-next', view);
    if (nx) nx.onclick = () => {
      if (step === 'flights' && pick.flight === undefined && !plan.roadTrip) return toast('Please choose a flight, or select "I will arrange my own flights".', 'error');
      if (step === 'hotels') { const miss = pick.rates.findIndex((r) => r === null); if (miss >= 0) return toast(`Please choose a room in ${plan.stays[miss].cityName}, or select "I will arrange my own accommodation".`, 'error'); }
      if (step === 'tours') { pick.toursSeen = true; save(); }
      if (step === 'transport') { pick.transportSeen = true; save(); }
      to(next[0]);
    };
    const mk = $('#tb-make', view);
    if (mk) mk.onclick = () => makeTour(mk);
  }

  async function makeTour(btn) {
    if (!plan.roadTrip && pick.flight === undefined) { toast('Please choose your flight first.', 'error'); return to('flights'); }
    const miss = pick.rates.findIndex((r) => r === null);
    if (miss >= 0) { toast(`Please choose your hotel in ${plan.stays[miss].cityName} first.`, 'error'); return to('hotels'); }
    await busy(btn, async () => {
      try {
        const r = await api('/api/packages/compose', { method: 'POST', body: { ...trip, flightId: pick.flight?.id || null, rateIds: pick.rates.map((x) => x?.id || null),
          tourIds: pick.tourIds, guide: !!pick.guide, conveyance: pick.conveyance, hasVisa: !!pick.hasVisa, visaId: pick.hasVisa ? null : pick.visaId || null, vaccinations: !!pick.vaccinations } });
        go(`/package/${encodeURIComponent(r.id)}`);
      } catch (e) {
        if (e.status === 410) { // a fare or room expired: ask for it again
          if (/flight/i.test(e.message)) { delete pick.flight; flightLists.delete(key); save(); toast(e.message, 'error'); return to('flights'); }
          pick.rates = pick.rates.map(() => null); hotelLists.clear(); save(); toast(e.message, 'error'); return to('hotels');
        }
        toast(e.message, 'error');
      }
    });
  }

  // ---- Visa: required unless the traveller already holds one ----
  function visaStep() {
    const country = plan.destination.region === 'domestic' ? 'Pakistan' : plan.destination.country;
    const draw = () => {
      if (plan.destination.region === 'domestic') {
        body.innerHTML = `<div class="tb-intro"><h3>Visa</h3></div><div class="card tb-note">${icon('passport')}<div><h4>No visa is needed</h4><p>${esc(plan.visaNote || '')}</p></div></div>`;
        return;
      }
      if (!plan.visas.length) {
        body.innerHTML = `<div class="tb-intro"><h3>Visa for ${esc(country)}</h3><p class="muted">A valid visa or entry permission is required to travel.</p></div>
          ${plan.visaNote ? `<div class="alert alert-info">${esc(plan.visaNote)}</div>` : ''}
          <div class="tb-list">
          <label class="card tb-opt ${!pick.hasVisa ? 'sel' : ''}"><input type="radio" name="hv" value="need" ${!pick.hasVisa ? 'checked' : ''}><span class="tb-radio"></span>
            <span class="tb-opt-text"><strong>I need a visa</strong><small>Our team checks the visa for your passport and adds any visa fee to your tour before you pay.</small></span></label>
          <label class="card tb-opt ${pick.hasVisa ? 'sel' : ''}"><input type="radio" name="hv" value="have" ${pick.hasVisa ? 'checked' : ''}><span class="tb-radio"></span>
            <span class="tb-opt-text"><strong>I already have a valid visa for ${esc(country)}</strong><small>Every traveller must hold a visa valid for these dates. Nothing is added for the visa.</small></span></label></div>`;
        $$('input[name=hv]', body).forEach((r) => { r.onchange = () => { pick.hasVisa = r.value === 'have'; save(); draw(); }; });
        return;
      }
      body.innerHTML = `<div class="tb-intro"><h3>Visa for ${esc(country)}</h3><p class="muted">A valid visa is required to travel. If you do not already have one, choose the visa you need and our team will prepare the application. Prices are for all ${plural(n, 'traveller')}.</p></div>
        <div class="tb-list">
          <label class="card tb-opt ${!pick.hasVisa ? 'sel' : ''}"><input type="radio" name="hv" value="need" ${!pick.hasVisa ? 'checked' : ''}><span class="tb-radio"></span>
            <span class="tb-opt-text"><strong>I need a visa</strong><small>Choose the visa below. It is required for every traveller who does not already hold one.</small></span></label>
          <label class="card tb-opt ${pick.hasVisa ? 'sel' : ''}"><input type="radio" name="hv" value="have" ${pick.hasVisa ? 'checked' : ''}><span class="tb-radio"></span>
            <span class="tb-opt-text"><strong>I already have a valid visa for ${esc(country)}</strong><small>Every traveller must hold a visa valid for these dates. Nothing is added for the visa.</small></span></label>
        </div>
        ${pick.hasVisa ? '' : `<div class="tb-sub"><h4>Choose Your Visa</h4></div><div class="tb-list">${plan.visas.map((v) => `<label class="card tb-opt ${pick.visaId === v.id ? 'sel' : ''}"><input type="radio" name="visa" value="${v.id}" ${pick.visaId === v.id ? 'checked' : ''}><span class="tb-radio"></span>
          <span class="tb-opt-text"><strong>${esc(v.visaType)}</strong><small>${esc([v.processingDays && `Processing ${v.processingDays}`, v.stay && `stay ${v.stay}`].filter(Boolean).join(' · '))}</small></span>
          <span class="tb-opt-price">${money(v.total)}</span></label>`).join('')}</div>
          <p class="muted small mt">After booking, the documents for the visa are uploaded for each traveller. <a href="#/visa/${plan.visas.find((v) => v.id === pick.visaId)?.id || plan.visas[0].id}">View the document checklist</a>.</p>`}`;
      $$('input[name=hv]', body).forEach((r) => { r.onchange = () => { pick.hasVisa = r.value === 'have'; if (!pick.hasVisa && !pick.visaId) pick.visaId = plan.visas[0].id; save(); draw(); }; });
      $$('input[name=visa]', body).forEach((r) => { r.onchange = () => { pick.visaId = Number(r.value); save(); draw(); }; });
    };
    draw();
  }

  // ---- Flights ----
  async function flightsStep() {
    if (plan.roadTrip) {
      body.innerHTML = `<div class="card tb-note">${icon('car')}<div><h4>This tour travels by road</h4><p>${esc(plan.destination.name)} is reached by road from ${esc(q.originCity)}. A car with driver is arranged in Getting Around.</p></div></div>`;
      return;
    }
    body.innerHTML = `<div class="tb-intro"><h3>Choose Your Flight</h3><p class="muted">Return flights ${esc(q.origin)} ⇄ ${esc(plan.destination.airport)}, ${shortDate(q.startDate)} to ${shortDate(q.endDate)}. Every option has connections of under ${MAX_LAYOVER_H} hours. Prices are for all ${plural(n, 'traveller')}.</p></div>
      <label class="card tb-opt tb-own ${pick.flight === null ? 'sel' : ''}"><input type="radio" name="flight" value="" ${pick.flight === null ? 'checked' : ''}>
        <span class="tb-radio"></span><span><strong>I will arrange my own flights</strong><small>Your tour starts at ${esc(plan.destination.name)}. Nothing is added for flights.</small></span></label>
      <div class="chips" id="tb-sort"><button type="button" class="chip active" data-sort="price">Lowest Fare</button><button type="button" class="chip" data-sort="time">Shortest Duration</button><button type="button" class="chip" data-sort="direct">Non-Stop First</button></div>
      <div id="tb-flights"><p class="muted small searching">${icon('search', 'sm')} Retrieving available fares…</p></div>`;
    $('input[name=flight]', body).onchange = () => { pick.flight = null; save(); $$('.tb-flight', body).forEach((x) => x.classList.remove('sel')); $('.tb-own', body).classList.add('sel'); };
    let offers = flightLists.get(key);
    if (!offers) {
      try { const r = await api('/api/flights/search', { method: 'POST', body: plan.flightSearch }); offers = r.offers; offers.heldUntil = r.heldUntil; flightLists.set(key, offers); }
      catch (e) { if (alive()) $('#tb-flights', body).innerHTML = errorBox(e.message); return; }
    }
    if (!alive()) return;
    let sort = 'price';
    const dur = (o) => o.slices.reduce((a, s) => a + s.durationMin, 0), stops = (o) => o.slices.reduce((a, s) => a + s.stops, 0);
    const draw = () => {
      const list = offers.slice().sort((a, b) => (sort === 'time' ? dur(a) - dur(b) : sort === 'direct' ? stops(a) - stops(b) || a.price.total - b.price.total : a.price.total - b.price.total));
      $('#tb-flights', body).innerHTML = list.length ? `<p class="muted small">${plural(list.length, 'flight option')} found. All fares include taxes and charges.</p>
        <div class="tb-list">${list.map((o) => `<div class="tb-flight ${pick.flight?.id === o.id ? 'sel' : ''}" data-id="${esc(o.id)}">${offerCard(o, { link: false })}
          <button type="button" class="btn ${pick.flight?.id === o.id ? 'btn-primary' : 'btn-ghost'} btn-sm tb-choose" data-id="${esc(o.id)}">${pick.flight?.id === o.id ? `${icon('check', 'sm')} Selected` : 'Choose This Flight'}</button></div>`).join('')}</div>`
        : empty('No Flights Available', 'No fares are available for these dates. You may change the dates or arrange your own flights.', '', 'plane');
      $$('.tb-choose', body).forEach((b) => { b.onclick = () => {
        const o = offers.find((x) => x.id === b.dataset.id);
        pick.flight = { id: o.id, price: o.price.total, carrier: o.slices[0].segments[0].carrierName, stops: o.slices.map((s) => s.stops), heldUntil: offers.heldUntil };
        save(); $('input[name=flight]', body).checked = false; $('.tb-own', body).classList.remove('sel'); draw();
      }; });
    };
    $$('#tb-sort .chip', body).forEach((c) => { c.onclick = () => { $$('#tb-sort .chip', body).forEach((x) => x.classList.toggle('active', x === c)); sort = c.dataset.sort; draw(); }; });
    draw();
  }

  // ---- 2. Hotels: every hotel in each city ----
  async function hotelsStep() {
    const multi = plan.stays.length > 1;
    body.innerHTML = `<div class="tb-intro"><h3>Choose Your Hotel${multi ? 's' : ''}</h3><p class="muted">Every available hotel is listed. Choose a hotel, then the room you want. Meals are not included. Prices are for the whole stay.</p></div>
      ${plan.stays.map((s, i) => `<section class="tb-stay" data-stay="${i}">
        <div class="tb-stay-head"><h4>${esc(s.cityName)}</h4><small>${shortDate(s.checkIn)} to ${shortDate(s.checkOut)} · ${plural(s.nights, 'night')} · ${plural(s.rooms, 'room')}</small></div>
        <label class="card tb-opt tb-own ${pick.rates[i]?.own ? 'sel' : ''}"><input type="radio" name="own-${i}" ${pick.rates[i]?.own ? 'checked' : ''}>
          <span class="tb-radio"></span><span><strong>I will arrange my own accommodation in ${esc(s.cityName)}</strong><small>Nothing is added for this city.</small></span></label>
        <div class="chips tb-hsort"><button type="button" class="chip active" data-hs="price">Lowest Price</button><button type="button" class="chip" data-hs="stars">Highest Star Rating</button>
          <button type="button" class="chip" data-hs="5">5 ★</button><button type="button" class="chip" data-hs="4">4 ★</button><button type="button" class="chip" data-hs="3">3 ★</button></div>
        <div class="tb-hotels"><p class="muted small searching">${icon('search', 'sm')} Retrieving hotels in ${esc(s.cityName)}…</p></div></section>`).join('')}`;
    await Promise.all(plan.stays.map(async (s, i) => {
      const sec = $(`[data-stay="${i}"]`, body);
      $(`input[name=own-${i}]`, sec).onchange = () => { pick.rates[i] = { own: true, price: 0 }; save(); if (hotels) drawHotels(); };
      const hk = `${key}|${i}`;
      let hotels = hotelLists.get(hk);
      if (!hotels) {
        try { const r = await api('/api/hotels/search', { method: 'POST', body: s.search }); hotels = r.hotels; hotels.heldUntil = r.heldUntil; hotelLists.set(hk, hotels); }
        catch (e) { if (alive()) $('.tb-hotels', sec).innerHTML = errorBox(e.message); return; }
      }
      if (!alive()) return;
      let sort = 'price';
      const open = new Set(pick.rates[i]?.hotelId ? [pick.rates[i].hotelId] : []);
      function drawHotels() {
        $('.tb-own', sec).classList.toggle('sel', !!pick.rates[i]?.own);
        $(`input[name=own-${i}]`, sec).checked = !!pick.rates[i]?.own;
        let list = hotels.slice();
        if (/^\d$/.test(sort)) list = list.filter((h) => Number(h.stars) === Number(sort));
        list.sort((a, b) => (sort === 'stars' ? b.stars - a.stars || a.minPrice - b.minPrice : a.minPrice - b.minPrice));
        $('.tb-hotels', sec).innerHTML = list.length ? `<p class="muted small">${plural(list.length, 'hotel')} available in ${esc(s.cityName)}.</p>${list.map((h) => {
          const chosen = pick.rates[i]?.hotelId === h.id;
          return `<div class="card tb-hotel ${chosen ? 'sel' : ''}" data-h="${esc(h.id)}">
            <div class="tb-hotel-top"><div><h4>${esc(h.name)} ${stars(h.stars)}</h4><p class="hc-loc">${icon('pin', 'sm')}<span>${esc([h.area, h.distance].filter(Boolean).join(' · ') || h.address || s.cityName)}</span></p>
              ${chosen ? `<p class="tb-picked">${icon('check', 'sm')} ${esc(pick.rates[i].room)} · ${esc(pick.rates[i].board)}</p>` : ''}</div>
              <div class="tb-price"><small>From</small><strong>${money(h.minPrice)}</strong><small>${plural(s.nights, 'night')}</small>
                <button type="button" class="btn ${chosen ? 'btn-primary' : 'btn-ghost'} btn-sm tb-rooms" data-h="${esc(h.id)}">${chosen ? 'Change Room' : open.has(h.id) ? 'Hide Rooms' : 'Choose Room'}</button></div></div>
            ${open.has(h.id) ? `<div class="tb-roomlist" data-for="${esc(h.id)}">${hotelRooms.has(h.id) ? roomsHtml(h.id, i) : `<p class="muted small">${icon('search', 'sm')} Loading rooms…</p>`}</div>` : ''}</div>`;
        }).join('')}` : `<p class="muted">No hotels match this filter.</p>`;
        $$('.tb-rooms', sec).forEach((b) => { b.onclick = async () => {
          const id = b.dataset.h;
          if (open.has(id) && pick.rates[i]?.hotelId !== id) open.delete(id); else open.add(id);
          drawHotels();
          if (open.has(id) && !hotelRooms.has(id)) {
            try { hotelRooms.set(id, (await api(`/api/hotels/hotel/${encodeURIComponent(id)}`)).hotel); }
            catch (e) { toast(e.message, 'error'); open.delete(id); }
            if (alive()) drawHotels();
          }
        }; });
        $$('.tb-rate', sec).forEach((b) => { b.onclick = () => {
          const h = hotelRooms.get(b.dataset.h), rate = h.rooms.flatMap((r) => r.rates.map((x) => ({ ...x, room: r.name }))).find((x) => x.id === b.dataset.rate);
          pick.rates[i] = { id: rate.id, hotelId: h.id, hotel: h.name, stars: h.stars, room: rate.room, board: rate.board, price: rate.price.total, heldUntil: hotels.heldUntil };
          save(); drawHotels();
        }; });
      }
      $$('.tb-hsort .chip', sec).forEach((c) => { c.onclick = () => { $$('.tb-hsort .chip', sec).forEach((x) => x.classList.toggle('active', x === c)); sort = c.dataset.hs; drawHotels(); }; });
      drawHotels();
    }));
  }
  function roomsHtml(hid, i) {
    const h = hotelRooms.get(hid);
    const all = h.rooms.flatMap((r) => r.rates.map((x) => ({ ...x, room: r.name })));
    // meals are not included in tours: room-only rates (a hotel without one shows what it offers)
    const roomOnly = all.filter((x) => x.board === 'Room Only');
    const rows = (roomOnly.length ? roomOnly : all).sort((a, b) => a.price.total - b.price.total);
    return rows.map((x) => {
      const sel = pick.rates[i]?.id === x.id;
      return `<div class="tb-rate-row ${sel ? 'sel' : ''}"><div><strong>${esc(x.room)}</strong><small>${esc(x.board === 'Room Only' ? 'Room only · meals not included' : x.board)}</small>
        <small class="${x.refundable ? 'ok-text' : 'warn-text'}">${esc(x.cancellation || (x.refundable ? 'Free cancellation' : 'Non-refundable'))}</small></div>
        <div class="tb-rate-price"><strong>${money(x.price.total)}</strong><button type="button" class="btn ${sel ? 'btn-primary' : 'btn-ghost'} btn-sm tb-rate" data-h="${esc(hid)}" data-rate="${esc(x.id)}">${sel ? `${icon('check', 'sm')} Selected` : 'Select'}</button></div></div>`;
    }).join('') || '<p class="muted small">No rooms are available at this hotel for these dates.</p>';
  }

  // ---- 3. Excursions and guide ----
  function toursStep() {
    const draw = () => {
      const any = pick.tourIds.length > 0;
      body.innerHTML = `<div class="tb-intro"><h3>Add Excursions</h3><p class="muted">Tick the excursions you want; each is placed on its own day in your itinerary. Prices are for all ${plural(n, 'traveller')}.</p></div>
        ${plan.tours.length ? `<div class="tb-list">${plan.tours.map((t) => `<label class="card tb-opt tb-check ${pick.tourIds.includes(t.id) ? 'sel' : ''}">
          <input type="checkbox" data-tour="${t.id}" ${pick.tourIds.includes(t.id) ? 'checked' : ''}><span class="tb-box"></span>
          <span class="tb-opt-text"><strong>${esc(t.name)}</strong><small>${esc(t.duration)}${t.description ? ` · ${esc(t.description)}` : ''}</small></span><span class="tb-opt-price">${money(t.price)}</span></label>`).join('')}</div>`
    : '<div class="card"><p class="muted">No excursions are listed for this destination yet. You can still add tours later through our team.</p></div>'}
        <div class="tb-sub"><h4>Tour Guide</h4></div>
        <label class="card tb-opt tb-check ${pick.guide && any ? 'sel' : ''} ${any ? '' : 'disabled'}"><input type="checkbox" id="tb-guide" ${pick.guide && any ? 'checked' : ''} ${any ? '' : 'disabled'}><span class="tb-box"></span>
          <span class="tb-opt-text"><strong>Private guide on excursion days</strong><small>${any ? `Your own licensed guide on each excursion day (${plural(pick.tourIds.length, 'day')}).` : 'Choose at least one excursion to add a private guide.'}</small></span>
          <span class="tb-opt-price">${money(plan.guidePerDay)}<small> per day</small></span></label>`;
      $$('[data-tour]', body).forEach((c) => { c.onchange = () => {
        const id = Number(c.dataset.tour);
        pick.tourIds = c.checked ? [...new Set([...pick.tourIds, id])] : pick.tourIds.filter((x) => x !== id);
        if (!pick.tourIds.length) pick.guide = false;
        save(); draw();
      }; });
      $('#tb-guide', body).onchange = (e) => { pick.guide = e.target.checked; save(); draw(); };
    };
    draw();
  }

  // ---- 4. Getting around ----
  function transportStep() {
    const draw = () => {
      body.innerHTML = `<div class="tb-intro"><h3>Choose How to Get Around</h3><p class="muted">${plan.roadTrip ? 'This tour travels by road, so a car with driver is included.' : 'Choose one option. Prices are for the whole group.'}</p></div>
        <div class="tb-list">${plan.conveyance.map((c) => `<label class="card tb-opt ${pick.conveyance === c.key ? 'sel' : ''}"><input type="radio" name="conv" value="${c.key}" ${pick.conveyance === c.key ? 'checked' : ''}>
          <span class="tb-radio"></span><span class="tb-opt-text"><strong>${esc(c.label)}</strong><small>${esc(c.detail)}</small></span><span class="tb-opt-price">${c.price ? money(c.price) : 'Free'}</span></label>`).join('')}</div>`;
      $$('input[name=conv]', body).forEach((r) => { r.onchange = () => { pick.conveyance = r.value; save(); draw(); }; });
    };
    draw();
  }

  // ---- 5. Your tour: visa, required insurance, vaccinations, summary ----
  function reviewStep() {
    const t = totals();
    const tourNames = plan.tours.filter((x) => pick.tourIds.includes(x.id)).map((x) => x.name);
    const conv = plan.conveyance.find((c) => c.key === pick.conveyance);
    const edit = (s) => `<a class="link-arrow" href="#/packages/build?${base}&step=${s}">Change</a>`;
    const draw = () => {
      body.innerHTML = `<div class="tb-intro"><h3>Your Tour</h3><p class="muted">Check your choices, then see the full day-by-day itinerary and enter the traveller details.</p></div>
      ${plan.insurance ? `<div class="card tb-required"><div class="row between"><h4>Travel Insurance</h4><span class="badge badge-info">Required</span></div>
        <p>Travel insurance is required for this tour. You will get:</p>
        <div class="kv"><span>Plan</span><span>${esc(plan.insurance.name)}</span></div>${plan.insurance.coverage ? `<div class="kv"><span>Cover</span><span>${esc(plan.insurance.coverage)}</span></div>` : ''}
        <div class="kv"><span>Price for ${plural(n, 'traveller')}</span><span>${money(plan.insurance.total)}</span></div></div>` : ''}
      ${plan.vaccinations ? `<div class="card"><h4>Vaccinations</h4><ul class="doc-details">${plan.vaccinations.items.map((v) => `<li>${esc(v)}</li>`).join('')}</ul>
        <label class="tb-opt tb-inline tb-check ${pick.vaccinations ? 'sel' : ''}"><input type="checkbox" id="tb-vac" ${pick.vaccinations ? 'checked' : ''}><span class="tb-box"></span>
          <span class="tb-opt-text"><strong>Vaccination assistance</strong><small>Our team books the appointments and checks the certificates before travel.</small></span><span class="tb-opt-price">${money(plan.vaccinations.feePerPerson)}<small> per person</small></span></label></div>` : ''}
      <div class="card tb-summary"><h4>Your Choices</h4>
        <div class="tb-sum-row"><span>${icon('passport', 'sm')} Visa</span><span>${plan.destination.region === 'domestic' ? 'Not needed' : pick.hasVisa ? 'You already hold a valid visa' : !plan.visas.length ? 'Checked by our team; any fee is quoted before you pay' : `${esc(plan.visas.find((v) => v.id === pick.visaId)?.visaType || '')} · ${money(t.visa)}`}</span>${plan.destination.region === 'domestic' ? '' : edit('visa')}</div>
        <div class="tb-sum-row"><span>${icon('plane', 'sm')} Flights</span><span>${plan.roadTrip ? 'By road' : pick.flight ? `${esc(pick.flight.carrier)} · ${money(pick.flight.price)}` : 'Arranged by you'}</span>${plan.roadTrip ? '' : edit('flights')}</div>
        ${plan.stays.map((s, i) => `<div class="tb-sum-row"><span>${icon('hotel', 'sm')} ${esc(s.cityName)}</span><span>${pick.rates[i]?.own ? 'Arranged by you' : pick.rates[i] ? `${esc(pick.rates[i].hotel)}, ${esc(pick.rates[i].room)} · ${money(pick.rates[i].price)}` : 'Not chosen'}</span>${edit('hotels')}</div>`).join('')}
        <div class="tb-sum-row"><span>${icon('pin', 'sm')} Excursions</span><span>${tourNames.length ? `${esc(tourNames.join(', '))} · ${money(t.tours)}` : 'None'}${t.guide ? ` · private guide ${money(t.guide)}` : ''}</span>${edit('tours')}</div>
        <div class="tb-sum-row"><span>${icon('car', 'sm')} Getting around</span><span>${conv ? `${esc(conv.label)}${conv.price ? ` · ${money(conv.price)}` : ''}` : '—'}</span>${edit('transport')}</div>
        <div class="kv total"><span>Total for ${plural(n, 'traveller')}</span><span>${money(totals().total)}</span></div>
        <p class="muted small">Meals are not included. The exact price, including any service charge, is shown on the next page before you book.</p></div>`;
      const vac = $('#tb-vac', body); if (vac) vac.onchange = () => { pick.vaccinations = vac.checked; save(); draw(); };
    };
    draw();
  }

  renderBar();
  ({ visa: visaStep, flights: flightsStep, hotels: hotelsStep, tours: toursStep, transport: transportStep, review: reviewStep })[step]();
}

import { icon } from '../icons.js';
import { api, state } from '../api.js';
import { routeText, $, $$, esc, money, date, dateTime, loading, empty, badge, payBadge, toast, crumbs, countdown, timeline, time } from '../ui.js';
import { needLogin } from '../nav.js';
import { offerCard } from './flights.js';
import { tripCard as packageCard } from './packages.js';
import { optionsText as ticketOptions, sectionOf } from './transport.js';

const KIND_LABEL = { flight: 'Flight', hotel: 'Hotel', insurance: 'Travel Insurance', package: 'Tour', transport: 'Things to Do and Getting Around' };
const shortDate = (x) => date(x, { day: 'numeric', month: 'short', year: 'numeric' });

function card(item) {
  if (item.kind === 'package') return packageCard(item.data);
  if (item.kind === 'flight') {
    const b = item.data, s0 = b.offer.slices[0], by = b.status === 'pending_payment' && b.timeLimit ? b.timeLimit : null;
    return `<a class="card trip" href="#/booking/${b.ref}"><div class="trip-top"><span><span class="kind-tag">${icon('plane', 'sm')}Flight</span><strong>${esc(routeText(b.offer.slices))}</strong></span>${badge(b.status)}</div>
      <small>${date(s0.departAt)} · ${b.passengers.length} passenger${b.passengers.length > 1 ? 's' : ''} · PNR ${esc(b.pnr || '—')}</small>${by ? `<small class="trip-clock">${icon('clock', 'sm')} Pay within <time class="clock" data-payby="${esc(by)}"></time></small>` : ''}
      <div class="trip-bottom"><small class="muted">${esc(b.ref)}</small><strong>${money(b.total, b.currency)}</strong></div></a>`;
  }
  if (item.kind === 'hotel') {
    const h = item.data, st = h.stay, by = h.payBy;
    return `<a class="card trip" href="#/hotel-booking/${h.ref}"><div class="trip-top"><span><span class="kind-tag">${icon('hotel', 'sm')}${h.kind === 'request' ? 'Hotel Request' : 'Hotel'}</span><strong>${esc(h.hotel.name)}</strong></span>${badge(h.status, 'hotel')}</div>
      <small>${esc(st.city)} · ${shortDate(st.checkIn)} – ${shortDate(st.checkOut)} · ${st.nights} night${st.nights > 1 ? 's' : ''} · ${st.rooms} room${st.rooms > 1 ? 's' : ''}</small>${by ? `<small class="trip-clock">${icon('clock', 'sm')} Pay within <time class="clock" data-payby="${esc(by)}"></time></small>` : ''}
      <div class="trip-bottom"><small class="muted">${esc(h.ref)}${h.supplierRef ? ` · Confirmation ${esc(h.supplierRef)}` : ''}</small><strong>${h.total > 0 ? money(h.total, h.currency) : 'Quotation pending'}</strong></div></a>`;
  }
  if (item.kind === 'transport') {
    const t = item.data;
    return `<a class="card trip" href="#/ticket-booking/${t.ref}"><div class="trip-top"><span><span class="kind-tag">${icon('ticket', 'sm')}${esc(sectionOf(t.product.category))}</span><strong>${esc(t.product.name)}</strong></span>${badge(t.status, 'transport')}</div>
      <small>${shortDate(t.travelDate)} · ${esc(ticketOptions(t.options, t.product.category))}</small>
      <div class="trip-bottom"><small class="muted">${esc(t.ref)}</small><strong>${money(t.amount, t.currency)}</strong></div></a>`;
  }
  const t = item.data;
  return `<a class="card trip" href="#/policy/${t.ref}"><div class="trip-top"><span><span class="kind-tag">${icon('shield', 'sm')}Travel Insurance</span><strong>${esc(t.plan.name)}</strong></span>${badge(t.status, 'insurance')}</div>
    <small>${esc(t.trip.destination)} · ${shortDate(t.trip.startDate)} – ${shortDate(t.trip.endDate)} · ${t.travellers.length} traveller${t.travellers.length > 1 ? 's' : ''}</small>
    <div class="trip-bottom"><small class="muted">${esc(t.ref)}${t.policyNumber ? ` · Policy ${esc(t.policyNumber)}` : ''}</small><strong>${money(t.amount, t.currency)}</strong></div></a>`;
}

export async function list(view, _p, q) {
  if (!state.user) {
    view.innerHTML = `<div class="page">${empty('My Bookings', 'Please log in to view your flight, hotel and travel insurance bookings.', '<a class="btn btn-primary" href="#/login?next=/trips">Log In</a>', 'suitcase')}</div>`;
    return;
  }
  const filter = ['flight', 'hotel', 'package', 'insurance', 'transport'].includes(q?.get('type')) ? q.get('type') : 'all';
  view.innerHTML = `<div class="page"><h1 class="page-title">My Bookings</h1>
    <div class="chips">${[['all', 'All'], ['flight', 'Flights'], ['hotel', 'Hotels'], ['package', 'Tours'], ['insurance', 'Travel Insurance'], ['transport', 'Things to Do and Getting Around']].map(([k, l]) => `<a class="chip ${filter === k ? 'active' : ''}" href="#/trips${k === 'all' ? '' : '?type=' + k}">${l}</a>`).join('')}</div>
    <div id="tlist">${loading()}</div></div>`;
  const el = $('#tlist', view);
  const [f, h, i, k, tk] = await Promise.all([api('/api/bookings'), api('/api/hotels/bookings'), api('/api/insurance/policies'), api('/api/packages/bookings'), api('/api/transport/bookings')]);
  const items = [
    ...f.bookings.map((data) => ({ kind: 'flight', data, at: data.createdAt })),
    ...h.bookings.map((data) => ({ kind: 'hotel', data, at: data.createdAt })),
    ...i.policies.map((data) => ({ kind: 'insurance', data, at: data.createdAt })),
    ...k.bookings.map((data) => ({ kind: 'package', data, at: data.createdAt })),
    ...tk.bookings.map((data) => ({ kind: 'transport', data, at: data.createdAt })),
  ].filter((x) => filter === 'all' || x.kind === filter).sort((a, b) => b.at.localeCompare(a.at));
  const action = { all: ['Search Flights', '#/'], flight: ['Search Flights', '#/'], hotel: ['Search Hotels', '#/hotels'], package: ['Make Your Tour', '#/packages'], insurance: ['View Insurance Plans', '#/insurance'], transport: ['See Things to Do', '#/things-to-do'] }[filter];
  queueMicrotask(() => $$('[data-payby]', el).forEach((t) => countdown(t, t.dataset.payby, () => { t.closest('.trip-clock').textContent = 'Payment time has passed'; })));
  el.innerHTML = items.length ? items.map(card).join('')
    : empty('No Bookings on Record', filter === 'all' ? 'Flight, hotel, tour and travel insurance bookings made through this service will be listed here.' : `No ${KIND_LABEL[filter].toLowerCase()} bookings have been made from this account.`, `<a class="btn btn-primary" href="${action[1]}">${action[0]}</a>`, 'suitcase');
}

function flightTimeline(b) {
  const sl = b.offer.slices || [], out = sl[0], back = sl.length > 1 ? sl[sl.length - 1] : null;
  const day = (iso, plusDays = 0) => { const d = new Date(iso.slice(0, 10) + 'T12:00:00'); d.setDate(d.getDate() + plusDays); return date(d.toISOString()); };
  const paid = !['pending_payment', 'cancelled', 'payment_review'].includes(b.status);
  const items = [
    { title: 'Booked', when: dateTime(b.createdAt), done: true },
    { title: 'Payment received', when: paid ? '' : 'Pay to confirm your seats', done: paid },
    { title: 'E-tickets issued', when: '', done: (b.ticketNumbers || []).some(Boolean), note: 'Ticket numbers appear next to each passenger below.' },
  ];
  if (out) {
    items.push({ title: 'Online check-in opens', when: `Around ${day(out.departAt, -1)}`, done: false, note: 'Most airlines open online check-in 24 to 48 hours before departure.' });
    items.push({ title: `Depart ${out.origin} → ${out.destination}`, when: `${date(out.departAt)} at ${time(out.departAt)} local time`, done: false, note: 'Be at the airport at least 3 hours before an international flight with your passport, visa and tickets.' });
  }
  if (back) items.push({ title: `Return ${back.origin} → ${back.destination}`, when: `${date(back.departAt)} at ${time(back.departAt)} local time`, done: false });
  return timeline(items);
}

export async function booking(view, { ref }) {
  if (!state.user) return needLogin();
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  const { booking: b, payments } = await api(`/api/bookings/${encodeURIComponent(ref)}`);
  const t = { adult: 'Adult', child: 'Child', infant: 'Infant' };
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['My Bookings', '#/trips'], [`Flight Booking ${b.ref}`]])}
    <div class="results-head"><a href="#/trips" class="back" aria-label="Back">‹</a><div><h2>Booking ${esc(b.ref)}</h2><small>Booked on ${dateTime(b.createdAt)}</small></div>${badge(b.status)}</div>
    <div class="card pnr-card"><div><small>Airline Booking Reference (PNR)</small><strong class="pnr${b.pnr ? '' : ' pnr-pending'}">${esc(b.pnr || 'Issued after payment')}</strong></div>
      <button class="btn btn-ghost btn-sm" id="copy">Copy</button></div>
    ${b.status === 'pending_payment' ? `<div class="alert alert-warn">${b.pnr ? `Seats are held${b.timeLimit ? ` until ${dateTime(b.timeLimit)}: <time class="clock" id="seat-clock"></time> left` : ''}. Payment is required to confirm the booking and issue tickets.` : `The airline confirms seats upon receipt of payment${b.timeLimit ? `. This fare is valid until ${dateTime(b.timeLimit)}` : ''}. Payment is required to confirm the booking.`}</div>` : ''}
    ${b.status === 'paid' ? '<div class="alert alert-info">Payment received. Electronic tickets are being issued and will be available shortly.</div>' : ''}
    ${b.status === 'payment_review' ? '<div class="alert alert-info">Your bank transfer is being verified.</div>' : ''}
    ${offerCard({ ...b.offer, id: '' }, { link: false })}
    ${b.status === 'cancelled' ? '' : flightTimeline(b)}
    <div class="card"><h4>Passengers</h4>${b.passengers.map((p, i) => `<div class="kv"><span>${esc(p.title)} ${esc(p.firstName)} ${esc(p.lastName)} <small class="muted">${t[p.type]}</small></span><span>${b.ticketNumbers[i] ? `${icon('ticket', 'sm')} ${esc(b.ticketNumbers[i])}` : '<small class="muted">Ticket Pending</small>'}</span></div>`).join('')}</div>
    <div class="card"><h4>Payment Details</h4><div class="kv total"><span>Total Amount</span><span>${money(b.total, b.currency)}</span></div>
      ${payments.map((p) => `<div class="kv"><span>${esc(p.method.replace('_', ' '))} · ${esc(p.ref)}</span><span>${payBadge(p.status)}</span></div>`).join('')}</div>
    ${b.status === 'pending_payment' ? `<div class="paybar"><div><small>Amount Payable</small><strong>${money(b.total, b.currency)}</strong></div><a class="btn btn-primary btn-lg" href="#/pay/booking/${b.ref}">Make Payment</a></div>` : ''}
  </div>`;
  $('#copy', view).onclick = () => navigator.clipboard?.writeText(b.pnr || '').then(() => toast('PNR copied to clipboard.'));
  if (b.status === 'pending_payment' && b.timeLimit) countdown($('#seat-clock', view), b.timeLimit);
}

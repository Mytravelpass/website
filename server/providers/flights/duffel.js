'use strict';
/*
 * Duffel Flights API adapter (https://duffel.com/docs). Adds low-cost and NDC airlines to Travelport's content.
 *
 *   Search  -> POST /air/offer_requests?return_offers=true
 *   Price   -> GET  /air/offers/{id}                       (latest price before the customer pays)
 *   Book    -> POST /air/orders  type "hold"               (PNR on hold, paid later) when the airline allows it;
 *              otherwise the booking is confirmed at ticketing (airline requires instant payment)
 *   Ticket  -> POST /air/payments (hold) or POST /air/orders type "instant", paid from your Duffel balance
 *   Cancel  -> POST /air/order_cancellations + confirm
 *
 * Payments to Duffel come from your Duffel balance (top it up in the Duffel dashboard).
 * Use a duffel_test_ token first: it books "Duffel Airways" (ZZ) test flights only.
 */
const crypto = require('crypto');
const I = require('../../lib/integrations');
const { fetchWithTimeout } = require('../../lib/net');

const BASE = process.env.DUFFEL_API_BASE || 'https://api.duffel.com'; // override only for testing
const c = new Proxy({}, { get: (_, k) => I.get('duffel')[k] });

class ProviderError extends Error { constructor(msg, status = 502) { super(msg); this.status = status; } }

async function call(path, { method = 'GET', body, timeout = 45000 } = {}) {
  if (!c.accessToken) throw new ProviderError('Duffel is not configured. Add the access token in Admin › Integrations › Duffel.', 503);
  const res = await fetchWithTimeout(BASE + path, {
    method,
    headers: { Authorization: `Bearer ${c.accessToken}`, 'Duffel-Version': 'v2', Accept: 'application/json', 'Accept-Encoding': 'gzip', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify({ data: body }) : undefined,
  }, timeout, 'Duffel');
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = (json.errors || [])[0] || {};
    throw new ProviderError(e.message || e.title || `Duffel error ${res.status}`, res.status === 422 || res.status === 400 ? 400 : 502);
  }
  return json.data;
}

const CABIN = { Economy: 'economy', PremiumEconomy: 'premium_economy', Business: 'business', First: 'first' };
const CABIN_BACK = { economy: 'Economy', premium_economy: 'PremiumEconomy', business: 'Business', first: 'First' };
const num = (v) => Number(v || 0);
const iso = (d) => (d ? String(d).slice(0, 16) : null);
function minutes(dur) {
  const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(dur || '');
  return m ? num(m[1]) * 1440 + num(m[2]) * 60 + num(m[3]) : 0;
}

function passengerList(q) {
  return [
    ...Array.from({ length: q.adults }, () => ({ type: 'adult' })),
    ...Array.from({ length: q.children }, () => ({ age: 8 })),
    ...Array.from({ length: q.infants }, () => ({ type: 'infant_without_seat' })),
  ];
}

async function search(q) {
  const data = await call(`/air/offer_requests?return_offers=true&supplier_timeout=25000`, {
    method: 'POST',
    body: {
      slices: q.legs.map((l) => ({ origin: l.origin, destination: l.destination, departure_date: l.date })),
      passengers: passengerList(q),
      cabin_class: CABIN[q.cabin] || 'economy',
      max_connections: Number(c.maxConnections ?? 1),
    },
  });
  return parseOffers(data.offers || [], q);
}

function bagText(segment) {
  const bags = (segment?.passengers?.[0]?.baggages || []).filter((b) => b.type === 'checked');
  const n = bags.reduce((s, b) => s + num(b.quantity), 0);
  return n ? `${n} checked bag${n > 1 ? 's' : ''}` : undefined;
}

function toOffer(o, q) {
  const slices = (o.slices || []).map((sl) => {
    const segs = (sl.segments || []).map((g) => ({
      carrier: g.marketing_carrier?.iata_code,
      carrierName: g.marketing_carrier?.name || g.operating_carrier?.name,
      flightNumber: `${g.marketing_carrier?.iata_code || ''}${g.marketing_carrier_flight_number || ''}`,
      origin: g.origin?.iata_code, destination: g.destination?.iata_code,
      departAt: iso(g.departing_at), arriveAt: iso(g.arriving_at),
      durationMin: minutes(g.duration),
      cabin: CABIN_BACK[g.passengers?.[0]?.cabin_class] || q.cabin,
      bookingClass: g.passengers?.[0]?.fare_basis_code,
      aircraft: g.aircraft?.name,
      logoUrl: g.marketing_carrier?.logo_symbol_url || undefined, // the airline's official logo, as sent by Duffel
    }));
    const first = segs[0] || {}, last = segs[segs.length - 1] || {};
    return { origin: first.origin, destination: last.destination, departAt: first.departAt, arriveAt: last.arriveAt, durationMin: minutes(sl.duration) || segs.reduce((s, x) => s + x.durationMin, 0), stops: Math.max(0, segs.length - 1), segments: segs };
  });
  const total = num(o.total_amount), tax = num(o.tax_amount);
  return {
    id: crypto.randomUUID(),
    provider: 'duffel',
    validatingCarrier: o.owner?.iata_code,
    logoUrl: o.owner?.logo_symbol_url || undefined,
    price: { base: num(o.base_amount) || total - tax, taxes: tax, total, currency: o.total_currency },
    slices,
    baggage: bagText(o.slices?.[0]?.segments?.[0]),
    refundable: o.conditions?.refund_before_departure ? !!o.conditions.refund_before_departure.allowed : undefined,
    fareBrand: o.slices?.[0]?.fare_brand_name || undefined,
    providerData: {
      offerId: o.id,
      passengerIds: (o.passengers || []).map((p) => ({ id: p.id, type: p.type || (p.age != null ? 'child' : 'adult') })),
      instantOnly: !!o.payment_requirements?.requires_instant_payment,
      expiresAt: o.expires_at,
    },
  };
}

function parseOffers(list, q) {
  return list.filter((o) => (o.slices || []).length === q.legs.length).map((o) => toOffer(o, q))
    .filter((o) => o.price.total > 0).sort((a, b) => a.price.total - b.price.total).slice(0, 60);
}

async function price(offer) {
  const o = await call(`/air/offers/${encodeURIComponent(offer.providerData.offerId)}?return_available_services=false`);
  const fresh = toOffer(o, { cabin: offer.slices[0]?.segments[0]?.cabin });
  return { ...offer, priceConfirmed: true, price: fresh.price, providerData: { ...offer.providerData, ...fresh.providerData } };
}

function duffelPassengers(offer, passengers, contact) {
  // Match our travellers to Duffel's passenger ids by type, in order
  const pool = { adult: [], child: [], infant_without_seat: [] };
  offer.providerData.passengerIds.forEach((p) => (pool[p.type] || pool.adult).push(p.id));
  const take = (t) => (t === 'infant' ? pool.infant_without_seat : t === 'child' ? pool.child : pool.adult).shift();
  const adults = [];
  const out = passengers.map((p, i) => {
    const id = take(p.type);
    if (!id) throw new ProviderError('Passenger details do not match this fare. Please search again.', 400);
    const d = {
      id, title: { MR: 'mr', MRS: 'mrs', MS: 'ms', MISS: 'miss', MSTR: 'mr' }[p.title] || 'mr',
      given_name: p.firstName, family_name: p.lastName, gender: p.gender === 'F' ? 'f' : 'm', born_on: p.birthDate,
      email: contact.email, phone_number: String(contact.phone || '').replace(/[^\d+]/g, '').replace(/^0(\d{10})$/, '+92$1'),
    };
    if (p.passportNumber) d.identity_documents = [{ unique_identifier: p.passportNumber, type: 'passport', issuing_country_code: p.passportCountry, expires_on: p.passportExpiry }];
    if (p.type === 'adult') adults.push(d);
    return { d, type: p.type, i };
  });
  // Each infant travels with an adult
  let a = 0;
  out.filter((x) => x.type === 'infant').forEach((x) => { const adult = adults[a++]; if (adult) adult.infant_passenger_id = x.d.id; });
  return out.map((x) => x.d);
}

async function book({ offer, passengers, contact }) {
  const pd = offer.providerData;
  const pax = duffelPassengers(offer, passengers, contact);
  const amount = offer.supplierPrice || offer.price;
  if (pd.instantOnly) {
    // This airline needs payment at booking. We confirm it when staff issue the ticket (after the customer pays).
    return { pnr: null, timeLimit: pd.expiresAt || null, providerData: { offerId: pd.offerId, passengers: pax, amount: amount.total, currency: amount.currency, mode: 'instant_at_ticketing' } };
  }
  const order = await call('/air/orders', { method: 'POST', body: { type: 'hold', selected_offers: [pd.offerId], passengers: pax } });
  return {
    pnr: order.booking_reference,
    timeLimit: order.payment_status?.payment_required_by || order.payment_status?.price_guarantee_expires_at || null,
    providerData: { orderId: order.id, amount: order.total_amount, currency: order.total_currency, mode: 'hold' },
  };
}

function ticketNumbers(order) {
  return (order.documents || []).filter((d) => d.type === 'electronic_ticket').map((d) => d.unique_identifier);
}

async function ticket({ booking }) {
  const pd = booking.provider_data || {};
  let order;
  if (pd.mode === 'hold' && pd.orderId) {
    const current = await call(`/air/orders/${encodeURIComponent(pd.orderId)}`);
    await call('/air/payments', { method: 'POST', body: { order_id: pd.orderId, payment: { type: 'balance', amount: current.total_amount, currency: current.total_currency } } });
    order = await call(`/air/orders/${encodeURIComponent(pd.orderId)}`);
  } else if (pd.mode === 'instant_at_ticketing') {
    const offer = await call(`/air/offers/${encodeURIComponent(pd.offerId)}`).catch(() => null);
    if (!offer) throw new ProviderError('This fare has expired at the airline. Search again for this customer and rebook.', 410);
    order = await call('/air/orders', { method: 'POST', body: { type: 'instant', selected_offers: [pd.offerId], passengers: pd.passengers, payments: [{ type: 'balance', amount: offer.total_amount, currency: offer.total_currency }] } });
  } else throw new ProviderError('No Duffel order details on this booking', 400);
  const nums = ticketNumbers(order);
  return { ticketNumbers: nums.length ? nums : [order.booking_reference], pnr: order.booking_reference };
}

async function cancel({ booking }) {
  const pd = booking.provider_data || {};
  if (!pd.orderId) return { cancelled: true }; // nothing was booked at the airline yet
  const c1 = await call('/air/order_cancellations', { method: 'POST', body: { order_id: pd.orderId } });
  await call(`/air/order_cancellations/${encodeURIComponent(c1.id)}/actions/confirm`, { method: 'POST' });
  return { cancelled: true, refund: c1.refund_amount ? `${c1.refund_currency} ${c1.refund_amount}` : undefined };
}

async function ping() {
  await call('/air/airlines?limit=1', { timeout: 15000 });
  return `Connected to Duffel (${String(c.accessToken).startsWith('duffel_test_') ? 'test mode' : 'live'}).`;
}

module.exports = { name: 'duffel', label: 'Duffel', search, price, book, ticket, cancel, ping, _parseOffers: parseOffers };

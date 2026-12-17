'use strict';
const { pkLayoverOk } = require('../lib/planner-core');
const { one, all, run, json, sjson, parse, getSetting } = require('../db');
const { fail } = require('../lib/http');
const { requireUser, rateLimit } = require('../lib/auth');
const { makeRef, isEmail, isDate, isIata, str, int, todayISO, ageOn, round } = require('../lib/util');
const { searchAirports, byCode } = require('../lib/airports');
const F = require('../providers/flights');
const { notify, emit } = require('../lib/notify');

const CABINS = ['Economy', 'PremiumEconomy', 'Business', 'First'];

function markup(total) {
  const m = getSetting('markup', { percent: 0, fixed: 0 });
  return round(total * (Number(m.percent) || 0) / 100 + (Number(m.fixed) || 0));
}

// What the app receives: price including our markup, no provider internals.
function publicOffer(offer) {
  const { providerData, supplierPrice, ...rest } = offer;
  const mk = markup(offer.price.total);
  return { ...rest, price: { ...offer.price, taxes: round(offer.price.taxes + mk), total: round(offer.price.total + mk) } };
}

function isInternational(offer) {
  return offer.slices.some((s) => s.segments.some((g) => [g.origin, g.destination].some((c) => byCode.get(c)?.countryCode !== 'PK')));
}

function bookingView(b) {
  return {
    ref: b.ref, status: b.status, pnr: b.pnr, provider: b.provider,
    offer: parse(b.offer), passengers: parse(b.passengers, []), contact: parse(b.contact, {}),
    total: b.total_amount, currency: b.currency, ticketNumbers: parse(b.ticket_numbers, []),
    timeLimit: b.time_limit, createdAt: b.created_at, updatedAt: b.updated_at,
  };
}

function validatePassengers(list, query, offer) {
  if (!Array.isArray(list)) fail(400, 'Passenger details are mandatory.');
  const need = { adult: query.adults, child: query.children, infant: query.infants };
  const have = { adult: 0, child: 0, infant: 0 };
  const intl = isInternational(offer);
  const lastDate = offer.slices[offer.slices.length - 1].arriveAt.slice(0, 10);
  const out = list.map((p, i) => {
    const n = `Passenger ${i + 1}`;
    const type = ['adult', 'child', 'infant'].includes(p.type) ? p.type : fail(400, `${n}: type is invalid`);
    have[type] += 1;
    const title = ['MR', 'MRS', 'MS', 'MISS', 'MSTR'].includes(p.title) ? p.title : fail(400, `${n}: choose a title`);
    const firstName = str(p.firstName, `${n} first name`, { max: 40 });
    const lastName = str(p.lastName, `${n} last name`, { max: 40 });
    if (!/^[A-Za-z][A-Za-z '\-]*$/.test(firstName + lastName)) fail(400, `${n}: names must be entered in English letters exactly as they appear in the passport.`);
    const gender = ['M', 'F'].includes(p.gender) ? p.gender : fail(400, `${n}: choose gender`);
    if (!isDate(p.birthDate)) fail(400, `${n}: date of birth is required`);
    const age = ageOn(p.birthDate, lastDate);
    if (type === 'adult' && age < 12) fail(400, `${n}: adult passengers must be 12 years of age or older on the date of travel.`);
    if (type === 'child' && (age < 2 || age >= 12)) fail(400, `${n}: child passengers must be between 2 and 11 years of age.`);
    if (type === 'infant' && (age >= 2 || p.birthDate > todayISO())) fail(400, `${n}: infant passengers must be under 2 years of age.`);
    const out = { type, title, firstName, lastName, gender, birthDate: p.birthDate };
    if (intl || p.passportNumber) {
      out.passportNumber = str(p.passportNumber, `${n} passport number`, { min: 5, max: 20 }).toUpperCase();
      if (!isDate(p.passportExpiry)) fail(400, `${n}: the passport expiry date is mandatory.`);
      if (p.passportExpiry <= lastDate) fail(400, `${n}: the passport expires before the completion of travel.`);
      out.passportExpiry = p.passportExpiry;
      out.passportCountry = /^[A-Z]{2}$/.test(p.passportCountry) ? p.passportCountry : fail(400, `${n}: the passport issuing country is mandatory.`);
      out.nationality = /^[A-Z]{2}$/.test(p.nationality) ? p.nationality : out.passportCountry;
    } else if (p.cnic) {
      out.cnic = str(p.cnic, `${n} CNIC`, { min: 13, max: 15 });
    }
    return out;
  });
  for (const k of Object.keys(need)) if (need[k] !== have[k]) fail(400, `The number of ${k} passengers does not match the search criteria.`);
  if (query.infants > query.adults) fail(400, 'Each infant must be accompanied by an adult passenger.');
  return out;
}

module.exports = (r) => {
  r.get('/api/airports', (ctx) => ({ airports: searchAirports(ctx.query.get('q'), 10) }));

  // Accepts one-way / return (origin, destination, departDate, returnDate) or multi-city (legs: [{origin, destination, date}], 2–6 flights)
  r.post('/api/flights/search', async (ctx) => {
    const b = ctx.body;
    const multi = Array.isArray(b.legs) && b.legs.length > 0;
    let legs;
    if (multi) {
      if (b.legs.length < 2 || b.legs.length > 6) fail(400, 'A multi-city itinerary must contain between two (2) and six (6) flight segments.');
      legs = b.legs.map((l) => ({ origin: String(l.origin || '').toUpperCase(), destination: String(l.destination || '').toUpperCase(), date: l.date }));
    } else {
      legs = [{ origin: String(b.origin || '').toUpperCase(), destination: String(b.destination || '').toUpperCase(), date: b.departDate }];
      if (b.returnDate) legs.push({ origin: legs[0].destination, destination: legs[0].origin, date: b.returnDate });
    }
    legs.forEach((l, i) => {
      const n = legs.length > 1 ? ` (flight ${i + 1})` : '';
      if (!isIata(l.origin) || !isIata(l.destination)) fail(400, `Please select the origin and destination${n}.`);
      if (l.origin === l.destination) fail(400, `Origin and destination cannot be the same${n}.`);
      if (!isDate(l.date) || l.date < todayISO()) fail(400, `Please select a travel date from today onwards${n}.`);
      if (i > 0 && l.date < legs[i - 1].date) fail(400, multi ? `Segment ${i + 1} cannot depart before segment ${i}.` : 'The return date must be after the departure date.');
    });
    const q = {
      tripType: multi ? 'multi' : legs.length === 2 ? 'return' : 'oneway',
      legs,
      origin: legs[0].origin,
      destination: multi ? legs[legs.length - 1].destination : legs[0].destination,
      departDate: legs[0].date,
      returnDate: !multi && legs[1] ? legs[1].date : null,
      adults: int(b.adults ?? 1, 'Adults', { min: 1, max: 9 }),
      children: int(b.children ?? 0, 'Children', { min: 0, max: 8 }),
      infants: int(b.infants ?? 0, 'Infants', { min: 0, max: 4 }),
      cabin: CABINS.includes(b.cabin) ? b.cabin : 'Economy',
    };
    if (q.adults + q.children > 9) fail(400, 'A maximum of nine (9) seated passengers is permitted per booking.');
    if (q.infants > q.adults) fail(400, 'Each infant must be accompanied by an adult passenger.');
    rateLimit(`search:${ctx.ip}`, 40, 60000);
    const provider = F.getProvider();
    const { offers, partial } = await provider.search(q);
    // connections of under 8 hours only
    // fares are held for 30 minutes from the search: the app shows a countdown
    return { query: q, offers: offers.filter((o) => pkLayoverOk(o)).map(publicOffer), provider: provider.name, partial: partial.length > 0, heldUntil: new Date(Date.now() + 30 * 60 * 1000).toISOString() };
  });

  // Re-checks the fare with the airline before the customer enters passenger details
  r.post('/api/flights/offers/:id/price', async (ctx) => {
    const hit = F.recall(ctx.params.id);
    if (!hit) fail(410, 'This fare is no longer valid. Please perform a new search.');
    const priced = await F.getProvider().price(hit.offer);
    F.update(priced.id, priced);
    const changed = Math.abs(priced.price.total - hit.offer.price.total) > 0.5;
    return { offer: publicOffer(priced), query: hit.query, priceChanged: changed, international: isInternational(priced), heldUntil: new Date(hit.exp).toISOString() };
  });

  // Creates the reservation (PNR on hold) and a booking awaiting payment
  r.post('/api/bookings', async (ctx) => {
    requireUser(ctx);
    const hit = F.recall(String(ctx.body.offerId || ''));
    if (!hit) fail(410, 'This fare is no longer valid. Please perform a new search.');
    const passengers = validatePassengers(ctx.body.passengers, hit.query, hit.offer);
    const c = ctx.body.contact || {};
    const contact = { name: str(c.name, 'Contact name', { max: 80 }), email: String(c.email || '').trim().toLowerCase(), phone: str(c.phone, 'Contact phone', { min: 7, max: 20 }) };
    if (!isEmail(contact.email)) fail(400, 'Please enter a valid contact email address.');

    const provider = F.getProvider();
    let offer = hit.offer;
    if (!offer.priceConfirmed) { offer = await provider.price(offer); F.update(offer.id, offer); }
    const result = await provider.book({ offer, passengers, contact });
    const mk = markup(offer.price.total);
    const ref = makeRef('TPF');
    const { providerData, supplierPrice, ...snapshot } = offer;
    run(`INSERT INTO bookings(ref, user_id, status, provider, pnr, provider_data, offer, passengers, contact, base_amount, markup_amount, total_amount, currency, time_limit)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ref, ctx.user.id, 'pending_payment', offer.provider, result.pnr, json(result.providerData), json({ ...snapshot, price: publicOffer(offer).price }),
      sjson(passengers), sjson(contact), offer.price.total, mk, round(offer.price.total + mk), offer.price.currency, result.timeLimit || null);
    notify(ctx.user, 'Booking Reservation Confirmation', result.pnr ? `Your booking ${ref} (PNR ${result.pnr}) has been reserved and is pending payment.` : `Your booking ${ref} has been received. The airline will confirm the reservation upon receipt of payment.`);
    const created = bookingView(one('SELECT * FROM bookings WHERE ref = ?', ref));
    emit('booking.created', { ...created, customer: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email } });
    return { booking: created };
  });

  r.get('/api/bookings', (ctx) => {
    requireUser(ctx);
    return { bookings: all('SELECT * FROM bookings WHERE user_id = ? ORDER BY id DESC LIMIT 200', ctx.user.id).map(bookingView) };
  });

  r.get('/api/bookings/:ref', (ctx) => {
    requireUser(ctx);
    const b = one('SELECT * FROM bookings WHERE ref = ? AND user_id = ?', ctx.params.ref, ctx.user.id);
    if (!b) fail(404, 'No booking was found with this reference.');
    const payments = all('SELECT ref, method, amount, currency, status, created_at FROM payments WHERE item_type = ? AND item_id = ? ORDER BY id DESC', 'booking', b.id);
    return { booking: bookingView(b), payments };
  });
};

module.exports.bookingView = bookingView;

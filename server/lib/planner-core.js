'use strict';
// Tour Package planner: builds complete packages (flights + hotel + visa + local tours + insurance)
// for one destination at each package level, from search results already priced in PKR with markup.
// Pure functions, no require(): the browser demo uses this same code (scripts/gen_demo_services.js).

const PK_RULES = {
  economy: { rank: 1, stars: [1, 2, 3], boards: [], flight: 'cheapest', pick: 'cheapest' },
  standard: { rank: 2, stars: [3], boards: ['Bed & Breakfast', 'Room Only'], flight: 'cheapest', pick: 'cheapest' },
  superior: { rank: 3, stars: [4], boards: ['Bed & Breakfast', 'Half Board', 'Room Only'], flight: 'fewestStops', pick: 'nearest' },
  premium: { rank: 4, stars: [5], boards: ['Half Board', 'Bed & Breakfast', 'Room Only'], flight: 'fewestStops', pick: 'nearest' },
};
const PK_LABEL = { economy: 'Economy', standard: 'Standard', superior: 'Superior', premium: 'Premium' };

function pkAddDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Nights in each hotel city, e.g. 10 nights, Makkah 60 % / Madinah 40 % → [6, 4]. Every city gets at least one night.
function pkSplitNights(nights, shares) {
  if (shares.length === 1) return [nights];
  const total = shares.reduce((a, b) => a + b, 0) || 1;
  const raw = shares.map((s) => (nights * s) / total);
  const out = raw.map((r) => Math.max(1, Math.floor(r)));
  // largest remainder: hand out the nights still unassigned
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  let left = nights - out.reduce((a, b) => a + b, 0);
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length]] += 1;
  while (left < 0) { const j = out.indexOf(Math.max(...out)); out[j] -= 1; left += 1; }
  return out;
}

// Rooms for the group: two adults per room, at most four people per room, at most four rooms
function pkRooms(adults, children) {
  const rooms = Math.min(4, Math.max(1, Math.ceil(adults / 2), Math.ceil((adults + children) / 4)));
  return { rooms, adults: Math.ceil(adults / rooms), children: Math.ceil(children / rooms) };
}

const pkStops = (offer) => Math.max(...offer.slices.map((s) => s.segments.length - 1));

function pkPickFlight(offers, tier) {
  if (!offers || !offers.length) return null;
  const list = offers.slice().sort((a, b) => a.price.total - b.price.total);
  if (PK_RULES[tier].flight === 'cheapest') return list[0];
  const fewest = Math.min(...list.map(pkStops));
  return list.find((o) => pkStops(o) === fewest);
}

// Best room rate in one hotel for the package level (meal plan preference, refundable where the price is the same board)
function pkRateFor(hotel, tier) {
  const rates = [];
  hotel.rooms.forEach((room) => room.rates.forEach((r) => rates.push({ room: room.name, rate: r })));
  if (!rates.length) return null;
  const cheapest = (list) => list.slice().sort((a, b) => a.rate.price.total - b.rate.price.total || (b.rate.refundable ? 1 : 0) - (a.rate.refundable ? 1 : 0))[0];
  const boards = PK_RULES[tier].boards;
  if (!boards.length) return cheapest(rates);
  for (const b of boards) {
    const withBoard = rates.filter((x) => x.rate.board === b);
    if (!withBoard.length) continue;
    const refundable = withBoard.filter((x) => x.rate.refundable);
    // a refundable rate is preferred when it costs no more than 10 % above the non-refundable one
    const best = cheapest(withBoard), bestRef = cheapest(refundable);
    return bestRef && bestRef.rate.price.total <= best.rate.price.total * 1.1 ? bestRef : best;
  }
  return cheapest(rates);
}

function pkPickHotel(hotels, tier) {
  const rule = PK_RULES[tier];
  const inTier = hotels.filter((h) => rule.stars.includes(Number(h.stars)));
  const options = inTier.map((h) => ({ hotel: h, ...pkRateFor(h, tier) })).filter((x) => x.rate);
  if (!options.length) return null;
  options.sort((a, b) => a.rate.price.total - b.rate.price.total);
  if (rule.pick === 'cheapest') return options[0];
  // higher levels: of the three best-priced hotels, the one closest to the city's main landmark
  const shortlist = options.slice(0, 3);
  shortlist.sort((a, b) => (a.hotel.distanceMeters ?? 1e9) - (b.hotel.distanceMeters ?? 1e9) || a.rate.price.total - b.rate.price.total);
  return shortlist[0];
}

// Tours of this level and below. Transfers are always included; one sightseeing tour per full day at most.
function pkTours(tours, tier, nights) {
  const rank = PK_RULES[tier].rank;
  const ok = tours.filter((t) => t.active !== false && (PK_RULES[t.minTier]?.rank || 1) <= rank);
  const transfers = ok.filter((t) => t.kind === 'transfer');
  const sights = ok.filter((t) => t.kind !== 'transfer')
    .sort((a, b) => (PK_RULES[a.minTier]?.rank || 1) - (PK_RULES[b.minTier]?.rank || 1) || (a.priority || 0) - (b.priority || 0))
    .slice(0, Math.max(0, nights - 1));
  return [...transfers, ...sights];
}

const pkMoney = (n) => Math.round(n);

// Day-by-day programme
function pkItinerary(p) {
  const days = [];
  const free = [];
  const stayOfDay = [];
  let d = 0;
  p.stays.forEach((s, si) => { for (let i = 0; i < s.nights; i++) stayOfDay[d++] = si; });
  stayOfDay[d] = p.stays.length - 1; // departure day
  const fl = p.flight;
  const legText = (sl) => sl ? `${sl.segments.map((g) => `${g.carrierName || g.carrier} ${g.flightNumber}`).join(' and ')}: ${sl.origin} ${sl.departAt.slice(11, 16)} → ${sl.destination} ${sl.arriveAt.slice(11, 16)}${sl.segments.length > 1 ? ` (${sl.segments.length - 1} stop${sl.segments.length > 2 ? 's' : ''})` : ''}` : '';
  for (let i = 0; i <= p.nights; i++) {
    const s = p.stays[stayOfDay[i]];
    const day = { day: i + 1, date: pkAddDays(p.startDate, i), city: s.cityName, title: '', items: [] };
    if (i === 0) {
      day.title = `Departure from ${p.originCity} and arrival in ${s.cityName}`;
      if (fl) day.items.push(`Flight ${legText(fl.slices[0])}.`);
      else day.items.push(p.transportNote || `Travel by road from ${p.originCity}.`);
      day.items.push(`Transfer to ${s.hotel.name} and check-in.`);
      if (p.destKey === 'umrah') day.items.push('Performance of Umrah, followed by rest.');
      else day.items.push('Remainder of the day at leisure.');
    } else if (i === p.nights) {
      day.title = `Departure from ${s.cityName}`;
      day.items.push('Check-out from the hotel.');
      if (fl) { day.items.push('Transfer to the airport.'); day.items.push(`Return flight ${legText(fl.slices[fl.slices.length - 1])}.`); }
      else day.items.push(`Return journey by road to ${p.originCity}.`);
    } else {
      if (stayOfDay[i] !== stayOfDay[i - 1]) {
        const prev = p.stays[stayOfDay[i - 1]];
        day.title = `${prev.cityName} to ${s.cityName}`;
        day.items.push(`Check-out from ${prev.hotel.name} and transfer to ${s.cityName}.`, `Check-in at ${s.hotel.name}.`);
        day.transition = true;
      }
      free.push(day);
    }
    days.push(day);
  }
  // place each excursion on a day in its city (an excursion naming two cities goes on the travel day between them)
  const sights = p.tours.filter((t) => t.kind !== 'transfer');
  sights.forEach((t) => {
    const cities = p.stays.filter((s) => t.name.includes(s.cityName)).map((s) => s.cityName);
    let target;
    if (cities.length > 1) target = free.find((x) => x.transition && x.city === cities[cities.length - 1] && !x.tour);
    if (!target && cities.length) target = free.find((x) => x.city === cities[0] && !x.tour && !x.transition);
    if (!target) target = free.find((x) => !x.tour && !x.transition) || free.find((x) => !x.tour);
    if (target) {
      target.tour = t.name; target.items.push(`${t.name} (${t.duration.toLowerCase()}).`);
      if (p.guide && p.guide.price) target.items.push('Accompanied by your private guide.');
    }
  });
  free.forEach((x) => {
    if (!x.title) x.title = x.tour || (p.destKey === 'umrah' ? `Prayers and worship in ${x.city}` : `${x.city} at leisure`);
    if (!x.tour && !x.transition) x.items.push(p.destKey === 'umrah' ? 'Day reserved for prayers at the Haram and personal worship.' : 'Day at leisure for independent activities and shopping.');
  });
  days.forEach((x) => { delete x.tour; delete x.transition; });
  return days;
}

// Package types: the complete package, or flights + visa + hotel only (the traveller arranges the rest)
const PK_SCOPES = {
  complete: { label: 'Complete Package', note: 'Flights, visa, hotel, travel insurance, vaccinations, transfers, excursions, tours and tour guide.' },
  essentials: { label: 'Flight + Visa + Hotel', note: 'Flights, visa and hotel only. Transfers, excursions, tours, guide, insurance and vaccinations are arranged by you.' },
};

// Insurance plan suited to the destination (plan names come from Admin › Insurance plans)
function pkInsuranceFits(plan, countryCode) {
  const text = `${plan.region || ''} ${plan.name || ''}`;
  const schengen = ['AT', 'BE', 'BG', 'HR', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IT', 'LV', 'LI', 'LT', 'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'CH', 'MC', 'SM', 'VA', 'AD'];
  const asia = ['AE', 'SA', 'QA', 'OM', 'BH', 'KW', 'JO', 'LB', 'IQ', 'IR', 'SY', 'YE', 'TR', 'AF', 'IN', 'BD', 'LK', 'NP', 'BT', 'MV', 'KZ', 'UZ', 'KG', 'TJ', 'TM', 'AZ', 'GE', 'AM', 'CN', 'HK', 'MO', 'TW', 'JP', 'KR', 'MN', 'TH', 'MY', 'SG', 'ID', 'VN', 'KH', 'LA', 'MM', 'PH', 'BN', 'TL', 'EG'];
  if (countryCode === 'US' || countryCode === 'CA') return /including USA/i.test(text);
  if (schengen.includes(countryCode)) return /schengen/i.test(text);
  if (asia.includes(countryCode)) return /asia|middle east|gcc/i.test(text) || /excluding USA/i.test(text);
  return /excluding USA/i.test(text) || /including USA/i.test(text);
}

// Vaccinations for travellers departing Pakistan. Requirements are confirmed by our team before booking.
function pkVaccines(dest) {
  if (dest.region !== 'international') return [];
  const yellowFever = ['AO', 'BJ', 'BF', 'BI', 'CM', 'CF', 'TD', 'CG', 'CI', 'CD', 'GQ', 'ET', 'GA', 'GM', 'GH', 'GN', 'GW', 'KE', 'LR', 'ML', 'MR', 'NE', 'NG', 'SN', 'SL', 'SS', 'SD', 'TG', 'UG',
    'AR', 'BO', 'BR', 'CO', 'EC', 'GY', 'PA', 'PY', 'PE', 'SR', 'TT', 'VE'];
  const list = ['Polio vaccination certificate (required for travellers departing Pakistan)'];
  if (dest.key === 'umrah') list.push('Meningococcal ACWY vaccination (required by Saudi Arabia for Umrah)');
  if (yellowFever.includes(dest.countryCode)) list.push('Yellow fever vaccination certificate (a yellow fever risk country; required on return to Pakistan)');
  list.push('Any other vaccinations advised for the destination, checked by our team');
  return list;
}

// Tour guide at each package level
function pkGuide(tier, sightDays, nights, dayRate) {
  const rate = Number(dayRate) || 9000;
  if (tier === 'economy') return null;
  if (tier === 'standard') return { label: 'Group guide on excursions', detail: 'A licensed guide accompanies each excursion (included in the excursion price).', days: sightDays, price: 0 };
  if (tier === 'superior') return { label: 'Private guide on excursion days', detail: 'Your own licensed guide on every excursion day.', days: sightDays, price: Math.round(rate * sightDays) };
  const days = Math.max(sightDays, nights - 1);
  return { label: 'Private guide and driver', detail: 'Your own licensed guide with a private car and driver on every full day.', days, price: Math.round(rate * 1.6 * days) };
}

/*
 * One package. Returns null when a component is not available at this level (e.g. no 5-star hotel found).
 *   dest       { key, name, country, countryCode, region, summary, themes, notes, visaNote }
 *   q          { budget (per person), originCity, startDate, nights, adults, children }
 *   flights    flight offers (price includes markup), or null when travel is by road
 *   stays      [{ city, cityName, checkIn, checkOut, nights, rooms, hotels: [hotel with rooms/rates incl. markup] }]
 *   tours      local tours of the destination
 *   visa       visa product { id, country, visaType, processingDays, fee } or null
 *   insurance  { planId, name, coverage, total } or null
 *   charge     service charge { percent, fixed (per traveller) }
 */
function pkBuild({ tier, dest, q, flights, stays, tours, visa, insurance, charge, scope = 'complete', vaccineFee = 2500, guideRate = 9000 }) {
  const pax = q.adults + q.children;
  const full = scope !== 'essentials';
  let flight = null;
  if (flights) { flight = pkPickFlight(flights, tier); if (!flight) return null; }
  const pickedStays = [];
  for (const s of stays) {
    const pick = pkPickHotel(s.hotels, tier);
    if (!pick) return null;
    const h = pick.hotel;
    pickedStays.push({
      city: s.city, cityName: s.cityName, checkIn: s.checkIn, checkOut: s.checkOut, nights: s.nights, rooms: s.rooms,
      hotel: { name: h.name, stars: h.stars, address: h.address, area: h.area, distance: h.distance, amenities: h.amenities || [], provider: h.provider, code: h.code },
      room: pick.room, board: pick.rate.board, refundable: !!pick.rate.refundable, cancellation: pick.rate.cancellation,
      price: pkMoney(pick.rate.price.total), rateKey: pick.rate.key || null,
    });
  }
  const chosenTours = (full ? pkTours(tours, tier, q.nights) : []).map((t) => ({
    id: t.id, name: t.name, kind: t.kind, duration: t.duration, description: t.description, minTier: t.minTier,
    price: pkMoney(t.priceAdult * q.adults + t.priceChild * q.children),
  }));
  const sightDays = chosenTours.filter((t) => t.kind !== 'transfer').length;
  const guide = full ? pkGuide(tier, sightDays, q.nights, guideRate) : null;
  const vaccineList = pkVaccines(dest);
  const vaccinations = vaccineList.length ? { items: vaccineList, included: full, feePerPerson: full ? pkMoney(vaccineFee) : 0, total: full ? pkMoney(vaccineFee * pax) : 0 } : null;
  const price = {
    flights: flight ? pkMoney(flight.price.total) : 0,
    hotels: pickedStays.reduce((a, s) => a + s.price, 0),
    tours: chosenTours.reduce((a, t) => a + t.price, 0),
    guide: guide ? guide.price : 0,
    visa: visa ? pkMoney(visa.fee * pax) : 0,
    insurance: insurance ? pkMoney(insurance.total) : 0,
    vaccinations: vaccinations ? vaccinations.total : 0,
  };
  const sub = price.flights + price.hotels + price.tours + price.guide + price.visa + price.insurance + price.vaccinations;
  price.serviceCharge = pkMoney(sub * (Number(charge?.percent) || 0) / 100 + (Number(charge?.fixed) || 0) * pax);
  price.total = sub + price.serviceCharge;
  price.perPerson = pkMoney(price.total / pax);
  price.currency = 'PKR';
  const budgetTotal = q.budget * pax;
  const pkg = {
    destKey: dest.key, tier, tierLabel: PK_LABEL[tier], tierRank: PK_RULES[tier].rank,
    scope: full ? 'complete' : 'essentials', scopeLabel: (PK_SCOPES[scope] || PK_SCOPES.complete).label,
    selfArranged: full ? [] : ['Airport transfers', 'Excursions and tours', 'Tour guide', ...(insurance ? [] : ['Travel insurance']), ...(vaccinations ? ['Vaccinations'] : [])],
    destination: { name: dest.name, country: dest.country, countryCode: dest.countryCode, region: dest.region, summary: dest.summary, themes: dest.themes || [] },
    origin: q.origin, originCity: q.originCity, startDate: q.startDate, endDate: pkAddDays(q.startDate, q.nights), nights: q.nights,
    travellers: { adults: q.adults, children: q.children },
    flight: flight ? { id: flight.id, provider: flight.provider, slices: flight.slices, stops: pkStops(flight), baggage: flight.baggage || null, refundable: !!flight.refundable, carrierName: flight.slices[0].segments[0].carrierName, price: pkMoney(flight.price.total) } : null,
    transportNote: flight ? null : `Travel by road from ${q.originCity} by private car with driver.`,
    stays: pickedStays,
    tours: chosenTours,
    visa: visa ? { productId: visa.id, country: visa.country, visaType: visa.visaType, processingDays: visa.processingDays, feePerPerson: pkMoney(visa.fee), total: price.visa } : null,
    visaNote: visa ? null : (dest.visaNote || (dest.region === 'domestic' ? 'No visa is required. Travellers must carry their original CNIC (B-Form for children).' : '')),
    insurance: insurance || null,
    guide,
    vaccinations,
    notes: dest.notes || [],
    price,
    budget: { perPerson: q.budget, total: budgetTotal, within: price.total <= budgetTotal, difference: budgetTotal - price.total },
  };
  pkg.itinerary = pkItinerary(pkg);
  return pkg;
}

// Package levels in order; the list the customer sees runs from the most economical to the most premium
function pkSort(list) {
  return list.slice().sort((a, b) => a.tierRank - b.tierRank || a.price.perPerson - b.price.perPerson);
}

module.exports = { PK_RULES, PK_LABEL, PK_SCOPES, pkInsuranceFits, pkVaccines, pkGuide, pkAddDays, pkSplitNights, pkRooms, pkStops, pkPickFlight, pkRateFor, pkPickHotel, pkTours, pkMoney, pkItinerary, pkBuild, pkSort };

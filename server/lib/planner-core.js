'use strict';
// Tour Package planner: builds complete packages (flights + hotel + visa + local tours + insurance)
// for one destination at each package level, from search results already priced in PKR with markup.
// Pure functions, no require(): the browser demo uses this same code (scripts/gen_demo_services.js).

const PK_RULES = {
  economy: { rank: 1, stars: [1, 2, 3], boards: ['Room Only'], flight: 'cheapest', pick: 'cheapest' },
  standard: { rank: 2, stars: [3], boards: ['Room Only'], flight: 'cheapest', pick: 'cheapest' },
  superior: { rank: 3, stars: [4], boards: ['Room Only'], flight: 'fewestStops', pick: 'nearest' },
  premium: { rank: 4, stars: [5], boards: ['Room Only'], flight: 'fewestStops', pick: 'nearest' },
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

// Day-by-day programme: every day of the trip with times, transfers, tours, a suggested plan for free days
// and the hotel for each night. Meals are not included in any package.
function pkItinerary(p) {
  const full = p.transfersIncluded ?? (p.scope !== 'essentials');
  const days = [];
  const free = [];
  const stayOfDay = [];
  let d = 0;
  p.stays.forEach((s, si) => { for (let i = 0; i < s.nights; i++) stayOfDay[d++] = si; });
  stayOfDay[d] = p.stays.length - 1; // departure day
  const fl = p.flight;
  const hhmm = (iso) => String(iso || '').slice(11, 16);
  const flightNos = (sl) => sl.segments.map((g) => `${g.carrierName || g.carrier} ${g.flightNumber}`).join(' and ');
  const via = (sl) => sl.segments.slice(0, -1).map((g) => g.destination);
  const nextDay = (sl) => (sl.arriveAt.slice(0, 10) > sl.departAt.slice(0, 10) ? ' (next day)' : '');
  const areas = (s) => (s.areas && s.areas.length ? s.areas : []);
  const suggestions = new Map(); // rotates through each city's sights so free days differ
  const suggest = (s) => {
    const n = suggestions.get(s.cityName) || 0; suggestions.set(s.cityName, n + 1);
    const a = areas(s);
    const plans = [
      s.landmark ? `Morning: visit ${s.landmark}.` : `Morning: explore the centre of ${s.cityName}.`,
      a.length ? `Afternoon: walk around ${a[(n * 2) % a.length]}${a.length > 1 ? ` and ${a[(n * 2 + 1) % a.length]}` : ''} for shopping and local life.` : 'Afternoon: shopping and local markets.',
      'Evening: free to relax at the hotel or go out on your own.',
    ];
    return n === 0 ? plans : [plans[1], 'Optional: our team can book an extra excursion or a car with driver for the day.', plans[2]];
  };
  for (let i = 0; i <= p.nights; i++) {
    const s = p.stays[stayOfDay[i]];
    const day = { day: i + 1, date: pkAddDays(p.startDate, i), city: s.cityName, title: '', items: [], overnight: i < p.nights ? `${s.hotel.name}, ${s.cityName}` : null };
    if (i === 0) {
      day.title = `${p.originCity} to ${s.cityName}: arrival`;
      if (fl) {
        const sl = fl.slices[0];
        day.items.push(`${hhmm(sl.departAt)} Depart ${p.originCity} (${sl.origin}) on ${flightNos(sl)}.`);
        if (via(sl).length) day.items.push(`Change planes at ${via(sl).join(' and ')}.`);
        day.items.push(`${hhmm(sl.arriveAt)} Arrive in ${s.cityName} (${sl.destination})${nextDay(sl)} and clear immigration.`);
        day.items.push(full ? `Our representative meets you at arrivals; private transfer to ${s.hotel.name}.` : `Make your own way to ${s.hotel.name} (transfer not included).`);
      } else {
        day.items.push(p.transportNote || `Travel by road from ${p.originCity}.`);
      }
      day.items.push('Check in at the hotel (rooms are usually ready from 14:00).');
      day.items.push(areas(s).length ? `Evening: settle in and take a first walk around ${areas(s)[0]}.` : 'Evening: settle in and rest after the journey.');
    } else if (i === p.nights) {
      day.title = `${s.cityName} to ${p.originCity}: departure`;
      day.items.push('Morning at leisure; check out of the hotel by 12:00 (luggage can be left at reception).');
      if (fl) {
        const sl = fl.slices[fl.slices.length - 1];
        day.items.push(full ? 'Private transfer to the airport, about three hours before the flight.' : 'Make your way to the airport about three hours before the flight.');
        day.items.push(`${hhmm(sl.departAt)} Depart ${s.cityName} (${sl.origin}) on ${flightNos(sl)}.`);
        if (via(sl).length) day.items.push(`Change planes at ${via(sl).join(' and ')}.`);
        day.items.push(`${hhmm(sl.arriveAt)} Arrive in ${p.originCity} (${sl.destination})${nextDay(sl)}. End of the tour.`);
      } else day.items.push(`Return journey by road to ${p.originCity}. End of the tour.`);
    } else {
      if (stayOfDay[i] !== stayOfDay[i - 1]) {
        const prev = p.stays[stayOfDay[i - 1]];
        day.title = `${prev.cityName} to ${s.cityName}`;
        day.items.push(`Check out of ${prev.hotel.name} by 12:00.`, full ? `Private transfer to ${s.cityName}.` : `Travel to ${s.cityName} (transport not included).`, `Check in at ${s.hotel.name}; the rest of the day is free.`);
        day.transition = true;
      }
      day.stay = s;
      free.push(day);
    }
    days.push(day);
  }
  // place each excursion on a day in its city (an excursion naming two cities goes on the travel day between them)
  const sights = (p.tours || []).filter((t) => t.kind !== 'transfer');
  const start = (t) => { const x = String(t.duration || '').toLowerCase(); return x.includes('evening') ? '18:30' : x.includes('full') ? '08:30' : '09:30'; };
  sights.forEach((t) => {
    const cities = p.stays.filter((s) => t.name.includes(s.cityName)).map((s) => s.cityName);
    let target;
    if (cities.length > 1) target = free.find((x) => x.transition && x.city === cities[cities.length - 1] && !x.tour);
    if (!target && cities.length) target = free.find((x) => x.city === cities[0] && !x.tour && !x.transition);
    if (!target) target = free.find((x) => !x.tour && !x.transition) || free.find((x) => !x.tour);
    if (target) {
      target.tour = t.name;
      const evening = start(t) === '18:30', halfDay = !evening && !String(t.duration || '').toLowerCase().includes('full');
      if (evening) target.items.push('Day free to explore on your own.');
      target.items.push(`${start(t)} Pick-up from the hotel for the ${t.name} (${String(t.duration || '').toLowerCase()})${t.description ? `: ${t.description.replace(/\.$/, '')}` : ''}.`);
      if (p.guide && p.guide.price) target.items.push('Your private guide accompanies you throughout.');
      else if (p.guide) target.items.push('Guided by the tour\'s local guide.');
      target.items.push(evening ? 'Return to the hotel after the evening programme.' : halfDay ? 'Return to the hotel; the afternoon is free.' : 'Return to the hotel in the evening.');
    }
  });
  free.forEach((x) => {
    if (!x.title) x.title = x.tour || `${x.city}: free day`;
    if (!x.tour && !x.transition) x.items.push(...suggest(x.stay));
    delete x.stay;
  });
  days.forEach((x) => { delete x.tour; delete x.transition; });
  return days;
}

// A booked but unpaid tour or hotel keeps its prices for 30 minutes from the moment it is booked. After that the
// prices are released and the booking can no longer be paid (it has to be made again at current prices).
const PAY_WINDOW_MIN = 30;
function payByOf(createdAt, status) {
  if (status !== 'pending_payment' || !createdAt) return null;
  const t = Date.parse(String(createdAt).includes('T') ? createdAt : `${String(createdAt).replace(' ', 'T')}Z`);
  return Number.isFinite(t) ? new Date(t + PAY_WINDOW_MIN * 60000).toISOString() : null;
}

// Every flight offered has connections of under 8 hours (no long layovers anywhere in the app or on the website)
const PK_MAX_LAYOVER_MIN = 8 * 60;
function pkLayoverOk(offer, maxMin = PK_MAX_LAYOVER_MIN) {
  return (offer.slices || []).every((sl) => (sl.segments || []).every((g, i, segs) => {
    if (!i) return true;
    const wait = (Date.parse(`${g.departAt}:00Z`) - Date.parse(`${segs[i - 1].arriveAt}:00Z`)) / 60000;
    return !(wait >= maxMin);
  }));
}

// Every tour is paid in full when it is booked: everything is booked as soon as the payment is received, so prices
// cannot rise while a visa is processed.
function pkPayPlan(p) {
  return { stages: 1, first: (p.price || {}).total, balance: 0 };
}

// Conveyance choices for a tour the customer puts together (prices in PKR for the whole group)
function pkConveyance(dest, q, transferTour) {
  const pax = q.adults + q.children;
  const cars = Math.max(1, Math.ceil(pax / 4));
  const transfer = transferTour ? pkMoney(transferTour.priceAdult * q.adults + transferTour.priceChild * q.children) : pkMoney(7000 * cars + 1500 * pax);
  const carDay = (dest.region === 'domestic' ? 11000 : 16000) * cars;
  const list = [
    { key: 'transfers', label: 'Private airport transfers', detail: transferTour ? transferTour.description || 'Arrival and departure transfers between the airport and your hotel.' : 'Arrival and departure transfers between the airport and your hotel.', price: transfer },
    { key: 'car', label: 'Car with driver for the whole trip', detail: `Air-conditioned car with driver every day (${q.nights + 1} days), including airport transfers and travel between cities.`, price: pkMoney(carDay * (q.nights + 1)) },
    { key: 'none', label: 'I will arrange my own transport', detail: 'Taxi, public transport or your own car. Nothing is added.', price: 0 },
  ];
  return list;
}

// A tour the customer puts together step by step: flight, hotel for each city, excursions, conveyance and extras.
// Produces the same shape as pkBuild, so the tour page, itinerary and booking work unchanged.
function pkCompose({ dest, q, flight = null, stays, tours = [], conveyance = null, guide = false, visa = null, visaHeld = false, insurance = null, vaccinations = false, charge, vaccineFee = 2500, guideRate = 9000 }) {
  const pax = q.adults + q.children;
  const pickedStays = stays.map((s) => {
    const base = { city: s.city, cityName: s.cityName, checkIn: s.checkIn, checkOut: s.checkOut, nights: s.nights, rooms: s.rooms, landmark: s.landmark || null, areas: s.areas || [] };
    if (!s.hotel || !s.rate) return { ...base, own: true, hotel: { name: 'Your own accommodation', stars: 0, address: '', area: '', distance: '', amenities: [], latitude: null, longitude: null }, room: '', board: '', refundable: true, cancellation: '', price: 0, rateKey: null };
    const h = s.hotel;
    return { ...base, hotel: { name: h.name, stars: h.stars, address: h.address, area: h.area, distance: h.distance, amenities: h.amenities || [], images: (h.images || []).slice(0, 8), provider: h.provider, code: h.code, latitude: h.latitude ?? null, longitude: h.longitude ?? null },
      room: s.rate.room || s.room || '', board: s.rate.board, refundable: !!s.rate.refundable, cancellation: s.rate.cancellation, price: pkMoney(s.rate.price.total), rateKey: s.rate.key || null };
  });
  const chosenTours = tours.map((t) => ({ id: t.id, name: t.name, kind: t.kind, duration: t.duration, description: t.description, minTier: t.minTier, price: pkMoney(t.priceAdult * q.adults + t.priceChild * q.children) }));
  if (conveyance && conveyance.key !== 'none') chosenTours.unshift({ id: `conv-${conveyance.key}`, name: conveyance.label, kind: 'transfer', duration: conveyance.key === 'car' ? 'Throughout' : 'Arrival and departure', description: conveyance.detail, price: pkMoney(conveyance.price) });
  const sightDays = chosenTours.filter((t) => t.kind !== 'transfer').length;
  const guideObj = guide && sightDays ? { label: 'Private guide', days: sightDays, description: 'Your own licensed guide on each excursion day.', price: pkMoney(guideRate * sightDays) } : null;
  const vaccineList = pkVaccines(dest);
  const vacc = vaccineList.length ? { items: vaccineList, included: !!vaccinations, feePerPerson: vaccinations ? pkMoney(vaccineFee) : 0, total: vaccinations ? pkMoney(vaccineFee * pax) : 0 } : null;
  const price = {
    flights: flight ? pkMoney(flight.price.total) : 0,
    hotels: pickedStays.reduce((a, s) => a + s.price, 0),
    tours: chosenTours.reduce((a, t) => a + t.price, 0),
    guide: guideObj ? guideObj.price : 0,
    visa: visa ? pkMoney(visa.fee * pax) : 0,
    insurance: insurance ? pkMoney(insurance.total) : 0,
    vaccinations: vacc ? vacc.total : 0,
  };
  const sub = price.flights + price.hotels + price.tours + price.guide + price.visa + price.insurance + price.vaccinations;
  price.serviceCharge = pkMoney(sub * (Number(charge?.percent) || 0) / 100 + (Number(charge?.fixed) || 0) * pax);
  price.total = sub + price.serviceCharge;
  price.perPerson = pkMoney(price.total / pax);
  price.currency = 'PKR';
  const own = [
    visaHeld && 'Visa (you already hold one)', !flight && !dest.roadTrip && 'Flights', pickedStays.some((s) => s.own) && 'Accommodation', !sightDays && 'Excursions and tours',
    (!conveyance || conveyance.key === 'none') && 'Transport and transfers', !insurance && dest.region === 'international' && 'Travel insurance', vacc && !vaccinations && 'Vaccinations', 'Meals',
  ].filter(Boolean);
  const pkg = {
    destKey: dest.key, tier: 'custom', tierLabel: 'Your Tour', tierRank: 0, scope: 'custom', scopeLabel: 'Made by you', custom: true,
    transfersIncluded: !!(conveyance && conveyance.key !== 'none'), selfArranged: own,
    destination: { name: dest.name, country: dest.country, countryCode: dest.countryCode, region: dest.region, summary: dest.summary, themes: dest.themes || [] },
    origin: q.origin, originCity: q.originCity, startDate: q.startDate, endDate: pkAddDays(q.startDate, q.nights), nights: q.nights,
    travellers: { adults: q.adults, children: q.children },
    flight: flight ? { id: flight.id, provider: flight.provider, slices: flight.slices, stops: pkStops(flight), baggage: flight.baggage || null, refundable: !!flight.refundable, carrierName: flight.slices[0].segments[0].carrierName, price: pkMoney(flight.price.total) } : null,
    transportNote: flight ? null : dest.roadTrip ? `Travel by road from ${q.originCity}.` : `Flights arranged by you to ${dest.name}.`,
    stays: pickedStays,
    tours: chosenTours,
    visa: visa ? { productId: visa.id, country: visa.country, visaType: visa.visaType, processingDays: visa.processingDays, feePerPerson: pkMoney(visa.fee), total: price.visa } : null,
    visaNote: visa ? null : visaHeld ? `You told us every traveller already holds a valid visa for ${dest.country}. Please carry it when you travel.` : (dest.visaNote || (dest.region === 'domestic' ? 'No visa is required. Travellers must carry their original CNIC (B-Form for children).' : '')),
    insurance: insurance || null,
    guide: guideObj,
    vaccinations: vacc,
    notes: dest.notes || [],
    price,
    budget: null,
  };
  pkg.itinerary = pkItinerary(pkg);
  pkg.payPlan = pkPayPlan(pkg);
  return pkg;
}

// Package types: the complete package, or flights + visa + hotel only (the traveller arranges the rest)
const PK_SCOPES = {
  complete: { label: 'Complete Package', note: 'Flights, visa, hotel, tours, excursions and transfers with a tour guide, plus travel insurance and vaccinations. Meals are not included.' },
  essentials: { label: 'Flight + Visa + Hotel', note: 'Flights, visa and hotel only. Tours, excursions, transfers, guide, insurance, vaccinations and meals are arranged by you.' },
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
      landmark: s.landmark || null, areas: s.areas || [],
      hotel: { name: h.name, stars: h.stars, address: h.address, area: h.area, distance: h.distance, amenities: h.amenities || [], images: (h.images || []).slice(0, 8), provider: h.provider, code: h.code, latitude: h.latitude ?? null, longitude: h.longitude ?? null },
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
  pkg.payPlan = pkPayPlan(pkg);
  return pkg;
}

// Package levels in order; the list the customer sees runs from the most economical to the most premium
function pkSort(list) {
  return list.slice().sort((a, b) => a.tierRank - b.tierRank || a.price.perPerson - b.price.perPerson);
}

// A tour abroad can be booked only once every traveller holds a valid visa (visas are applied for in the Visa section).
// Destinations that need no advance visa (domestic, or a visa issued free on arrival) are the exception.
function pkVisaNeeded(dest) {
  return !!dest && dest.region === 'international' && !/^No advance visa is required/i.test(String(dest.visaNote || ''));
}

module.exports = { pkVisaNeeded, PAY_WINDOW_MIN, payByOf, pkPayPlan, PK_MAX_LAYOVER_MIN, pkLayoverOk, pkConveyance, pkCompose, PK_RULES, PK_LABEL, PK_SCOPES, pkInsuranceFits, pkVaccines, pkGuide, pkAddDays, pkSplitNights, pkRooms, pkStops, pkPickFlight, pkRateFor, pkPickHotel, pkTours, pkMoney, pkItinerary, pkBuild, pkSort };

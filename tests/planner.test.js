'use strict';
// Tour Packages planner: night split, room allocation, level rules, budget and ordering
const test = require('node:test');
const assert = require('node:assert');
const core = require('../server/lib/planner-core');

const hotel = (stars, total, extra = {}) => ({
  name: `H${stars}-${total}`, stars, distanceMeters: extra.dist ?? 1000, address: 'x', provider: 'mock', code: `c${stars}${total}`,
  rooms: [{ name: 'Standard Room', rates: [
    { board: 'Room Only', refundable: false, price: { total, currency: 'PKR' } },
    ...(stars >= 3 ? [{ board: 'Bed & Breakfast', refundable: true, price: { total: Math.round(total * 1.14), currency: 'PKR' } }] : []),
  ] }],
});
const offer = (total, stops = 0) => ({ id: `f${total}`, provider: 'mock', price: { total, currency: 'PKR' }, slices: [0, 1].map((i) => ({ origin: i ? 'DXB' : 'KHI', destination: i ? 'KHI' : 'DXB', departAt: `2027-01-0${4 + i * 5}T10:00`, arriveAt: `2027-01-0${4 + i * 5}T12:00`, segments: Array.from({ length: stops + 1 }, () => ({ carrier: 'EK', carrierName: 'Emirates', flightNumber: 'EK1', origin: 'KHI', destination: 'DXB', departAt: '2027-01-04T10:00', arriveAt: '2027-01-04T12:00', durationMin: 120 })) })) });
const dest = { key: 'dubai', name: 'Dubai', country: 'UAE', countryCode: 'AE', region: 'international', summary: '', themes: [], notes: [] };
const q = { budget: 200000, origin: 'KHI', originCity: 'Karachi', startDate: '2027-01-04', nights: 5, adults: 2, children: 0 };
const stays = [{ city: 'DXB', cityName: 'Dubai', checkIn: '2027-01-04', checkOut: '2027-01-09', nights: 5, rooms: 1, hotels: [hotel(2, 30000), hotel(3, 50000), hotel(4, 90000, { dist: 300 }), hotel(4, 85000, { dist: 3000 }), hotel(5, 160000)] }];
const tours = [
  { id: 1, name: 'Transfers', kind: 'transfer', minTier: 'economy', priceAdult: 6000, priceChild: 6000, duration: 'x' },
  { id: 2, name: 'City tour', kind: 'tour', minTier: 'standard', priceAdult: 7000, priceChild: 5000, duration: 'Half day' },
  { id: 3, name: 'Safari', kind: 'tour', minTier: 'standard', priceAdult: 14000, priceChild: 11000, duration: 'Evening' },
  { id: 4, name: 'Cruise', kind: 'tour', minTier: 'superior', priceAdult: 13000, priceChild: 10000, duration: 'Evening' },
  { id: 5, name: 'Abu Dhabi', kind: 'tour', minTier: 'premium', priceAdult: 18000, priceChild: 14000, duration: 'Full day' },
];
const visa = { id: 1, country: 'UAE', visaType: 'Tourist 30 days', processingDays: '3–5', fee: 38000 };
const build = (tier, extra = {}) => core.pkBuild({ tier, dest, q, flights: [offer(150000, 1), offer(170000, 0)], stays, tours, visa, insurance: null, charge: { percent: 0, fixed: 0 }, ...extra });

test('nights are split between hotel cities by share, at least one night each', () => {
  assert.deepStrictEqual(core.pkSplitNights(7, [0.6, 0.4]), [4, 3]);
  assert.deepStrictEqual(core.pkSplitNights(10, [0.6, 0.4]), [6, 4]);
  assert.deepStrictEqual(core.pkSplitNights(2, [0.9, 0.1]), [1, 1]);
  assert.deepStrictEqual(core.pkSplitNights(5, [1]), [5]);
});

test('rooms: two adults per room, at most four people per room', () => {
  assert.deepStrictEqual(core.pkRooms(2, 0), { rooms: 1, adults: 2, children: 0 });
  assert.deepStrictEqual(core.pkRooms(3, 0), { rooms: 2, adults: 2, children: 0 });
  assert.deepStrictEqual(core.pkRooms(2, 2), { rooms: 1, adults: 2, children: 2 });
  assert.strictEqual(core.pkRooms(9, 0).rooms, 4);
});

test('each level uses its hotel class, meal plan, flight rule and tours', () => {
  const e = build('economy'), s = build('standard'), su = build('superior'), p = build('premium');
  assert.strictEqual(e.stays[0].hotel.stars, 2);
  assert.strictEqual(s.stays[0].hotel.stars, 3);
  // meals are not included: the room-only rate is chosen where the hotel offers one
  assert.strictEqual(s.stays[0].board, 'Room Only');
  assert.strictEqual(su.stays[0].hotel.stars, 4);
  assert.strictEqual(su.stays[0].hotel.distanceMeters ?? 300, 300); // nearest of the best-priced
  assert.strictEqual(p.stays[0].hotel.stars, 5);
  assert.strictEqual(e.flight.price, 150000); // cheapest
  assert.strictEqual(su.flight.stops, 0);     // fewest stops
  assert.deepStrictEqual(e.tours.map((t) => t.id), [1]);
  assert.deepStrictEqual(s.tours.map((t) => t.id), [1, 2, 3]);
  assert.deepStrictEqual(p.tours.map((t) => t.id), [1, 2, 3, 4, 5]);
});

test('prices add up, visa is charged per traveller, budget is per person', () => {
  const s = build('standard');
  const pr = s.price;
  assert.strictEqual(pr.visa, 76000);
  assert.strictEqual(pr.total, pr.flights + pr.hotels + pr.tours + pr.guide + pr.visa + pr.insurance + pr.vaccinations + pr.serviceCharge);
  assert.strictEqual(pr.perPerson, Math.round(pr.total / 2));
  assert.strictEqual(s.budget.total, 400000);
  assert.strictEqual(s.budget.within, pr.total <= 400000);
});

test('service charge: percentage plus a fixed amount per traveller', () => {
  const a = build('economy'), b = build('economy', { charge: { percent: 10, fixed: 1000 } });
  const sub = a.price.total;
  assert.strictEqual(b.price.serviceCharge, Math.round(sub * 0.1 + 2000));
});

test('no package when a level has no hotel; road travel has no flight', () => {
  const noFive = core.pkBuild({ tier: 'premium', dest, q, flights: [offer(1000)], stays: [{ ...stays[0], hotels: [hotel(3, 50000)] }], tours, visa: null, insurance: null, charge: {} });
  assert.strictEqual(noFive, null);
  const road = core.pkBuild({ tier: 'standard', dest: { ...dest, region: 'domestic' }, q, flights: null, stays, tours, visa: null, insurance: null, charge: {} });
  assert.strictEqual(road.flight, null);
  assert.strictEqual(road.price.flights, 0);
  assert.match(road.visaNote, /CNIC/);
});

test('itinerary: one day per night plus the departure day, excursions placed on full days', () => {
  const p = build('premium');
  assert.strictEqual(p.itinerary.length, 6);
  assert.match(p.itinerary[0].title, /to Dubai: arrival/);
  assert.match(p.itinerary[5].title, /departure/);
  // every night has its hotel; the last day has none
  assert.ok(p.itinerary.slice(0, 5).every((d) => d.overnight && d.overnight.includes('Dubai')));
  assert.strictEqual(p.itinerary[5].overnight, null);
  // timed flights on the first and last day
  assert.ok(p.itinerary[0].items.some((x) => /^\d\d:\d\d Depart/.test(x)));
  assert.ok(p.itinerary[5].items.some((x) => /^\d\d:\d\d Arrive/.test(x)));
  const placed = p.itinerary.slice(1, 5).filter((d) => d.items.some((x) => /City tour|Safari|Cruise|Abu Dhabi/.test(x)));
  assert.strictEqual(placed.length, 4);
});

test('list runs from the most economical level to the most premium, then by price', () => {
  const list = core.pkSort([build('premium'), build('economy'), build('superior'), build('standard')]);
  assert.deepStrictEqual(list.map((p) => p.tier), ['economy', 'standard', 'superior', 'premium']);
});

test('complete package: vaccinations and a guide by level; Flight + Visa + Hotel leaves the rest to the traveller', () => {
  const e = build('economy'), su = build('superior'), p = build('premium');
  assert.strictEqual(e.guide, null);
  assert.strictEqual(su.guide.price, 9000 * su.tours.filter((t) => t.kind !== 'transfer').length);
  assert.ok(p.guide.price > su.guide.price);
  assert.ok(e.vaccinations.included && e.price.vaccinations === 5000);
  const ess = build('premium', { scope: 'essentials' });
  assert.strictEqual(ess.scope, 'essentials');
  assert.deepStrictEqual(ess.tours, []);
  assert.strictEqual(ess.guide, null);
  assert.strictEqual(ess.price.vaccinations, 0);
  assert.ok(ess.selfArranged.includes('Excursions and tours'));
  assert.strictEqual(ess.price.total, ess.price.flights + ess.price.hotels + ess.price.visa + ess.price.serviceCharge);
});

test('insurance plan suits the destination; vaccinations follow the destination', () => {
  const plans = ['Schengen Travel Insurance|Schengen Area', 'Worldwide (including USA and Canada)|Worldwide, including USA and Canada', 'Asia and Middle East|Asia, Middle East and GCC countries'].map((x) => { const [name, region] = x.split('|'); return { name, region }; });
  const pick = (cc) => plans.filter((p) => core.pkInsuranceFits(p, cc)).map((p) => p.name)[0];
  assert.match(pick('FR'), /Schengen/);
  assert.match(pick('US'), /including USA/);
  assert.match(pick('TH'), /Asia/);
  assert.ok(core.pkVaccines({ key: 'country-ng', region: 'international', countryCode: 'NG' }).some((v) => /Yellow fever/.test(v)));
  assert.deepStrictEqual(core.pkVaccines({ key: 'hunza', region: 'domestic', countryCode: 'PK' }), []);
});

test('every country destination has a gateway airport and a hotel city', () => {
  const { TOUR_DESTINATIONS } = require('../server/lib/tour-catalogue');
  const { byCode } = require('../server/lib/airports');
  const { byCity } = require('../server/lib/hotel-cities');
  const countries = TOUR_DESTINATIONS.filter((d) => d.key.startsWith('country-'));
  assert.ok(countries.length > 150);
  assert.strictEqual(new Set(TOUR_DESTINATIONS.map((d) => d.key)).size, TOUR_DESTINATIONS.length);
  countries.forEach((d) => { assert.ok(byCode.get(d.airport), d.key); d.stays.forEach(([c]) => assert.ok(byCity.get(c), d.key)); });
});

test('Make Your Tour: a tour composed from the chosen parts, with layovers under 8 hours', () => {
  const d0 = build('standard');
  const offer = { id: 'f1', provider: 'mock', baggage: '30 kg', refundable: false, price: { total: 100000 },
    slices: [{ origin: 'KHI', destination: 'DXB', departAt: '2027-01-18T10:00', arriveAt: '2027-01-18T11:30', durationMin: 150, stops: 0,
      segments: [{ carrier: 'EK', carrierName: 'Emirates', flightNumber: 'EK601', origin: 'KHI', destination: 'DXB', departAt: '2027-01-18T10:00', arriveAt: '2027-01-18T11:30' }] }] };
  const longWait = { slices: [{ segments: [{ departAt: '2027-01-18T01:00', arriveAt: '2027-01-18T03:00' }, { departAt: '2027-01-18T11:30', arriveAt: '2027-01-18T15:00' }] }] };
  assert.ok(core.pkLayoverOk(offer));
  assert.strictEqual(core.pkLayoverOk(longWait), false); // 8h30 connection is refused
  const q = { origin: 'KHI', originCity: 'Karachi', startDate: d0.startDate, nights: 5, adults: 2, children: 0 };
  const dest = { key: 'dubai', name: 'Dubai', country: 'United Arab Emirates', countryCode: 'AE', region: 'international' };
  const stays = [{ city: 'DXB', cityName: 'Dubai', checkIn: d0.startDate, checkOut: d0.endDate, nights: 5, rooms: 1,
    hotel: { name: 'Test Hotel', stars: 4 }, rate: { room: 'Deluxe Room', board: 'Room Only', refundable: true, cancellation: 'Free', price: { total: 80000 } } }];
  const tour = { id: 7, name: 'Dubai city tour', kind: 'tour', duration: 'Half day', description: 'Sights', priceAdult: 6000, priceChild: 4000 };
  const conv = { key: 'transfers', label: 'Private airport transfers', detail: 'Arrival and departure', price: 12000 };
  const p = core.pkCompose({ dest, q, flight: offer, stays, tours: [tour], conveyance: conv, guide: true, visa: { id: 1, country: 'UAE', visaType: 'Tourist', processingDays: '3 days', fee: 38000 },
    insurance: { planId: 1, name: 'Asia', total: 4200 }, vaccinations: false, charge: { percent: 0, fixed: 0 }, guideRate: 9000 });
  assert.strictEqual(p.custom, true);
  assert.strictEqual(p.price.total, 100000 + 80000 + 12000 + 12000 + 9000 + 76000 + 4200);
  assert.ok(p.selfArranged.includes('Meals') && p.selfArranged.includes('Vaccinations'));
  assert.strictEqual(p.itinerary.length, 6);
  assert.ok(p.itinerary[0].items.some((x) => /representative meets you/.test(x))); // transfers chosen
  // nothing chosen: own flights, own hotel, own transport
  const bare = core.pkCompose({ dest, q, stays: [{ ...stays[0], hotel: null, rate: null }], conveyance: { key: 'none', price: 0 }, insurance: { planId: 1, name: 'Asia', total: 4200 }, charge: {} });
  assert.strictEqual(bare.price.total, 4200);
  assert.ok(bare.stays[0].own && bare.selfArranged.includes('Flights') && bare.selfArranged.includes('Accommodation'));
});

test('a tour abroad needs a visa held by every traveller, except where none is needed in advance', () => {
  const { pkVisaNeeded } = require('../server/lib/planner-core');
  assert.equal(pkVisaNeeded({ region: 'international', visaNote: '' }), true);
  assert.equal(pkVisaNeeded({ region: 'international', visaNote: 'No advance visa is required. A free 30-day visa is issued on arrival.' }), false);
  assert.equal(pkVisaNeeded({ region: 'domestic' }), false);
});

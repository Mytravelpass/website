'use strict';
// Hotels and travel insurance: supplier response parsing, sample hotels and premium calculation.
// Run: npm test
process.env.DATA_DIR = require('path').join(require('os').tmpdir(), 'tp-test-svc-' + process.pid);
const test = require('node:test');
const assert = require('node:assert');
const hotelbeds = require('../server/providers/hotels/hotelbeds');
const { mockHotelsFor } = require('../server/providers/hotels/mock-core');
const { byCity } = require('../server/lib/hotel-cities');
const { insDays, insAge, insPremium, insQuote } = require('../server/lib/insurance');

const future = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

test('Hotelbeds availability response is parsed into hotels, rooms and rates', () => {
  const q = { cityInfo: byCity.get('MKK'), checkIn: future(30), checkOut: future(34), nights: 4, rooms: 1, adults: 2, children: 0 };
  const data = { hotels: { hotels: [{
    code: 1234, name: 'SAMPLE TOWER HOTEL', categoryName: '5 STARS', destinationName: 'MAKKAH', zoneName: 'AJYAD', latitude: '21.4210', longitude: '39.8270', currency: 'EUR',
    rooms: [{ code: 'DBL.ST', name: 'DOUBLE STANDARD', rates: [
      { rateKey: 'K1', rateClass: 'NOR', rateType: 'BOOKABLE', net: '480.00', boardName: 'ROOM ONLY', cancellationPolicies: [{ amount: '120.00', from: `${future(27)}T23:59:00+03:00` }] },
      { rateKey: 'K2', rateClass: 'NRF', rateType: 'RECHECK', net: '430.50', boardName: 'BED AND BREAKFAST', cancellationPolicies: [{ amount: '430.50', from: `${future(0)}T00:00:00+03:00` }] },
      { rateKey: 'K3', rateClass: 'NOR', rateType: 'UNKNOWN', net: '1.00', boardName: 'X' },
    ] }],
  }] } };
  const [h] = hotelbeds._parseAvailability(data, q);
  assert.equal(h.name, 'Sample Tower Hotel');
  assert.equal(h.stars, 5);
  assert.equal(h.area, 'Ajyad');
  assert.match(h.distance, /m from Masjid al-Haram/);
  assert.equal(h.rooms[0].rates.length, 2, 'unknown rate types are skipped');
  const [r1, r2] = h.rooms[0].rates;
  assert.equal(r1.refundable, true);
  assert.equal(r1.freeCancelUntil, future(27));
  assert.equal(r1.price.total, 480);
  assert.equal(r1.price.perNight, 120);
  assert.equal(r1.price.currency, 'EUR');
  assert.equal(r1.providerData.rateKey, 'K1');
  assert.equal(r2.refundable, false);
  assert.equal(r2.board, 'Bed And Breakfast');
  assert.equal(h.minPrice, 430.5);
  assert.equal(h.freeCancellation, true);
});

test('Sample hotels respect occupancy, nights and rooms', () => {
  const city = byCity.get('DXB');
  const q = { checkIn: future(20), checkOut: future(23), nights: 3, rooms: 2, adults: 3, children: 1 };
  const list = mockHotelsFor(city, q, future(0));
  assert.ok(list.length > 5);
  for (const h of list) {
    for (const room of h.rooms) assert.notEqual(room.name, 'Standard Room', 'standard rooms hold 2 guests only');
    const r = h.rooms[0].rates[0];
    assert.equal(r.price.total, r.price.perNight * 3, 'total = nightly rate for all rooms × nights');
  }
  // same city and dates give the same hotels (stable between searches)
  assert.deepEqual(mockHotelsFor(city, q, future(0)).map((h) => h.name), list.map((h) => h.name));
});

test('Insurance premiums follow duration bands, senior loading and age limit', () => {
  const pricing = { bands: [[7, 2600], [15, 3900], [31, 5900]], seniorAge: 66, seniorPercent: 50, maxAge: 80 };
  assert.equal(insDays('2027-01-01', '2027-01-15'), 15);
  assert.equal(insAge('1960-06-15', '2027-06-14'), 66);
  assert.equal(insAge('1960-06-15', '2027-06-15'), 67);
  assert.deepEqual(insPremium(pricing, 7, 40), { ok: true, amount: 2600 });
  assert.deepEqual(insPremium(pricing, 8, 40), { ok: true, amount: 3900 });
  assert.deepEqual(insPremium(pricing, 15, 70), { ok: true, amount: 5850 });
  assert.equal(insPremium(pricing, 32, 40).ok, false);
  assert.equal(insPremium(pricing, 10, 81).ok, false);
  assert.deepEqual(insQuote(pricing, 10, 2, 1), { ok: true, perStandard: 3900, perSenior: 5850, total: 13650 });
});

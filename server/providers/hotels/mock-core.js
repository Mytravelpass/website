'use strict';
// Sample hotels for demonstration. Prices are illustrative only; names are invented.
// Kept free of require() so the same code also runs in the browser demo.

function mhHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

function mhAddDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function mhLongDate(iso) {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// Places a sample hotel at its stated distance from the city's landmark, on a bearing drawn from its seed,
// so the demo pin agrees with the "x km from <landmark>" text instead of a separate random point.
function mhOffset(lat0, lng0, meters, bearingRad) {
  const R = 6371000;
  const d = meters / R;
  const lat1r = (lat0 * Math.PI) / 180, lng1r = (lng0 * Math.PI) / 180;
  const lat2r = Math.asin(Math.sin(lat1r) * Math.cos(d) + Math.cos(lat1r) * Math.sin(d) * Math.cos(bearingRad));
  const lng2r = lng1r + Math.atan2(Math.sin(bearingRad) * Math.sin(d) * Math.cos(lat1r), Math.cos(d) - Math.sin(lat1r) * Math.sin(lat2r));
  return { latitude: Math.round((lat2r * 180 / Math.PI) * 1e5) / 1e5, longitude: Math.round((lng2r * 180 / Math.PI) * 1e5) / 1e5 };
}

const MH_FIRST = ['Crescent', 'Pearl', 'Horizon', 'Meridian', 'Oasis', 'Heritage', 'Cedar', 'Saffron', 'Amber', 'Sapphire', 'Lotus', 'Falcon', 'Majestic', 'Golden Gate', 'Silver Palm', 'Al Noor'];
const MH_SECOND = ['Hotel', 'Suites', 'Grand Hotel', 'Residence', 'Tower Hotel', 'Plaza Hotel', 'Inn', 'Hotel & Spa', 'Hotel Apartments', 'Boutique Hotel'];
const MH_STARS = [5, 4, 3, 4, 5, 3, 4, 3, 2, 4, 5, 3, 4, 3];
const MH_ROOMS = [
  ['Standard Room', 1, 2],
  ['Deluxe Room', 1.25, 3],
  ['Family Room', 1.6, 4],
  ['Executive Suite', 2.2, 4],
];
const MH_AMENITIES = {
  2: ['Free Wi-Fi', 'Air conditioning', '24-hour front desk'],
  3: ['Free Wi-Fi', 'Air conditioning', '24-hour front desk', 'Restaurant'],
  4: ['Free Wi-Fi', 'Air conditioning', '24-hour front desk', 'Restaurant', 'Fitness centre', 'Airport shuttle'],
  5: ['Free Wi-Fi', 'Air conditioning', '24-hour concierge', 'Restaurants', 'Fitness centre', 'Swimming pool', 'Spa'],
};
const MH_STAR_FACTOR = { 2: 0.62, 3: 1, 4: 1.55, 5: 2.4 };

// city: { code, city, countryCode, country, level, landmark, areas }
// q: { checkIn, checkOut, nights, rooms, adults (per room), children (per room) }
function mockHotelsFor(city, q, todayIso) {
  const out = [];
  const holy = city.code === 'MKK' || city.code === 'MED';
  for (let i = 0; i < 14; i++) {
    const seed = `${city.code}-${i}`;
    const stars = MH_STARS[i];
    const first = MH_FIRST[Math.floor(mhHash(seed + 'a') * MH_FIRST.length)];
    const second = MH_SECOND[(i + Math.floor(mhHash(seed + 'b') * 3)) % MH_SECOND.length];
    const area = city.areas[i % city.areas.length];
    const name = i % 3 === 0 ? `${first} ${area} ${second}` : `${first} ${second} ${city.city.replace(/ \(.*\)/, '')}`;
    const dist = Math.round((holy ? 80 + mhHash(seed + 'd') * (stars >= 5 ? 400 : 1600) : 300 + mhHash(seed + 'd') * 6500) / 10) * 10;
    const distText = dist >= 1000 ? `${(dist / 1000).toFixed(1)} km from ${city.landmark}` : `${dist} m from ${city.landmark}`;
    const variance = 0.85 + mhHash(seed + 'v') * 0.35 + (holy ? Math.max(0, 1500 - dist) / 1500 * 0.6 : 0);
    const dateFactor = 0.92 + mhHash(`${city.code}-${q.checkIn}`) * 0.22;
    const occ = 1 + Math.max(0, q.adults - 2) * 0.2 + q.children * 0.1;
    const nightly = city.level * MH_STAR_FACTOR[stars] * variance * dateFactor * occ;
    const roomTypes = MH_ROOMS.filter(([, , max], k) => q.adults + q.children <= max && (k < 3 || stars >= 4));
    if (!roomTypes.length) continue;
    const freeUntil = mhAddDays(q.checkIn, -3);
    const canFree = freeUntil > todayIso;
    const rooms = roomTypes.map(([rname, rf], k) => {
      const rates = [];
      const base = nightly * rf;
      const add = (board, bf, refundable, idx) => {
        const per = Math.round(base * bf / 100) * 100;
        rates.push({
          key: `${seed}-${k}-${idx}`,
          board, refundable: refundable && canFree,
          cancellation: refundable && canFree ? `Free cancellation until ${mhLongDate(freeUntil)}. Thereafter, the first night is charged.` : 'Non-refundable. No refund is applicable upon cancellation.',
          freeCancelUntil: refundable && canFree ? freeUntil : null,
          price: { perNight: per * q.rooms, total: per * q.nights * q.rooms, currency: 'PKR' },
          providerData: { mockRate: `${seed}-${k}-${idx}` },
        });
      };
      add('Room Only', 1, true, 0);
      add('Room Only', 0.9, false, 1);
      if (stars >= 3) add('Bed & Breakfast', 1.14, true, 2);
      if (stars >= 4 && k === 0) add('Half Board', 1.32, true, 3);
      return { name: rname, rates };
    });
    const allRates = rooms.flatMap((r) => r.rates);
    const pos = city.lat != null && city.lng != null ? mhOffset(city.lat, city.lng, dist, mhHash(seed + 'brg') * 2 * Math.PI) : null;
    out.push({
      provider: 'mock', code: seed, name, stars,
      city: city.city, countryCode: city.countryCode, country: city.country,
      area, address: `${area}, ${city.city}, ${city.country}`, distance: distText, distanceMeters: dist,
      latitude: pos ? pos.latitude : null, longitude: pos ? pos.longitude : null,
      amenities: MH_AMENITIES[stars],
      rooms,
      minPrice: Math.min(...allRates.map((r) => r.price.total)),
      freeCancellation: allRates.some((r) => r.refundable),
    });
  }
  return out;
}

module.exports = { mhHash, mhAddDays, mhLongDate, mhOffset, MH_FIRST, MH_SECOND, MH_STARS, MH_ROOMS, MH_AMENITIES, MH_STAR_FACTOR, mockHotelsFor };

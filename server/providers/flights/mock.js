'use strict';
// Demo provider: realistic-looking sample flights so the whole app works before Travelport is connected.
// Nothing here is a real fare or a real reservation.
const crypto = require('crypto');
const { byCode } = require('../../lib/airports');
const { carrierName } = require('./carriers');

const LONG_HAUL = new Set(['US', 'CA', 'AU', 'NZ', 'JP', 'KR', 'ZA']);
const EUROPE = new Set(['GB', 'FR', 'DE', 'NL', 'ES', 'IT', 'CH', 'AT', 'DK', 'NO', 'SE', 'GR', 'IE']);
const HUBS = { EK: 'DXB', QR: 'DOH', EY: 'AUH', TK: 'IST', SV: 'JED', GF: 'BAH', WY: 'MCT', FZ: 'DXB', G9: 'SHJ' };

function rng(seed) {
  let h = crypto.createHash('sha256').update(seed).digest();
  let i = 0;
  return () => {
    if (i >= h.length - 4) { h = crypto.createHash('sha256').update(h).digest(); i = 0; }
    const v = h.readUInt32BE(i) / 0xffffffff; i += 4; return v;
  };
}

const pad = (n) => String(n).padStart(2, '0');
function addMinutes(dateStr, hhmm, minutes) {
  const d = new Date(`${dateStr}T${hhmm}:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() + minutes);
  return d.toISOString().slice(0, 16);
}

function region(code) {
  const a = byCode.get(code);
  const c = a ? a.countryCode : 'XX';
  if (c === 'PK') return 'PK';
  if (LONG_HAUL.has(c)) return 'LONG';
  if (EUROPE.has(c)) return 'EU';
  return 'ASIA';
}

function buildSlice(r, origin, destination, date, cabin, direct) {
  const reg = [region(origin), region(destination)].sort().join('-');
  const baseDur = { 'PK-PK': 100, 'ASIA-PK': 200, 'EU-PK': 480, 'LONG-PK': 900, 'ASIA-ASIA': 300, 'ASIA-EU': 420, 'EU-EU': 150 }[reg] || 600;
  const domestic = reg === 'PK-PK';
  const pool = domestic ? ['PK', 'PA', 'ER', 'PF', '9P'] : ['EK', 'QR', 'EY', 'TK', 'PK', 'FZ', 'SV', 'G9', 'GF', 'WY'];
  const carrier = pool[Math.floor(r() * pool.length)];
  const hub = HUBS[carrier];
  const canConnect = !domestic && hub && hub !== origin && hub !== destination && !direct;
  const depHour = 1 + Math.floor(r() * 22);
  const depTime = `${pad(depHour)}:${pad(Math.floor(r() * 12) * 5)}`;
  const fn = () => `${carrier}${100 + Math.floor(r() * 800)}`;
  const aircraft = domestic ? 'A320' : ['B777', 'A350', 'B787', 'A320', 'B737'][Math.floor(r() * 5)];
  const segs = [];
  if (canConnect && baseDur > 250) {
    const leg1 = Math.round(baseDur * 0.4 + r() * 40);
    const lay = 70 + Math.floor(r() * 180);
    const leg2 = Math.round(baseDur * 0.6 + r() * 40);
    const dep1 = `${date}T${depTime}`;
    const arr1 = addMinutes(date, depTime, leg1);
    const dep2 = addMinutes(date, depTime, leg1 + lay);
    const arr2 = addMinutes(date, depTime, leg1 + lay + leg2);
    segs.push({ carrier, carrierName: carrierName(carrier), flightNumber: fn(), origin, destination: hub, departAt: dep1, arriveAt: arr1, durationMin: leg1, cabin, bookingClass: 'Y', aircraft });
    segs.push({ carrier, carrierName: carrierName(carrier), flightNumber: fn(), origin: hub, destination, departAt: dep2, arriveAt: arr2, durationMin: leg2, cabin, bookingClass: 'Y', aircraft });
  } else {
    const dur = Math.round(baseDur + r() * 30);
    segs.push({ carrier, carrierName: carrierName(carrier), flightNumber: fn(), origin, destination, departAt: `${date}T${depTime}`, arriveAt: addMinutes(date, depTime, dur), durationMin: dur, cabin, bookingClass: 'Y', aircraft });
  }
  const first = segs[0], last = segs[segs.length - 1];
  const totalMin = Math.round((Date.parse(last.arriveAt + 'Z') - Date.parse(first.departAt + 'Z')) / 60000);
  return { origin, destination, departAt: first.departAt, arriveAt: last.arriveAt, durationMin: totalMin, stops: segs.length - 1, segments: segs, carrier, baseDur };
}

const CABIN_MULT = { Economy: 1, PremiumEconomy: 1.6, Business: 3.2, First: 5 };

async function search(q) {
  const r = rng(`${q.legs.map((l) => `${l.origin}${l.destination}${l.date}`).join('-')}-${q.cabin}`);
  const count = 8 + Math.floor(r() * 6);
  const offers = [];
  for (let i = 0; i < count; i++) {
    const slices = q.legs.map((l) => buildSlice(r, l.origin, l.destination, l.date, q.cabin, i % 3 === 0));
    const out = slices[0];
    const perAdult = slices.reduce((s, sl) => s + sl.baseDur * (95 + r() * 60), 0) * (CABIN_MULT[q.cabin] || 1) * (slices[0].stops ? 0.85 : 1);
    const pax = q.adults + q.children * 0.75 + q.infants * 0.1;
    const total = Math.round((perAdult * pax) / 100) * 100;
    const taxes = Math.round(total * 0.22 / 100) * 100;
    offers.push({
      id: crypto.randomUUID(),
      provider: 'mock',
      validatingCarrier: out.carrier,
      price: { base: total - taxes, taxes, total, currency: 'PKR' },
      slices: slices.map(({ carrier, baseDur, ...s }) => s),
      baggage: q.cabin === 'Economy' ? `${[20, 25, 30, 35][Math.floor(r() * 4)]} kg` : '40 kg',
      refundable: r() > 0.6,
      fareBrand: q.cabin === 'Economy' ? ['Economy Saver', 'Economy Classic', 'Economy Flex'][Math.floor(r() * 3)] : q.cabin,
      providerData: { demo: true },
    });
  }
  return offers.sort((a, b) => a.price.total - b.price.total);
}

async function price(offer) { return { ...offer, priceConfirmed: true }; }

async function book({ offer }) {
  const pnr = Array.from(crypto.randomBytes(6)).map((b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
  const limit = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  return { pnr, timeLimit: limit, providerData: { demo: true, offerId: offer.id } };
}

async function ticket({ passengers }) {
  return { ticketNumbers: passengers.map(() => `176${String(Math.floor(Math.random() * 1e10)).padStart(10, '0')}`) };
}

async function cancel() { return { cancelled: true }; }

module.exports = { ping: async () => 'Demo mode is on: sample flights are shown and nothing is booked with airlines.', name: 'mock', label: 'Demo flights (sample data)', search, price, book, ticket, cancel };

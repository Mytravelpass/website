// The visitor's country. It comes from the server, which works it out from the connection's IP address
// (server/lib/geo.js); there is deliberately no way to choose it on the site. It decides what is shown first
// (local buses, trains, transfers and attractions), the display currency and the departure airport.
// Bookings never trust this copy: the server checks the country again itself when a booking is made.
import { api, state } from './api.js';

// currency: what prices are shown in (charged in PKR; only currencies with a rate are used)
// airport: the default departure airport; home: where visitors from here most often fly in Pakistan
const REGIONS = {
  PK: { name: 'Pakistan', currency: 'PKR', airport: ['KHI', 'Karachi'] },
  US: { name: 'the United States', currency: 'USD', airport: ['JFK', 'New York'] },
  GB: { name: 'the United Kingdom', currency: 'GBP', airport: ['LHR', 'London'] },
  CA: { name: 'Canada', currency: 'USD', airport: ['YYZ', 'Toronto'] },
  AE: { name: 'the United Arab Emirates', currency: 'AED', airport: ['DXB', 'Dubai'] },
  SA: { name: 'Saudi Arabia', currency: 'SAR', airport: ['JED', 'Jeddah'] },
  QA: { name: 'Qatar', currency: 'USD', airport: ['DOH', 'Doha'] },
  AU: { name: 'Australia', currency: 'USD', airport: ['SYD', 'Sydney'] },
  DE: { name: 'Germany', currency: 'EUR', airport: ['FRA', 'Frankfurt'] },
  FR: { name: 'France', currency: 'EUR', airport: ['CDG', 'Paris'] },
  IT: { name: 'Italy', currency: 'EUR', airport: ['FCO', 'Rome'] },
  ES: { name: 'Spain', currency: 'EUR', airport: ['MAD', 'Madrid'] },
  NL: { name: 'the Netherlands', currency: 'EUR', airport: ['AMS', 'Amsterdam'] },
  TR: { name: 'Turkey', currency: 'USD', airport: ['IST', 'Istanbul'] },
  MY: { name: 'Malaysia', currency: 'USD', airport: ['KUL', 'Kuala Lumpur'] },
  SG: { name: 'Singapore', currency: 'USD', airport: ['SIN', 'Singapore'] },
};
const EURO = ['BE', 'AT', 'GR', 'PT', 'FI', 'IE'];

let code = 'PK';

// Called once at start-up. Never delays the site for long, and falls back to Pakistan when the country is unknown.
export async function loadRegion() {
  const valid = (c) => (typeof c === 'string' && /^[A-Z]{2}$/.test(c) ? c : null);
  let found = null;
  try { found = valid((await api('/api/geo')).country); } catch { /* unknown */ }
  // The public preview website has no server of its own, so there (and only there) the country is looked up
  // from the visitor's IP address by a public IP-to-country service. Nothing can be booked on the preview.
  if (!found && state.config?.demoMode) {
    try {
      const r = await fetch('https://get.geojs.io/v1/ip/country.json', { signal: AbortSignal.timeout(2500), credentials: 'omit', referrerPolicy: 'no-referrer' });
      found = valid((await r.json()).country);
    } catch { /* unknown */ }
  }
  code = found || 'PK';
  return code;
}

export const regionCode = () => code;
export const region = () => REGIONS[code] || { name: '', currency: EURO.includes(code) ? 'EUR' : 'USD', airport: null };
export const abroad = () => code !== 'PK';
// The currency prices are shown in unless the visitor picks another (display only: everything is charged in PKR)
export const regionCurrency = () => { const c = region().currency; return c === 'PKR' || state.config?.fx?.rates?.[c] ? c : 'PKR'; };
// Local options first, everything else after, each in its original order
export const localFirst = (products) => [...products.filter((p) => p.countries?.includes(code)), ...products.filter((p) => !p.countries?.includes(code))];

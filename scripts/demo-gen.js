'use strict';
// Shared code and data for the demonstration website, generated from the server so the demo always matches it:
// hotel destinations, sample hotels, insurance premiums, the Tour Packages planner and catalogue, airports and visa services.
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRV = path.join(ROOT, 'server');
process.env.DATA_DIR = process.env.DATA_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'tp-demo-'));

// demo-services.js: functions are copied from the server modules (they are written without require())
function servicesSource() {
  const { CITIES } = require(path.join(SRV, 'lib/hotel-cities'));
  const mock = require(path.join(SRV, 'providers/hotels/mock-core'));
  const ins = require(path.join(SRV, 'lib/insurance'));
  const core = require(path.join(SRV, 'lib/planner-core'));
  const cat = require(path.join(SRV, 'lib/tour-catalogue'));
  const seedSrc = fs.readFileSync(path.join(SRV, 'seed.js'), 'utf8');
  const plansSrc = seedSrc.slice(seedSrc.indexOf('const CORE ='), seedSrc.indexOf('function seed()'));
  const fn = (name, src, exported = true) => (/^(async )?function /.test(src) ? `${exported ? 'export ' : ''}${src}\n` : `${exported ? 'export ' : ''}const ${name} = ${src};\n`);
  let out = '// Generated from the server code by scripts/demo-gen.js. Do not edit by hand.\n';
  out += `export const HOTEL_CITIES = ${JSON.stringify(CITIES)};\n`;
  ['MH_FIRST', 'MH_SECOND', 'MH_STARS', 'MH_ROOMS', 'MH_AMENITIES', 'MH_STAR_FACTOR'].forEach((n) => { out += `const ${n} = ${JSON.stringify(mock[n])};\n`; });
  ['mhHash', 'mhAddDays', 'mhLongDate', 'mhOffset', 'mockHotelsFor'].forEach((n) => { out += fn(n, mock[n].toString(), n === 'mockHotelsFor'); });
  ['insDays', 'insAge', 'insPremium', 'insQuote'].forEach((n) => { out += fn(n, ins[n].toString()); });
  out += plansSrc.replace('const SAMPLE_PLANS', 'export const SAMPLE_PLANS');
  out += `export const PK_RULES = ${JSON.stringify(core.PK_RULES)};\nexport const PK_LABEL = ${JSON.stringify(core.PK_LABEL)};\nexport const PK_SCOPES = ${JSON.stringify(core.PK_SCOPES)};\nconst PAY_WINDOW_MIN = ${core.PAY_WINDOW_MIN};\nconst PK_MAX_LAYOVER_MIN = ${core.PK_MAX_LAYOVER_MIN};\n`;
  ['pkVisaNeeded', 'pkInsuranceFits', 'pkVaccines', 'pkGuide', 'pkAddDays', 'pkSplitNights', 'pkRooms', 'pkStops', 'pkPickFlight', 'pkRateFor', 'pkPickHotel', 'pkTours', 'pkMoney', 'pkItinerary', 'pkBuild', 'pkSort', 'pkConveyance', 'pkCompose', 'pkLayoverOk', 'pkPayPlan', 'payByOf'].forEach((n) => { out += fn(n, core[n].toString()); });
  out += `export const TOURS_VERSION = ${JSON.stringify(require('crypto').createHash('sha1').update(JSON.stringify(cat.TOUR_DESTINATIONS)).digest('hex').slice(0, 12))};\n`;
  out += `export const TOUR_TIERS = ${JSON.stringify(cat.TOUR_TIERS)};\nexport const TOUR_THEMES = ${JSON.stringify(cat.TOUR_THEMES)};\nexport const TOUR_DESTINATIONS = ${JSON.stringify(cat.TOUR_DESTINATIONS)};\n`;
  // Things to Do and Transport, Careers and Travel News (news is collected at publish time by scripts/fetch-news.js)
  const tc = require(path.join(SRV, 'lib/transport-catalogue'));
  const products = tc.TRANSPORT_PRODUCTS.map((p, i) => ({ id: i + 1, ...p, currency: 'PKR', active: true, sort: i }));
  out += `export const TICKET_GROUPS = ${JSON.stringify(tc.TICKET_GROUPS)};\nexport const TRANSPORT_CATEGORIES = ${JSON.stringify(tc.TRANSPORT_CATEGORIES)};\nexport const TRANSPORT_PRODUCTS = ${JSON.stringify(products)};\n`;
  out += fn('ticketQuote', tc.ticketQuote.toString());
  const { JOB_POSTINGS } = require(path.join(SRV, 'lib/careers-catalogue'));
  out += `export const JOB_POSTINGS = ${JSON.stringify(JOB_POSTINGS.map(([title, department, location, employmentType, summary, description, requirements], i) => ({ id: i + 1, title, department, location, employmentType, summary, description, requirements, active: true })))};\n`;
  const { PARTNER_CATEGORIES } = require(path.join(SRV, 'lib/partner-catalogue'));
  out += `export const PARTNER_CATEGORIES = ${JSON.stringify(PARTNER_CATEGORIES.map(([slug, title, icon, summary, description, requirements], i) => ({ id: i + 1, slug, title, icon, summary, description, requirements, active: true, sort: i })))};\n`;
  const { IMMIGRATION_TYPES, IMMIGRATION_PROGRAMS } = require(path.join(SRV, 'lib/immigration-catalogue'));
  out += `export const IMMIGRATION_TYPES = ${JSON.stringify(IMMIGRATION_TYPES)};\nexport const IMMIGRATION_PROGRAMS = ${JSON.stringify(IMMIGRATION_PROGRAMS)};\n`;
  let news = { items: [], updatedAt: null };
  try { news = JSON.parse(fs.readFileSync(path.join(ROOT, 'demo', 'news.json'), 'utf8')); } catch { /* no headlines collected yet */ }
  out += `export const NEWS = ${JSON.stringify(news)};\n`;
  return out;
}

// demo-data.js: refresh the lines that come from the server. Integration sections that exist only in the demo file are kept.
function refreshData(text) {
  const { SCHEMA } = require(path.join(SRV, 'lib/integrations'));
  const { VISA_CATALOGUE, GENERAL_NOTES, FLAGS } = require(path.join(SRV, 'lib/visa-catalogue'));
  const { AIRPORTS } = require(path.join(SRV, 'lib/airports'));
  const VISAS = VISA_CATALOGUE.map((v, i) => ({
    id: i + 1, country: v.country, countryCode: v.code, flag: FLAGS[v.code] || '', visaType: v.type, processingDays: v.processing,
    validity: v.validity, stay: v.stay, fee: v.fee, universities: v.universities || [], externalCosts: v.externalCosts || [], level: v.level || null, currency: 'PKR', requirements: v.requirements, notes: v.notes, description: v.description, active: true, sort: i,
  }));
  const lines = text.split('\n');
  const set = (name, value) => {
    const line = `export const ${name}=${JSON.stringify(value)};`;
    const i = lines.findIndex((l) => l.startsWith(`export const ${name}=`));
    if (i >= 0) lines[i] = line; else lines.push(line);
  };
  const cur = lines.find((l) => l.startsWith('export const INTEGRATIONS='));
  let extra = [];
  try { if (cur) extra = JSON.parse(cur.slice('export const INTEGRATIONS='.length).replace(/;$/, '')).filter((s) => !SCHEMA.some((x) => x.id === s.id)); } catch {}
  const merged = [...SCHEMA];
  extra.forEach((s) => { const at = merged.findLastIndex((x) => x.group === s.group); merged.splice(at >= 0 ? at + 1 : merged.length, 0, s); });
  // Airport coordinates and time zones for the sample flights (realistic flying times and local clock times)
  const { CITIES } = require(path.join(SRV, 'lib/hotel-cities'));
  const { WORLD } = require(path.join(SRV, 'lib/world'));
  const EXTRA = { PEW: [34.01, 71.58], MUX: [30.2, 71.42], LYP: [31.36, 72.99], SKT: [32.53, 74.36], UET: [30.25, 66.94], GIL: [35.92, 74.33], GWD: [25.23, 62.33],
    DMM: [26.47, 49.8], BHX: [52.45, -1.75], GLA: [55.87, -4.43], FRA: [50.04, 8.56], MUC: [48.35, 11.79], MAD: [40.47, -3.57], MXP: [45.63, 8.72],
    EWR: [40.69, -74.17], ORD: [41.97, -87.91], IAD: [38.95, -77.46], IAH: [29.99, -95.34], LAX: [33.94, -118.41], SFO: [37.62, -122.38],
    YUL: [45.47, -73.74], YVR: [49.19, -123.18], CGK: [-6.13, 106.66], PVG: [31.14, 121.81], CAN: [23.39, 113.3], URC: [43.91, 87.47],
    MEL: [-37.67, 144.84], PER: [-31.94, 115.97], JNB: [-26.14, 28.25], CMN: [33.37, -7.59], NJF: [31.99, 44.4], MHD: [36.24, 59.64] };
  const byCity = new Map(CITIES.map((c) => [c.city.toLowerCase(), [c.lat, c.lng]]));
  const COORDS = {};
  AIRPORTS.forEach((a) => {
    const w = WORLD.find((x) => x[3] === a.code) || WORLD.find((x) => x[0] === a.countryCode);
    const c = EXTRA[a.code] || byCity.get(a.city.toLowerCase().replace(/ \(.*\)$/, '')) || (WORLD.find((x) => x[3] === a.code) && [w[4], w[5]]) || (w && [w[4], w[5]]);
    if (c) COORDS[a.code] = c.map((n) => Math.round(n * 100) / 100);
  });
  set('COORDS', COORDS);
  set('VISAS_VERSION', require('crypto').createHash('sha1').update(JSON.stringify(VISAS)).digest('hex').slice(0, 12)); // fingerprint, so the browser does not have to hash the whole catalogue
  set('AIRPORTS', AIRPORTS); set('VISAS', VISAS); set('INTEGRATIONS', merged); set('VISA_GENERAL_NOTES', GENERAL_NOTES);
  return lines.join('\n');
}

module.exports = { servicesSource, refreshData, ROOT };

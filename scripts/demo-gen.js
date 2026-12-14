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
  ['mhHash', 'mhAddDays', 'mhLongDate', 'mockHotelsFor'].forEach((n) => { out += fn(n, mock[n].toString(), n === 'mockHotelsFor'); });
  ['insDays', 'insAge', 'insPremium', 'insQuote'].forEach((n) => { out += fn(n, ins[n].toString()); });
  out += plansSrc.replace('const SAMPLE_PLANS', 'export const SAMPLE_PLANS');
  out += `export const PK_RULES = ${JSON.stringify(core.PK_RULES)};\nexport const PK_LABEL = ${JSON.stringify(core.PK_LABEL)};\nexport const PK_SCOPES = ${JSON.stringify(core.PK_SCOPES)};\n`;
  ['pkInsuranceFits', 'pkVaccines', 'pkGuide', 'pkAddDays', 'pkSplitNights', 'pkRooms', 'pkStops', 'pkPickFlight', 'pkRateFor', 'pkPickHotel', 'pkTours', 'pkMoney', 'pkItinerary', 'pkBuild', 'pkSort'].forEach((n) => { out += fn(n, core[n].toString()); });
  out += `export const TOUR_TIERS = ${JSON.stringify(cat.TOUR_TIERS)};\nexport const TOUR_THEMES = ${JSON.stringify(cat.TOUR_THEMES)};\nexport const TOUR_DESTINATIONS = ${JSON.stringify(cat.TOUR_DESTINATIONS)};\n`;
  return out;
}

// demo-data.js: refresh the lines that come from the server. Integration sections that exist only in the demo file are kept.
function refreshData(text) {
  const { SCHEMA } = require(path.join(SRV, 'lib/integrations'));
  const { VISA_CATALOGUE, GENERAL_NOTES, FLAGS } = require(path.join(SRV, 'lib/visa-catalogue'));
  const { AIRPORTS } = require(path.join(SRV, 'lib/airports'));
  const VISAS = VISA_CATALOGUE.map((v, i) => ({
    id: i + 1, country: v.country, countryCode: v.code, flag: FLAGS[v.code] || '', visaType: v.type, processingDays: v.processing,
    validity: v.validity, stay: v.stay, fee: v.fee, currency: 'PKR', requirements: v.requirements, notes: v.notes, description: v.description, active: true, sort: i,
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
  set('AIRPORTS', AIRPORTS); set('VISAS', VISAS); set('INTEGRATIONS', merged); set('VISA_GENERAL_NOTES', GENERAL_NOTES);
  return lines.join('\n');
}

module.exports = { servicesSource, refreshData, ROOT };

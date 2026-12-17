'use strict';
// First-run data: the admin account, visa services (detailed document checklists in lib/visa-catalogue.js)
// and sample insurance plans. Visa fees are placeholders: edit them in Admin › Visa services.
const { one, all, run, json, parse, getSetting, setSetting } = require('./db');
const crypto = require('crypto');
const config = require('./config');

// Only the admin bootstrap account is hashed here, once, at startup before the server accepts any
// requests - there is no concurrent traffic yet to block, so the plain synchronous scrypt is fine and
// keeps this one-time setup file simple. (server/lib/auth.js uses the async, non-blocking form for
// every hash made while the server is live and serving real users - see the comment there for why.)
function hashPasswordAtStartup(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

const { VISA_CATALOGUE, FLAGS } = require('./lib/visa-catalogue');
const { TOUR_DESTINATIONS } = require('./lib/tour-catalogue');
const { TRANSPORT_PRODUCTS } = require('./lib/transport-catalogue');
const { JOB_POSTINGS } = require('./lib/careers-catalogue');
const { PARTNER_CATEGORIES } = require('./lib/partner-catalogue');

// Sample travel insurance plans (placeholders: set your insurer's real premiums and benefits in Admin › Insurance plans)
const CORE = ['Emergency medical and hospital expenses', 'Emergency medical evacuation and repatriation', 'Repatriation of mortal remains', 'Loss of passport', 'Accidental death and permanent disability', '24-hour emergency assistance'];
const EXTRA = ['Trip cancellation and curtailment', 'Loss or delay of checked baggage', 'Flight delay'];
const SAMPLE_PLANS = [
  ['Schengen Travel Insurance', 'Schengen Area', 'Medical expenses up to EUR 30,000 (meets Schengen visa requirements)', CORE, [[7, 2600], [15, 3900], [31, 5900], [62, 9800], [92, 13500], [180, 21000]]],
  ['Worldwide Travel Insurance (excluding USA and Canada)', 'Worldwide, excluding USA and Canada', 'Medical expenses up to USD 50,000', [...CORE, ...EXTRA], [[7, 3400], [15, 5200], [31, 7900], [62, 12900], [92, 17500], [180, 27500], [365, 42000]]],
  ['Worldwide Travel Insurance (including USA and Canada)', 'Worldwide, including USA and Canada', 'Medical expenses up to USD 100,000', [...CORE, ...EXTRA], [[7, 5600], [15, 8600], [31, 12900], [62, 21500], [92, 29000], [180, 45000], [365, 69000]]],
  ['Asia and Middle East Travel Insurance', 'Asia, Middle East and GCC countries', 'Medical expenses up to USD 25,000', CORE, [[7, 2100], [15, 3100], [31, 4600], [62, 7600], [92, 10400]]],
];

function seed() {
  if (!one('SELECT id FROM users WHERE role = ?', 'admin')) {
    run('INSERT INTO users(name, email, password_hash, role) VALUES(?,?,?,?)', config.admin.name, config.admin.email.toLowerCase(), hashPasswordAtStartup(config.admin.password), 'admin');
    console.log(`Created admin account: ${config.admin.email} (change ADMIN_PASSWORD in .env before first run in production)`);
  }
  if (!one('SELECT id FROM visa_products LIMIT 1')) {
    VISA_CATALOGUE.forEach((v, i) => {
      run(`INSERT INTO visa_products(country, country_code, flag, visa_type, processing_days, validity, stay, fee, universities, external_costs, level, currency, requirements, notes, description, sort)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, v.country, v.code, FLAGS[v.code] || '', v.type, v.processing, v.validity, v.stay, v.fee, v.universities ? json(v.universities) : null, v.externalCosts ? json(v.externalCosts) : null, v.level || null, config.currency,
      json(v.requirements), json(v.notes), v.description, i);
    });
    setSetting('visaCatalogueVersion', 2);
  }
  // Listings added to the catalogue after a database was first filled (e.g. visiting Pakistan) are inserted once, at the end.
  for (const v of VISA_CATALOGUE.filter((x) => x.code === 'PK')) {
    if (one('SELECT id FROM visa_products WHERE country_code = ?', v.code)) continue;
    run(`INSERT INTO visa_products(country, country_code, flag, visa_type, processing_days, validity, stay, fee, currency, requirements, notes, description, sort)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, v.country, v.code, FLAGS[v.code] || '', v.type, v.processing, v.validity, v.stay, v.fee, 'PKR', json(v.requirements), json(v.notes), v.description, VISA_CATALOGUE.indexOf(v));
  }
  // One-time upgrade (version 2): replace the original short document lists with the detailed checklists.
  // Only listings still matching a sample visa are updated; fees and anything already detailed by staff are kept.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 2) {
    const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    for (const v of VISA_CATALOGUE) {
      const p = all('SELECT * FROM visa_products WHERE country_code = ?', v.code).find((x) => norm(x.visa_type) === norm(v.type));
      if (!p) continue;
      const reqs = parse(p.requirements, []);
      if (reqs.some((r) => Array.isArray(r.details) && r.details.length)) continue;
      const sample = /^sample listing/i.test(p.description || '');
      run(`UPDATE visa_products SET visa_type = ?, requirements = ?, notes = ?, validity = ?, stay = ?, description = ? WHERE id = ?`,
        v.type, json(v.requirements), json(v.notes), v.validity, v.stay, sample ? v.description : p.description, p.id);
    }
    setSetting('visaCatalogueVersion', 2);
  }
  // One-time upgrade (version 3): add the Total Program Cost figure to the student visa listings that
  // define one (server/lib/visa-catalogue.js, totalCost). Only fills a listing whose total_cost is still
  // unset, so a value already edited by staff in Admin is kept.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 3) {
    for (const v of VISA_CATALOGUE) {
      if (!v.totalCost) continue;
      const p = all('SELECT * FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (!p || p.total_cost) continue;
      run('UPDATE visa_products SET total_cost = ? WHERE id = ?', v.totalCost, p.id);
    }
    setSetting('visaCatalogueVersion', 3);
  }
  // One-time upgrade (version 4): add the university shortlist (server/lib/visa-catalogue.js, universities)
  // to each student listing that defines one, and refresh total_cost to the new cheapest-in-the-shortlist
  // figure. The refresh only replaces a total_cost that still matches what version 3 set (3869600 for
  // Canada, 3233880 for the US) so a value since edited by staff in Admin is left alone.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 4) {
    const PRIOR_TOTAL = { CA: 3869600, US: 3233880 };
    for (const v of VISA_CATALOGUE) {
      if (!v.universities) continue;
      const p = all('SELECT * FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (!p) continue;
      const keepTotal = p.total_cost && p.total_cost !== PRIOR_TOTAL[v.code];
      run('UPDATE visa_products SET universities = ?, total_cost = ? WHERE id = ?', json(v.universities), keepTotal ? p.total_cost : (v.totalCost ?? null), p.id);
    }
    setSetting('visaCatalogueVersion', 4);
  }
  // One-time upgrade (version 5): the student service fee carries a 10% increase (276400 -> 304040), paid
  // in three phases instead of one lump sum. Refreshes fee/total_cost/universities the same cautious way as
  // version 4 - only overwriting a fee/total_cost that still matches what version 4 set, so a value since
  // edited by staff in Admin is left alone.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 5) {
    const PRIOR_FEE = 276400;
    const PRIOR_TOTAL = { CA: 3685400, US: 3437300 };
    for (const v of VISA_CATALOGUE) {
      if (!v.universities) continue;
      const p = all('SELECT * FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (!p) continue;
      const keepFee = p.fee && p.fee !== PRIOR_FEE;
      const keepTotal = p.total_cost && p.total_cost !== PRIOR_TOTAL[v.code];
      run('UPDATE visa_products SET fee = ?, universities = ?, total_cost = ? WHERE id = ?',
        keepFee ? p.fee : v.fee, json(v.universities), keepTotal ? p.total_cost : (v.totalCost ?? null), p.id);
    }
    setSetting('visaCatalogueVersion', 5);
  }
  // One-time upgrade (version 6): the service fee reverts to one flat one-time charge (PKR 300000 - no more
  // phases, no more 10% increase); universities now carry their own tuition estimate instead of a blended
  // total, and the standard government/mandatory charges (plus an estimated flight) move to their own
  // external_costs field, since the student pays all of this directly and we never collect or hold it.
  // Only overwrites a fee that still matches what version 5 set, so a value since edited by staff is kept.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 6) {
    const PRIOR_FEE = 304040;
    for (const v of VISA_CATALOGUE) {
      if (!v.universities) continue;
      const p = all('SELECT * FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (!p) continue;
      const keepFee = p.fee && p.fee !== PRIOR_FEE;
      run('UPDATE visa_products SET fee = ?, universities = ?, external_costs = ? WHERE id = ?',
        keepFee ? p.fee : v.fee, json(v.universities), json(v.externalCosts), p.id);
    }
    setSetting('visaCatalogueVersion', 6);
  }
  // One-time upgrade (version 7): extends the itemized model (version 6) to the UK and Australia student
  // listings, which now also carry a curated shortlist of universities (direct entry from HSSC/FA/FSc, no
  // foundation year) and their own external_costs. Same cautious pattern as version 6.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 7) {
    const PRIOR_FEE = 276400;
    for (const v of VISA_CATALOGUE) {
      if (!v.universities) continue;
      const p = all('SELECT * FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (!p) continue;
      const keepFee = p.fee && p.fee !== PRIOR_FEE;
      run('UPDATE visa_products SET fee = ?, universities = ?, external_costs = ? WHERE id = ?',
        keepFee ? p.fee : v.fee, json(v.universities), json(v.externalCosts), p.id);
    }
    setSetting('visaCatalogueVersion', 7);
  }
  // One-time upgrade (version 8): adds Ireland as a new student-visa listing (it didn't exist before), and
  // catches any other itemized student listing that is entirely new rather than an update to an existing row.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 8) {
    VISA_CATALOGUE.forEach((v, i) => {
      if (!v.universities) return;
      const exists = all('SELECT id FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (exists) return;
      run(`INSERT INTO visa_products(country, country_code, flag, visa_type, processing_days, validity, stay, fee, universities, external_costs, currency, requirements, notes, description, sort)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, v.country, v.code, FLAGS[v.code] || '', v.type, v.processing, v.validity, v.stay, v.fee,
      json(v.universities), json(v.externalCosts), config.currency, json(v.requirements), json(v.notes), v.description, 900 + i);
    });
    setSetting('visaCatalogueVersion', 8);
  }
  // One-time upgrade (version 9): adds named scholarships to each university already listed for Canada, the
  // USA, the UK, Australia and Ireland. Only refreshes the universities JSON (and external_costs, which did
  // not change here) - fee is left untouched so a manual Admin edit to our own processing fee is preserved.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 9) {
    for (const v of VISA_CATALOGUE) {
      if (!v.universities) continue;
      const p = all('SELECT id FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (!p) continue;
      run('UPDATE visa_products SET universities = ?, external_costs = ? WHERE id = ?', json(v.universities), json(v.externalCosts), p.id);
    }
    setSetting('visaCatalogueVersion', 9);
  }
  // One-time upgrade (version 10): adds Portugal and Cyprus as new student-visa listings (neither existed
  // before), same insert-if-new pattern as version 8, and backfills the flag emoji for any existing
  // student-visa row that was seeded with a blank flag (Schengen countries like Germany weren't in HAND_FLAGS
  // until now) - only when the stored flag is still blank, so a manual Admin edit is preserved.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 10) {
    VISA_CATALOGUE.forEach((v, i) => {
      if (!v.universities) return;
      const existing = all('SELECT id, flag FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (!existing) {
        run(`INSERT INTO visa_products(country, country_code, flag, visa_type, processing_days, validity, stay, fee, universities, external_costs, level, currency, requirements, notes, description, sort)
             VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, v.country, v.code, FLAGS[v.code] || '', v.type, v.processing, v.validity, v.stay, v.fee,
        json(v.universities), json(v.externalCosts), v.level || null, config.currency, json(v.requirements), json(v.notes), v.description, 900 + i);
      } else if (!existing.flag && FLAGS[v.code]) {
        run('UPDATE visa_products SET flag = ? WHERE id = ?', FLAGS[v.code], existing.id);
      }
    });
    setSetting('visaCatalogueVersion', 10);
  }
  // One-time upgrade (version 11): adds a "level" ('undergraduate' today) to every student-visa listing, so
  // the Student Visas tab can group and, later, filter by study level. Added here rather than in version 10
  // because the new 'level' database column only exists from this release on; backfills every listing whose
  // level is still unset (a manual Admin edit, were one ever made, is preserved).
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 11) {
    for (const v of VISA_CATALOGUE) {
      if (!v.universities || !v.level) continue;
      const p = all('SELECT id, level FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (!p || p.level) continue;
      run('UPDATE visa_products SET level = ? WHERE id = ?', v.level, p.id);
    }
    setSetting('visaCatalogueVersion', 11);
  }
  // One-time upgrade (version 12): adds Hungary as a new student-visa listing (it didn't exist before), same
  // insert-if-new pattern as version 8/10.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 12) {
    VISA_CATALOGUE.forEach((v, i) => {
      if (!v.universities) return;
      const exists = all('SELECT id FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (exists) return;
      run(`INSERT INTO visa_products(country, country_code, flag, visa_type, processing_days, validity, stay, fee, universities, external_costs, level, currency, requirements, notes, description, sort)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, v.country, v.code, FLAGS[v.code] || '', v.type, v.processing, v.validity, v.stay, v.fee,
      json(v.universities), json(v.externalCosts), v.level || null, config.currency, json(v.requirements), json(v.notes), v.description, 900 + i);
    });
    setSetting('visaCatalogueVersion', 12);
  }
  // One-time upgrade (version 13): adds China as a new student-visa listing (it didn't exist before), same
  // insert-if-new pattern as version 8/10/12.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 13) {
    VISA_CATALOGUE.forEach((v, i) => {
      if (!v.universities) return;
      const exists = all('SELECT id FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (exists) return;
      run(`INSERT INTO visa_products(country, country_code, flag, visa_type, processing_days, validity, stay, fee, universities, external_costs, level, currency, requirements, notes, description, sort)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, v.country, v.code, FLAGS[v.code] || '', v.type, v.processing, v.validity, v.stay, v.fee,
      json(v.universities), json(v.externalCosts), v.level || null, config.currency, json(v.requirements), json(v.notes), v.description, 900 + i);
    });
    setSetting('visaCatalogueVersion', 13);
  }
  // One-time upgrade (version 14): adds Georgia as a new student-visa listing (it didn't exist before), same
  // insert-if-new pattern as version 8/10/12/13.
  if ((getSetting('visaCatalogueVersion', 1) || 1) < 14) {
    VISA_CATALOGUE.forEach((v, i) => {
      if (!v.universities) return;
      const exists = all('SELECT id FROM visa_products WHERE country_code = ? AND visa_type = ?', v.code, v.type)[0];
      if (exists) return;
      run(`INSERT INTO visa_products(country, country_code, flag, visa_type, processing_days, validity, stay, fee, universities, external_costs, level, currency, requirements, notes, description, sort)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, v.country, v.code, FLAGS[v.code] || '', v.type, v.processing, v.validity, v.stay, v.fee,
      json(v.universities), json(v.externalCosts), v.level || null, config.currency, json(v.requirements), json(v.notes), v.description, 900 + i);
    });
    setSetting('visaCatalogueVersion', 14);
  }
  if (!getSetting('tourCatalogueVersion')) { seedTours(); setSetting('tourCatalogueVersion', 1); }
  if (!getSetting('packageCharge')) setSetting('packageCharge', { percent: 0, fixed: 0 });
  if (!getSetting('markup')) setSetting('markup', { percent: 0, fixed: 0 });
  if (!getSetting('hotelMarkup')) setSetting('hotelMarkup', { percent: 0, fixed: 0 });
  if (!one('SELECT id FROM insurance_plans LIMIT 1')) {
    SAMPLE_PLANS.forEach(([name, region, coverage, benefits, bands], i) => {
      run(`INSERT INTO insurance_plans(name, insurer, region, coverage, benefits, pricing, currency, description, sort) VALUES(?,?,?,?,?,?,?,?,?)`,
        name, null, region, coverage, json(benefits), json({ bands, seniorAge: 66, seniorPercent: 50, maxAge: 80 }), config.currency,
        'Sample plan: premiums, benefits and insurer details are placeholders. Please update them in Admin before going live. Cover is subject to the terms, conditions and exclusions of the policy wording.', i);
    });
  }
  // Tickets catalogue: products missing from the database are added (existing ones, and staff edits, are kept)
  if ((getSetting('transportCatalogueVersion', 0) || 0) < 4) {
    TRANSPORT_PRODUCTS.forEach((p, i) => {
      const had = one('SELECT id, countries FROM transport_products WHERE category = ? AND name = ?', p.category, p.name);
      if (had) { if (!had.countries) run('UPDATE transport_products SET countries = ? WHERE id = ?', json(p.countries), had.id); return; }
      run(`INSERT INTO transport_products(category, name, operator, origin, destination, class_label, duration, frequency, price_adult, price_child, unit, details, countries, currency, description, notes, sort)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        p.category, p.name, p.operator, p.origin, p.destination, p.classLabel, p.duration, p.frequency, p.priceAdult, p.priceChild, p.unit, json(p.details), json(p.countries), config.currency, p.description, p.notes, i);
    });
    setSetting('transportCatalogueVersion', 4);
  }
  if (!one('SELECT id FROM job_postings LIMIT 1')) {
    JOB_POSTINGS.forEach(([title, department, location, employmentType, summary, description, requirements], i) => {
      run(`INSERT INTO job_postings(title, department, location, employment_type, summary, description, requirements, sort) VALUES(?,?,?,?,?,?,?,?)`,
        title, department, location, employmentType, summary, description, json(requirements), i);
    });
  }
  if (!one('SELECT id FROM partner_categories LIMIT 1')) {
    PARTNER_CATEGORIES.forEach(([slug, title, icon, summary, description, requirements], i) => {
      run(`INSERT INTO partner_categories(slug, title, icon, summary, description, requirements, sort) VALUES(?,?,?,?,?,?,?)`,
        slug, title, icon, summary, description, json(requirements), i);
    });
  }
}

// Tour Packages: starting destinations and local tours (managed afterwards in Admin › Package setup)
function seedTours() {
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  TOUR_DESTINATIONS.forEach((d, i) => {
    if (one('SELECT id FROM tour_destinations WHERE key = ?', d.key)) return;
    const product = d.visa && all('SELECT * FROM visa_products WHERE country_code = ?', d.visa.code).find((p) => norm(p.visa_type) === norm(d.visa.type));
    const r = run(`INSERT INTO tour_destinations(key, name, country, country_code, region, airport, road_from, stays, visa_product_id, visa_note, insurance_required, themes, months, min_nights, max_nights, lead_days, priority, summary, notes, sort)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      d.key, d.name, d.country, d.countryCode, d.region, d.airport, json(d.roadFrom || []), json(d.stays), product ? product.id : null, d.visaNote || null, d.insuranceRequired ? 1 : 0,
      json(d.themes || []), json(d.months || []), d.minNights, d.maxNights, d.leadDays, d.priority, d.summary, json(d.notes || []), i);
    d.tours.forEach(([name, kind, duration, minTier, adult, child, description], k) => {
      run(`INSERT INTO local_tours(destination_id, name, kind, duration, min_tier, price_adult, price_child, currency, description, priority) VALUES(?,?,?,?,?,?,?,?,?,?)`,
        r.lastInsertRowid, name, kind, duration, minTier, adult, child, config.currency, description, k);
    });
  });
}

module.exports = { seed };

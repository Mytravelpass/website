'use strict';
// SQLite database using Node's built-in driver (Node 22.13+). No install needed.
// For high traffic later, the same tables map directly onto PostgreSQL/MySQL.
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');

const db = new DatabaseSync(config.dbFile);
// WAL lets bookings be written while other requests are still reading. busy_timeout matters once there
// is more than one process touching this same file (e.g. a process manager started with more than one
// instance, or a manual backup/maintenance script running at the same time): without it, SQLite's
// default is to fail an overlapping write immediately instead of briefly waiting its turn, which would
// otherwise surface as a booking or payment failing for no reason the customer caused.
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',          -- customer | staff | admin | vendor
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,                       -- our booking reference e.g. TPF-7K3M9Q
  user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL,                           -- pending_payment | payment_review | paid | ticketed | cancelled | failed
  provider TEXT NOT NULL,
  pnr TEXT,                                       -- airline / GDS locator
  provider_data TEXT,                             -- JSON: ids needed to ticket/cancel later
  offer TEXT NOT NULL,                            -- JSON itinerary snapshot
  passengers TEXT NOT NULL,                       -- JSON
  contact TEXT NOT NULL,                          -- JSON
  base_amount REAL NOT NULL,
  markup_amount REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL,
  currency TEXT NOT NULL,
  ticket_numbers TEXT,                            -- JSON array
  time_limit TEXT,                                -- ticketing deadline from airline if known
  admin_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS visa_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  country TEXT NOT NULL,
  country_code TEXT NOT NULL,
  flag TEXT,
  visa_type TEXT NOT NULL,
  processing_days TEXT,
  validity TEXT,
  stay TEXT,
  fee REAL NOT NULL,
  currency TEXT NOT NULL,
  requirements TEXT NOT NULL,                     -- JSON array of {key,label,required}
  description TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS visa_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,                       -- e.g. TPV-4H8D2K
  user_id INTEGER NOT NULL REFERENCES users(id),
  product_id INTEGER NOT NULL REFERENCES visa_products(id),
  status TEXT NOT NULL,                           -- awaiting_payment | payment_review | submitted | in_review | documents_required | processing | approved | rejected | cancelled
  applicant TEXT NOT NULL,                        -- JSON
  travel TEXT NOT NULL,                           -- JSON
  amount REAL NOT NULL,
  currency TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS visa_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES visa_applications(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  filename TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  uploaded_by TEXT NOT NULL DEFAULT 'customer',   -- customer | staff (e.g. the issued e-visa)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Holding pen for a passport photo scanned on the apply form before the application exists yet
-- (sealed at rest, same as visa_documents). Once the application is created it is handed over into
-- visa_documents (doc_type 'passport_scan') and this row is deleted; if the customer never finishes
-- the form, server/lib/maintenance.js sweeps up anything older than a couple of days.
CREATE TABLE IF NOT EXISTS visa_passport_scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  filename TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_type TEXT NOT NULL,                        -- booking | visa
  item_id INTEGER NOT NULL,
  author_id INTEGER REFERENCES users(id),
  author_role TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  item_type TEXT NOT NULL,                        -- booking | visa | hotel | insurance
  item_id INTEGER NOT NULL,
  method TEXT NOT NULL,                           -- mock | stripe | bank_transfer | ...
  provider_ref TEXT,
  amount REAL NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL,                           -- pending | review | paid | failed | refunded
  details TEXT,                                   -- JSON (e.g. bank transfer slip info)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hotel_bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,                       -- e.g. TPH-8K2M4Q
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL DEFAULT 'online',            -- online (booked from search results) | request (quotation by staff)
  status TEXT NOT NULL,                           -- quote_requested | pending_payment | payment_review | paid | confirmed | cancelled | failed
  provider TEXT,                                  -- mock | hotelbeds | manual
  provider_data TEXT,                             -- JSON: rate key etc. needed to confirm/cancel with the supplier
  hotel TEXT NOT NULL,                            -- JSON snapshot: name, stars, address, room, board, cancellation
  stay TEXT NOT NULL,                             -- JSON: city, checkIn, checkOut, nights, rooms, adults, children
  guests TEXT NOT NULL,                           -- JSON: lead guest per room
  contact TEXT NOT NULL,                          -- JSON
  requests TEXT,                                  -- special requests / request details
  base_amount REAL NOT NULL DEFAULT 0,
  markup_amount REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL,
  supplier_ref TEXT,                              -- hotel / supplier confirmation number
  admin_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS insurance_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  insurer TEXT,
  region TEXT,                                    -- area of cover, e.g. Schengen Area
  coverage TEXT,                                  -- headline cover, e.g. Medical expenses up to EUR 30,000
  benefits TEXT NOT NULL,                         -- JSON array of strings
  pricing TEXT NOT NULL,                          -- JSON: { bands: [[maxDays, premium]], seniorAge, seniorPercent, maxAge }
  currency TEXT NOT NULL,
  description TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS insurance_policies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,                       -- e.g. TPI-3D7K9M
  user_id INTEGER NOT NULL REFERENCES users(id),
  plan_id INTEGER NOT NULL REFERENCES insurance_plans(id),
  plan TEXT NOT NULL,                             -- JSON snapshot of the plan when purchased
  status TEXT NOT NULL,                           -- pending_payment | payment_review | paid | issued | cancelled | failed
  trip TEXT NOT NULL,                             -- JSON: destination, startDate, endDate, days
  travellers TEXT NOT NULL,                       -- JSON, with the premium for each traveller
  contact TEXT NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL,
  policy_number TEXT,
  admin_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_type TEXT NOT NULL,                        -- hotel | insurance
  item_id INTEGER NOT NULL,
  label TEXT NOT NULL,                            -- e.g. Hotel Voucher, Policy Certificate
  filename TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  uploaded_by TEXT NOT NULL DEFAULT 'staff',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tour_destinations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  country TEXT NOT NULL,
  country_code TEXT NOT NULL,
  region TEXT NOT NULL,                           -- international | domestic
  airport TEXT NOT NULL,                          -- gateway airport for flights
  road_from TEXT,                                 -- JSON: departure airports from which travel is by road
  stays TEXT NOT NULL,                            -- JSON: [[hotel city code, share of nights]]
  visa_product_id INTEGER REFERENCES visa_products(id),
  visa_note TEXT,                                 -- shown when no visa product is linked
  insurance_required INTEGER NOT NULL DEFAULT 0,
  themes TEXT,                                    -- JSON array
  months TEXT,                                    -- JSON array of months offered (empty = all year)
  min_nights INTEGER NOT NULL DEFAULT 3,
  max_nights INTEGER NOT NULL DEFAULT 14,
  lead_days INTEGER NOT NULL DEFAULT 3,           -- minimum days from booking to departure
  priority INTEGER NOT NULL DEFAULT 5,
  summary TEXT,
  notes TEXT,                                     -- JSON array of important notes
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS local_tours (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  destination_id INTEGER NOT NULL REFERENCES tour_destinations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'tour',              -- transfer (in every package) | tour
  duration TEXT,
  min_tier TEXT NOT NULL DEFAULT 'standard',      -- economy | standard | superior | premium
  price_adult REAL NOT NULL DEFAULT 0,
  price_child REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'PKR',
  description TEXT,
  priority INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS package_bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,                       -- e.g. TPK-6M2Q8D
  user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL,                           -- pending_payment | payment_review | paid | in_progress | confirmed | completed | cancelled
  destination TEXT NOT NULL,
  tier TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  package TEXT NOT NULL,                          -- JSON snapshot: flights, hotels, tours, visa, insurance, itinerary, prices
  travellers TEXT NOT NULL,                       -- JSON
  contact TEXT NOT NULL,                          -- JSON
  requests TEXT,
  budget_per_person REAL,
  total_amount REAL NOT NULL,
  currency TEXT NOT NULL,
  flight_pnr TEXT,                                -- recorded by staff once the flights are booked
  hotel_confirmation TEXT,                        -- recorded by staff once the hotel is confirmed
  admin_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Standalone tickets: excursions sold on their own (not bundled into a Make Your Tour package),
-- domestic bus, international bus passes and rail. All four are the same shape (a scheduled route or
-- activity, priced per adult/child), so they share one catalogue and one booking table, split by category.
CREATE TABLE IF NOT EXISTS transport_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,                         -- excursion | domestic_bus | international_bus | rail
  name TEXT NOT NULL,
  operator TEXT,
  origin TEXT NOT NULL,                           -- for an excursion: the city/area it takes place in
  destination TEXT NOT NULL,                      -- for an excursion: the same as origin
  class_label TEXT,                               -- e.g. Business Class, AC Sleeper, Full-Day Guided
  duration TEXT,
  frequency TEXT,                                 -- e.g. Daily, Mon/Wed/Fri, Seasonal (Apr-Oct)
  price_adult REAL NOT NULL DEFAULT 0,
  price_child REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'person',            -- person | vehicle | vehicle_day | cabin (see lib/transport-catalogue.js)
  details TEXT,                                   -- JSON, cruises: { nights, ports, cabins: [{ type, price, guests, note }] }
  currency TEXT NOT NULL DEFAULT 'PKR',
  description TEXT,
  notes TEXT,                                     -- e.g. passport/visa requirements for a cross-border route
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transport_bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,                       -- e.g. TPT-7K3M9Q
  user_id INTEGER NOT NULL REFERENCES users(id),
  product_id INTEGER NOT NULL REFERENCES transport_products(id),
  product TEXT NOT NULL,                          -- JSON snapshot of the product when booked
  status TEXT NOT NULL,                           -- pending_payment | payment_review | paid | confirmed | cancelled | failed
  travel_date TEXT NOT NULL,
  travellers TEXT NOT NULL,                       -- JSON: [{firstName,lastName,type}]
  options TEXT,                                   -- JSON: { unit, adult, child, quantity, days }
  contact TEXT NOT NULL,                          -- JSON
  amount REAL NOT NULL,
  currency TEXT NOT NULL,
  admin_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Careers: open roles and candidate applications. No contact channel is shown to the public (per the
-- site's no-email/WhatsApp/phone policy) - applications are simply stored here for staff to review.
CREATE TABLE IF NOT EXISTS job_postings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  department TEXT,
  location TEXT NOT NULL,
  employment_type TEXT NOT NULL DEFAULT 'full_time',  -- full_time | part_time | contract | internship
  summary TEXT,
  description TEXT,
  requirements TEXT,                              -- JSON array of strings
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS job_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,                       -- e.g. TPC-7K3M9Q
  posting_id INTEGER NOT NULL REFERENCES job_postings(id),
  posting_title TEXT NOT NULL,                    -- snapshot, in case the posting is later changed or closed
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  cover_note TEXT,
  resume_filename TEXT,
  resume_stored_name TEXT,
  resume_mime TEXT,
  resume_size INTEGER,
  status TEXT NOT NULL DEFAULT 'new',              -- new | reviewing | shortlisted | rejected | hired
  staff_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Partnerships: categories of outside people/companies we want to recruit (travel agents, visa and
-- immigration consultants, drivers and transport operators, tour guides, hotel/property owners,
-- affiliates) and the applications they submit. Same no-contact-channel policy as Careers: applicants
-- give us their details, we never publish ours.
CREATE TABLE IF NOT EXISTS partner_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'globe',
  summary TEXT,
  description TEXT,
  requirements TEXT,                              -- JSON array of strings: what we look for from this kind of partner
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS partner_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,                       -- e.g. TPP-7K3M9Q
  category_id INTEGER NOT NULL REFERENCES partner_categories(id),
  category_title TEXT NOT NULL,                   -- snapshot, in case the category is later renamed or closed
  name TEXT NOT NULL,                              -- contact person
  business_name TEXT,                              -- company/agency name (optional - an individual driver may have none)
  country TEXT NOT NULL,
  city TEXT,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  website TEXT,
  years_experience TEXT,
  message TEXT,                                    -- what they offer, coverage, fleet/licence details etc.
  document_filename TEXT,
  document_stored_name TEXT,
  document_mime TEXT,
  document_size INTEGER,
  status TEXT NOT NULL DEFAULT 'new',              -- new | reviewing | approved | rejected
  staff_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_package_user ON package_bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_tours_dest ON local_tours(destination_id);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_hotel_user ON hotel_bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_policy_user ON insurance_policies(user_id);
CREATE INDEX IF NOT EXISTS idx_attach_item ON attachments(item_type, item_id);
CREATE INDEX IF NOT EXISTS idx_visa_user ON visa_applications(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_item ON payments(item_type, item_id);
CREATE INDEX IF NOT EXISTS idx_messages_item ON messages(item_type, item_id);
CREATE INDEX IF NOT EXISTS idx_transport_user ON transport_bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_transport_cat ON transport_products(category);
CREATE INDEX IF NOT EXISTS idx_jobapp_posting ON job_applications(posting_id);
CREATE INDEX IF NOT EXISTS idx_partnerapp_category ON partner_applications(category_id);
`);

// ---- helpers ----
const vault = require('./lib/vault');
const json = (v) => (v == null ? null : JSON.stringify(v));
// Personal data (passports, CNICs, traveller and contact details) is stored sealed: use sjson() when writing those columns.
// parse() opens sealed values and still reads older plain ones.
const sjson = (v) => vault.sealJson(v);
const parse = (s, d = null) => { try { return s == null ? d : JSON.parse(vault.open(s)); } catch { return d; } };

function one(sql, ...params) { return db.prepare(sql).get(...params) || null; }
function all(sql, ...params) { return db.prepare(sql).all(...params); }
function run(sql, ...params) { return db.prepare(sql).run(...params); }

// Columns added after the first release: added to existing databases on start-up
function addColumn(table, column, type) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}
addColumn('visa_products', 'notes', 'TEXT');
addColumn('visa_products', 'total_cost', 'INTEGER');                // legacy, unused: see 'universities' and 'external_costs' instead
addColumn('visa_products', 'universities', 'TEXT');                 // student listings only: JSON array of {name, program, tuition}, a shortlist of eligible institutions - tuition is an estimate, paid by the applicant directly to the institution
addColumn('visa_products', 'external_costs', 'TEXT');               // student listings only: JSON array of {label, amount} - government/mandatory charges (same across all universities for that country), estimates paid by the applicant directly, never collected by us
addColumn('visa_products', 'level', 'TEXT');                        // student listings only: 'undergraduate' today (bachelor's, direct entry on Intermediate/FSc/FA/ICS) - lets the Student Visas tab group and filter by study level as more levels are added
addColumn('visa_applications', 'university', 'TEXT');                // student applications only: JSON {name, program, tuition} of the university the applicant chose
addColumn('visa_applications', 'phase', 'INTEGER');                  // legacy, unused now that the service fee is one-time again: which payment phase was due (1-based)
addColumn('visa_applications', 'phase_plan', 'TEXT');                // legacy, unused now that the service fee is one-time again: JSON array of {label, amount}
addColumn('visa_applications', 'package_id', 'INTEGER');            // set when the visa is part of a tour package
addColumn('users', 'email_verified', 'INTEGER NOT NULL DEFAULT 0');
addColumn('users', 'verify_code', 'TEXT');                          // current email-verification code, cleared once used
addColumn('users', 'verify_expires', 'TEXT');                       // ISO timestamp the code above stops working
addColumn('users', 'birthdate', 'TEXT');                            // YYYY-MM-DD, optional, for birthday messages
addColumn('transport_products', 'unit', "TEXT NOT NULL DEFAULT 'person'");
addColumn('transport_bookings', 'options', 'TEXT');
addColumn('transport_products', 'details', 'TEXT');
addColumn('transport_products', 'countries', 'TEXT');                // JSON: where it takes place, e.g. ["US"] (local options are shown first)
addColumn('transport_products', 'bookable_from', 'TEXT');            // JSON: if set, only visitors connecting from these countries may book it
addColumn('transport_bookings', 'booking_country', 'TEXT');          // the country the booking was made from (by IP)
addColumn('payments', 'payer_country', 'TEXT');                      // the country the payment was started from (by IP)

addColumn('users', 'mfa_secret', 'TEXT');                          // two-step verification key, stored sealed
addColumn('users', 'mfa_enabled', 'INTEGER NOT NULL DEFAULT 0');
addColumn('users', 'mfa_last_step', 'INTEGER');                      // last authenticator time-step accepted, so a code cannot be used twice
addColumn('users', 'mfa_recovery', 'TEXT');                          // JSON array of hashed one-time recovery codes
addColumn('users', 'perms', 'TEXT');                                 // staff only: JSON list of areas this person may use; empty = all (see lib/auth.js)
db.exec(`
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  user_id INTEGER,
  actor TEXT,                                     -- email, or the email tried on a failed login
  role TEXT,
  ip TEXT,
  action TEXT NOT NULL,                           -- e.g. auth.login, auth.login_failed, admin.document_view, admin.change
  target TEXT,                                    -- what was touched: a booking reference, a document, a setting
  detail TEXT
);
CREATE INDEX IF NOT EXISTS audit_log_at ON audit_log(at);
CREATE INDEX IF NOT EXISTS audit_log_action ON audit_log(action, at);

-- Accounts (Admin > Accounts, administrators only): payments we made by hand, so the screen can show what is still owed.
CREATE TABLE IF NOT EXISTS account_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,                             -- supplier (cost of one booking) | supplier_head (a payment to a supplier's account) | tax (Sindh sales tax for one month)
  ref TEXT NOT NULL,                              -- booking reference for supplier, YYYY-MM for tax
  amount REAL NOT NULL,
  note TEXT,
  paid_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d','now')),
  by_user INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS account_payments_ref ON account_payments(kind, ref);
-- Which supplier a sale was bought from, when it is not simply the booking's provider (e.g. a ticket bought from a consolidator such as Jas Travel).
CREATE TABLE IF NOT EXISTS sale_suppliers (ref TEXT PRIMARY KEY, supplier TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS vendor_invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vendor_user_id INTEGER NOT NULL REFERENCES users(id),
  invoice_no TEXT NOT NULL, amount REAL NOT NULL, currency TEXT NOT NULL DEFAULT 'PKR', note TEXT,
  filename TEXT NOT NULL, stored_name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted',   -- submitted | approved | rejected | paid
  review_note TEXT, reviewed_by INTEGER REFERENCES users(id), reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(vendor_user_id, invoice_no));
`);

function getSetting(key, def) {
  const r = one('SELECT value FROM settings WHERE key = ?', key);
  return r ? parse(r.value, def) : def;
}
function setSetting(key, value) {
  run('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value));
}

function transaction(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { db, one, all, run, json, sjson, parse, getSetting, setSetting, transaction };

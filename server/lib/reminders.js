'use strict';
/*
 * Daily background job: tells a customer their passport is close to expiring (checked against
 * every flight booking and visa application that carries a passport expiry date), and wishes
 * them happy birthday (only for customers who have entered a date of birth — Account › Profile).
 * Each reminder is sent at most once (the `settings` key/value table remembers which ones already
 * went out), and runs through the same notify() used everywhere else, so it goes by email and by
 * WhatsApp/SMS wherever those channels are configured.
 */
const { all, one, getSetting, setSetting, parse } = require('../db');
const { notify } = require('./notify');

const DAY = 86400000;
const PASSPORT_WARNING_DAYS = 30; // matches the "valid 6 months beyond travel" rule most destinations already enforce well before this

const log = (...a) => console.log('[reminders]', ...a);

function todayISO() { return new Date().toISOString().slice(0, 10); }

function alreadySent(key) { return !!getSetting(`reminder_sent:${key}`, false); }
function markSent(key) { setSetting(`reminder_sent:${key}`, true); }

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const d = Date.parse(dateStr);
  if (Number.isNaN(d)) return null;
  return Math.round((d - Date.now()) / DAY);
}

function passportReminders() {
  // Visa applications: the applicant's own passport, checked once the visa itself is approved
  // (no point reminding someone about a passport before their visa is even issued on it).
  for (const a of all(`SELECT * FROM visa_applications WHERE status = 'approved'`)) {
    const applicant = parse(a.applicant, {});
    const left = daysUntil(applicant.passportExpiry);
    if (left == null || left < 0 || left > PASSPORT_WARNING_DAYS) continue;
    const key = `visa:${a.id}:passport`;
    if (alreadySent(key)) continue;
    const user = one('SELECT * FROM users WHERE id = ?', a.user_id);
    notify(user, 'Your Passport Is Expiring Soon',
      `The passport used for your visa application ${a.ref} (number ${applicant.passportNumber}) expires on ${applicant.passportExpiry}, in ${left} day${left === 1 ? '' : 's'}. Renew it in good time — most destinations require several months of validity beyond your travel date.`);
    markSent(key);
  }

  // Flight bookings: every passenger listed, checked once the ticket is issued.
  for (const b of all(`SELECT * FROM bookings WHERE status = 'ticketed'`)) {
    const passengers = parse(b.passengers, []);
    passengers.forEach((p, i) => {
      const left = daysUntil(p.passportExpiry);
      if (left == null || left < 0 || left > PASSPORT_WARNING_DAYS) return;
      const key = `booking:${b.id}:passenger:${i}:passport`;
      if (alreadySent(key)) return;
      const user = one('SELECT * FROM users WHERE id = ?', b.user_id);
      notify(user, 'A Passport On Your Booking Is Expiring Soon',
        `${p.firstName || ''} ${p.lastName || ''}'s passport (number ${p.passportNumber || 'on file'}) on booking ${b.ref} expires on ${p.passportExpiry}, in ${left} day${left === 1 ? '' : 's'}. Renew it before travelling.`.replace(/^ /, ''));
      markSent(key);
    });
  }
}

function birthdayReminders() {
  const today = todayISO();
  const mmdd = today.slice(5); // "MM-DD"
  const year = today.slice(0, 4);
  for (const u of all(`SELECT * FROM users WHERE birthdate IS NOT NULL AND substr(birthdate, 6) = ?`, mmdd)) {
    const key = `birthday:${u.id}:${year}`;
    if (alreadySent(key)) continue;
    notify(u, `Happy Birthday from ${require('../config').appName}!`,
      `Wishing you a very happy birthday! As a small thank-you for travelling with us, keep an eye on your inbox for an offer.`);
    markSent(key);
  }
}

function runOnce() {
  try { passportReminders(); } catch (e) { log('passport reminders error:', e.message); }
  try { birthdayReminders(); } catch (e) { log('birthday reminders error:', e.message); }
}

function start() {
  // Once shortly after boot (catches anything due while the server was down), then every 24h.
  setTimeout(runOnce, 30000).unref();
  setInterval(runOnce, DAY).unref();
}

module.exports = { start, runOnce };

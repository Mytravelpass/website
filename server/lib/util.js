'use strict';
const crypto = require('crypto');
const { fail } = require('./http');

// Readable reference codes (no 0/O/1/I confusion)
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
function makeRef(prefix, len = 6) {
  const bytes = crypto.randomBytes(len);
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return `${prefix}-${s}`;
}

const isEmail = (s) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 200;
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const isIata = (s) => typeof s === 'string' && /^[A-Z]{3}$/.test(s);

function str(v, name, { min = 1, max = 200, required = true } = {}) {
  if (v == null || v === '') { if (required) fail(400, `${name} is a mandatory field.`); return ''; }
  if (typeof v !== 'string') fail(400, `${name} is invalid.`);
  const t = v.trim();
  if (required && t.length < min) fail(400, `${name} is too short.`);
  if (t.length > max) fail(400, `${name} exceeds the permitted length.`);
  return t;
}

function int(v, name, { min = 0, max = 9 } = {}) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) fail(400, `${name} must be between ${min} and ${max}.`);
  return n;
}

function todayISO(offsetDays = 0) { const d = new Date(); d.setUTCDate(d.getUTCDate() + offsetDays); return d.toISOString().slice(0, 10); }

function ageOn(birthDate, onDate) {
  const b = new Date(birthDate), d = new Date(onDate);
  let a = d.getUTCFullYear() - b.getUTCFullYear();
  const m = d.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && d.getUTCDate() < b.getUTCDate())) a -= 1;
  return a;
}

const round = (n) => Math.round(n * 100) / 100;

module.exports = { makeRef, isEmail, isDate, isIata, str, int, todayISO, ageOn, round };

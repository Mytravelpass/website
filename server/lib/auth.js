'use strict';
// Password hashing (scrypt) and signed session tokens.
// Tokens work both as a cookie (website) and as "Authorization: Bearer" (iOS/Android app).
const crypto = require('crypto');
const { promisify } = require('util');
const config = require('../config');
const { one } = require('../db');
const { fail } = require('./http');

// scrypt is deliberately slow (that's what makes a stolen hash expensive to crack), which is exactly
// why it must never run as *Sync: the server is a single Node process with one JS thread, so a
// synchronous scrypt call freezes every other request - every other customer's search, booking or
// payment - for its whole duration. With hundreds of people logging in or registering around the same
// time (a launch, a sale, simply a busy evening), those pauses stack up and the whole site looks like
// it has hung, even though no single request was slow. The async form below still does the same
// CPU-heavy hashing, but on Node's background thread pool, so the main thread stays free to keep
// serving everyone else while it runs.
const scrypt = promisify(crypto.scrypt);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [alg, saltHex, hashHex] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const hash = await scrypt(password, Buffer.from(saltHex, 'hex'), 64);
  const expected = Buffer.from(hashHex, 'hex');
  return expected.length === hash.length && crypto.timingSafeEqual(hash, expected);
}

const b64 = (s) => Buffer.from(s).toString('base64url');
const sign = (data) => crypto.createHmac('sha256', config.sessionSecret).update(data).digest('base64url');

function createToken(user) {
  // pw: fingerprint of the password hash, so changing a password logs out old sessions
  const payload = b64(JSON.stringify({ uid: user.id, pw: user.password_hash.slice(-12), exp: Date.now() + config.sessionDays * 86400000 }));
  return `${payload}.${sign(payload)}`;
}

function readToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  let data;
  try { data = JSON.parse(Buffer.from(payload, 'base64url').toString()); } catch { return null; }
  if (!data.exp || data.exp < Date.now()) return null;
  const user = one('SELECT id, name, email, phone, role, password_hash, created_at, email_verified, birthdate, mfa_enabled, perms FROM users WHERE id = ?', data.uid);
  if (!user || user.password_hash.slice(-12) !== data.pw) return null;
  delete user.password_hash;
  return user;
}

function publicUser(u) {
  return u && { id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, created_at: u.created_at, emailVerified: !!u.email_verified, birthdate: u.birthdate || null, mfaEnabled: !!u.mfa_enabled, permissions: u.role === 'staff' && u.perms ? (() => { try { return JSON.parse(u.perms); } catch { return []; } })() : undefined };
}

// Middleware-style guards
const requireUser = (ctx) => { if (!ctx.user) fail(401, 'Authentication required. Please log in to continue.'); };
// Staff and admin accounts must use two-step verification (REQUIRE_STAFF_MFA=0 turns the rule off, e.g. while first setting up).
const mfaRequired = () => process.env.REQUIRE_STAFF_MFA ? process.env.REQUIRE_STAFF_MFA !== '0' : process.env.NODE_ENV === 'production';
const requireStaff = (ctx) => {
  requireUser(ctx);
  if (!['staff', 'admin'].includes(ctx.user.role)) fail(403, 'Access restricted to authorised staff.');
  if (mfaRequired() && !ctx.user.mfa_enabled) fail(403, 'Turn on two-step verification in your account to use the staff area.');
  // every change made in the staff area is written to the audit log
  if (ctx.req && ctx.req.method !== 'GET' && !ctx._audited) { ctx._audited = true; require('./audit').audit(ctx, 'admin.' + ctx.req.method.toLowerCase(), ctx.url.pathname); }
  else if (ctx.req && ctx.req.method === 'GET' && /document|slip|resume|download|backup/.test(ctx.url.pathname) && !ctx._audited) { ctx._audited = true; require('./audit').audit(ctx, 'admin.view_file', ctx.url.pathname); }
};
// Staff areas (departments). An administrator may use all of them. A staff account may use ONLY the areas listed in its `perms`;
// a staff account with no areas can sign in but sees nothing. Set by an administrator in Admin > Users.
const AREA_LABELS = {
  bookings: 'Flights', hotels: 'Hotels', tours: 'Tours', visa_visit: 'Visit visas', visa_student: 'Student visas', immigration: 'Immigration',
  insurance: 'Insurance', payments: 'Payments', accounts: 'Accounts', content: 'Partnerships and careers',
};
const AREAS = Object.keys(AREA_LABELS);
const areaList = (u) => { try { const l = JSON.parse(u.perms); return Array.isArray(l) ? l.filter((a) => AREAS.includes(a)) : []; } catch { return []; } };
const canUse = (u, area) => u.role === 'admin' || (u.role === 'staff' && areaList(u).includes(area));
const requirePerm = (ctx, area) => { requireStaff(ctx); if (!canUse(ctx.user, area)) fail(403, 'Your account does not have access to this area.'); };
const requireAdmin = (ctx) => { requireUser(ctx); if (ctx.user.role !== 'admin') fail(403, 'Access restricted to administrators.'); };

// Simple in-memory rate limiter (per IP + key)
const hits = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const h = hits.get(key) || { n: 0, reset: now + windowMs };
  if (now > h.reset) { h.n = 0; h.reset = now + windowMs; }
  h.n += 1;
  hits.set(key, h);
  if (h.n > max) fail(429, 'Too many attempts have been made. Please wait a few minutes before trying again.');
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (now > v.reset) hits.delete(k); }, 60000).unref();

module.exports = { AREAS, AREA_LABELS, areaList, canUse, requirePerm, hashPassword, verifyPassword, createToken, readToken, publicUser, requireUser, requireStaff, requireAdmin, rateLimit };

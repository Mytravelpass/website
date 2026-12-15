'use strict';
const crypto = require('crypto');
const { one, run } = require('../db');
const { fail } = require('../lib/http');
const A = require('../lib/auth');
const { isEmail, str } = require('../lib/util');
const config = require('../config');
const { sendEmail } = require('../lib/notify');

const CODE_TTL_MS = 15 * 60000; // 15 minutes

function issueVerificationCode(userId) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const expires = new Date(Date.now() + CODE_TTL_MS).toISOString();
  run('UPDATE users SET verify_code = ?, verify_expires = ? WHERE id = ?', code, expires, userId);
  return code;
}

function sendVerificationEmail(user, code) {
  sendEmail(user.email, `Verify your email — ${config.appName}`,
    `Your verification code is ${code}. It expires in 15 minutes.\n\nIf you did not create an account with ${config.appName}, you can ignore this email.`)
    .catch((e) => console.log('[notify] verification email error:', e.message));
}

const COOKIE = 'tp_session';
function cookie(ctx, token, maxAge) {
  const secure = config.appUrl.startsWith('https') ? '; Secure' : '';
  ctx.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

module.exports = (r) => {
  r.post('/api/auth/register', async (ctx) => {
    A.rateLimit(`reg:${ctx.ip}`, 10, 15 * 60000);
    const b = ctx.body;
    const name = str(b.name, 'Name', { min: 2, max: 80 });
    const email = String(b.email || '').trim().toLowerCase();
    if (!isEmail(email)) fail(400, 'Please enter a valid email address.');
    const phone = str(b.phone, 'Phone', { min: 7, max: 20, required: false });
    const password = String(b.password || '');
    if (password.length < 8) fail(400, 'The password must contain at least 8 characters.');
    if (one('SELECT id FROM users WHERE email = ?', email)) fail(409, 'An account is already registered with this email address.');
    const hash = await A.hashPassword(password);
    const { lastInsertRowid } = run('INSERT INTO users(name, email, phone, password_hash) VALUES(?,?,?,?)', name, email, phone, hash);
    const user = one('SELECT * FROM users WHERE id = ?', lastInsertRowid);
    sendVerificationEmail(user, issueVerificationCode(user.id));
    const token = A.createToken(user);
    cookie(ctx, token, config.sessionDays * 86400);
    return { user: A.publicUser(user), token };
  });

  // The code emailed at registration (and by /resend-verification below). Signed in already —
  // the account exists the moment you register — this only marks the email address as confirmed.
  r.post('/api/auth/verify-email', (ctx) => {
    A.requireUser(ctx);
    A.rateLimit(`verify:${ctx.user.id}`, 10, 15 * 60000);
    const u = one('SELECT * FROM users WHERE id = ?', ctx.user.id);
    if (u.email_verified) return { user: A.publicUser(u) };
    const code = String(ctx.body.code || '').trim();
    if (!u.verify_code || !u.verify_expires || new Date(u.verify_expires) < new Date()) fail(400, 'This code has expired. Request a new one.');
    if (code !== u.verify_code) fail(400, 'The verification code entered is incorrect.');
    run('UPDATE users SET email_verified = 1, verify_code = NULL, verify_expires = NULL WHERE id = ?', u.id);
    return { user: A.publicUser(one('SELECT * FROM users WHERE id = ?', u.id)) };
  });

  r.post('/api/auth/resend-verification', (ctx) => {
    A.requireUser(ctx);
    A.rateLimit(`resend-verify:${ctx.user.id}`, 5, 15 * 60000);
    const u = one('SELECT * FROM users WHERE id = ?', ctx.user.id);
    if (u.email_verified) return { ok: true, alreadyVerified: true };
    sendVerificationEmail(u, issueVerificationCode(u.id));
    return { ok: true };
  });

  r.post('/api/auth/login', async (ctx) => {
    A.rateLimit(`login:${ctx.ip}`, 20, 15 * 60000);
    const email = String(ctx.body.email || '').trim().toLowerCase();
    const user = one('SELECT * FROM users WHERE email = ?', email);
    if (!user || !(await A.verifyPassword(String(ctx.body.password || ''), user.password_hash))) fail(401, 'The email address or password entered is incorrect.');
    const token = A.createToken(user);
    cookie(ctx, token, config.sessionDays * 86400);
    return { user: A.publicUser(user), token };
  });

  r.post('/api/auth/logout', (ctx) => { cookie(ctx, '', 0); return { ok: true }; });

  r.get('/api/me', (ctx) => ({ user: A.publicUser(ctx.user) }));

  r.patch('/api/me', (ctx) => {
    A.requireUser(ctx);
    const name = str(ctx.body.name, 'Name', { min: 2, max: 80 });
    const phone = str(ctx.body.phone, 'Phone', { min: 7, max: 20, required: false });
    const birthRaw = ctx.body.birthdate;
    const birthdate = birthRaw !== undefined ? (birthRaw === null || birthRaw === '' ? null : (/^\d{4}-\d{2}-\d{2}$/.test(birthRaw) ? birthRaw : fail(400, 'Enter the date of birth as YYYY-MM-DD.'))) : ctx.user.birthdate;
    run('UPDATE users SET name = ?, phone = ?, birthdate = ? WHERE id = ?', name, phone, birthdate, ctx.user.id);
    return { user: A.publicUser(one('SELECT * FROM users WHERE id = ?', ctx.user.id)) };
  });

  r.post('/api/me/password', async (ctx) => {
    A.requireUser(ctx);
    const u = one('SELECT * FROM users WHERE id = ?', ctx.user.id);
    if (!(await A.verifyPassword(String(ctx.body.currentPassword || ''), u.password_hash))) fail(400, 'The current password entered is incorrect.');
    const np = String(ctx.body.newPassword || '');
    if (np.length < 8) fail(400, 'The new password must contain at least 8 characters.');
    run('UPDATE users SET password_hash = ? WHERE id = ?', await A.hashPassword(np), u.id);
    const token = A.createToken(one('SELECT * FROM users WHERE id = ?', u.id));
    cookie(ctx, token, config.sessionDays * 86400);
    return { ok: true, token };
  });

  // Account deletion — required by Apple (App Store guideline 5.1.1) and Google Play.
  // Personal details are removed; booking/payment records are kept anonymised for accounting.
  r.delete('/api/me', async (ctx) => {
    A.requireUser(ctx);
    const u = one('SELECT * FROM users WHERE id = ?', ctx.user.id);
    if (!(await A.verifyPassword(String(ctx.body.password || ''), u.password_hash))) fail(400, 'The password entered is incorrect.');
    if (u.role === 'admin') fail(400, 'Administrator accounts cannot be closed through the application.');
    run(`UPDATE users SET name = 'Deleted user', email = ?, phone = NULL, password_hash = ? WHERE id = ?`,
      `deleted-${u.id}-${Date.now()}@deleted.invalid`, await A.hashPassword(require('crypto').randomUUID()), u.id);
    cookie(ctx, '', 0);
    return { ok: true };
  });
};

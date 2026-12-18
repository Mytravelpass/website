'use strict';
// Bot protection for the forms anyone can post to without an account (sign-up, sign-in, partner and job applications).
// Off until Admin › Integrations › Security › Bot protection is given a Cloudflare Turnstile site key and secret.
// The browser shows the Turnstile check and sends its token as `botToken`; the token is confirmed with Cloudflare here.
const { fail } = require('./http');
const { fetchWithTimeout } = require('./net');
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const settings = () => { try { return require('./integrations').get('botcheck'); } catch { return {}; } };
const enabled = () => { const s = settings(); return s.provider === 'turnstile' && !!s.siteKey && !!s.secretKey; };
const publicInfo = () => (enabled() ? { provider: 'turnstile', siteKey: settings().siteKey } : null);

async function verifyToken(token, ip, fetcher = fetchWithTimeout) {
  const body = new URLSearchParams({ secret: settings().secretKey, response: String(token || '') });
  if (ip) body.set('remoteip', ip);
  const res = await fetcher(VERIFY_URL, { method: 'POST', body }, 8000, 'The security check');
  const data = await res.json();
  return !!data.success;
}

// Call at the top of a public POST route. Does nothing while bot protection is off.
async function check(ctx, fetcher) {
  if (!enabled()) return;
  const token = ctx.body && ctx.body.botToken;
  if (!token) fail(400, 'Please complete the security check and try again.');
  let ok = false;
  try { ok = await verifyToken(token, ctx.ip, fetcher); } catch { fail(503, 'The security check could not be completed. Please try again in a moment.'); }
  if (!ok) fail(400, 'The security check did not pass. Please try again.');
}

async function ping() {
  if (!enabled()) fail(400, 'Choose Cloudflare Turnstile and add the site key and secret key first');
  const res = await fetchWithTimeout(VERIFY_URL, { method: 'POST', body: new URLSearchParams({ secret: settings().secretKey, response: 'test' }) }, 8000, 'Cloudflare');
  const data = await res.json();
  if ((data['error-codes'] || []).includes('invalid-input-secret')) fail(400, 'Cloudflare did not accept the secret key');
  return 'Cloudflare accepted the secret key. Bot protection is on.';
}

module.exports = { enabled, publicInfo, check, verifyToken, ping, VERIFY_URL };

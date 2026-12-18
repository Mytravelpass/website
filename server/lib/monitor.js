'use strict';
// Error reporting: sends server errors to an error-tracking service so someone is told when the site breaks.
// Off until Admin › Integrations › Security › Error reporting is given a DSN (Sentry, or any service that accepts
// Sentry's format such as GlitchTip). Only the error, the route and the server version are sent: never request
// bodies, cookies, headers, names, passports or payment details.
const crypto = require('crypto');
const { fetchWithTimeout } = require('./net');

const settings = () => { try { return require('./integrations').get('monitoring'); } catch { return {}; } };
function parseDsn(dsn) {
  try {
    const u = new URL(String(dsn || ''));
    const projectId = u.pathname.replace(/^\/+|\/+$/g, '');
    if (!u.username || !projectId) return null;
    return { key: u.username, endpoint: `${u.protocol}//${u.host}/api/${projectId}/envelope/`, dsn: `${u.protocol}//${u.username}@${u.host}/${projectId}` };
  } catch { return null; }
}
const enabled = () => !!parseDsn(settings().dsn);

function frames(stack) {
  return String(stack || '').split('\n').slice(1, 30).map((l) => {
    const m = l.match(/at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/);
    return m ? { function: m[1] || '<anonymous>', filename: m[2].replace(process.cwd(), ''), lineno: Number(m[3]), colno: Number(m[4]) } : null;
  }).filter(Boolean).reverse();
}

function envelope(err, where, d, now = new Date()) {
  const id = crypto.randomBytes(16).toString('hex');
  const event = {
    event_id: id, timestamp: now.getTime() / 1000, platform: 'node', level: 'error', server_name: 'my-travel-pass',
    environment: process.env.NODE_ENV || 'development',
    transaction: where || undefined,
    exception: { values: [{ type: (err && err.name) || 'Error', value: String((err && err.message) || err).slice(0, 500), stacktrace: { frames: frames(err && err.stack) } }] },
  };
  return [JSON.stringify({ event_id: id, sent_at: now.toISOString(), dsn: d.dsn }), JSON.stringify({ type: 'event' }), JSON.stringify(event)].join('\n');
}

// Never throws and never delays the response: reporting an error must not cause another one.
function capture(err, where, fetcher = fetchWithTimeout) {
  const d = parseDsn(settings().dsn);
  if (!d) return Promise.resolve({ skipped: true });
  return fetcher(d.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-sentry-envelope', 'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${d.key}, sentry_client=my-travel-pass/1.0` }, body: envelope(err, where, d) }, 8000, 'Error reporting')
    .then((r) => ({ ok: r.ok })).catch(() => ({ ok: false }));
}

async function ping() {
  if (!enabled()) throw Object.assign(new Error('Paste the DSN from your error-tracking project first'), { status: 400 });
  const r = await capture(new Error('Test error from Admin › Integrations (nothing is wrong)'), 'admin.test');
  if (!r.ok) throw Object.assign(new Error('The error-tracking service did not accept the test'), { status: 400 });
  return 'A test error was sent. It should appear in your error-tracking project within a minute.';
}

module.exports = { enabled, capture, ping, parseDsn, envelope };

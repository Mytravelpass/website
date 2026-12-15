'use strict';
/*
 * Customer notifications and outgoing webhooks.
 * Configure in Admin › Integrations: Email (Resend / SendGrid), SMS & WhatsApp (Twilio), Webhooks.
 * Everything here runs in the background with time limits: a slow email service never slows a booking.
 */
const crypto = require('crypto');
const config = require('../config');
const I = require('./integrations');
const { fetchWithTimeout } = require('./net');

const log = (...a) => console.log('[notify]', ...a);

async function sendEmail(to, subject, text) {
  const e = I.get('email');
  if (e.provider === 'none' || !e.apiKey || !e.from || !to) return { skipped: true };
  if (e.provider === 'resend') {
    const res = await fetchWithTimeout('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${e.apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: e.from, to: [to], subject, text }) }, 15000, 'The email service');
    if (!res.ok) throw new Error(`Email failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  } else if (e.provider === 'sendgrid') {
    const m = /<([^>]+)>/.exec(e.from);
    const from = m ? { email: m[1], name: e.from.split('<')[0].trim() } : { email: e.from };
    const res = await fetchWithTimeout('https://api.sendgrid.com/v3/mail/send', { method: 'POST', headers: { Authorization: `Bearer ${e.apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ personalizations: [{ to: [{ email: to }] }], from, subject, content: [{ type: 'text/plain', value: text }] }) }, 15000, 'The email service');
    if (!res.ok) throw new Error(`Email failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  }
  return { sent: true };
}

function normalisePhone(p) {
  let d = String(p || '').replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (/^0\d{10}$/.test(d)) d = '+92' + d.slice(1); // Pakistani mobile written as 03xx…
  return /^\+\d{8,15}$/.test(d) ? d : null;
}

async function sendText(phone, text, channel) {
  const s = I.get('sms');
  const to = normalisePhone(phone);
  if (s.provider !== 'twilio' || !s.accountSid || !s.authToken || !to) return { skipped: true };
  const send = async (from, prefix) => {
    if (!from) return;
    const res = await fetchWithTimeout(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(s.accountSid)}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(`${s.accountSid}:${s.authToken}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: prefix + to, From: prefix + from.replace(/^whatsapp:/, ''), Body: text }),
    }, 15000, 'The SMS service');
    if (!res.ok) throw new Error(`Message failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  };
  const ch = channel || s.channel;
  if (ch === 'sms' || ch === 'both') await send(s.smsFrom, '');
  if (ch === 'whatsapp' || ch === 'both') await send(s.whatsappFrom, 'whatsapp:');
  return { sent: true };
}

async function postWebhook(event, data) {
  const w = I.get('webhooks');
  if (!w.url) return { skipped: true };
  const body = JSON.stringify({ event, data, sentAt: new Date().toISOString(), app: config.appName });
  const headers = { 'Content-Type': 'application/json', 'User-Agent': 'MyTravelPass-Webhooks/1.0', 'X-Event': event };
  if (w.secret) headers['X-Signature'] = crypto.createHmac('sha256', w.secret).update(body).digest('hex');
  const res = await fetchWithTimeout(w.url, { method: 'POST', headers, body }, 10000, 'The webhook receiver');
  if (!res.ok) throw new Error(`Webhook returned ${res.status}`);
  return { sent: true };
}

// Tell a customer about something. Never throws; never blocks the request that called it.
function notify(user, subject, message) {
  log(`to=${user?.email || user?.id} | ${subject} | ${message}`);
  if (!user) return;
  // No email, SMS or WhatsApp is sent to customers: everything they need is shown in the app and on the website
  // (My Bookings). The notice is kept in the server log for staff.
}

// Send an event to the configured webhook (CRM, accounting, automation tools).
function emit(event, data) {
  setImmediate(() => postWebhook(event, data).catch((e) => log(`webhook ${event} error:`, e.message)));
}

// Alert the business owner/staff about something that needs their attention (e.g. a suspicious payment).
// Unlike notify() above, this does send email — the "no contact" rule in CLAUDE.md is about customers, not staff.
// Never throws and never blocks the request that triggered it; if no email provider is configured, it is a no-op.
function notifyAdmin(subject, message) {
  log(`ADMIN ALERT: ${subject} | ${message}`);
  setImmediate(() => sendEmail(config.admin.email, subject, message).catch((e) => log('admin alert email error:', e.message)));
}

module.exports = { notify, notifyAdmin, emit, sendEmail, sendText, postWebhook };

// The security check shown on sign-up, sign-in and the partner and job application forms, when bot protection is
// switched on in Admin › Integrations › Security. When it is off (and on the preview website) nothing is added.
import { state } from './api.js';

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading = null;
const load = () => loading || (loading = new Promise((resolve, reject) => {
  const s = document.createElement('script');
  s.src = SRC; s.async = true;
  s.onload = resolve;
  s.onerror = () => { loading = null; reject(new Error('The security check could not be loaded. Please check your connection and try again.')); };
  document.head.appendChild(s);
}));

// The first screen is drawn before the site settings arrive, so wait briefly for them.
async function info() {
  for (let i = 0; i < 40 && !state.config; i++) await new Promise((r) => setTimeout(r, 100));
  return state.config?.botCheck || null;
}

// Adds the check just above the form's submit button. Safe to call on every redraw.
export async function mount(form) {
  const cfg = await info();
  if (!cfg?.siteKey || !form.isConnected) return;
  const box = document.createElement('div');
  box.className = 'botcheck';
  const submit = form.querySelector('[type=submit]');
  submit.parentNode.insertBefore(box, submit);
  try {
    await load();
    form._botId = window.turnstile.render(box, {
      sitekey: cfg.siteKey,
      callback: (t) => { form._botToken = t; },
      'expired-callback': () => { form._botToken = ''; },
      'error-callback': () => { form._botToken = ''; },
    });
  } catch (e) { box.textContent = e.message; }
}

export const token = (form) => form._botToken || '';

// A check can be used once, so ask for a fresh one after every attempt.
export function reset(form) {
  form._botToken = '';
  if (form._botId != null && window.turnstile) window.turnstile.reset(form._botId);
}

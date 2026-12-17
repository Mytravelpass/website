// Order alerts for the staff portal. While a staff member has the site open, work that needs a person (a paid visa, a paid flight to ticket,
// a bank slip to check...) appears in a bar at the top and rings until they open it or silence it. Everyone in the department hears it;
// once someone starts work the item leaves the list and the ringing stops for the others. Removed from the public website build with Admin.
import { api } from '../api.js';
import { esc } from '../ui.js';

const POLL_MS = 8000, RING_MS = 2600, RING_MAX_MS = 3 * 60 * 1000;
const KEY_ON = 'tp_alert_sound', KEY_DONE = 'tp_alert_done';
let timer = null, ringTimer = null, ringStart = 0, ctx = null, items = [], bar = null, baseTitle = '';

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };
const soundOn = () => read(KEY_ON, false) === true;

// A telephone-style double ring, made with the browser's own audio (no sound file)
function ringOnce() {
  if (!ctx || ctx.state !== 'running') return;
  const t0 = ctx.currentTime;
  [0, 0.45].forEach((off) => {
    for (let i = 0; i < 6; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = i % 2 ? 880 : 660;
      const t = t0 + off + i * 0.065;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.28, t + 0.01); g.gain.linearRampToValueAtTime(0, t + 0.06);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.07);
    }
  });
}
function startRing() {
  if (ringTimer || !soundOn()) return;
  ringStart = Date.now(); ringOnce();
  ringTimer = setInterval(() => { if (Date.now() - ringStart > RING_MAX_MS) stopRing(); else ringOnce(); }, RING_MS);
}
function stopRing() { clearInterval(ringTimer); ringTimer = null; }

async function enableSound() {
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); await ctx.resume(); } catch { return false; }
  write(KEY_ON, true);
  if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* ignore */ } }
  ringOnce();
  return true;
}

const pending = () => { const done = new Set(read(KEY_DONE, [])); return items.filter((i) => !done.has(i.key)); };
function acknowledge(keys) {
  const done = new Set(read(KEY_DONE, [])); keys.forEach((k) => done.add(k));
  const live = new Set(items.map((i) => i.key)); write(KEY_DONE, [...done].filter((k) => live.has(k)));
}

function draw() {
  if (!bar) { bar = document.createElement('div'); bar.id = 'alert-bar'; bar.setAttribute('role', 'alert'); document.body.prepend(bar); }
  const p = pending();
  const ringing = p.length > 0;
  document.title = ringing ? `(${p.length}) New work · ${baseTitle}` : baseTitle;
  if (!p.length && soundOn()) { bar.hidden = true; stopRing(); return; }
  bar.hidden = false;
  bar.className = ringing ? 'alert-bar alert-live' : 'alert-bar';
  const first = p[0];
  bar.innerHTML = `<div class="alert-in">
    ${first ? `<div class="alert-text"><strong>${esc(first.label)}</strong>${p.length > 1 ? `<small>and ${p.length - 1} more waiting</small>` : ''}${soundOn() && ctx && ctx.state !== 'running' ? '<small>Touch the page once to allow the ring</small>' : ''}</div>
      <div class="alert-actions"><a class="btn btn-primary btn-sm" href="#${esc(first.link)}" data-open="${esc(first.key)}">Open</a><button class="btn btn-ghost btn-sm" data-silence>Silence</button></div>`
      : `<div class="alert-text"><strong>Order sound is off</strong><small>Turn it on so new work rings on this computer.</small></div>`}
    ${soundOn() ? '' : '<div class="alert-actions"><button class="btn btn-primary btn-sm" data-enable>Turn on sound</button></div>'}</div>`;
  if (ringing) startRing(); else stopRing();
}

function notify(fresh) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !fresh.length) return;
  try { const n = new Notification(fresh[0].label, { body: fresh.length > 1 ? `and ${fresh.length - 1} more` : 'My Travel Pass', tag: 'tp-work' }); n.onclick = () => { window.focus(); location.hash = fresh[0].link; n.close(); }; } catch { /* ignore */ }
}

async function poll() {
  try {
    const { items: next } = await api('/api/admin/alerts');
    const done = new Set(read(KEY_DONE, [])), before = new Set(items.map((i) => i.key));
    items = next;
    notify(next.filter((i) => !before.has(i.key) && !done.has(i.key)));
    draw();
  } catch { /* offline or signed out: try again next time */ }
}

// Browsers keep sound locked after a page reload until the person touches the page once
document.addEventListener('pointerdown', () => { if (ctx && ctx.state === 'suspended') ctx.resume().then(draw); }, { capture: true });
document.addEventListener('click', (e) => {
  if (!bar || !bar.contains(e.target)) return;
  if (e.target.closest('[data-enable]')) enableSound().then(draw);
  else if (e.target.closest('[data-silence]')) { acknowledge(pending().map((i) => i.key)); stopRing(); draw(); }
  else if (e.target.closest('[data-open]')) { acknowledge([e.target.closest('[data-open]').dataset.open]); stopRing(); setTimeout(draw, 0); }
});

// Called whenever the signed-in person changes. Only staff and administrators get alerts.
export function sync(user) {
  const staff = user && ['staff', 'admin'].includes(user.role);
  if (!staff) { clearInterval(timer); timer = null; stopRing(); if (bar) bar.hidden = true; return; }
  if (timer) return;
  baseTitle = document.title.replace(/^\(\d+\) New work · /, '');
  if (soundOn()) { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); } catch { /* ignore */ } }
  poll(); timer = setInterval(poll, POLL_MS);
}

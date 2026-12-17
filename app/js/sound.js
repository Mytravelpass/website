// Short sound effects for key feedback moments: payment success/failure, other confirmations, and a soft
// tap on primary buttons. The clips are small synthesized tones made for this project (no license needed,
// no network fetch), in app/sounds/. Sounds only ever play as the direct result of something the visitor just
// did (a click, a submitted form, a payment result) — never on page load or in the background.
const FILES = {
  success: 'sounds/success.wav',
  error: 'sounds/error.wav',
  notification: 'sounds/notification.wav',
  click: 'sounds/click.wav',
};
const cache = {};

export const soundsOn = () => { try { return localStorage.getItem('mtp.sound') !== 'off'; } catch { return true; } };
export function setSoundsOn(on) { try { localStorage.setItem('mtp.sound', on ? 'on' : 'off'); } catch {} }

export function playSound(name) {
  if (!soundsOn()) return;
  const src = FILES[name];
  if (!src) return;
  try {
    let a = cache[name];
    if (!a) { a = new Audio(src); a.preload = 'auto'; cache[name] = a; }
    a.currentTime = 0;
    a.play().catch(() => {}); // autoplay can be blocked before the visitor has interacted with the page; fail silently
  } catch {}
}

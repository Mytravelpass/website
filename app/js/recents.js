// "Recently searched" memory, per device. Pure localStorage - nothing is sent anywhere, no account
// needed, so this works the same in preview mode as it will once live booking is on.
const MAX = 5;
const key = (kind) => `mtp.recent.${kind}`;

export function addRecent(kind, entry) {
  try {
    const list = getRecents(kind).filter((e) => e.label !== entry.label);
    list.unshift({ ...entry, at: Date.now() });
    localStorage.setItem(key(kind), JSON.stringify(list.slice(0, MAX)));
  } catch { /* storage unavailable or full: recents are a nicety, never required */ }
}

export function getRecents(kind) {
  try { return JSON.parse(localStorage.getItem(key(kind)) || '[]'); } catch { return []; }
}

export function clearRecents(kind) {
  try { localStorage.removeItem(key(kind)); } catch { /* ignore */ }
}

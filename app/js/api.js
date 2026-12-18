// Talks to the server. Every request has a time limit, safe requests retry once,
// and offline / slow-network cases return a clear message instead of hanging.
import { API_BASE } from './config.js';

const TOKEN_KEY = 'tp_token';
const store = {
  get() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {} },
};

export const state = { user: null, config: null };

const DEFAULT_TIMEOUT = 20000;   // 20 s for normal requests
const SLOW_TIMEOUT = 60000;      // airline search, pricing and booking can take longer
const SLOW = /\/api\/(flights|bookings$|payments$|packages\/search|hotels\/search)/;
const inflight = new Map();      // identical GETs share one request

function friendly(err, timedOut) {
  if (timedOut) return 'The request is taking longer than expected. Please check your connection and try again.';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'No internet connection detected. Please reconnect and try again.';
  return 'The service is currently unreachable. Please check your connection and try again.';
}

async function once(path, { method, body, timeout, signal }) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = store.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeout);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    let res;
    try {
      res = await fetch(API_BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, credentials: 'include', signal: ctrl.signal });
    } catch (e) {
      if (signal?.aborted) throw Object.assign(new Error('Cancelled'), { cancelled: true });
      throw Object.assign(new Error(friendly(e, timedOut)), { network: true });
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && state.user) { state.user = null; store.set(null); }
    if (!res.ok) throw Object.assign(new Error(data.error || `The request could not be completed (error ${res.status}). Please try again.`), { status: res.status });
    return data;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function api(path, { method = 'GET', body, signal, timeout } = {}) {
  const t = timeout || (SLOW.test(path) ? SLOW_TIMEOUT : DEFAULT_TIMEOUT);
  if (method === 'GET' && !signal) {
    const key = path + '|' + (store.get() || '');
    if (inflight.has(key)) return inflight.get(key);
    const p = (async () => {
      try { return await once(path, { method, timeout: t }); }
      catch (e) {
        // one quiet retry for read-only requests after a network hiccup or server error
        if (e.network || e.status >= 500) { await new Promise((r) => setTimeout(r, 800)); return once(path, { method, timeout: t }); }
        throw e;
      }
    })().finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  }
  return once(path, { method, body, timeout: t, signal });
}

// Document downloads need auth: fetch as a blob and open it
export async function openFile(path) {
  const token = store.get();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(API_BASE + path, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include', signal: ctrl.signal });
    if (!res.ok) throw new Error('Could not open the file');
    const url = URL.createObjectURL(await res.blob());
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'The file is taking too long to open. Please try again.' : e.message);
  } finally { clearTimeout(timer); }
}

// Saves a protected file (e.g. a backup) to the device
export async function downloadFile(path, filename) {
  const token = store.get();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 120000);
  try {
    const res = await fetch(API_BASE + path, { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include', signal: ctrl.signal });
    if (!res.ok) throw new Error('The download could not be completed. Please try again.');
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'The download is taking too long. Please try again.' : e.message);
  } finally { clearTimeout(timer); }
}

export async function loadSession() {
  const [cfg, me] = await Promise.all([api('/api/config'), api('/api/me').catch(() => ({ user: null }))]);
  state.config = cfg;
  state.user = me.user;
}

export async function login(email, password, code, botToken) {
  const d = await api('/api/auth/login', { method: 'POST', body: { email, password, code, botToken } });
  if (d.mfaRequired) { const e = new Error('Enter the 6-digit code from your authenticator app.'); e.mfaRequired = true; throw e; }
  store.set(d.token); state.user = d.user; return d.user;
}
export async function register(data) {
  const d = await api('/api/auth/register', { method: 'POST', body: data });
  store.set(d.token); state.user = d.user; return d.user;
}
export async function logout() {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  store.set(null); state.user = null;
}
export function setToken(t) { store.set(t); }

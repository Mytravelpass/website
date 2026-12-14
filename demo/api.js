import { API_BASE } from './config.js';
import { handle, demoFile } from './demo-server.js';

const TOKEN_KEY = 'tp_token';
const store = {
  get() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {} },
};

export const state = { user: null, config: null };

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = store.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  // Online demo: answered inside the browser instead of by the server
  await new Promise((r) => setTimeout(r, 250));
  try {
    return handle(method, path, body, token);
  } catch (err) {
    if (err.status === 401 && state.user) { state.user = null; store.set(null); }
    const e = new Error(err.message || 'Something went wrong'); e.status = err.status || 500; throw e;
  }
}

export const fileUrl = (path) => API_BASE + path;
// Document downloads need auth: fetch as a blob and open it
export async function openFile(path) {
  const f = demoFile(path);
  if (!f || f.missing) throw new Error('In the demo, files are only kept until you reload the page');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-backdrop open';
  const src = `data:${f.mime};base64,${f.data}`;
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="sheet-close" aria-label="Close">×</button><h3></h3>${f.mime.startsWith('image/') ? `<img src="${src}" alt="" style="max-width:100%;border-radius:12px">` : '<p class="muted">PDF preview is not available in the demo. In the real app it opens in a new tab.</p>'}</div>`;
  wrap.querySelector('h3').textContent = f.filename;
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.classList.contains('sheet-close')) wrap.remove(); });
  document.body.appendChild(wrap);
}

export async function downloadFile() {
  throw new Error('Backups are available on your own server. This online demo keeps data only in your browser.');
}

export async function loadSession() {
  const [cfg, me] = await Promise.all([api('/api/config'), api('/api/me').catch(() => ({ user: null }))]);
  state.config = cfg;
  state.user = me.user;
}

export async function login(email, password) {
  const d = await api('/api/auth/login', { method: 'POST', body: { email, password } });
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

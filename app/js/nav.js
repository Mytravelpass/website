export function go(path, { replace = false } = {}) {
  if (replace) location.replace('#' + path); else location.hash = path;
}
export const authChanged = () => window.dispatchEvent(new Event('tp:auth'));
// Sends the user to sign in, then back to where they were
export const needLogin = () => go(`/login?next=${encodeURIComponent(location.hash.slice(1) || '/')}`);

import { icon } from '../icons.js';
import { api, state, login as doLogin, register as doRegister, logout, setToken } from '../api.js';
import { $, esc, toast, busy, formData, confirmSheet, sheet, crumbs } from '../ui.js';
import { go, authChanged } from '../nav.js';

export async function login(view, _p, q) {
  const next = q.get('next') || '/';
  if (state.user) return go(next, { replace: true });
  let mode = q.get('mode') === 'register' ? 'register' : 'login';
  const draw = () => {
    view.innerHTML = `<div class="page narrow auth">
      <div class="auth-brand"><div class="auth-logo"><span class="wordmark wm-xl"><span class="wm-my">my</span><span class="wm-travel">travel</span><span class="wm-pass">pass</span></span></div><h1>${mode === 'login' ? 'Account Login' : 'Account Registration'}</h1><p class="muted">${mode === 'login' ? 'Please log in to make and manage your bookings.' : 'Please complete the form below to register.'}</p></div>
      <form class="card" id="auth" novalidate>
        ${mode === 'register' ? `<label class="field"><small>Full Name</small><input name="name" autocomplete="name" required></label>
        <label class="field"><small>Mobile Number</small><input type="tel" name="phone" autocomplete="tel" placeholder="+92 300 1234567"></label>` : ''}
        <label class="field"><small>Email Address</small><input type="email" name="email" autocomplete="email" required></label>
        <label class="field"><small>Password</small><input type="password" name="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" minlength="8" required></label>
        <button class="btn btn-primary btn-lg block" type="submit">${mode === 'login' ? 'Log In' : 'Register'}</button>
        ${mode === 'register' ? '<p class="muted small center">By registering, you agree to the <a href="privacy.html" target="_blank">Privacy Policy</a>.</p>' : ''}
      </form>
      <p class="center">${mode === 'login' ? 'Not yet registered?' : 'Already registered?'} <button class="link" id="switch">${mode === 'login' ? 'Register now' : 'Log in'}</button></p>
    </div>`;
    $('#switch', view).onclick = () => { mode = mode === 'login' ? 'register' : 'login'; draw(); };
    $('#auth', view).addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = formData(e.target);
      await busy(e.submitter, async () => {
        try {
          if (mode === 'login') await doLogin(f.email, f.password); else await doRegister(f);
          authChanged();
          toast(`Welcome, ${state.user.name}.`, 'success');
          go(next, { replace: true });
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  };
  draw();
}

export async function page(view) {
  if (!state.user) return go('/login?next=/account', { replace: true });
  const u = state.user;
  const sup = state.config?.support || {};
  const staff = ['staff', 'admin'].includes(u.role);
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['My Account']])}
    <div class="profile"><div class="avatar">${esc(u.name.slice(0, 1).toUpperCase())}</div><div><h2>${esc(u.name)}</h2><small class="muted">${esc(u.email)}</small></div></div>
    ${staff ? `<a class="card menu-item highlight" href="#/admin"><span class="mi mi-gray">${icon('sliders')}</span><strong>Administration</strong><span class="chev">›</span></a>` : ''}
    <div class="card menu">
      <a class="menu-item" href="#/trips"><span class="mi mi-blue">${icon('suitcase')}</span>My Bookings<span class="chev">›</span></a>
      <button class="menu-item" id="edit"><span class="mi mi-gray">${icon('person')}</span>Personal Information<span class="chev">›</span></button>
      <button class="menu-item" id="pw"><span class="mi mi-orange">${icon('key')}</span>Change Password<span class="chev">›</span></button>
    </div>
    ${(sup.phone || sup.whatsapp || sup.email) ? `<div class="card menu"><h4 class="menu-title">Assistance</h4>
      ${sup.whatsapp ? `<a class="menu-item" href="https://wa.me/${esc(sup.whatsapp.replace(/\D/g, ''))}" target="_blank" rel="noopener"><span class="mi mi-green">${icon('chat')}</span>WhatsApp<span class="chev">›</span></a>` : ''}
      ${sup.phone ? `<a class="menu-item" href="tel:${esc(sup.phone)}"><span class="mi mi-green">${icon('phone')}</span>${esc(sup.phone)}<span class="chev">›</span></a>` : ''}
      ${sup.email ? `<a class="menu-item" href="mailto:${esc(sup.email)}"><span class="mi mi-blue">${icon('mail')}</span>${esc(sup.email)}<span class="chev">›</span></a>` : ''}</div>` : ''}
    <div class="card menu">
      <a class="menu-item" href="privacy.html" target="_blank"><span class="mi mi-gray">${icon('doc')}</span>Privacy Policy<span class="chev">›</span></a>
      <button class="menu-item" id="logout"><span class="mi mi-gray">${icon('logout')}</span>Log Out</button>
      <button class="menu-item danger" id="delete"><span class="mi mi-red">${icon('trash')}</span>Close Account</button>
    </div>
  </div>`;

  $('#logout', view).onclick = async () => { await logout(); authChanged(); go('/'); };
  $('#edit', view).onclick = () => {
    const s = sheet(`<h3>Personal Information</h3><form><label class="field"><small>Full Name</small><input name="name" value="${esc(u.name)}" required></label>
      <label class="field"><small>Mobile Number</small><input name="phone" type="tel" value="${esc(u.phone || '')}"></label><button class="btn btn-primary block">Save Changes</button></form>`);
    $('form', s.el).addEventListener('submit', async (e) => {
      e.preventDefault();
      await busy(e.submitter, async () => {
        try { const { user } = await api('/api/me', { method: 'PATCH', body: formData(e.target) }); state.user = user; authChanged(); s.close(); page(view); toast('Changes saved successfully.', 'success'); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
  };
  $('#pw', view).onclick = () => {
    const s = sheet(`<h3>Change Password</h3><form><label class="field"><small>Current Password</small><input type="password" name="currentPassword" autocomplete="current-password" required></label>
      <label class="field"><small>New Password (minimum 8 characters)</small><input type="password" name="newPassword" autocomplete="new-password" minlength="8" required></label><button class="btn btn-primary block">Update Password</button></form>`);
    $('form', s.el).addEventListener('submit', async (e) => {
      e.preventDefault();
      await busy(e.submitter, async () => {
        try { const d = await api('/api/me/password', { method: 'POST', body: formData(e.target) }); setToken(d.token); s.close(); toast('Password updated successfully.', 'success'); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
  };
  $('#delete', view).onclick = async () => {
    if (!(await confirmSheet('Are you sure you wish to close your account? Your personal information will be permanently removed. Booking and payment records are retained in anonymised form as required for accounting purposes.', { ok: 'Continue', danger: true }))) return;
    const s = sheet(`<h3>Password Verification Required</h3><form><label class="field"><small>Password</small><input type="password" name="password" required></label><button class="btn btn-danger block">Close Account Permanently</button></form>`);
    $('form', s.el).addEventListener('submit', async (e) => {
      e.preventDefault();
      await busy(e.submitter, async () => {
        try { await api('/api/me', { method: 'DELETE', body: formData(e.target) }); await logout(); authChanged(); s.close(); toast('Your account has been closed.'); go('/'); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
  };
}

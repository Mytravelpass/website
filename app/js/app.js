import { loadSession, state } from './api.js';
import { $, $$, esc, errorBox, toast, displayCurrency, enhanceDateFields } from './ui.js';
import { loadRegion } from './region.js';
import { go } from './nav.js';
import { playSound } from './sound.js';
import * as flights from './views/flights.js';
import * as visa from './views/visa.js';
import * as hotels from './views/hotels.js';
import * as insurance from './views/insurance.js';
import * as packages from './views/packages.js';
import * as transport from './views/transport.js';
import * as tourBuilder from './views/tour-builder.js';
import * as requirements from './views/requirements.js';
import * as help from './views/help.js';
import * as legal from './views/legal.js';
import * as news from './views/news.js';
import * as careers from './views/careers.js';
import * as partners from './views/partners.js';
import * as apiPartners from './views/api-partners.js';
import * as trips from './views/trips.js';
import * as account from './views/account.js';
import * as pay from './views/pay.js';
import * as admin from './views/admin.js';
import * as vendor from './views/vendor.js';
import * as alerts from './views/alerts.js';

// Hash routes: #/path/:param?query
const routes = [
  ['/', flights.home, 'home'], // the home page belongs to no section: nothing is lit in the menu
  ['/flights', flights.results, 'flights'],
  ['/flight/:id', flights.review, 'flights'],
  ['/booking/:ref', trips.booking, 'trips'],
  ['/hotels', hotels.home, 'hotels'],
  ['/hotels/results', hotels.results, 'hotels'],
  ['/hotel/:id', hotels.detail, 'hotels'],
  ['/hotel-rate/:id', hotels.review, 'hotels'],
  ['/hotel-booking/:ref', hotels.booking, 'trips'],
  ['/packages', tourBuilder.home, 'packages'],
  ['/packages/build', tourBuilder.build, 'packages'],
  ['/package/:id', packages.detail, 'packages'],
  ['/package-booking/:ref', packages.booking, 'trips'],
  ['/insurance', insurance.home, 'insurance'],
  ['/insurance/buy', insurance.buy, 'insurance'],
  ['/policy/:ref', insurance.policy, 'trips'],
  // Excursions, Transfers and eSIM, each category on its own page (paths match server/lib/transport-catalogue.js)
  ...['/things-to-do', '/tickets', '/excursions', '/attractions', '/events'].map((p) => [p, transport.home, 'activities']),
  ...['/cruises', '/ferry'].map((p) => [p, transport.home, 'cruises']),
  ['/rail', transport.home, 'rail'],
  ...['/bus', '/international-bus'].map((p) => [p, transport.home, 'buses']),
  ...['/getting-around', '/transport', '/car-rental', '/airport-transfers'].map((p) => [p, transport.home, 'transport']),
  ['/esim', transport.home, 'esim'],
  ['/tickets/book', transport.book, 'activities'],
  ['/ticket-booking/:ref', transport.booking, 'trips'],
  ['/requirements', requirements.page, 'requirements'],
  ['/news', news.page, 'news'],
  ['/careers', careers.list, 'careers'],
  ['/careers/:id', careers.detail, 'careers'],
  ['/partners', partners.list, 'partners'],
  ['/partners/:id', partners.detail, 'partners'],
  ['/api-partners', apiPartners.page, 'partners'],
  ['/help', help.page, 'help'],
  ['/legal', legal.index, 'help'],
  ['/legal/:slug', legal.page, 'help'],
  ['/visa', visa.list, 'visa'],
  ['/visa/:id', visa.detail, 'visa'],
  ['/visa/:id/university/:u', visa.universityDetail, 'visa'],
  ['/visa/:id/apply', visa.apply, 'visa'],
  ['/visa-app/:ref', visa.application, 'visa'],
  ['/trips', trips.list, 'trips'],
  ['/account', account.page, 'account'],
  ['/login', account.login, 'account'],
  ['/pay/:type/:ref', pay.checkout, 'trips'],
  ['/vendor', vendor.page, 'account'],
  ['/admin', admin.dashboard, 'account'],
  ['/admin/:section', admin.section, 'account'],
  ['/admin/:section/:ref', admin.item, 'account'],
];

function match(path) {
  for (const [pattern, fn, tab] of routes) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    const m = path.match(re);
    if (m) return { fn, tab, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}


let renderId = 0;
async function render() {
  const id = ++renderId;
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  const query = new URLSearchParams(qs || '');
  const m = match(path) || match('/');
  if (path.startsWith('/pay/visa/')) m.tab = 'visa';
  $$('.tabbar a, .topnav a').forEach((a) => a.classList.toggle('active', a.dataset.tab === m.tab));
  const here = raw === '/' || raw.startsWith('/?') ? '/' : raw;
  const section = { flights: '/flights', hotels: '/hotels', packages: '/packages', insurance: '/insurance', activities: '/things-to-do', transport: '/getting-around', esim: '/esim', cruises: '/cruises', rail: '/rail', buses: '/bus', requirements: '/requirements', news: '/news', careers: '/careers', partners: '/partners', trips: '/trips' }[m.tab];
  $$('.subnav a').forEach((a) => a.classList.toggle('active', !!a.dataset.sub && (a.dataset.sub === here || a.dataset.sub === section || (a.dataset.sub === '/visa' && /^\/visa(\/|$)/.test(path) && !raw.includes('tab=mine')))));
  // a title for each screen, for the browser tab, bookmarks and history
  {
    const app = state.config?.appName || 'My Travel Pass';
    const t = path === '/help' ? 'Help Centre' : path.startsWith('/legal') ? 'Legal and Policies' : path.startsWith('/packages') || path.startsWith('/package/') ? 'Make Your Tour' : { flights: 'Flights', hotels: 'Hotels', visa: 'Visa', insurance: 'Travel Insurance', activities: 'Excursions', transport: 'Transfers', esim: 'Travel eSIM', cruises: 'Cruises', rail: 'Rail Tickets', buses: 'Bus Tickets', requirements: 'Travel Requirements', news: 'Travel News', careers: 'Careers', partners: 'Partner With Us', trips: 'My Bookings', account: 'Account', admin: 'Admin' }[m.tab];
    // a section page (e.g. /visa/turkey/) keeps its own title on the screen it was made for
    if (document.documentElement.dataset.route !== path) document.title = t && path !== '/' ? `${t} | ${app}` : `${app} | Flights, Hotels, Make Your Tour, Visa and Insurance`;
  }
  { const mb = $('#nav-more-btn'); if (mb) { mb.setAttribute('aria-expanded', 'false'); if (document.activeElement?.closest?.('#nav-more-menu')) document.activeElement.blur(); mb.classList.toggle('active', !!$('#nav-more-menu a.active')); } } // the More menu closes on every move and is lit when one of its sections is open
  const view = $('#view');
  view.dataset.route = path;
  let redirect = null;
  const paint = async () => {
    try {
      await m.fn(view, m.params, query, () => id === renderId);
    } catch (e) {
      if (e.status === 401) { redirect = `/login?next=${encodeURIComponent(raw)}`; return; }
      view.innerHTML = `<div class="page">${errorBox(e.message)}<a class="btn btn-ghost" href="#/">Return to Home Page</a></div>`;
    }
  };
  // A soft cross-fade between screens where the browser supports it; skipped entirely (not just muted by CSS)
  // when the person asked for less motion, and never used to hide or delay anything - `paint()` runs the same either way.
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (document.startViewTransition && !reduceMotion) {
    const vt = document.startViewTransition(paint);
    vt.ready?.catch(() => {}); vt.updateCallbackDone?.catch(() => {});
    await vt.finished.catch(() => {});
  } else {
    await paint();
  }
  // Every screen has one main heading for screen readers and search engines: detail screens title themselves with an h2 in the results head.
  if (id === renderId && !view.querySelector('h1')) {
    const h = view.querySelector('.results-head h2');
    if (h) { h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '1'); }
  }
  if (redirect) return go(redirect, { replace: true });
  if (id === renderId) { enhanceDateFields(view); window.scrollTo(0, 0); }
}

function renderChrome() {
  const cp = $('#cur-pick');
  if (cp) {
    const rates = state.config?.fx?.rates || {};
    [...cp.options].forEach((o) => { o.hidden = o.value !== 'PKR' && !rates[o.value]; });
    cp.value = displayCurrency();
    if (!cp.dataset.wired) { cp.dataset.wired = '1'; cp.onchange = () => { try { localStorage.setItem('mtp.currency', cp.value); } catch { /* ignore */ } render(); }; }
  }
  if (state.config) $('#demo-banner').hidden = !state.config.demoMode; // only once the settings are known: hiding it first and showing it later pushed the whole page down
  const isStaff = ['staff', 'admin'].includes(state.user?.role);
  $$('[data-staff]').forEach((el) => { el.hidden = !isStaff; });
  alerts.sync(state.user);
  $('#account-label').textContent = state.user ? state.user.name.split(' ')[0] : 'Log In';
}
window.addEventListener('tp:auth', renderChrome);

function renderFooter() {
  $('#year').textContent = new Date().getFullYear();
  // No contact channels (email, WhatsApp, phone) or office address are shown anywhere in the app or on the website
  // Registered business details (from the server settings) and the non-affiliation notice
  const ag = state.config?.agency || {};
  const name = state.config?.appName || 'My Travel Pass';
  $('#footer-reg').innerHTML = [ag.name && `<strong>${esc(ag.name)}</strong>`, ag.licence && `<span>${esc(ag.licence)}</span>`, ag.duns && `<span>D-U-N-S Number ${esc(ag.duns)}</span>`].filter(Boolean).join('');
  $('#footer-reg').hidden = !(ag.name || ag.licence || ag.duns);
  $('#footer-owner').textContent = ag.name || name;
  $('#footer-notice').innerHTML = `<strong>Important Notice:</strong> ${esc(name)} is a private travel agency. It is not a government website and is not affiliated with any embassy, consulate or government department. Visa decisions are made solely by the issuing authorities.`;
}

// A soft tap on the main call-to-action buttons (search, proceed to pay, submit…), not on quiet/ghost buttons,
// tabs or filters, so it only ever marks a deliberate "go" action.
document.addEventListener('click', (e) => { if (e.target.closest('.btn-primary, .pill-main')) playSound('click'); });

// Safety net: an unexpected error shows a message instead of freezing the screen
window.addEventListener('error', (e) => { console.error(e.error || e.message); toast('An unexpected error has occurred. Please try again.', 'error'); });
// Country/hotel photos (art.js) carry a data-fallback illustration for when the real photo can't load - a slow
// connection, a blocked host, a 404. An <img> error event doesn't bubble, so this has to listen in the capture
// phase at the document level rather than on each image; the src/srcset check stops it firing twice for the
// same image once the fallback is in place.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.dataset.fallback || img.src === img.dataset.fallback) return;
  img.removeAttribute('srcset');
  img.removeAttribute('sizes');
  img.src = img.dataset.fallback;
}, true);
window.addEventListener('unhandledrejection', (e) => { if (e.reason?.cancelled || e.reason?.name === 'AbortError' || /ViewTransition|Transition was/i.test(e.reason?.message || '')) return; console.error(e.reason); toast(e.reason?.message || 'An unexpected error has occurred. Please try again.', 'error'); });

function connectivity() {
  const bar = $('#offline-banner');
  const update = () => { bar.hidden = navigator.onLine !== false; };
  window.addEventListener('online', () => { update(); toast('Connection restored.', 'success'); });
  window.addEventListener('offline', update);
  update();
}

// Session (config + login) and region (for the default airport, currency and what's shown first) used to be
// awaited before the very first screen was drawn, so every visit opened on a bare spinner for as long as those
// two network round trips took - up to 3 seconds in the worst case, for a page that is otherwise just local data
// (defaultSearch() etc. already fall back to sensible Pakistan-based defaults - region.js's `code` starts as 'PK'
// and every state.config?.xxx read already tolerates it being unset). So the first render now fires immediately,
// and this runs alongside it: refreshing the header/footer once session and region are in, and re-running render()
// only if the visitor is still on the screen they landed on (so a slower connection never overwrites a page they
// have already moved on from, or search-form fields they have already started filling in).
async function loadSessionAndRegion(initialHash) {
  // Try a few times before giving up, so a brief network blip at launch doesn't strand the user
  for (let attempt = 1; ; attempt++) {
    try { await loadSession(); break; } catch (e) {
      if (attempt >= 3) {
        if (location.hash === initialHash) {
          $('#view').innerHTML = `<div class="page narrow">${errorBox(e.message)}<button class="btn btn-primary" id="retry-start">Retry</button></div>`;
          $('#retry-start').onclick = () => location.reload();
        } else toast('Could not reach the server. Please check your connection.', 'error');
        return;
      }
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
  // the visitor's country (from their IP address, via the server): waits briefly, then carries on as Pakistan
  await Promise.race([loadRegion(), new Promise((r) => setTimeout(r, 3000))]);
  renderChrome();
  renderFooter();
  if (location.hash === initialHash) render();
}

async function start() {
  connectivity();
  // Safe before session/region resolve: both already use optional chaining and fall back to sane defaults.
  renderChrome();
  renderFooter();
  window.addEventListener('hashchange', render);
  const initialHash = location.hash;
  render();
  loadSessionAndRegion(initialHash);
  // While the browser is otherwise idle, quietly warm the caches that Excursions/Transfers/Cruises/Rail/Buses/eSIM
  // and Make Your Tour read from, so the first visit to any of them in this session opens without its own wait.
  (window.requestIdleCallback || ((fn) => setTimeout(fn, 1500)))(() => {
    transport.prefetch().catch(() => {});
    tourBuilder.prefetch().catch(() => {});
  });
  // Native app polish (only when packaged with Capacitor)
  const P = window.Capacitor?.Plugins;
  P?.SplashScreen?.hide?.();
  P?.StatusBar?.setStyle?.({ style: 'DARK' }).catch?.(() => {});
  P?.StatusBar?.setBackgroundColor?.({ color: '#0B2545' }).catch?.(() => {});
  // Offline support + "install this app" on the website. Skip inside the native iOS/Android wrapper,
  // which has no use for it and ships its own install story.
  if (!window.Capacitor && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
}

start();

// The "More" menu in the desktop header: opens on click or keyboard, closes on Escape, on a click elsewhere and on every move to another screen.
{
  const btn = document.getElementById('nav-more-btn');
  if (btn) {
    const set = (open) => btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.addEventListener('click', (e) => { e.stopPropagation(); set(btn.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('click', (e) => { if (!e.target.closest?.('#nav-more-menu')) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { set(false); btn.focus(); } });
  }
}

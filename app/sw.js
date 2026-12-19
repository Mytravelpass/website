// My Travel Pass - service worker.
// Zero dependencies, same hand-rolled style as the rest of the app. Scope: the whole site (registered at "/").
//
// What it does:
//  - Precaches the app shell (HTML entry, CSS, every JS module, logo/icons) so the app still opens with no
//    connection, and the existing in-app offline banner/handling (see app.js) takes it from there.
//  - Runtime-caches same-origin images, country photos and section pages (e.g. /visa/turkey/) the person has
//    actually visited, stale-while-revalidate, so a second visit is instant and still works offline.
//  - Never touches /api/* or anything that isn't a GET: booking, search and payment always go to the network,
//    live, and are never served or satisfied from a cache.
//
// Bump CACHE_VERSION whenever a deploy should force everyone's cached shell to refresh.
const CACHE_VERSION = 'v3';
const SHELL_CACHE = `mtp-shell-${CACHE_VERSION}`;
const RUNTIME_CACHE = `mtp-runtime-${CACHE_VERSION}`;

const SHELL_FILES = [
  './',
  'index.html',
  'offline.html',
  'manifest.webmanifest',
  'css/styles.css',
  'img/logo.png',
  'img/favicon-48.png',
  'img/apple-touch-icon.png',
  'img/icon-192.png',
  'img/icon-512.png',
  'js/boot.js',
  'js/app.js',
  'js/api.js',
  'js/art.js',
  'js/config.js',
  'js/icons.js',
  'js/landmarks.js',
  'js/nav.js',
  'js/recents.js',
  'js/ui.js',
  'js/views/account.js',
  'js/views/flights.js',
  'js/views/help.js',
  'js/views/hotels.js',
  'js/views/insurance.js',
  'js/views/packages.js',
  'js/views/requirements.js',
  'js/views/tour-builder.js',
  'js/views/trips.js',
  'js/views/visa.js',
  // Only exist on the real app, not the public preview build; precached when present, skipped when not.
  'js/views/admin.js',
  'js/views/pay.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // cache.addAll() fails whole-hog on a single 404 (e.g. admin.js/pay.js on the public build),
    // so add files one at a time and quietly skip whichever aren't there.
    await Promise.all(SHELL_FILES.map(async (url) => {
      try {
        const req = new Request(url, { cache: 'reload' });
        const res = await fetch(req);
        if (res.ok) await cache.put(url, res);
      } catch { /* offline install, or file genuinely missing: skip it */ }
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => n !== SHELL_CACHE && n !== RUNTIME_CACHE && (n.startsWith('mtp-shell-') || n.startsWith('mtp-runtime-')))
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

function isSameOrigin(url) {
  try { return new URL(url).origin === self.location.origin; } catch { return false; }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request).then((res) => {
    if (res && res.ok) cache.put(request, res.clone());
    return res;
  }).catch(() => null);
  return cached || (await network) || fetch(request);
}

// A page is always checked with the server before it is shown (`cache: 'no-cache'` = ask "has this changed?", a tiny
// answer when it has not). Without it the browser kept showing its saved copy of a page for up to 10 minutes after
// a new version was published, with the old clip and old layout, which looked as if nothing had been uploaded.
async function networkFirstNavigation(request) {
  try {
    const res = await fetch(request, { cache: 'no-cache' });
    if (res && res.ok) (await caches.open(SHELL_CACHE)).put(request, res.clone());
    return res;
  } catch {
    const shell = await caches.open(SHELL_CACHE);
    return (await shell.match(request))
      || (await shell.match('index.html'))
      || (await shell.match('offline.html'))
      || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return; // bookings, payments, writes: always straight to the network
  const url = new URL(request.url);
  if (!isSameOrigin(request.url)) return; // fonts, Unsplash, supplier logos: leave to the browser's own cache
  if (url.pathname.startsWith('/api/')) return; // live data only, never cached

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }
  if (/\.(?:css|js|png|jpg|jpeg|svg|webp|avif|woff2?)$/.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, url.pathname.startsWith('/img/') || url.pathname === '/css/styles.css' || url.pathname.startsWith('/js/') ? SHELL_CACHE : RUNTIME_CACHE));
  }
});

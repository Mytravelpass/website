// Section pages (e.g. /visa/united-arab-emirates/) carry their screen in data-route: open it when no screen is chosen yet.
(function () {
  var r = document.documentElement.getAttribute('data-route');
  if (r && !location.hash) history.replaceState(null, '', location.pathname + location.search + '#' + r);
})();
// Apply the Inter stylesheet without making the page wait for it (index.html only preloads it).
(function () {
  var pre = document.getElementById('font-css');
  if (!pre) return;
  var link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = pre.href;
  document.head.appendChild(link);
})();

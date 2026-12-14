// Section pages (e.g. /visa/united-arab-emirates/) carry their screen in data-route: open it when no screen is chosen yet.
(function () {
  var r = document.documentElement.getAttribute('data-route');
  if (r && !location.hash) history.replaceState(null, '', location.pathname + location.search + '#' + r);
})();

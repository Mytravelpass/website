# Demonstration website

Files used only by the demonstration version of the website, which runs entirely in the visitor's browser
(no server, sample data, test payments). It is published automatically on GitHub Pages.

- `api.js` replaces `app/js/api.js`: requests go to the in-browser stand-in server instead of the real one.
- `demo-server.js` is the in-browser stand-in for the server (same API, data kept in the browser's storage).
- `demo-data.js` holds sample airports, carriers, visa services and the Integrations screen layout.
  Run `npm run demo:data` after changing the server's catalogues to refresh it.

Everything else (all screens, styles and the Tour Packages planner) comes from `app/` and `server/`,
so a change to the app is a change to the website, the demonstration and the phone apps at the same time.

Build locally: `npm run demo` → `dist-demo/` (open `dist-demo/index.html` through any static web server).

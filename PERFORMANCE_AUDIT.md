# Performance Audit — First Pass

## What could be checked here

- **Static site build size**: `node scripts/build-demo.js --public dist-site` currently
  produces 298 files (grew from 297 earlier this session with the addition of Hungary as
  a genuinely new country page — China and Georgia already existed as generic visit-visa
  pages, so adding their student-visa listings didn't add new pages). No automated budget
  exists yet for total build size or per-page weight.
- **No runtime npm dependencies**: the server has none, which is a genuine performance and
  attack-surface advantage (nothing to audit for bloat or vulnerable transitive deps in
  production). The build toolchain (Playwright etc., used only for this QA pass) is not
  shipped.
- **Zero-dependency `node:sqlite`** with WAL mode and a 5s busy timeout already configured
  (`server/db.js`) — a reasonable default for a single-instance deployment; this won't
  scale past one writer process without moving to Postgres/MySQL, which the DB comment
  already anticipates ("the same tables map directly onto PostgreSQL/MySQL").

## Not done — needs tools or a real environment this sandbox doesn't have

- **No Lighthouse** (not installed, no network to install it) — no Core Web Vitals,
  no bundle/image-optimization audit beyond what CLAUDE.md already documents as policy
  (Unsplash photos, illustration fallbacks).
- **No load/concurrency testing** — no tool to simulate concurrent users against the
  local server, and doing so against a real supplier API would violate the "do not
  overwhelm live supplier APIs" instruction in any case (moot here since there are no
  live supplier credentials to call).
- **No production timing data** — there is no deployed instance to measure homepage,
  search, or checkout response times against real traffic or real network conditions.
- **No JavaScript bundle-size or memory/CPU profiling run** this pass.

## Recommendation

Before launch: run Lighthouse against the deployed Render instance once it exists (not
against this sandbox's local copy, which has no CDN/caching/TLS in front of it and would
give a misleading number either way), and do a basic concurrent-booking smoke test against
a staging deployment rather than this local sandbox.

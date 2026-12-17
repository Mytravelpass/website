// Layout check: overflow, clipped text, boxes that spill, edges that do not line up, stray spacing in text.
// Usage: node scripts/checks/layout.js 390,820,1440
// Needs the public build served locally first:  node scripts/build-demo.js --public dist-site && (cd dist-site && python3 -m http.server 8911)
// Uses Playwright (not a project dependency; install it where you run the checks).
const { chromium } = require('playwright');
const fs = require('fs');
const routes = ['/', '/flights', '/hotels', '/packages', '/packages/build', '/insurance', '/requirements', '/help', '/legal', '/legal/terms', '/legal/privacy', '/visa', '/visa?tab=immigration', '/visa/VISA_ID', '/visa/VISA_ID/apply',
  '/things-to-do', '/getting-around', '/transport', '/tickets', '/excursions', '/attractions', '/cruises', '/events', '/car-rental', '/airport-transfers', '/bus', '/international-bus', '/rail', '/ferry', '/esim',
  '/news', '/careers', '/careers/JOB_ID', '/partners', '/partners/travel-agents'];
const widths = (process.argv[2] || '390,820,1440').split(',').map(Number);
const only = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const ctx0 = await b.newContext(); const p0 = await ctx0.newPage();
  await p0.goto('http://localhost:8911/', { waitUntil: 'domcontentloaded' }); await p0.waitForTimeout(1500);
  const ids = await p0.evaluate(async () => { const m = await import('/js/demo-server.js'); const v = m.handle('GET', '/api/visa/products'); const c = m.handle('GET', '/api/careers/postings'); return { v: (v.products || v)[0].id, c: ((c.jobs || c.postings || c)[0] || {}).id || ((c.jobs || c.postings || c)[0] || {}).slug }; }).catch((e) => ({ err: String(e) }));
  console.log('ids', JSON.stringify(ids)); await ctx0.close();
  const out = [];
  for (const w of widths) {
    const ctx = await b.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, isMobile: w < 600, hasTouch: w < 600 });
    for (let r of routes) {
      r = r.replace('VISA_ID', ids.v).replace('JOB_ID', ids.c);
      if (only && !r.includes(only)) continue;
      const p = await ctx.newPage(); const errs = [];
      p.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
      await p.goto('http://localhost:8911/#' + r, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1300);
      const res = await p.evaluate(() => {
        const vw = document.documentElement.clientWidth; const R = (e) => e.getBoundingClientRect();
        const vis = (e) => { const b = R(e); const s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
        const inScroller = (e) => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (/(auto|scroll|hidden)/.test(s.overflowX)) return true; } return false; };
        const name = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
        const issues = [];
        if (document.documentElement.scrollWidth > vw + 1) issues.push('PAGE-OVERFLOW ' + document.documentElement.scrollWidth + '>' + vw);
        const all = [...document.querySelectorAll('main *, .topbar *, .subnav *, .site-footer *')].filter(vis);
        const seen = new Set();
        for (const e of all) {
          const b = R(e); const s = getComputedStyle(e);
          if ((b.right > vw + 1 || b.left < -1) && !inScroller(e) && s.position !== 'fixed') { const k = 'OFFSCREEN ' + name(e); if (!seen.has(k)) { seen.add(k); issues.push(k + ' ' + Math.round(b.left) + '..' + Math.round(b.right)); } }
          // child sticking out of its parent box
          const pe = e.parentElement; if (pe && vis(pe)) { const pb = R(pe); const ps = getComputedStyle(pe); if (ps.overflowX === 'visible' && s.position === 'static' && (b.right > pb.right + 2 || b.left < pb.left - 2) && b.width > 8 && !inScroller(e) && !parseFloat(s.marginLeft) < 0) { const k = 'SPILL ' + name(e) + ' out of ' + name(pe); if (!seen.has(k) && parseFloat(s.marginLeft) >= 0 && parseFloat(s.marginRight) >= 0) { seen.add(k); issues.push(k + ' by ' + Math.round(Math.max(b.right - pb.right, pb.left - b.left))); } } }
          // clipped text without ellipsis
          if (e.children.length === 0 && e.textContent.trim() && e.scrollWidth > e.clientWidth + 2 && s.overflowX === 'hidden' && s.textOverflow !== 'ellipsis' && e.clientWidth > 0 && !e.closest('.sr-only, .req-btn')) { const k = 'CLIPPED ' + name(e) + ' "' + e.textContent.trim().slice(0, 30) + '"'; if (!seen.has(k)) { seen.add(k); issues.push(k); } }
        }
        // overlapping siblings (text collisions)
        const tx = all.filter((e) => e.children.length === 0 && e.textContent.trim() && !['OPTION', 'PATH', 'SVG'].includes(e.tagName));
        // edges: direct blocks in the main column
        const col = []; const page = document.querySelector('main .page, main .page-overlap'); const tb = [...document.querySelectorAll('.topbar > *')].filter(vis)[0];
        const edge = (sel) => { const e = document.querySelector(sel); return e && vis(e) ? [Math.round(R(e).left), Math.round(R(e).right)] : null; };
        const edges = { logo: tb ? Math.round(R(tb).left) : null, hero: edge('main .hero'), heroText: (() => { const h = document.querySelector('main .hero h1'); return h && getComputedStyle(h).textAlign === 'center' ? null : edge('main .hero h1'); })(), page: null, kids: [] };
        document.querySelectorAll('main .page > *, main .page-overlap > *').forEach((k) => { if (vis(k)) { const b = R(k); edges.kids.push([name(k), Math.round(b.left), Math.round(b.right)]); } });
        document.querySelectorAll('main h1, main h2, main h3, main .section-head, main .results-head, main .inset-note, main .immi-count, main .chips, main .crumbs').forEach((k) => { if (!vis(k) || k.closest('.card, .hero, .ap-band, .ap-more, .ap-why, .sheet, .search-card, .offer, .service, .routes, .features, .how-steps, .pay-mc-grid, .tb-steps, .empty, .visa-group, .page.narrow, .admin, [class*=card]')) return; const b = R(k); edges.kids.push(['TXT ' + name(k), Math.round(b.left), Math.round(b.left)]); });
        // text
        const bad = []; const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
        while ((n = tw.nextNode())) { const pe = n.parentElement; if (!pe || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(pe.tagName) || !vis(pe)) continue; const t = n.textContent; if (!t.trim()) continue;
          const tests = [[/undefined|\bnull\b|NaN|\[object/, 'JS-LEAK'], [/\S {2,}\S/, 'DOUBLE-SPACE'], [/\s[,.;:!?](\s|$)/, 'SPACE-BEFORE-PUNCT'], [/\(\s|\s\)/, 'SPACE-IN-PARENS'], [/\S - \S/, 'SPACED-HYPHEN'], [/[,;:][A-Za-z]/, 'NO-SPACE-AFTER-PUNCT'], [/\.\.(?!\.)|,,/, 'DOUBLE-PUNCT'], [/\b(\w+) \1\b/i, 'REPEATED-WORD']];
          for (const [re, tag] of tests) if (re.test(t)) bad.push(tag + ': "' + t.trim().replace(/\s+/g, ' ').slice(0, 90) + '"'); }
        return { issues, edges, bad: [...new Set(bad)] };
      });
      const colL = res.edges.kids.filter((k) => !k[0].startsWith('TXT')).map((k) => k[1]); const colR = res.edges.kids.map((k) => k[2]);
      const mode = (a) => { const c = {}; a.forEach((x) => c[x] = (c[x] || 0) + 1); return +Object.entries(c).sort((x, y) => y[1] - x[1])[0]?.[0]; };
      const L = mode(colL), Rr = mode(colR); const edgeIssues = [];
      res.edges.kids.forEach(([n, l, rr]) => { if (Math.abs(l - L) > 1 && !/chips|immi-filter|ticket-cats|docs-card|apply-form/.test(n)) edgeIssues.push('EDGE-L ' + n + ' ' + l + ' vs ' + L); });
      if (res.edges.logo != null && colL.length && Math.abs(res.edges.logo - L) > 1) edgeIssues.push('EDGE logo ' + res.edges.logo + ' vs column ' + L);
      if (w < 600 && res.edges.hero && colL.length && Math.abs(res.edges.hero[0] - L) > 1) edgeIssues.push('EDGE hero ' + res.edges.hero[0] + ' vs column ' + L);
      // the page title starts on the same left edge as the cards below it
      if (res.edges.heroText && res.edges.hero && colL.length && Math.abs(res.edges.heroText[0] - L) > 1) edgeIssues.push('EDGE title ' + res.edges.heroText[0] + ' vs column ' + L);
      out.push({ w, r, issues: [...res.issues, ...edgeIssues, ...errs.map((e) => 'JS-ERROR ' + e)], bad: res.bad });
      if (process.env.SHOTS) await p.screenshot({ path: `/tmp/audit/${w}_${r.replace(/[^a-z0-9]+/gi, '_')}.jpg`, type: 'jpeg', quality: 55, fullPage: true });
      await p.close();
    }
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync('/tmp/audit/out.json', JSON.stringify(out, null, 1));
  const agg = {}; out.forEach((o) => o.issues.forEach((i) => { const k = o.w + ' ' + i.replace(/-?\d+\.\.-?\d+|by \d+|\d+ vs \d+/g, ''); (agg[k] = agg[k] || []).push(o.r + ' [' + i.slice(-18) + ']'); })); Object.entries(agg).forEach(([k, v]) => console.log(k, ' @' + v.length + ': ' + v.slice(0, 3).join(' ')));
  const texts = {}; out.forEach((o) => o.bad.forEach((t) => { (texts[t] = texts[t] || new Set()).add(o.r); }));
  console.log('--- TEXT'); Object.entries(texts).forEach(([t, s]) => console.log(t, ' @', [...s].slice(0, 2).join(' ')));
})();

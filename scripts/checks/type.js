// Typography check: text that is too small, too tight, too long a line, or oddly aligned.
// Usage: node scripts/checks/type.js
// Needs the public build served locally first:  node scripts/build-demo.js --public dist-site && (cd dist-site && python3 -m http.server 8911)
// Uses Playwright (not a project dependency; install it where you run the checks).
const { chromium } = require('playwright');
const routes = '/,/flights,/hotels,/packages,/insurance,/requirements,/help,/visa,/visa?tab=immigration,/visa/1,/visa/1/apply,/things-to-do,/getting-around,/cruises,/car-rental,/airport-transfers,/esim,/news,/careers,/careers/1,/partners,/partners/travel-agents'.split(',');
(async () => { const b = await chromium.launch(); const agg = {};
  for (const w of (process.env.WIDTHS || '1440,390').split(',').map(Number)) { const ctx = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 600 });
    for (const r of routes) { const p = await ctx.newPage(); await p.goto('http://localhost:8911/#' + r, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1400);
      const res = await p.evaluate(() => { const out = []; const vis = (e) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 1 && b.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
        const name = (e) => { let n = e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''); const pe = e.parentElement; if (pe) n = pe.tagName.toLowerCase() + (pe.className && typeof pe.className === 'string' ? '.' + pe.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' > ' + n; return n; };
        const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; const seen = new Set();
        while ((n = tw.nextNode())) { const e = n.parentElement; const t = n.textContent.trim(); if (!e || !t || seen.has(e) || ['SCRIPT', 'STYLE', 'OPTION'].includes(e.tagName) || !vis(e) || e.closest('.sr-only, .req-btn span')) continue; seen.add(e);
          const s = getComputedStyle(e); const fs = parseFloat(s.fontSize); const lh = s.lineHeight === 'normal' ? 1.2 : parseFloat(s.lineHeight) / fs; const ls = s.letterSpacing === 'normal' ? 0 : parseFloat(s.letterSpacing) / fs; const b = e.getBoundingClientRect(); const lines = Math.round(b.height / (lh * fs)); const cpl = t.length / Math.max(lines, 1);
          const k = name(e);
          if (fs < 12.5) out.push(['SMALL ' + fs.toFixed(1), k, t]);
          if (lines >= 2 && lh < 1.35 && fs < 24) out.push(['TIGHT-LH ' + lh.toFixed(2), k, t]);
          if (lines >= 2 && cpl > 95) out.push(['LONG-LINE ' + Math.round(cpl) + 'ch', k, t]);
          if (ls < -0.03) out.push(['TIGHT-TRACK ' + ls.toFixed(3), k, t]);
          if (fs > 52) out.push(['HUGE ' + fs, k, t]);
          if (lines >= 2 && (s.textAlign === 'center' || s.textAlign === 'right' || s.textAlign === 'justify' || s.textAlign === 'end')) out.push(['ALIGN ' + s.textAlign + ' x' + lines + ' lines', k, t]);
          if (s.textTransform === 'uppercase' && t.length > 28) out.push(['LONG-CAPS', k, t]);
          if (+s.fontWeight <= 300 && fs < 18) out.push(['LIGHT-WEIGHT ' + s.fontWeight, k, t]);
        } return out; });
      res.forEach(([tag, k, t]) => { const key = w + ' ' + tag.split(' ')[0] + ' ' + k; (agg[key] = agg[key] || { n: 0, tag, t, r: r }); agg[key].n++; });
      await p.close(); } await ctx.close(); }
  await b.close();
  Object.entries(agg).sort((a, b) => a[0].localeCompare(b[0])).forEach(([k, v]) => console.log(v.n + 'x ' + k.replace(/^(\d+) (\S+) /, '$1 ' + v.tag + ' | ') + ' | "' + v.t.slice(0, 40) + '" @' + v.r));
})();

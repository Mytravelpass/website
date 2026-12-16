// Text alignment check: where text starts inside each box, whether text sits in the middle of buttons, chips and fields,
// and whether the page title lines up with the text in the cards below it.
// Usage: node scripts/checks/align.js [widths]      (needs the public build served on port 8911, like the other checks)
const { chromium } = require('playwright');
const routes = (process.env.ROUTES || '/,/hotels,/packages,/insurance,/requirements,/help,/visa,/visa?tab=immigration,/visa/1,/visa/1/apply,/things-to-do,/getting-around,/car-rental,/cruises,/ferry,/rail,/bus,/esim,/news,/careers,/careers/1,/partners,/partners/travel-agents').split(',');
const widths = (process.argv[2] || '390,1440').split(',').map(Number);
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const w of widths) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 600, hasTouch: w < 600 });
    const agg = {}; const centre = {}; const hero = {};
    for (const r of routes) {
      const p = await ctx.newPage(); await p.goto('http://localhost:8911/#' + r, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1300);
      const res = await p.evaluate(() => {
        const R = (e) => e.getBoundingClientRect(); const cs = (e) => getComputedStyle(e);
        const vis = (e) => { const b = R(e), s = cs(e); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0'; };
        const sig = (e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).filter((c) => !/^(active|on|open|is-)/.test(c)).slice(0, 2).join('.') : '');
        const isBox = (e) => { const s = cs(e); const bg = s.backgroundColor; const hasBg = bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg); const hasBorder = parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderLeftWidth) > 0; const hasShadow = s.boxShadow && s.boxShadow !== 'none'; return (hasBg || hasBorder || hasShadow) && R(e).width > 30; };
        const boxOf = (e) => { for (let x = e; x && x.tagName !== 'MAIN' && x !== document.body; x = x.parentElement) if (isBox(x)) return x; return null; };
        const out = { insets: [], centre: [], hero: null };
        const root = document.querySelector('main'); const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
        while ((n = tw.nextNode())) {
          const pe = n.parentElement; if (!pe || !n.textContent.trim() || !vis(pe) || pe.closest('svg, option, .sr-only, select')) continue;
          const rg = document.createRange(); rg.selectNodeContents(n); const rects = [...rg.getClientRects()].filter((x) => x.width > 1); if (!rects.length) continue;
          const first = rects[0]; const last = rects[rects.length - 1]; const box = boxOf(pe); if (!box) continue; const bb = R(box); const s = cs(pe);
          if (bb.width > innerWidth * 0.98) continue;
          const small = bb.height <= 72 && rects.length === 1 && /^(a|button|span|label|strong|small|div)$/i.test(box.tagName) && !box.querySelector('input, select, textarea') && box.textContent.trim().length < 40;
          const align = /center/.test(s.textAlign) ? 'c' : /right|end/.test(s.textAlign) ? 'r' : 'l';
          // is anything to the left of this text inside the box (an icon, a number, another column)?
          const led = [...box.querySelectorAll('svg, img, .fi, .step-n, input[type=checkbox], input[type=radio]')].some((i) => { const ib = R(i); return ib.right <= first.left + 1 && ib.bottom > first.top && ib.top < first.bottom && ib.width > 0; });
          out.insets.push({ box: sig(box), l: Math.round(first.left - bb.left), r: Math.round(bb.right - Math.max(...rects.map((x) => x.right))), align, led, t: n.textContent.trim().slice(0, 28), bw: Math.round(bb.width) });
          if (small) { const kids = [...box.childNodes].filter((k) => (k.nodeType === 3 && k.textContent.trim()) || (k.nodeType === 1 && vis(k))); if (kids.length <= 3) { const top = first.top - bb.top, bot = bb.bottom - last.bottom; if (Math.abs(top - bot) > 3) out.centre.push({ box: sig(box), top: Math.round(top), bot: Math.round(bot), t: n.textContent.trim().slice(0, 24) }); } }
        }
        const h1 = root.querySelector('.hero h1'); const card = root.querySelector('.search-card, .page > .card, .page .card');
        if (h1 && card) { const rg = document.createRange(); rg.selectNodeContents(h1); const hl = rg.getClientRects()[0].left; const f = card.querySelector('small, strong, h2, h3, p, .chip, input'); let fl = null; if (f) { const fr = document.createRange(); fr.selectNodeContents(f); const rr = fr.getClientRects()[0]; fl = rr ? rr.left : R(f).left; } out.hero = { h1: Math.round(hl), cardEdge: Math.round(R(card).left), cardText: fl == null ? null : Math.round(fl) }; }
        return out;
      });
      for (const i of res.insets) { const k = i.box; const a = (agg[k] = agg[k] || { l: {}, r: {}, n: 0 }); a.n++; if (i.align === 'l' && !i.led) { (a.l[i.l] = a.l[i.l] || []).push(r + ' "' + i.t + '"'); } if (i.align === 'r') { (a.r[i.r] = a.r[i.r] || []).push(r + ' "' + i.t + '"'); } }
      for (const c of res.centre) { const k = c.box + ' top ' + c.top + ' / bottom ' + c.bot; (centre[k] = centre[k] || []).push(r + ' "' + c.t + '"'); }
      if (res.hero) hero[r] = res.hero;
      await p.close();
    }
    console.log(`\n===== ${w}px: where left-aligned text starts inside each kind of box (px from the box edge: how many) =====`);
    Object.entries(agg).filter(([, a]) => Object.keys(a.l).length > 1).sort((x, y) => y[1].n - x[1].n).forEach(([k, a]) => { const e = Object.entries(a.l).sort((x, y) => y[1].length - x[1].length); console.log(k.padEnd(34), e.map(([px, v]) => `${px}:${v.length}`).join('  '), ' e.g. ' + e.slice(1, 4).map(([px, v]) => `${px}→${v[0]}`).join(' | ')); });
    console.log(`--- ${w}px: text not in the middle of its button, chip or tag`);
    Object.entries(centre).forEach(([k, v]) => { bad++; console.log(k, ' @' + v.length, v[0]); });
    console.log(`--- ${w}px: page title against the first card below it (title text / card edge / card text)`);
    const hs = {}; Object.entries(hero).forEach(([r, h]) => { const k = `${h.h1} / ${h.cardEdge} / ${h.cardText}`; (hs[k] = hs[k] || []).push(r); }); Object.entries(hs).forEach(([k, v]) => console.log(k, ' @' + v.length, v.slice(0, 4).join(' ')));
    await ctx.close();
  }
  await b.close();
})();

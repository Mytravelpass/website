// Icon check: every icon inside a tile, badge or round button sits in the middle of it (the drawn shape, not just the SVG box).
// Usage: node scripts/checks/icons.js [widths]      (needs the public build served on port 8911, like the other checks)
const { chromium } = require('playwright');
const routes = (process.env.ROUTES || '/,/hotels,/packages,/insurance,/requirements,/help,/visa,/visa?tab=student,/visa/1,/things-to-do,/getting-around,/cruises,/esim,/rail,/news?tab=guide,/careers,/partners,/partners/travel-agents').split(',');
const widths = (process.argv[2] || '390,1440').split(',').map(Number);
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const w of widths) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 600, hasTouch: w < 600 }); const seen = {};
    for (const r of routes) {
      const p = await ctx.newPage(); await p.goto('http://localhost:8911/#' + r, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500);
      const res = await p.evaluate(() => {
        const out = []; const R = (e) => e.getBoundingClientRect();
        const sig = (e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
        // containers that hold nothing but one icon: icon tiles, round buttons, badges
        document.querySelectorAll('body svg').forEach((svg) => {
          const box = svg.parentElement; if (!box || box.children.length !== 1 || box.textContent.trim()) return;
          const bb = R(box); if (bb.width < 20 || bb.width > 72 || Math.abs(bb.width - bb.height) > 2 || R(svg).width === 0) return;
          const s = getComputedStyle(box); const hasBox = !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor) || s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) > 0; if (!hasBox) return;
          // the drawn shape: union of every drawn element's box, measured on screen
          let l = Infinity, t = Infinity, rr = -Infinity, bt = -Infinity; const sw = parseFloat(getComputedStyle(svg).strokeWidth) || 0; const sc = R(svg).width / (svg.viewBox.baseVal.width || 24);
          svg.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse').forEach((g) => { const gb = R(g); if (!gb.width && !gb.height) return; l = Math.min(l, gb.left); t = Math.min(t, gb.top); rr = Math.max(rr, gb.right); bt = Math.max(bt, gb.bottom); });
          if (l === Infinity) return;
          const dx = (l + rr) / 2 - (bb.left + bb.right) / 2, dy = (t + bt) / 2 - (bb.top + bb.bottom) / 2;
          const sx = (R(svg).left + R(svg).right) / 2 - (bb.left + bb.right) / 2, sy = (R(svg).top + R(svg).bottom) / 2 - (bb.top + bb.bottom) / 2;
          const d = [...svg.querySelectorAll('path')].map((x) => x.getAttribute('d') || '').join('').slice(0, 14);
          out.push({ box: sig(box.parentElement) + ' > ' + sig(box), size: Math.round(bb.width), dx: +dx.toFixed(1), dy: +dy.toFixed(1), sx: +sx.toFixed(1), sy: +sy.toFixed(1), icon: d });
        });
        return out;
      });
      for (const i of res) { const k = i.box + ' [' + i.icon + ']'; if (!seen[k]) seen[k] = { ...i, r }; }
      await p.close();
    }
    console.log(`\n===== ${w}px: icons more than 1px off the middle of their box (shape dx,dy / svg box dx,dy) =====`);
    Object.entries(seen).forEach(([k, i]) => { if (Math.abs(i.dx) > 1 || Math.abs(i.dy) > 1 || Math.abs(i.sx) > 0.6 || Math.abs(i.sy) > 0.6) { bad++; console.log(`${k}  size ${i.size}  shape ${i.dx},${i.dy}  svg ${i.sx},${i.sy}  @${i.r}`); } });
    console.log(`checked ${Object.keys(seen).length} icon boxes`);
    await ctx.close();
  }
  await b.close(); console.log(bad ? `\n${bad} icon(s) off centre` : '\nall icons centred');
})();

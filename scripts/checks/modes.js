// Flight search modes check: Return, One-Way and Multi-City at several widths. In every row the boxes share one height,
// dates fit beside the calendar icon, labels sit at the same place, and nothing scrolls sideways.
// Needs the public build served locally first:  node scripts/build-demo.js --public dist-site && (cd dist-site && python3 -m http.server 8911)
// Usage: node scripts/checks/modes.js [shots]
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const shots = process.argv[2] === 'shots';
  for (const w of [320, 360, 390, 430, 700, 760, 820, 960, 961, 980, 1000, 1001, 1100, 1280, 1440, 1920]) { const ctx = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 600, deviceScaleFactor: shots ? 1.5 : 1 }); const bad = [];
    for (const mode of [0, 1, 2]) { const p = await ctx.newPage(); await p.goto('http://localhost:8911/#/', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1300);
      await p.locator('.search-card .seg label').nth(mode).click(); await p.waitForTimeout(600);
      const o = await p.evaluate(() => { const out = []; const c = document.createElement('canvas').getContext('2d'); const card = document.querySelector('main .search-card');
        card.querySelectorAll('input[type=date]').forEach((i) => { if (!i.getBoundingClientRect().width) return; const cs = getComputedStyle(i); c.font = cs.fontWeight + ' ' + cs.fontSize + ' Inter'; const need = c.measureText('12/30/2026').width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 26; if (need > i.clientWidth) out.push('DATE needs ' + Math.round(need) + ' has ' + i.clientWidth + ' @' + cs.fontSize); });
        const boxes = [...card.querySelectorAll('.field-btn, label.field')].filter((x) => x.getBoundingClientRect().width); const rows = {};
        boxes.forEach((x) => { const r = x.getBoundingClientRect(); const k = Math.round((r.top + r.height / 2) / 14); (rows[k] = rows[k] || []).push([Math.round(r.top), Math.round(r.height)]); const sm = x.querySelector('small'); if (sm) { const d = Math.round(sm.getBoundingClientRect().top - r.top); const dx = Math.round(sm.getBoundingClientRect().left - r.left); if (d !== 9 || dx !== 14) out.push('LABEL at ' + d + ',' + dx + ' in ' + x.className.split(' ').slice(0, 2).join('.')); } });
        Object.values(rows).forEach((r) => { if (r.length > 1 && (new Set(r.map((x) => x[0])).size > 1 || new Set(r.map((x) => x[1])).size > 1)) out.push('UNEQUAL ROW ' + JSON.stringify(r)); });
        const codes = [...new Set([...card.querySelectorAll('.field-btn strong')].filter((x) => x.getBoundingClientRect().width).map((x) => getComputedStyle(x).fontSize))]; const dates = [...new Set([...card.querySelectorAll('input[type=date]')].filter((x) => x.getBoundingClientRect().width).map((x) => getComputedStyle(x).fontSize + '/' + getComputedStyle(x).fontWeight))];
        if (document.documentElement.scrollWidth > innerWidth) out.push('PAGE OVERFLOW'); return { out: [...new Set(out)], info: 'code ' + codes + ' date ' + dates }; });
      if (o.out.length) bad.push(['Return', 'One-Way', 'Multi-City'][mode] + ': ' + o.out.join('; ')); else if (w === 1440 || w === 390) bad.push('(' + ['Return', 'One-Way', 'Multi-City'][mode] + ' ok: ' + o.info + ')');
      if (shots && [390, 820, 1440].includes(w)) await (await p.$('main .search-card')).screenshot({ path: `/tmp/theme/mode_${w}_${mode}.jpg`, type: 'jpeg', quality: 80 });
      await p.close(); }
    console.log(w, bad.length ? bad.join(' | ') : 'ok'); await ctx.close(); }
  await b.close(); })();

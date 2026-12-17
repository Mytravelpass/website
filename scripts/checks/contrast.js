// Contrast check (WCAG AA) for every visible text, by page or by click-through flow (FLOWS=file.json).
// Usage: node scripts/checks/contrast.js   (WIDTHS=1440,390 ROUTES=/,/hotels optional)
// Needs the public build served locally first:  node scripts/build-demo.js --public dist-site && (cd dist-site && python3 -m http.server 8911)
// Uses Playwright (not a project dependency; install it where you run the checks).
const { chromium } = require('playwright'); const fs = require('fs');
const routes = (process.env.ROUTES || '/,/flights,/hotels,/packages,/insurance,/requirements,/help,/legal,/legal/terms,/legal/privacy,/visa,/visa?tab=immigration,/visa/1,/visa/1/apply,/things-to-do,/getting-around,/tickets,/excursions,/cruises,/car-rental,/airport-transfers,/international-bus,/esim,/news,/careers,/careers/1,/partners,/partners/travel-agents').split(',');
const base = process.env.BASE || 'http://localhost:8911';
const AUDIT = () => {
        const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const a = m[1].split(/[ ,/]+/).map(parseFloat); return [a[0], a[1], a[2], a[3] === undefined ? 1 : a[3]]; };
        const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
        const over = (top, bot) => { const a = top[3]; return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]; };
        const gradCol = (bi) => { const cs = [...bi.matchAll(/rgba?\([^)]+\)/g)].map((m) => parse(m[0])).filter(Boolean); if (!cs.length) return null; const n = cs.length; return [cs.reduce((s, c) => s + c[0], 0) / n, cs.reduce((s, c) => s + c[1], 0) / n, cs.reduce((s, c) => s + c[2], 0) / n, cs.reduce((s, c) => s + c[3], 0) / n]; };
        const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); const c = parse(s.backgroundColor); if (s.backgroundImage && s.backgroundImage.includes('gradient')) { const g = gradCol(s.backgroundImage); if (g) layers.push(g); } if (e.tagName === 'IMG' || (s.backgroundImage.includes('url(') && !e.matches('.hero, body, html'))) { layers.push(null); break; } if (c && c[3] > 0) layers.push(c); if (layers.length && layers[layers.length - 1] && layers[layers.length - 1][3] >= .99) break; }
          if (layers.includes(null)) return null; let col = [255, 255, 255, 1]; for (let i = layers.length - 1; i >= 0; i--) col = over(layers[i], col); return col; };
        const vis = (e) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 1 && b.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > .3; };
        const name = (e) => { let n = e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''); const pe = e.parentElement; if (pe) n = pe.tagName.toLowerCase() + (pe.className && typeof pe.className === 'string' ? '.' + pe.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' > ' + n; return n; };
        const bad = [], lights = []; const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; const seen = new Set();
        while ((n = tw.nextNode())) { const e = n.parentElement; if (!e || !n.textContent.trim() || seen.has(e) || ['SCRIPT', 'STYLE', 'OPTION', 'NOSCRIPT'].includes(e.tagName) || !vis(e) || e.closest('.sr-only')) continue; seen.add(e);
          const s = getComputedStyle(e); const fg0 = parse(s.color); const bg = bgOf(e); if (!fg0 || !bg) continue; const fg = over(fg0, bg); const L1 = lum(fg), L2 = lum(bg); const cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05); const big = parseFloat(s.fontSize) >= 18.5 || (parseFloat(s.fontSize) >= 14 && +s.fontWeight >= 700);
          if (cr < (big ? 3 : 4.5)) bad.push(name(e) + ' | ' + cr.toFixed(1) + ' | fg ' + fg.slice(0, 3).map(Math.round) + ' bg ' + bg.slice(0, 3).map(Math.round) + ' | "' + n.textContent.trim().slice(0, 24) + '"'); }
        for (const e of document.querySelectorAll('body *')) { if (!vis(e)) continue; const s = getComputedStyle(e); const c = parse(s.backgroundColor); const b = e.getBoundingClientRect(); let col = c && c[3] > .5 ? c : null; if (!col && s.backgroundImage.includes('gradient')) { const g = gradCol(s.backgroundImage); if (g && g[3] > .5) col = g; }
          if (col && lum(col) > .45 && b.width * b.height > 1500) lights.push(name(e) + ' | ' + col.slice(0, 3).map(Math.round) + ' | ' + Math.round(b.width) + 'x' + Math.round(b.height)); }
        return { bad, lights }; };
const AUTOFILL = () => { const set = (e, v) => { const d = Object.getOwnPropertyDescriptor(e.tagName === 'SELECT' ? HTMLSelectElement.prototype : e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value'); d.set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  document.querySelectorAll('#app input, #app select, #app textarea').forEach((e) => { if (e.offsetParent === null || e.disabled) return; const n = (e.name || e.id || '').toLowerCase(); const t = e.type;
    if (e.tagName === 'SELECT') { if (!e.value && e.options.length > 1) set(e, e.options[1].value); return; }
    if (t === 'checkbox') { if (!e.checked) e.click(); return; } if (t === 'radio' || t === 'file' || t === 'search' || t === 'hidden') return; if (e.value) return;
    if (t === 'email') set(e, 'traveller@example.com'); else if (t === 'tel') set(e, '+923001234567'); else if (t === 'date') set(e, /birth|dob/.test(n) ? '1990-05-12' : /expir/.test(n) ? '2031-05-12' : '2027-02-10'); else if (t === 'number') set(e, '1'); else if (/passport/.test(n)) set(e, 'AB1234567'); else set(e, 'Test Traveller'); }); };
(async () => { const b = await chromium.launch(); const agg = {}; const light = {};

  if (process.env.FLOWS) { const flows = JSON.parse(fs.readFileSync(process.env.FLOWS, 'utf8'));
    for (const w of (process.env.WIDTHS || '1440,390').split(',').map(Number)) { const ctx = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 600, hasTouch: w < 600, deviceScaleFactor: 1 }); if (process.env.TOKEN) await ctx.addInitScript((t) => { try { localStorage.setItem('tp_token', t); } catch {} }, process.env.TOKEN);
      for (const f of flows) { const p = await ctx.newPage(); await p.goto(base + '/#' + f.route, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1800); let i = 0;
        for (const st of [null, ...f.steps]) { if (st) { try { if (st === 'autofill') { for (const h of await p.$$('main input, main select, main textarea')) { try { if (!(await h.isVisible()) || !(await h.isEnabled())) continue; const info = await h.evaluate((e) => ({ tag: e.tagName, t: e.type, n: (e.name || e.id || '').toLowerCase(), v: e.value, opts: e.tagName === 'SELECT' ? [...e.options].map((o) => o.value) : [] , checked: e.checked }));
              if (info.tag === 'SELECT') { if (!info.v && info.opts.length > 1) await h.selectOption(info.opts[1]); continue; }
              if (info.t === 'checkbox') { if (!info.checked) await h.check(); continue; } if (['radio', 'file', 'search', 'hidden', 'submit', 'button'].includes(info.t) || info.v) continue;
              await h.fill(info.t === 'email' ? 'traveller@example.com' : info.t === 'tel' ? '+923001234567' : info.t === 'date' ? (/birth|dob/.test(info.n) ? '1990-05-12' : /expir/.test(info.n) ? '2031-05-12' : '2027-02-10') : info.t === 'number' ? '1' : /passport|number|cnic/.test(info.n) ? 'AB1234567' : 'Test Traveller'); } catch (e) {} } } else if (st.startsWith('js:')) await p.evaluate(st.slice(3)); else await p.locator(st).first().click({ timeout: 4000 }); } catch (e) { console.log('STEP FAILED', f.name, st, String(e).slice(0, 80)); } await p.waitForTimeout(1800); }
          const res = await p.evaluate(AUDIT); const tag = w + ' ' + f.name + '#' + i;
          res.bad.forEach((x) => { const k = x.split(' | ')[0]; (agg[k] = agg[k] || { n: 0, ex: x, r: new Set() }); agg[k].n++; agg[k].r.add(tag); });
          res.lights.forEach((x) => { const k = x.split(' | ')[0]; (light[k] = light[k] || { n: 0, ex: x, r: new Set() }); light[k].n++; light[k].r.add(tag); });
          await p.screenshot({ path: `/tmp/theme/flow_${w}_${f.name}_${i}.jpg`, type: 'jpeg', quality: 60 }); console.log('shot', tag, await p.evaluate(() => location.hash)); i++; }
        await p.close(); } await ctx.close(); } }
  else for (const w of (process.env.WIDTHS || '1440,390').split(',').map(Number)) { const ctx = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 600 }); if (process.env.TOKEN) await ctx.addInitScript((t) => { try { localStorage.setItem('tp_token', t); } catch {} }, process.env.TOKEN);
    for (const r of routes) { const p = await ctx.newPage(); await p.goto(base + '/#' + r, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(+process.env.WAIT || 1500);
      if (process.env.PRE) await p.evaluate(process.env.PRE).catch(() => {}), await p.waitForTimeout(900);
      const res = await p.evaluate(AUDIT);
      res.bad.forEach((x) => { const k = x.split(' | ')[0]; (agg[k] = agg[k] || { n: 0, ex: x, r: new Set() }); agg[k].n++; agg[k].r.add(w + r); });
      res.lights.forEach((x) => { const k = x.split(' | ')[0]; (light[k] = light[k] || { n: 0, ex: x, r: new Set() }); light[k].n++; light[k].r.add(w + r); });
      await p.close(); } await ctx.close(); }
  await b.close();
  console.log('=== LOW CONTRAST'); Object.values(agg).sort((a, b) => b.n - a.n).forEach((v) => console.log(v.n + 'x ' + v.ex + '  @' + [...v.r].slice(0, 2).join(' ')));
  console.log('=== LIGHT SURFACES'); Object.values(light).sort((a, b) => b.n - a.n).forEach((v) => console.log(v.n + 'x ' + v.ex + '  @' + [...v.r].slice(0, 2).join(' ')));
})();

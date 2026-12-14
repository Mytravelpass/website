// "Describe your trip": reads a sentence such as "7 days in Turkey for 2 adults and a child in April from Lahore"
// and fills in the Make Your Tour form. Runs entirely in the browser; nothing is sent anywhere.
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, twenty: 20 };
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const ALIASES = { uae: 'united arab emirates', dubai: 'dubai', emirates: 'united arab emirates', uk: 'united kingdom', britain: 'united kingdom', england: 'united kingdom', london: 'united kingdom',
  usa: 'united states', america: 'united states', 'new york': 'united states', turkiye: 'turkey', istanbul: 'turkey', ksa: 'saudi arabia', baku: 'azerbaijan',
  bangkok: 'thailand', phuket: 'thailand', 'kuala lumpur': 'malaysia', paris: 'france', bali: 'indonesia', doha: 'qatar', tokyo: 'japan', rome: 'italy' };
const n = (w) => (/^\d+$/.test(w) ? Number(w) : NUM[w]);
const NUMW = `(\\d+|${Object.keys(NUM).join('|')})`;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function parseTrip(text, { places = [], departures = [], today = new Date() } = {}) {
  const t = ` ${String(text || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ')} `;
  const out = {}, said = [];

  // destination: the longest place name mentioned (featured places, then countries, then common city names)
  const has = (name) => new RegExp(`\\s${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s`).test(t);
  const named = places.map((p) => ({ p, name: p.name.toLowerCase() })).filter((x) => has(x.name)).sort((a, b) => b.name.length - a.name.length)[0];
  if (named) { out.destination = named.p.key; said.push(named.p.name); } else {
    const alias = Object.keys(ALIASES).sort((a, b) => b.length - a.length).find((a) => has(a));
    const hit = alias && places.find((p) => p.name.toLowerCase() === ALIASES[alias]);
    if (hit) { out.destination = hit.key; said.push(hit.name); }
  }

  // how long
  let m;
  if ((m = t.match(new RegExp(`${NUMW}\\s*nights?`)))) out.nights = n(m[1]);
  else if ((m = t.match(new RegExp(`${NUMW}\\s*days?`)))) out.nights = Math.max(1, n(m[1]) - 1);
  else if ((m = t.match(new RegExp(`${NUMW}\\s*weeks?`)))) out.nights = n(m[1]) * 7;
  else if (/\s(a|one)\s+week\s|\sweek\s/.test(t)) out.nights = 7;
  else if (/\sfortnight\s/.test(t)) out.nights = 14;
  else if (/\sweekend\s/.test(t)) out.nights = 2;
  if (out.nights) { out.nights = Math.min(21, Math.max(2, out.nights)); said.push(`${out.nights} nights`); }

  // who
  if ((m = t.match(new RegExp(`${NUMW}\\s*(adults?|grown ?ups?)`)))) out.adults = n(m[1]);
  else if ((m = t.match(new RegExp(`family of ${NUMW}`)))) out.adults = Math.min(2, n(m[1]));
  else if ((m = t.match(new RegExp(`(for|with)\\s+${NUMW}\\s*(people|persons|travell?ers|of us|pax|friends)?\\s`)))) out.adults = n(m[2]);
  else if (/\s(couple|honeymoon|wife|husband|partner|two of us)\s/.test(t)) out.adults = 2;
  else if (/\s(solo|alone|just me|myself)\s/.test(t)) out.adults = 1;
  if ((m = t.match(new RegExp(`${NUMW}\\s*(kids?|children|child|sons?|daughters?)`)))) out.children = n(m[1]);
  else if (/\s(a|one)\s+(kid|child|son|daughter)\s/.test(t)) out.children = 1;
  if ((m = t.match(new RegExp(`family of ${NUMW}`))) && out.children == null) out.children = Math.max(0, n(m[1]) - (out.adults || 2));
  if (out.adults) out.adults = Math.min(9, Math.max(1, out.adults));
  if (out.children) out.children = Math.min(4, out.children);
  if (out.adults || out.children) said.push(`${out.adults || 1} adult${(out.adults || 1) > 1 ? 's' : ''}${out.children ? `, ${out.children} child${out.children > 1 ? 'ren' : ''}` : ''}`);

  // when: "12 march", "march 12", "in april", "next month"
  const day0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const future = (y, mo, d) => { let x = new Date(y, mo, d); if (x <= day0) x = new Date(y + 1, mo, d); return x; };
  const mi = MONTHS.findIndex((mo) => t.includes(` ${mo} `) || t.includes(` ${mo.slice(0, 3)} `));
  if (mi >= 0) {
    const name = MONTHS[mi], short = name.slice(0, 3);
    const dm = t.match(new RegExp(`(\\d{1,2})(st|nd|rd|th)?\\s+(of\\s+)?(${name}|${short})\\s`)) || t.match(new RegExp(`(${name}|${short})\\s+(\\d{1,2})(st|nd|rd|th)?\\s`));
    const d = dm ? Number(/^\d/.test(dm[1]) ? dm[1] : dm[2]) : 1;
    const when = future(today.getFullYear(), mi, d >= 1 && d <= 31 ? d : 1);
    out.startDate = iso(when); said.push(when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }));
  } else if (/\snext month\s/.test(t)) {
    const when = new Date(today.getFullYear(), today.getMonth() + 1, 1); out.startDate = iso(when); said.push(when.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }));
  }

  // leaving from
  const from = departures.find((d) => has(`from ${d.city.toLowerCase()}`) || has(`from ${d.code.toLowerCase()}`));
  if (from) { out.origin = from.code; said.push(`from ${from.city}`); }
  return { ...out, said };
}

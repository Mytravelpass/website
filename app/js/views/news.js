// Travel News (live feed, server-side cached), the Safe Travel Guide (static educational content),
// Country Facts (a Wikipedia summary, capital/languages/currency from REST Countries, population/GDP/life
// expectancy from the World Bank, and upcoming public holidays from Nager.Date - all free and keyless), and
// Picture of the Day (NASA's Astronomy Picture of the Day, just for fun).
import { icon } from '../icons.js';
import { api } from '../api.js';
import { $, $$, esc, dateTime, loading, empty, errorBox, COUNTRIES, countryOptions } from '../ui.js';

const KEY = 'tp_newstab';
function savedTab() { try { return sessionStorage.getItem(KEY) || 'news'; } catch { return 'news'; } }
const saveTab = (t) => { try { sessionStorage.setItem(KEY, t); } catch {} };

const GUIDE = [
  ['passport', 'Before You Go', [
    ['Carry printed copies of your documents', 'Keep printed copies of your passport, visa, return ticket, hotel booking and proof of funds in your hand luggage, separate from the originals. FIA and immigration staff may ask to see these, and a printed copy helps if your phone is lost or out of battery.'],
    ['Check entry rules for your destination', 'Visa validity, minimum passport validity (commonly six months), vaccination and customs rules vary by country and do change. Check the requirements for your specific destination before you travel, even if you have visited before.'],
    ['Take out travel insurance', 'Medical treatment abroad can be very costly, and some countries require proof of insurance before granting a visa. A policy that covers medical emergencies and repatriation is worth having even where it is not mandatory.'],
    ['Share your itinerary with family', 'Leave a copy of your flight and hotel details with someone at home, and agree on how you will check in with them during the trip.'],
  ]],
  ['globe', 'Respecting Local Laws and Customs', [
    ['Laws abroad can be very different from home', 'Some countries enforce rules that may surprise a visitor from Pakistan: strict penalties for alcohol, public behaviour, jaywalking, or even for overstaying a visa by a single day. Read a short guide to your destination’s laws before you travel — ignorance of the law is rarely accepted as an excuse.'],
    ['Dress modestly at religious and conservative sites', 'Cover your shoulders and knees when visiting mosques, temples and churches, and remove footwear where asked. In conservative countries, modest dress in public generally earns more respect than it costs in comfort.'],
    ['Photography is restricted in some places', 'Government buildings, military sites, airports and some religious sites often restrict photography. When in doubt, ask before you point a camera at a person or a building.'],
    ['Respect queues, schedules and personal space', 'Many countries expect strict queueing and punctuality. Arriving on time and waiting your turn, even when it feels unfamiliar, goes a long way toward a smooth trip.'],
  ]],
  ['chat', 'Representing Pakistan Well', [
    ['Every traveller is seen as a small ambassador', 'Fair or not, the way a handful of travellers behave shapes how an entire community is seen. Politeness, patience and honesty reflect well on everyone who travels after you.'],
    ['Keep your word on visas and bookings', 'Leave the country before your visa or permitted stay expires, and do not take on paid work on a tourist visa. Overstaying or working illegally can result in bans that affect future travellers from Pakistan, not just the individual involved.'],
    ['Be considerate in shared and public spaces', 'Keep noise down in hotels, on public transport and at night; avoid littering; and be mindful of local sensitivities around dress, language and behaviour in public.'],
    ['Handle disagreements calmly', 'If a problem comes up with a hotel, airline or official, a calm and polite approach resolves things faster than confrontation, and avoids escalating a minor issue.'],
  ]],
  ['sparkle', 'Food, Money and Everyday Etiquette', [
    ['Tipping customs vary widely', 'Some countries expect a tip of 10 to 20 percent at restaurants; others consider tipping unnecessary or even impolite. Check the local norm for your destination rather than assuming it matches home.'],
    ['Travelling during Ramadan', 'In some Muslim-majority countries, eating or drinking in public during fasting hours in Ramadan can cause offence or even break local rules. In non-Muslim countries, this is not an issue, but it is still worth knowing local customs around the holy month if you are travelling then.'],
    ['Bargaining is not universal', 'Haggling is normal in some markets and considered rude in fixed-price shops elsewhere. Watch how locals behave before assuming either way.'],
    ['Carry some local cash', 'Card acceptance varies; keep a small amount of local currency for taxis, tips and small vendors.'],
  ]],
  ['shield', 'Staying Safe', [
    ['Know your embassy or consulate’s location', 'Before you travel, note the address and emergency contact of the nearest Pakistani embassy or consulate at your destination, in case your passport is lost or stolen.'],
    ['Avoid unfamiliar areas at night', 'As in any city, research which areas are considered safe, and prefer registered taxis or ride-hailing apps over unmarked vehicles.'],
    ['Protect your documents and valuables', 'Use a hotel safe where available, and keep digital photos of your passport and visa pages stored securely online in case the originals are lost.'],
    ['Respect wildlife and nature', 'Do not feed wild animals, take coral or shells from protected sites, or venture off marked trails in national parks — these are often protected by law as well as common courtesy.'],
  ]],
];

function newsItem(n) {
  const when = Date.parse(n.publishedAt) ? dateTime(new Date(n.publishedAt).toISOString()) : '';
  const href = /^https:\/\//i.test(n.link || '') ? n.link : '#/news';
  const title = n.source && n.title.endsWith(` - ${n.source}`) ? n.title.slice(0, -(n.source.length + 3)) : n.title;
  return `<a class="card trip news-item" href="${esc(href)}" target="_blank" rel="noopener noreferrer">
    <div class="trip-top"><span><span class="kind-tag">${icon('globe', 'sm')}${esc(n.category)}</span></span></div>
    <strong>${esc(title)}</strong>
    <small class="muted"><bdi>${esc(n.source || '')}</bdi>${n.source && when ? ' · ' : ''}<bdi>${esc(when)}</bdi></small>
  </a>`;
}

async function drawNews(el) {
  el.innerHTML = loading('Loading the latest travel news…');
  try {
    const d = await api('/api/news');
    if (!d.items?.length) { el.innerHTML = empty('No News Available Right Now', 'The latest headlines are being collected. Please check back shortly.', '', 'news'); return; }
    el.innerHTML = `<p class="muted small">${d.updatedAt ? `Updated ${esc(dateTime(d.updatedAt))} · ` : ''}Headlines open on the original publisher’s website.</p><div class="plan-grid">${d.items.map(newsItem).join('')}</div>`;
  } catch (e) { el.innerHTML = errorBox(e.message); }
}

// ---- Country Facts: population, GDP etc. from the World Bank's free, keyless Open Data API ----
const WB_INDICATORS = [['population', 'SP.POP.TOTL'], ['gdp', 'NY.GDP.MKTP.CD'], ['gdpPerCapita', 'NY.GDP.PCAP.CD'], ['lifeExpectancy', 'SP.DYN.LE00.IN']];
const wbCache = new Map();
function wbMoney(n) {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)} billion`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)} million`;
  return `$${Math.round(n).toLocaleString()}`;
}
function wbNumber(n) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} billion`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} million`;
  return Math.round(n).toLocaleString();
}
// The World Bank's API is free and keyless, but some indicator/country combinations on it occasionally
// hang with no response at all (confirmed directly against their endpoint, nothing to do with this site) -
// so each indicator gets its own 6-second timeout rather than letting one stuck request freeze the panel.
async function fetchWorldBank(iso2) {
  if (wbCache.has(iso2)) return wbCache.get(iso2);
  const entries = await Promise.all(WB_INDICATORS.map(async ([key, code]) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(`https://api.worldbank.org/v2/country/${iso2}/indicator/${code}?format=json&per_page=1&mrnev=1`, { signal: ctrl.signal });
      const data = await res.json();
      const row = data?.[1]?.[0];
      return [key, row && row.value != null ? { value: row.value, year: row.date } : null];
    } catch { return [key, null]; } finally { clearTimeout(timer); }
  }));
  const out = Object.fromEntries(entries);
  if (Object.values(out).some(Boolean)) wbCache.set(iso2, out); // don't cache a run where everything timed out
  return out;
}
// ---- Country overview: capital, languages, currency and region, from the free, keyless REST Countries API ----
const restCache = new Map();
async function fetchRestCountry(iso2) {
  if (restCache.has(iso2)) return restCache.get(iso2);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`https://restcountries.com/v3.1/alpha/${iso2}?fields=capital,languages,currencies,region,subregion`, { signal: ctrl.signal });
    const data = await res.json();
    const d = Array.isArray(data) ? data[0] : data;
    const out = d && !d.status ? d : null;
    if (out) restCache.set(iso2, out);
    return out;
  } catch { return null; } finally { clearTimeout(timer); }
}
// Regional-indicator flag emoji built from the ISO 3166-1 alpha-2 code itself - no logo or image host involved.
const flagEmoji = (iso2) => iso2.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));

// ---- Upcoming public holidays, from Nager.Date's free, keyless public holiday API ----
const holidayCache = new Map();
async function fetchHolidays(iso2) {
  if (holidayCache.has(iso2)) return holidayCache.get(iso2);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`https://date.nager.at/api/v3/NextPublicHolidays/${iso2}`, { signal: ctrl.signal });
    const data = await res.json();
    const out = Array.isArray(data) ? data.slice(0, 5) : [];
    holidayCache.set(iso2, out);
    return out;
  } catch { return []; } finally { clearTimeout(timer); }
}
function holidayDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---- A short introduction, from Wikipedia's free, keyless page-summary API ----
const wikiCache = new Map();
async function fetchWikiSummary(name) {
  if (wikiCache.has(name)) return wikiCache.get(name);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    const data = await res.json();
    const out = data && data.extract ? { extract: data.extract, url: data.content_urls?.desktop?.page } : null;
    if (out) wikiCache.set(name, out);
    return out;
  } catch { return null; } finally { clearTimeout(timer); }
}

function currencyList(obj) { return obj ? Object.values(obj).map((c) => `${c.name}${c.symbol ? ` (${c.symbol})` : ''}`).join(', ') : ''; }
function languageList(obj) { return obj ? Object.values(obj).join(', ') : ''; }

async function loadFacts(resultEl, iso2) {
  resultEl.innerHTML = loading('Loading country facts…');
  const name = COUNTRIES.find((c) => c[0] === iso2)?.[1] || iso2;
  const [wb, rc, holidays, wiki] = await Promise.all([
    fetchWorldBank(iso2).catch(() => ({})),
    fetchRestCountry(iso2),
    fetchHolidays(iso2),
    fetchWikiSummary(name),
  ]);
  const hasWb = wb.population || wb.gdp || wb.gdpPerCapita || wb.lifeExpectancy;
  if (!hasWb && !rc && !holidays.length && !wiki) {
    resultEl.innerHTML = empty('No Data Available', `We could not load any country facts for ${name} right now.`, '', 'compass');
    return;
  }
  resultEl.innerHTML = `
    <div class="card">
      <h3>${flagEmoji(iso2)} ${esc(name)}</h3>
      ${wiki ? `<p class="mt">${esc(wiki.extract)}${wiki.url ? ` <a href="${esc(wiki.url)}" target="_blank" rel="noopener">Read more on Wikipedia</a>.` : ''}</p>` : ''}
      ${rc ? `<div class="facts mt">
        ${rc.capital?.length ? `<div><small>Capital</small><strong>${esc(rc.capital.join(', '))}</strong></div>` : ''}
        ${rc.region ? `<div><small>Region</small><strong>${esc(rc.subregion || rc.region)}</strong></div>` : ''}
        ${languageList(rc.languages) ? `<div><small>Languages</small><strong>${esc(languageList(rc.languages))}</strong></div>` : ''}
        ${currencyList(rc.currencies) ? `<div><small>Currency</small><strong>${esc(currencyList(rc.currencies))}</strong></div>` : ''}
      </div>` : ''}
      <p class="muted small mt">Source: REST Countries and the Wikimedia Foundation.</p>
    </div>
    ${hasWb ? `<div class="card mt">
      <h3>Economy</h3>
      <div class="facts">
        ${wb.population ? `<div><small>Population (${esc(wb.population.year)})</small><strong>${wbNumber(wb.population.value)}</strong></div>` : ''}
        ${wb.gdp ? `<div><small>GDP (${esc(wb.gdp.year)})</small><strong>${wbMoney(wb.gdp.value)}</strong></div>` : ''}
        ${wb.gdpPerCapita ? `<div><small>GDP per Capita (${esc(wb.gdpPerCapita.year)})</small><strong>${wbMoney(wb.gdpPerCapita.value)}</strong></div>` : ''}
        ${wb.lifeExpectancy ? `<div><small>Life Expectancy at Birth (${esc(wb.lifeExpectancy.year)})</small><strong>${wb.lifeExpectancy.value.toFixed(1)} years</strong></div>` : ''}
      </div>
      <p class="muted small mt">Source: World Bank Open Data. Figures are the most recent each indicator has published, which can lag a year or two behind the present.</p>
    </div>` : ''}
    ${holidays.length ? `<div class="card mt">
      <h3>Upcoming Public Holidays</h3>
      <ul class="quake-list">${holidays.map((h) => `<li><strong>${esc(holidayDate(h.date))}</strong> — ${esc(h.localName)}${h.localName !== h.name ? ` (${esc(h.name)})` : ''}</li>`).join('')}</ul>
      <p class="muted small mt">Source: Nager.Date public holiday API. Worth checking before you book, in case your trip lands on a local holiday.</p>
    </div>` : ''}`;
}
function drawFacts(el) {
  el.innerHTML = `<div class="card"><label class="field"><small>Country</small><select id="wb-country">${countryOptions('PK')}</select></label></div>
    <div id="wb-result" class="mt"></div>`;
  const sel = $('#wb-country', el);
  const result = $('#wb-result', el);
  sel.onchange = () => loadFacts(result, sel.value);
  loadFacts(result, sel.value);
}

// ---- Recent significant earthquakes worldwide, from the USGS's free, keyless GeoJSON feed ----
// This is the one safety-relevant, travel-adjacent use we could find for "science and space" data on a
// travel site: nothing from NASA (APOD, ISS position, Mars photos) has a real tie to planning or safety
// for a trip, but a short list of this week's significant earthquakes does, so it sits at the top of the
// Safe Travel Guide rather than as a separate, unrelated tab.
async function drawQuakes(el) {
  el.innerHTML = loading('Checking recent seismic activity…');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_week.geojson', { signal: ctrl.signal });
    const data = await res.json();
    const quakes = (data.features || []).slice(0, 5);
    if (!quakes.length) {
      el.innerHTML = `<p class="small muted">No significant earthquakes (magnitude 4.5+) reported worldwide in the past week.</p>`;
      return;
    }
    el.innerHTML = `<ul class="quake-list">${quakes.map((q) => {
      const p = q.properties;
      return `<li><strong>M${p.mag?.toFixed(1)}</strong> — ${esc(p.place)}<br><span class="small muted">${esc(dateTime(new Date(p.time).toISOString()))}</span></li>`;
    }).join('')}</ul>`;
  } catch {
    el.innerHTML = `<p class="small muted">Could not load earthquake data right now.</p>`;
  } finally { clearTimeout(timer); }
}

// ---- Picture of the Day: NASA's free Astronomy Picture of the Day API, just for fun ----
// Uses NASA's public DEMO_KEY (no sign-up needed), which is rate-limited to about 30 requests an hour -
// plenty for a once-a-day picture.
// NASA retired the old api.nasa.gov/planetary/apod endpoint (archived 1 Dec 2026) in favour of this one,
// which needs no API key or sign-up at all. It returns an array of recent entries, newest first; several
// fields (explanation, credit, copyright) come back as small HTML snippets rather than plain text.
// Replace each tag with a space (not '') so adjacent inline elements, e.g. a link followed straight by
// text, don't end up glued together with no space between them - then remove the stray space that
// introduces wherever a tag sat directly before punctuation (e.g. "Spain , one" -> "Spain, one",
// "winter ." -> "winter.", "Hemisphere 's" -> "Hemisphere's").
const stripHtml = (s) => (s || '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/\s+([.,;:!?)'’])/g, '$1')
  .replace(/(['’])\s+(s|t|re|ll|ve|d|m)\b/gi, '$1$2')
  .replace(/(\()\s+/g, '$1')
  .replace(/\s+/g, ' ')
  .trim();
async function loadApod(el) {
  el.innerHTML = loading('Loading today’s picture…');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch('https://science.nasa.gov/wp-json/wp/v2/apod-basic', { signal: ctrl.signal });
    const list = await res.json();
    const d = Array.isArray(list) ? list[0] : null;
    if (!res.ok || !d || !d.title) { el.innerHTML = errorBox('Could not load today’s picture right now. Please try again in a moment.'); return; }
    const media = d.media_type === 'image' && d.hdurl
      ? `<img src="${esc(d.hdurl)}" alt="${esc(stripHtml(d.alt) || d.title)}" class="apod-img">`
      : `<p class="small muted mt">See today’s pick on <a href="${esc(d.url || d.permalink)}" target="_blank" rel="noopener">NASA’s site</a>.</p>`;
    const credit = stripHtml(d.copyright) || stripHtml(d.credit);
    el.innerHTML = `<div class="card apod-card">
      <h3>${esc(d.title)}</h3>
      ${media}
      <p class="mt">${esc(stripHtml(d.explanation))}</p>
      <p class="muted small mt">Source: NASA Astronomy Picture of the Day${credit ? ` · © ${esc(credit)}` : ''}, ${esc(d.date)}.</p>
    </div>`;
  } catch { el.innerHTML = errorBox('Could not load today’s picture right now. Please try again in a moment.'); }
  finally { clearTimeout(timer); }
}
function drawToday(el) {
  el.innerHTML = `<div id="apod-box"></div>`;
  loadApod($('#apod-box', el));
}

function drawGuide(el) {
  el.innerHTML = `<section class="help-topic"><h2><span class="fi">${icon('shield')}</span>Recent Seismic Activity</h2>
    <div class="card help-q" id="quake-box"><p class="small muted">Significant earthquakes (magnitude 4.5+) reported worldwide in the past week, for general travel safety awareness. Source: USGS.</p></div></section>` +
    GUIDE.map(([ic, title, items]) => `<section class="help-topic"><h2><span class="fi">${icon(ic)}</span>${esc(title)}</h2>
    ${items.map(([q, a]) => `<details class="card help-q"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>`).join('');
  drawQuakes($('#quake-box', el));
}

export async function page(view, _p, query) {
  const tab = ['news', 'guide', 'facts', 'today'].includes(query?.get('tab')) ? query.get('tab') : savedTab();
  view.innerHTML = `
  <section class="hero hero-sm hero-travel">
    <div class="hero-inner">
      <span class="overline">Travel News</span>
      <h1>Travel News &amp; Safe Travel Guide</h1>
      <p>The latest travel-related headlines, a short guide to travelling respectfully and safely abroad, key country facts, and a daily picture from space for fun.</p>
    </div>
  </section>
  <div class="page help-page">
    <div class="news-tabs">
      <div class="chips" role="tablist" aria-label="Section">
        <button type="button" role="tab" data-tab="news" class="chip ${tab === 'news' ? 'active' : ''}" aria-selected="${tab === 'news'}">${icon('news', 'sm')} Latest News</button>
        <button type="button" role="tab" data-tab="guide" class="chip ${tab === 'guide' ? 'active' : ''}" aria-selected="${tab === 'guide'}">${icon('guide', 'sm')} Safe Travel Guide</button>
        <button type="button" role="tab" data-tab="facts" class="chip ${tab === 'facts' ? 'active' : ''}" aria-selected="${tab === 'facts'}">${icon('compass', 'sm')} Country Facts</button>
        <button type="button" role="tab" data-tab="today" class="chip ${tab === 'today' ? 'active' : ''}" aria-selected="${tab === 'today'}">${icon('star', 'sm')} Picture of the Day</button>
      </div>
    </div>
    <div id="news-body"></div>
  </div>`;
  const body = $('#news-body', view);
  const show = (t) => {
    saveTab(t);
    $$('[data-tab]', view).forEach((b) => { b.classList.toggle('active', b.dataset.tab === t); b.setAttribute('aria-selected', b.dataset.tab === t); });
    if (t === 'guide') drawGuide(body); else if (t === 'facts') drawFacts(body); else if (t === 'today') drawToday(body); else drawNews(body);
  };
  $$('[data-tab]', view).forEach((b) => { b.onclick = () => show(b.dataset.tab); });
  show(tab);
}

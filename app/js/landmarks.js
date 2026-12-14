// Real landmark photographs for country pictures (visa, Make Your Tour, tour page).
// Each country is matched to the Wikipedia article of a well-known landmark; the article's lead photograph is used
// only when Wikipedia marks it as freely licensed (pilicense=free), with the photographer and licence credited.
// Countries not listed use their main city's article. Anything that fails keeps the original illustration.
const LANDMARK = {
  AE: 'Burj Khalifa', SA: 'Kingdom Centre', QA: 'Museum of Islamic Art, Doha', OM: 'Sultan Qaboos Grand Mosque', BH: 'Bahrain World Trade Center',
  KW: 'Kuwait Towers', JO: 'Petra', LB: 'Baalbek', IQ: 'Ziggurat of Ur', IR: 'Naqsh-e Jahan Square', SY: 'Umayyad Mosque', YE: 'Shibam',
  TR: 'Hagia Sophia', EG: 'Giza pyramid complex', AF: 'Band-e Amir National Park', IN: 'Taj Mahal', BD: 'Jatiya Sangsad Bhaban',
  LK: 'Sigiriya', NP: 'Boudhanath', BT: 'Paro Taktsang', MV: 'Malé', KZ: 'Bayterek Tower', UZ: 'Registan', KG: 'Issyk-Kul',
  TJ: 'Pamir Mountains', TM: 'Darvaza gas crater', AZ: 'Flame Towers', GE: 'Gergeti Trinity Church', AM: 'Khor Virap',
  CN: 'Great Wall of China', HK: 'Victoria Peak', MO: 'Ruins of St. Paul\'s', TW: 'Chiang Kai-shek Memorial Hall', JP: 'Mount Fuji', KR: 'Gyeongbokgung',
  MN: 'Genghis Khan Equestrian Statue', TH: 'Wat Arun', MY: 'Batu Caves', SG: 'Marina Bay Sands', ID: 'Pura Ulun Danu Bratan',
  VN: 'Hạ Long Bay', KH: 'Angkor Wat', LA: 'Pha That Luang', MM: 'Shwedagon Pagoda', PH: 'Chocolate Hills', BN: 'Omar Ali Saifuddien Mosque',
  TL: 'Cristo Rei of Dili', PK: 'Badshahi Mosque',
  GB: 'Tower Bridge', IE: 'Cliffs of Moher', FR: 'Eiffel Tower', DE: 'Brandenburg Gate', IT: 'Colosseum', ES: 'Sagrada Família',
  PT: 'Belém Tower', NL: 'Kinderdijk', BE: 'Atomium', LU: 'Vianden Castle', CH: 'Matterhorn', AT: 'Schönbrunn Palace', DK: 'Nyhavn',
  NO: 'Geirangerfjord', SE: 'Gamla stan', FI: 'Helsinki Cathedral', IS: 'Skógafoss', GR: 'Parthenon', CY: 'Kourion', MT: 'Valletta',
  PL: 'Wawel Castle', CZ: 'Charles Bridge', SK: 'Bratislava Castle', HU: 'Hungarian Parliament Building', SI: 'Lake Bled',
  HR: 'Dubrovnik', RO: 'Bran Castle', BG: 'Rila Monastery', RS: 'Belgrade Fortress', BA: 'Stari Most', ME: 'Bay of Kotor',
  MK: 'Lake Ohrid', AL: 'Berat', XK: 'Prizren Fortress', MD: 'Orheiul Vechi', UA: 'Saint Sophia Cathedral, Kyiv', BY: 'Mir Castle Complex',
  RU: 'Saint Basil\'s Cathedral', EE: 'Tallinn Old Town', LV: 'Riga', LT: 'Trakai Island Castle', MC: 'Monte Carlo Casino',
  AD: 'Andorra la Vella', SM: 'Three Towers of San Marino', LI: 'Vaduz Castle', VA: 'St. Peter\'s Basilica',
  MA: 'Jemaa el-Fnaa', TN: 'Sidi Bou Said', DZ: 'Notre-Dame d\'Afrique', LY: 'Leptis Magna', SD: 'Pyramids of Meroë', ET: 'Lalibela',
  KE: 'Maasai Mara', UG: 'Murchison Falls', TZ: 'Mount Kilimanjaro', RW: 'Volcanoes National Park', ZA: 'Table Mountain',
  NA: 'Sossusvlei', BW: 'Okavango Delta', ZW: 'Victoria Falls', ZM: 'Victoria Falls', MW: 'Lake Malawi', MZ: 'Ilha de Moçambique',
  MG: 'Avenue of the Baobabs', MU: 'Le Morne Brabant', SC: 'Anse Source d\'Argent', NG: 'Zuma Rock', GH: 'Cape Coast Castle',
  SN: 'African Renaissance Monument', ML: 'Great Mosque of Djenné', CV: 'Fogo, Cape Verde',
  US: 'Statue of Liberty', CA: 'Moraine Lake', MX: 'Chichen Itza', GT: 'Tikal', BZ: 'Great Blue Hole', CR: 'Arenal Volcano',
  PA: 'Casco Viejo, Panama', CU: 'El Capitolio', JM: 'Dunn\'s River Falls', DO: 'Punta Cana', BS: 'Nassau, Bahamas', CO: 'Cartagena, Colombia',
  EC: 'Galápagos Islands', PE: 'Machu Picchu', BO: 'Salar de Uyuni', BR: 'Christ the Redeemer (statue)', AR: 'Iguazu Falls',
  CL: 'Torres del Paine National Park', UY: 'Colonia del Sacramento', VE: 'Angel Falls',
  AU: 'Sydney Opera House', NZ: 'Milford Sound', FJ: 'Mamanuca Islands', EU: 'Eiffel Tower', PR: 'Castillo San Felipe del Morro', IL: 'Old City of Jerusalem',
  PS: 'Church of the Nativity', AX: 'Kastelholm Castle', BQ: 'Kralendijk', DJ: 'Lake Assal (Djibouti)', KI: 'Kiritimati',
  KM: 'Moroni, Comoros', MS: 'Soufrière Hills', VI: 'Charlotte Amalie, U.S. Virgin Islands', KP: 'Juche Tower', GL: 'Ilulissat Icefjord', GI: 'Europa Point Lighthouse', PF: 'Bora Bora',
};

// main city for every other country and territory (from server/lib/world.js)
const CITY = {
  AI: "The Valley, Anguilla",
  AO: "Luanda",
  AS: "Pago Pago",
  AW: "Oranjestad, Aruba",
  AX: "Mariehamn",
  BB: "Bridgetown",
  BF: "Ouagadougou",
  BI: "Bujumbura",
  BJ: "Cotonou",
  BL: "Gustavia, Saint Barthélemy",
  BM: "Hamilton, Bermuda",
  BQ: "Bonaire",
  CC: "West Island, Cocos (Keeling) Islands",
  CD: "Kinshasa",
  CF: "Bangui",
  CG: "Brazzaville",
  CK: "Avarua",
  CM: "Douala",
  CW: "Willemstad",
  CX: "Flying Fish Cove",
  DJ: "Djibouti",
  DM: "Roseau",
  EH: "Laayoune",
  ER: "Asmara",
  FK: "Stanley, Falkland Islands",
  FM: "Pohnpei",
  FO: "Tórshavn",
  GA: "Libreville",
  GF: "Cayenne",
  GG: "St. Peter Port",
  GM: "Banjul",
  GN: "Conakry",
  GP: "Pointe-à-Pitre",
  GQ: "Malabo",
  GU: "Hagåtña",
  GW: "Bissau",
  GY: "Georgetown, Guyana",
  HN: "Tegucigalpa",
  HT: "Port-au-Prince",
  IM: "Douglas, Isle of Man",
  JE: "St Helier",
  KI: "Tarawa",
  KM: "Moroni",
  KN: "Basseterre",
  KY: "George Town, Cayman Islands",
  LC: "Castries",
  LR: "Monrovia",
  LS: "Maseru",
  MF: "Marigot, Saint Martin",
  MH: "Majuro",
  MP: "Saipan",
  MQ: "Fort-de-France",
  MR: "Nouakchott",
  MS: "Montserrat",
  NC: "Nouméa",
  NE: "Niamey",
  NF: "Kingston, Norfolk Island",
  NI: "Managua",
  NR: "Yaren",
  NU: "Alofi",
  PG: "Port Moresby",
  PM: "Saint-Pierre, Saint Pierre and Miquelon",
  PW: "Koror",
  PY: "Asuncion",
  RE: "Saint-Denis, Réunion",
  SB: "Honiara",
  SH: "Jamestown, Saint Helena",
  SL: "Freetown",
  SO: "Mogadishu",
  SR: "Paramaribo",
  SS: "Juba",
  ST: "Sao Tome",
  SV: "San Salvador",
  SX: "Philipsburg, Sint Maarten",
  SZ: "Mbabane",
  TC: "Providenciales",
  TG: "Lomé",
  TT: "Port of Spain",
  TV: "Funafuti",
  VC: "Kingstown",
  VG: "Road Town",
  VI: "Charlotte Amalie",
  VU: "Port Vila",
  WF: "Mata Utu",
  WS: "Apia",
  YT: "Mamoudzou",
};
const titleOf = (cc) => LANDMARK[cc] || CITY[cc];

const KEY = 'mtp.landmarks.v1';
const TTL = 30 * 864e5;
let cache = {};
try { cache = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { cache = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* storage unavailable */ } };
const API = 'https://en.wikipedia.org/w/api.php';
const strip = (h) => { const d = document.createElement('div'); d.innerHTML = String(h || ''); return d.textContent.trim().replace(/\s+/g, ' ').slice(0, 60); };

async function api(params) {
  const u = new URL(API);
  Object.entries({ format: 'json', formatversion: '2', origin: '*', redirects: '1', ...params }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { credentials: 'omit' });
  if (!r.ok) throw new Error('wikipedia ' + r.status);
  return r.json();
}

// look up photos for several countries in two requests: free lead image of each article, then its URL and credit
async function fetchPhotos(items) {
  const titles = [...new Set(items.map((i) => i.title))];
  const pi = await api({ action: 'query', prop: 'pageimages', piprop: 'name', pilicense: 'free', titles: titles.join('|') });
  const norm = {};
  (pi.query?.normalized || []).forEach((n) => { norm[n.from] = n.to; });
  (pi.query?.redirects || []).forEach((n) => { norm[n.from] = n.to; });
  const resolve = (t) => { let x = t; for (let i = 0; i < 3 && norm[x]; i++) x = norm[x]; return x; };
  const fileOf = {};
  (pi.query?.pages || []).forEach((p) => { if (p.pageimage) fileOf[p.title] = p.pageimage; });
  const files = [...new Set(Object.values(fileOf))];
  const info = {};
  if (files.length) {
    const ii = await api({ action: 'query', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960', iiextmetadatafilter: 'Artist|LicenseShortName', titles: files.map((f) => 'File:' + f).join('|') });
    (ii.query?.pages || []).forEach((p) => {
      const i = p.imageinfo?.[0];
      if (i?.thumburl) info[p.title.replace(/^File:/, '').replace(/ /g, '_')] = { src: i.thumburl, page: i.descriptionurl, by: strip(i.extmetadata?.Artist?.value), lic: strip(i.extmetadata?.LicenseShortName?.value) };
    });
  }
  const now = Date.now();
  items.forEach(({ cc, title }) => {
    const file = fileOf[resolve(title)];
    const got = file && (info[file] || info[file.replace(/ /g, '_')]);
    cache[cc] = got ? { ...got, t: now } : { none: true, t: now };
  });
  save();
}

function apply(fig) {
  const cc = fig.dataset.cc, c = cache[cc];
  if (!c || c.none || fig.dataset.photo) return;
  const img = fig.querySelector('img');
  if (!img) return;
  const pic = new Image();
  pic.alt = img.alt; pic.decoding = 'async'; pic.referrerPolicy = 'no-referrer';
  pic.onload = () => {
    img.replaceWith(pic); fig.dataset.photo = '1'; fig.classList.add('is-photo');
    const cr = document.createElement('a');
    cr.className = 'photo-credit'; cr.href = c.page; cr.target = '_blank'; cr.rel = 'noopener';
    cr.textContent = `Photo: ${c.by || 'Wikimedia Commons'}${c.lic ? ' · ' + c.lic : ''}`;
    fig.appendChild(cr);
  };
  pic.src = c.src;
}

let queue = new Set(), timer = null;
function flush() {
  timer = null;
  const figs = [...queue]; queue = new Set();
  const now = Date.now(), need = new Map();
  figs.forEach((f) => { const cc = f.dataset.cc, c = cache[cc]; if (!c || now - c.t > TTL) need.set(cc, titleOf(cc)); });
  const items = [...need].filter(([, t]) => t).map(([cc, title]) => ({ cc, title }));
  const run = async () => { for (let i = 0; i < items.length; i += 40) { try { await fetchPhotos(items.slice(i, i + 40)); } catch { /* offline or blocked: keep illustrations */ } } };
  run().then(() => figs.forEach(apply));
}
function watch(root) {
  root.querySelectorAll?.('figure[data-cc]:not([data-photo])').forEach((f) => queue.add(f));
  if (queue.size && !timer) timer = setTimeout(flush, 60);
}
export function startLandmarks() {
  if (typeof MutationObserver === 'undefined' || typeof fetch === 'undefined') return;
  watch(document);
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && watch(n.matches?.('figure[data-cc]') ? n.parentNode || n : n)))).observe(document.body, { childList: true, subtree: true });
}
export const LANDMARK_TITLES = { ...CITY, ...LANDMARK };

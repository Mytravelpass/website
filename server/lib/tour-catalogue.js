'use strict';
// Starting catalogue for Tour Packages: destinations and the local tours / transfers sold with them.
// Everything here is copied into the database on first start and is then managed in
// Admin › Package setup (prices, tours, seasons, visa product, on/off). Prices are PKR placeholders.
// The browser demo receives this data as JSON (scripts/demo-gen.js).
//
// Destination fields
//   region        international | domestic
//   airport       gateway airport (flights are searched to it)
//   roadFrom      departure airports from which travel is by road instead (no flight)
//   stays         hotel cities and the share of nights in each, e.g. Umrah: Makkah 60 %, Madinah 40 %
//   visa          visa product to include (matched on country code + visa type); null = no visa needed
//   months        months the destination is offered (1–12); empty = all year
//   leadDays      minimum days between booking and departure (time needed for the visa)
//   tours         [name, kind (transfer | tour), duration, minimum package level, price per adult, price per child, description]
//                 a tour is included in its level and every level above it; transfers are included in all levels.

const TOUR_TIERS = [
  { key: 'economy', label: 'Economy', rank: 1, hotel: 'Budget hotel (2 to 3 star)', note: 'Lowest available fares and budget accommodation with essential transfers.' },
  { key: 'standard', label: 'Standard', rank: 2, hotel: '3-star hotel', note: '3-star accommodation with breakfast where available, plus principal sightseeing.' },
  { key: 'superior', label: 'Superior', rank: 3, hotel: '4-star hotel', note: '4-star accommodation, preferred flight timings and additional excursions.' },
  { key: 'premium', label: 'Premium', rank: 4, hotel: '5-star hotel', note: '5-star accommodation, the most direct flights and the full excursion programme.' },
];

const TOUR_THEMES = [
  ['leisure', 'Leisure and Sightseeing'], ['religious', 'Umrah and Ziyarat'], ['nature', 'Nature and Mountains'], ['family', 'Family Holidays'],
  ['honeymoon', 'Honeymoon'], ['shopping', 'Shopping'], ['history', 'History and Culture'],
];

const TOUR_DESTINATIONS = [
  {
    key: 'dubai', name: 'Dubai', country: 'United Arab Emirates', countryCode: 'AE', region: 'international', airport: 'DXB', roadFrom: [],
    stays: [['DXB', 1]], visa: { code: 'AE', type: 'Tourist Visa – 30 Days' }, visaNote: '', insuranceRequired: false,
    themes: ['leisure', 'shopping', 'family', 'honeymoon'], months: [], minNights: 3, maxNights: 10, leadDays: 7, priority: 9,
    summary: 'Modern city break with desert safari, Burj Khalifa, Dubai Marina and world-class shopping.',
    tours: [
      ['Return airport transfers (shared)', 'transfer', 'Arrival and departure', 'economy', 6000, 6000, 'Transfers between Dubai International Airport and the hotel.'],
      ['Dubai city tour', 'tour', 'Half day', 'standard', 7000, 5000, 'Jumeirah Mosque (exterior), Dubai Museum area, Burj Al Arab photo stop, Palm Jumeirah and the gold and spice souks.'],
      ['Desert safari with barbecue dinner', 'tour', 'Evening', 'standard', 14000, 11000, 'Dune drive, camel ride, sandboarding and barbecue dinner with live entertainment.'],
      ['Dhow cruise dinner, Dubai Marina', 'tour', 'Evening', 'superior', 13000, 10000, 'Two-hour dinner cruise along Dubai Marina.'],
      ['Burj Khalifa, At the Top (levels 124 and 125)', 'tour', '2 hours', 'superior', 16000, 13000, 'Timed entry to the observation decks of the Burj Khalifa.'],
      ['Abu Dhabi city tour with Sheikh Zayed Grand Mosque', 'tour', 'Full day', 'premium', 18000, 14000, 'Sheikh Zayed Grand Mosque, Corniche, Qasr Al Watan (exterior) and Yas Island drive-by.'],
    ],
  },
  {
    key: 'istanbul', name: 'Istanbul', country: 'Turkey', countryCode: 'TR', region: 'international', airport: 'IST', roadFrom: [],
    stays: [['IST', 1]], visa: { code: 'TR', type: 'Tourist Visa (Sticker)' }, visaNote: '', insuranceRequired: false,
    themes: ['leisure', 'history', 'family', 'honeymoon'], months: [], minNights: 4, maxNights: 10, leadDays: 21, priority: 8,
    summary: 'Historic Old City, Bosphorus cruise and a day trip to Bursa and Uludag.',
    tours: [
      ['Return airport transfers (shared)', 'transfer', 'Arrival and departure', 'economy', 9000, 9000, 'Transfers between Istanbul Airport and the hotel.'],
      ['Old City tour', 'tour', 'Full day', 'standard', 15000, 11000, 'Hagia Sophia, Blue Mosque, Hippodrome, Basilica Cistern area and the Grand Bazaar.'],
      ['Bosphorus cruise', 'tour', 'Half day', 'standard', 8000, 6000, 'Cruise between Europe and Asia along the Bosphorus.'],
      ['Bursa and Uludag day trip', 'tour', 'Full day', 'superior', 20000, 15000, 'Cable car to Uludag mountain and the historic city of Bursa.'],
      ['Bosphorus dinner cruise with show', 'tour', 'Evening', 'premium', 22000, 16000, 'Dinner cruise with Turkish cultural performances.'],
    ],
  },
  {
    key: 'baku', name: 'Baku', country: 'Azerbaijan', countryCode: 'AZ', region: 'international', airport: 'GYD', roadFrom: [],
    stays: [['GYD', 1]], visa: { code: 'AZ', type: 'E-Visa (ASAN)' }, visaNote: '', insuranceRequired: false,
    themes: ['leisure', 'history', 'honeymoon', 'family'], months: [], minNights: 3, maxNights: 7, leadDays: 7, priority: 8,
    summary: 'The Old City, Flame Towers and mountain excursions to Gabala and Shahdag.',
    tours: [
      ['Return airport transfers (shared)', 'transfer', 'Arrival and departure', 'economy', 6000, 6000, 'Transfers between Heydar Aliyev International Airport and the hotel.'],
      ['Baku city tour', 'tour', 'Full day', 'standard', 10000, 7000, 'Old City (Icherisheher), Maiden Tower, Flame Towers viewpoint and Seaside Boulevard.'],
      ['Gobustan and mud volcanoes', 'tour', 'Half day', 'superior', 14000, 10000, 'Rock carvings of Gobustan National Park and the mud volcanoes.'],
      ['Gabala day tour', 'tour', 'Full day', 'superior', 18000, 13000, 'Tufandag cable car, Nohur Lake and the Seven Beauties waterfall.'],
      ['Shahdag mountain resort day trip', 'tour', 'Full day', 'premium', 20000, 15000, 'Mountain resort excursion via the Guba region.'],
    ],
  },
  {
    key: 'kuala-lumpur', name: 'Kuala Lumpur', country: 'Malaysia', countryCode: 'MY', region: 'international', airport: 'KUL', roadFrom: [],
    stays: [['KUL', 1]], visa: { code: 'MY', type: 'E-Visa – Single Entry' }, visaNote: '', insuranceRequired: false,
    themes: ['leisure', 'family', 'shopping', 'nature'], months: [], minNights: 4, maxNights: 10, leadDays: 10, priority: 7,
    summary: 'Petronas Twin Towers, Genting Highlands and Batu Caves.',
    tours: [
      ['Return airport transfers (shared)', 'transfer', 'Arrival and departure', 'economy', 7000, 7000, 'Transfers between Kuala Lumpur International Airport and the hotel.'],
      ['Kuala Lumpur city tour', 'tour', 'Half day', 'standard', 8000, 6000, 'Petronas Twin Towers photo stop, Merdeka Square, King\'s Palace and National Mosque.'],
      ['Genting Highlands with cable car', 'tour', 'Full day', 'standard', 14000, 11000, 'Awana SkyWay cable car and Genting Highlands resort.'],
      ['Batu Caves and Putrajaya', 'tour', 'Full day', 'superior', 10000, 8000, 'Batu Caves and the administrative capital, Putrajaya.'],
      ['Sunway Lagoon theme park', 'tour', 'Full day', 'premium', 16000, 13000, 'Entry to Sunway Lagoon with return transfers.'],
    ],
  },
  {
    key: 'bangkok', name: 'Bangkok', country: 'Thailand', countryCode: 'TH', region: 'international', airport: 'BKK', roadFrom: [],
    stays: [['BKK', 1]], visa: { code: 'TH', type: 'Tourist E-Visa' }, visaNote: '', insuranceRequired: false,
    themes: ['leisure', 'shopping', 'family'], months: [], minNights: 4, maxNights: 10, leadDays: 14, priority: 6,
    summary: 'Temples and the Grand Palace, floating markets and Safari World.',
    tours: [
      ['Return airport transfers (shared)', 'transfer', 'Arrival and departure', 'economy', 6000, 6000, 'Transfers between Suvarnabhumi Airport and the hotel.'],
      ['Temples and Grand Palace tour', 'tour', 'Half day', 'standard', 11000, 8000, 'The Grand Palace, Wat Pho and Wat Arun.'],
      ['Floating market tour', 'tour', 'Half day', 'superior', 10000, 8000, 'Damnoen Saduak floating market.'],
      ['Safari World and Marine Park', 'tour', 'Full day', 'superior', 15000, 12000, 'Safari World with lunch and the Marine Park shows.'],
      ['Chao Phraya dinner cruise', 'tour', 'Evening', 'premium', 14000, 10000, 'International buffet dinner cruise on the Chao Phraya river.'],
    ],
  },
  {
    key: 'umrah', name: 'Umrah: Makkah and Madinah', country: 'Saudi Arabia', countryCode: 'SA', region: 'international', airport: 'JED', roadFrom: [],
    stays: [['MKK', 0.6], ['MED', 0.4]], visa: { code: 'SA', type: 'Umrah Visa' }, visaNote: '', insuranceRequired: false,
    themes: ['religious'], months: [], minNights: 7, maxNights: 21, leadDays: 7, priority: 10,
    summary: 'Umrah with accommodation in Makkah and Madinah, ground transport and Ziyarat.',
    notes: ['Meningitis ACWY and polio vaccination requirements apply; please refer to the Umrah visa document checklist.', 'A Nusuk Umrah permit (a timed slot to enter Masjid al-Haram) is required for every pilgrim; our team arranges it with the package.', 'Accommodation in Makkah precedes Madinah unless otherwise arranged by our team.'],
    tours: [
      ['Ground transport: Jeddah Airport – Makkah – Madinah – Airport', 'transfer', 'Throughout', 'economy', 16000, 16000, 'Shared air-conditioned coach for all intercity and airport transfers.'],
      ['Makkah Ziyarat', 'tour', 'Half day', 'standard', 5000, 5000, 'Jabal al-Nour, Jabal Thawr, Mina, Muzdalifah and Arafat.'],
      ['Madinah Ziyarat', 'tour', 'Half day', 'standard', 5000, 5000, 'Masjid Quba, Masjid al-Qiblatayn, Uhud and the Seven Mosques.'],
      ['Taif day trip', 'tour', 'Full day', 'superior', 15000, 12000, 'Excursion to Taif with Al Hada mountain road and the rose farms.'],
      ['Haramain High-Speed Railway: Makkah to Madinah', 'tour', '2.5 hours', 'premium', 14000, 10000, 'Business-class train journey between Makkah and Madinah in place of the coach.'],
    ],
  },
  {
    key: 'doha', name: 'Doha', country: 'Qatar', countryCode: 'QA', region: 'international', airport: 'DOH', roadFrom: [],
    stays: [['DOH', 1]], visa: { code: 'QA', type: 'Hayya Tourist Entry' }, visaNote: '', insuranceRequired: false,
    themes: ['leisure', 'family', 'shopping'], months: [], minNights: 3, maxNights: 7, leadDays: 10, priority: 5,
    summary: 'Souq Waqif, the Corniche, the Pearl and a desert safari to the Inland Sea.',
    notes: ['Hotel accommodation for Pakistani passport holders must be booked through Discover Qatar; our team will arrange this.'],
    tours: [
      ['Return airport transfers (shared)', 'transfer', 'Arrival and departure', 'economy', 7000, 7000, 'Transfers between Hamad International Airport and the hotel.'],
      ['Doha city tour', 'tour', 'Half day', 'standard', 9000, 7000, 'Corniche, Museum of Islamic Art (exterior), Katara Cultural Village and Souq Waqif.'],
      ['Dhow cruise', 'tour', '1 hour', 'superior', 8000, 6000, 'Traditional dhow cruise in Doha Bay.'],
      ['Desert safari and Inland Sea', 'tour', 'Half day', 'superior', 18000, 14000, 'Dune bashing and a visit to Khor Al Adaid (Inland Sea).'],
    ],
  },
  {
    key: 'maldives', name: 'Maldives', country: 'Maldives', countryCode: 'MV', region: 'international', airport: 'MLE', roadFrom: [],
    stays: [['MLE', 1]], visa: null, insuranceRequired: false,
    visaNote: 'No advance visa is required. A free 30-day visa is issued on arrival to holders of a valid passport with a confirmed hotel booking, a return ticket and sufficient funds. The online traveller declaration (IMUGA) must be completed within 96 hours of arrival.',
    themes: ['leisure', 'honeymoon'], months: [], minNights: 3, maxNights: 7, leadDays: 3, priority: 7,
    summary: 'Island holiday with snorkelling, a sandbank picnic and a sunset dolphin cruise.',
    tours: [
      ['Return speedboat transfers: airport – hotel', 'transfer', 'Arrival and departure', 'economy', 25000, 18000, 'Shared speedboat transfers between Velana International Airport and the hotel.'],
      ['Snorkelling excursion', 'tour', 'Half day', 'standard', 12000, 9000, 'Guided snorkelling at a nearby reef, equipment included.'],
      ['Sandbank picnic', 'tour', 'Half day', 'superior', 15000, 11000, 'Excursion to a sandbank with picnic lunch.'],
      ['Sunset dolphin cruise', 'tour', '2 hours', 'superior', 13000, 10000, 'Sunset cruise to spot spinner dolphins.'],
      ['Private sandbank dinner', 'tour', 'Evening', 'premium', 35000, 20000, 'Private dinner on a sandbank with return boat transfer.'],
    ],
  },
  {
    key: 'paris', name: 'Paris', country: 'France', countryCode: 'FR', region: 'international', airport: 'CDG', roadFrom: [],
    stays: [['PAR', 1]], visa: { code: 'EU', type: 'Short-Stay Visa – File Preparation' }, visaNote: '', insuranceRequired: true,
    themes: ['leisure', 'history', 'honeymoon', 'shopping'], months: [], minNights: 5, maxNights: 14, leadDays: 45, priority: 6,
    summary: 'Eiffel Tower, the Seine, the Palace of Versailles and Disneyland Paris.',
    notes: ['A Schengen visa requires an appointment with the visa application centre; appointment availability affects travel dates.', 'Travel insurance with medical cover of at least EUR 30,000 is included as required for the Schengen visa.'],
    tours: [
      ['Return airport transfers (shared)', 'transfer', 'Arrival and departure', 'economy', 18000, 18000, 'Transfers between Charles de Gaulle Airport and the hotel.'],
      ['Paris city tour with Seine river cruise', 'tour', 'Half day', 'standard', 18000, 13000, 'Panoramic city tour and a one-hour cruise on the Seine.'],
      ['Eiffel Tower summit access', 'tour', '2 hours', 'superior', 15000, 9000, 'Timed entry to the Eiffel Tower including the summit.'],
      ['Palace of Versailles day trip', 'tour', 'Full day', 'superior', 28000, 20000, 'Guided visit to the Palace of Versailles and its gardens.'],
      ['Disneyland Paris one-day ticket', 'tour', 'Full day', 'premium', 32000, 28000, 'One-day, one-park ticket with return transfers.'],
    ],
  },
  {
    key: 'murree', name: 'Murree and Galiyat', country: 'Pakistan', countryCode: 'PK', region: 'domestic', airport: 'ISB', roadFrom: ['ISB'],
    stays: [['MRE', 1]], visa: null, visaNote: '', insuranceRequired: false,
    themes: ['nature', 'family', 'honeymoon'], months: [], minNights: 2, maxNights: 6, leadDays: 2, priority: 8,
    summary: 'Hill station holiday: Mall Road, Patriata, Ayubia and Nathia Gali.',
    notes: ['Road conditions in winter may change the programme; snowfall can close certain roads.'],
    tours: [
      ['Private car with driver: Islamabad – Murree – Islamabad and local travel', 'transfer', 'Throughout', 'economy', 9000, 7000, 'Air-conditioned car with driver for the road journey and local sightseeing.'],
      ['Patriata chair lift and cable car', 'tour', 'Half day', 'standard', 3500, 2500, 'Chair lift and cable car rides at Patriata (New Murree).'],
      ['Ayubia chair lift', 'tour', '2 hours', 'standard', 3000, 2000, 'Chair lift at Ayubia National Park.'],
      ['Nathia Gali and Mushkpuri trail', 'tour', 'Full day', 'superior', 6000, 4000, 'Nathia Gali and the Mushkpuri trail (weather permitting).'],
    ],
  },
  {
    key: 'swat', name: 'Swat Valley and Malam Jabba', country: 'Pakistan', countryCode: 'PK', region: 'domestic', airport: 'ISB', roadFrom: ['ISB', 'PEW'],
    stays: [['SWT', 1]], visa: null, visaNote: '', insuranceRequired: false,
    themes: ['nature', 'family', 'history'], months: [], minNights: 3, maxNights: 7, leadDays: 2, priority: 7,
    summary: 'Swat River valley, the Malam Jabba resort and the Buddhist heritage of Swat.',
    tours: [
      ['Private car with driver: Islamabad – Swat – Islamabad and local travel', 'transfer', 'Throughout', 'economy', 14000, 10000, 'Air-conditioned car with driver for the road journey and local sightseeing.'],
      ['Malam Jabba chair lift and resort', 'tour', 'Full day', 'standard', 6000, 4000, 'Excursion to Malam Jabba with chair lift.'],
      ['Swat Museum and Buddhist sites', 'tour', 'Half day', 'superior', 4000, 3000, 'Swat Museum and the Butkara stupa.'],
      ['Kalam and Ushu Forest', 'tour', 'Full day', 'superior', 9000, 7000, 'Day trip to Kalam and Ushu Forest (road access depends on season).'],
    ],
  },
  {
    key: 'hunza', name: 'Hunza Valley', country: 'Pakistan', countryCode: 'PK', region: 'domestic', airport: 'GIL', roadFrom: [],
    stays: [['HNZ', 1]], visa: null, visaNote: '', insuranceRequired: false,
    themes: ['nature', 'family', 'honeymoon', 'history'], months: [3, 4, 5, 6, 7, 8, 9, 10, 11], minNights: 4, maxNights: 8, leadDays: 3, priority: 8,
    summary: 'Karimabad, Baltit and Altit forts, Attabad Lake and the Khunjerab Pass.',
    notes: ['Flights to Gilgit are weather dependent. If a flight is cancelled, our team will arrange travel by road on the Karakoram Highway.'],
    tours: [
      ['Gilgit Airport transfers and local transport', 'transfer', 'Throughout', 'economy', 16000, 12000, 'Road transport Gilgit – Hunza – Gilgit and local sightseeing by car.'],
      ['Baltit and Altit Forts', 'tour', 'Half day', 'standard', 5000, 3500, 'Guided visit to the historic forts of Karimabad and Altit.'],
      ['Attabad Lake and Passu Cones', 'tour', 'Full day', 'standard', 7000, 5000, 'Attabad Lake, the Hussaini suspension bridge and the Passu Cones viewpoint.'],
      ['Khunjerab Pass day trip', 'tour', 'Full day', 'superior', 14000, 10000, 'Excursion to the Pakistan–China border at Khunjerab Pass (open in season).'],
      ['Eagle\'s Nest sunrise viewpoint', 'tour', 'Early morning', 'premium', 4000, 3000, 'Sunrise over Rakaposhi and Ultar peaks from Duikar.'],
    ],
  },
  {
    key: 'skardu', name: 'Skardu', country: 'Pakistan', countryCode: 'PK', region: 'domestic', airport: 'KDU', roadFrom: [],
    stays: [['SKD', 1]], visa: null, visaNote: '', insuranceRequired: false,
    themes: ['nature', 'family', 'honeymoon'], months: [4, 5, 6, 7, 8, 9, 10], minNights: 4, maxNights: 8, leadDays: 3, priority: 7,
    summary: 'Shangrila and Kachura lakes, Shigar Fort, the cold desert and the Deosai Plains.',
    notes: ['Flights to Skardu are weather dependent. Deosai Plains are accessible only in summer.'],
    tours: [
      ['Airport transfers and local transport', 'transfer', 'Throughout', 'economy', 14000, 10000, 'Road transport between Skardu Airport, the hotel and the sightseeing locations.'],
      ['Shangrila and Upper Kachura Lakes', 'tour', 'Half day', 'standard', 6000, 4500, 'Lower Kachura (Shangrila) and Upper Kachura lakes.'],
      ['Sarfaranga Cold Desert and Shigar Fort', 'tour', 'Full day', 'superior', 8000, 6000, 'The cold desert and the restored Shigar Fort.'],
      ['Deosai Plains day trip', 'tour', 'Full day', 'superior', 15000, 11000, 'Jeep excursion to the Deosai Plains (summer only).'],
      ['Basho Valley excursion', 'tour', 'Full day', 'premium', 9000, 7000, 'Jeep excursion to the meadows of Basho Valley.'],
    ],
  },
];

// ---------------- Every other country ----------------
// One destination per country (server/lib/world.js): the main city, airport transfers, a guided city tour,
// a full-day excursion and a cultural evening. They are offered when the customer picks the country in the
// planner (searching every country at once would be slow), and can be edited in Admin › Package setup.
// Keys start with "country-".
{
  const { WORLD, SCHENGEN } = require('./world');
  const { CITIES } = require('./hotel-cities');
  const covered = new Set(TOUR_DESTINATIONS.filter((d) => d.region === 'international').map((d) => d.countryCode));
  const VISA = { GB: { code: 'GB', type: 'Standard Visitor Visa – File Preparation' }, CA: { code: 'CA', type: 'Visitor Visa – File Preparation' }, SA: { code: 'SA', type: 'Tourist E-Visa' } };
  const LONG_VISA = new Set(['GB', 'CA', 'US', 'AU', 'NZ', 'IE', 'JP', 'KR', ...SCHENGEN]);
  const cost = { 1: 0.6, 2: 0.85, 3: 1.15, 4: 1.6 };
  WORLD.forEach(([iso, country, city, airport, , , band]) => {
    if (covered.has(iso)) return;
    const hotelCity = CITIES.find((c) => c.countryCode === iso);
    if (!hotelCity) return;
    const name = hotelCity.city.replace(/ \(.*\)$/, '');
    const k = cost[band] || 1, p = (n) => Math.round((n * k) / 500) * 500;
    const schengen = SCHENGEN.includes(iso);
    TOUR_DESTINATIONS.push({
      key: `country-${iso.toLowerCase()}`, name: country, country, countryCode: iso, region: 'international', airport, roadFrom: [],
      stays: [[hotelCity.code, 1]], visa: schengen ? { code: 'EU', type: 'Short-Stay Visa – File Preparation' } : VISA[iso] || null,
      visaNote: schengen || VISA[iso] ? '' : 'Visa and entry requirements for Pakistani passport holders are checked by our team, who will advise and quote any visa or e-visa fee before booking.',
      insuranceRequired: schengen, themes: ['leisure', 'history', 'family'], months: [], minNights: 2, maxNights: 21, leadDays: LONG_VISA.has(iso) ? 30 : 10, priority: 1,
      summary: `${name}, ${country}: hotel, a guided city tour, excursions and a cultural evening, arranged by our team.`,
      notes: [`Entry, visa and vaccination requirements for ${country} are confirmed by our team before the package is booked.`],
      tours: [
        ['Return airport transfers (private)', 'transfer', 'Arrival and departure', 'economy', p(7000), p(7000), `Transfers between ${airport} airport and the hotel.`],
        [`${name} city tour with local guide`, 'tour', 'Half day', 'standard', p(8000), p(6000), `The principal sights of ${name} with a licensed local guide.`],
        [`Full-day excursion from ${name}`, 'tour', 'Full day', 'superior', p(16000), p(12000), `A day trip to the best-known attraction near ${name}, with transport and guide.`],
        [`${name} cultural evening with dinner`, 'tour', 'Evening', 'premium', p(14000), p(10000), 'Traditional dinner with local music or a cultural performance.'],
      ],
    });
  });
}

module.exports = { TOUR_TIERS, TOUR_THEMES, TOUR_DESTINATIONS };

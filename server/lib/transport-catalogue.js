'use strict';
// Starting catalogue for Excursions, Transfers and eSIM: everything bought on its own, without a flight or hotel.
// Excursions: excursions, attraction tickets, cruises and events. Transfers: airport transfers, car rental, domestic and international
// bus, rail and ferry. eSIM: travel eSIMs, a section of their own. Prices are PKR placeholders: replace them before launch.
// The browser demo receives this data as JSON (scripts/demo-gen.js), so keep ticketQuote() free of require().
//
// unit: how the price is counted
//   person       priceAdult per adult, priceChild per child
//   vehicle      priceAdult per vehicle (airport transfers)
//   vehicle_day  priceAdult per vehicle per day (car rental)
//   cabin        price of the chosen cabin type (details.cabins) per cabin, for the whole cruise;
//                priceAdult is the lowest cabin price ("from"). details also holds nights and ports.

// The three sections they are shown in. The addresses /things-to-do and /getting-around are kept so existing links still work.
const TICKET_GROUPS = [
  { key: 'transport', label: 'Transfers', path: '/getting-around', title: 'Transfers', note: 'Private airport transfers and car rental, with a driver or self-drive.' },
  { key: 'activities', label: 'Excursions', path: '/things-to-do', title: 'Excursions', note: 'Excursions and day trips, attraction tickets and events, bookable on their own.' },
  { key: 'esim', label: 'eSIM', path: '/esim', title: 'Travel eSIM', note: 'Mobile data for your trip, delivered to your phone before you travel.' },
  { key: 'cruises', label: 'Cruises', path: '/cruises', title: 'Cruises', note: 'Sea, river and harbour cruises, and ferry tickets.' },
  { key: 'rail', label: 'Rail', path: '/rail', title: 'Rail Tickets', note: 'Train tickets between cities, with the full price shown before you book.' },
  { key: 'buses', label: 'Buses', path: '/bus', title: 'Bus Tickets', note: 'Bus tickets within a country and across borders.' },
];

const TRANSPORT_CATEGORIES = [
  { key: 'excursion', one: 'Excursion', group: 'activities', label: 'Excursions', path: '/excursions', icon: 'compass', search: 'city', dateLabel: 'Date', title: 'Excursions and Day Trips', note: 'Guided walks, day trips and activities, bookable without a flight or hotel.' },
  { key: 'attraction', one: 'Attraction', group: 'activities', label: 'Attractions', path: '/attractions', icon: 'star', search: 'city', dateLabel: 'Visit Date', title: 'Attraction Tickets', note: 'Entry tickets for landmarks, museums, observation decks and theme parks.' },
  { key: 'cruise', one: 'Cruise', group: 'cruises', label: 'Cruises', path: '/cruises', icon: 'cruise', search: 'city', searchLabel: 'Departure Port', dateLabel: 'Sailing Date', title: 'Cruises', note: 'Multi-night cruises with your choice of cabin, priced per cabin for the whole voyage.' },
  { key: 'event', one: 'Event', group: 'activities', label: 'Events', path: '/events', icon: 'ticket', search: 'city', dateLabel: 'Event Date', title: 'Event Tickets', note: 'Tickets for matches, concerts, festivals and cultural evenings.' },
  { key: 'airport_transfer', one: 'Airport Transfer', group: 'transport', label: 'Airport Transfers', path: '/airport-transfers', icon: 'plane', search: 'city', dateLabel: 'Transfer Date', title: 'Airport Transfers', note: 'Private transfers between the airport and your hotel, priced per vehicle.' },
  { key: 'car_rental', one: 'Car Rental', group: 'transport', label: 'Car Rental', path: '/car-rental', icon: 'car', search: 'city', dateLabel: 'Pick-up Date', title: 'Car Rental', note: 'Cars with a driver, or self-drive, priced per day.' },
  { key: 'domestic_bus', one: 'Bus', group: 'buses', label: 'Domestic', path: '/bus', icon: 'bus', search: 'route', dateLabel: 'Travel Date', title: 'Bus Tickets', note: 'Intercity coach travel within one country.' },
  { key: 'international_bus', one: 'International Bus', group: 'buses', label: 'International', path: '/international-bus', icon: 'bus', search: 'route', dateLabel: 'Travel Date', title: 'International Bus Tickets', note: 'Cross-border coach routes. Every traveller must already hold a valid visa for the destination.' },
  { key: 'rail', one: 'Rail', group: 'rail', label: 'Rail', path: '/rail', icon: 'train', search: 'route', dateLabel: 'Travel Date', title: 'Rail Tickets', note: 'Intercity train travel.' },
  { key: 'ferry', one: 'Ferry', group: 'cruises', label: 'Ferries', path: '/ferry', icon: 'ship', search: 'route', dateLabel: 'Sailing Date', title: 'Ferry Tickets', note: 'Ferry crossings between islands and coastal cities.' },
  { key: 'esim', one: 'eSIM', group: 'esim', label: 'eSIM', path: '/esim', icon: 'sim', search: 'city', dateLabel: 'Activation Date', title: 'Travel eSIM', note: 'Mobile data for your trip, delivered to your phone before you travel.' },
];

const SAMPLE_EVENT = 'Sample listing: dates, venues and seating are confirmed when booking opens.';
const VISA_IN = (c) => `A valid ${c} visa, held by every traveller before booking, is required. It is not arranged as part of this ticket.`;
const P = (category, name, operator, origin, destination, classLabel, duration, frequency, priceAdult, priceChild, unit, description, notes, details) =>
  ({ category, name, operator, origin, destination, classLabel, duration, frequency, priceAdult, priceChild, unit, description, notes: notes || null, details: details || null });

// Cruises: nights, the ports in order, and cabin types (price per cabin for the whole cruise; guests = most a cabin sleeps)
const CABINS = (interior, oceanView, balcony, suite) => [
  { type: 'Interior', price: interior, guests: 2, note: 'No window; the best value' },
  { type: 'Ocean View', price: oceanView, guests: 2, note: 'A window onto the sea' },
  { type: 'Balcony', price: balcony, guests: 3, note: 'A private balcony' },
  { type: 'Suite', price: suite, guests: 4, note: 'More space, a large balcony and priority boarding' },
];
const CRUISE_VISAS = (countries) => `Every guest needs a visa (or visa-free entry) for each country the ship visits: ${countries}. Check these before booking; they are not arranged as part of the cruise.`;
const cruise = (name, from, nights, months, ports, countries, cabins, description) =>
  P('cruise', name, 'Partner cruise line', from, from, `${nights} nights, ${ports.length - 1} stops`, `${nights} nights`, months, cabins[0].price, 0, 'cabin', description, CRUISE_VISAS(countries), { nights, ports, cabins });

const TRANSPORT_PRODUCTS = [
  // ---- Excursions ----
  P('excursion', 'Lahore Old City Food Street Walking Tour', 'Local guide', 'Lahore', 'Lahore', 'Guided, small group', '3 hours', 'Daily (evenings)', 3500, 2000, 'person',
    'A guided walk through the Walled City food street, tasting Lahori specialities with a local guide.'),
  P('excursion', 'Karachi Harbour Sunset Cruise', 'Local operator', 'Karachi', 'Karachi', 'Boat, shared', '2 hours', 'Daily', 4500, 3000, 'person',
    'A boat trip along the Karachi coastline at sunset, with light refreshments on board.'),
  P('excursion', 'Islamabad Margalla Hills Guided Hike', 'Local guide', 'Islamabad', 'Islamabad', 'Guided, small group', 'Half day', 'Daily (weather permitting)', 3000, 2000, 'person',
    'A guided hike on the Margalla trails, ending at a viewpoint over the city.'),
  P('excursion', 'Hunza Valley Day Excursion', 'Local operator', 'Hunza', 'Hunza', 'Private car with driver-guide', 'Full day', 'April to October', 8000, 5000, 'person',
    'Karimabad, Altit and Baltit forts and the Attabad Lake viewpoint in one day.'),
  P('excursion', 'Skardu Valley Jeep Safari', 'Local operator', 'Skardu', 'Skardu', '4x4 jeep, shared', 'Full day', 'May to September', 9500, 6000, 'person',
    'A jeep safari to Shangrila and Upper Kachura Lake with a local driver-guide.'),
  P('excursion', 'Dubai Desert Safari with Barbecue Dinner', 'Local operator', 'Dubai', 'Dubai', 'Shared 4x4', 'Evening (about 6 hours)', 'Daily', 14000, 11000, 'person',
    'Dune drive, camel ride, sandboarding and a barbecue dinner at a desert camp.'),
  P('excursion', 'Istanbul Bosphorus Cruise', 'Local operator', 'Istanbul', 'Istanbul', 'Shared cruise', '2 hours', 'Daily', 8000, 6000, 'person',
    'A cruise along the Bosphorus between Europe and Asia, past palaces and waterfront mansions.'),

  // ---- Attraction tickets ----
  P('attraction', 'Lahore Fort and Badshahi Mosque, Guided Entry', 'Local guide', 'Lahore', 'Lahore', 'Entry with guide', '3 hours', 'Daily', 2500, 1500, 'person',
    'Entry to Lahore Fort with a guide, followed by a visit to the Badshahi Mosque. Modest dress is required at the mosque.'),
  P('attraction', 'Burj Khalifa, At the Top (Levels 124 and 125)', 'Attraction operator', 'Dubai', 'Dubai', 'Timed entry', '1 to 2 hours', 'Daily', 16000, 13000, 'person',
    'Timed entry to the observation decks of the world’s tallest building.'),
  P('attraction', 'Dubai Frame', 'Attraction operator', 'Dubai', 'Dubai', 'General admission', '1 hour', 'Daily', 5500, 3500, 'person',
    'Entry to the sky deck with views over old and new Dubai.'),
  P('attraction', 'Topkapi Palace, Istanbul', 'Attraction operator', 'Istanbul', 'Istanbul', 'Entry ticket', '2 to 3 hours', 'Wednesday to Monday', 12000, 6000, 'person',
    'Entry to the palace of the Ottoman sultans, including the main courtyards and treasury.'),
  P('attraction', 'Universal Studios Singapore, One-Day Pass', 'Attraction operator', 'Singapore', 'Singapore', 'One-day pass', 'Full day', 'Daily', 22000, 17000, 'person',
    'Full-day entry to the theme park on Sentosa Island.'),

  // ---- Cruises (per cabin, whole voyage; sample itineraries and prices) ----
  cruise('Arabian Gulf Cruise from Dubai', 'Dubai', 7, 'November to March', ['Dubai', 'Abu Dhabi', 'Sir Bani Yas Island', 'Doha', 'Bahrain', 'Dubai'], 'United Arab Emirates, Qatar and Bahrain',
    CABINS(285000, 345000, 420000, 690000), 'A week in the Gulf: Abu Dhabi, a beach day on Sir Bani Yas Island, Doha and Bahrain, returning to Dubai. Meals on board are included.'),
  cruise('Dubai, Muscat and Khasab Cruise', 'Dubai', 4, 'November to March', ['Dubai', 'Khasab', 'Muscat', 'Dubai'], 'United Arab Emirates and Oman',
    CABINS(165000, 199000, 245000, 410000), 'A short cruise to the fjords of Musandam at Khasab and the old town of Muscat. Meals on board are included.'),
  cruise('Western Mediterranean Cruise', 'Barcelona', 7, 'April to October', ['Barcelona', 'Marseille', 'Genoa', 'Rome (Civitavecchia)', 'Naples', 'Palma de Mallorca', 'Barcelona'], 'Spain, France and Italy (a multiple-entry Schengen visa)',
    CABINS(390000, 465000, 560000, 920000), 'Barcelona, Marseille, Genoa, Rome, Naples and Mallorca in one week. Meals on board are included.'),
  cruise('Greek Islands and Turkey Cruise', 'Istanbul', 4, 'April to October', ['Istanbul', 'Mykonos', 'Santorini', 'Kusadasi (Ephesus)', 'Istanbul'], 'Turkey and Greece (a Turkish visa and a multiple-entry Schengen visa)',
    CABINS(230000, 279000, 340000, 560000), 'From Istanbul to Mykonos and Santorini, with a stop at Kusadasi for ancient Ephesus. Meals on board are included.'),
  cruise('Singapore, Penang and Phuket Cruise', 'Singapore', 4, 'All year', ['Singapore', 'Penang', 'Phuket', 'Singapore'], 'Singapore, Malaysia and Thailand',
    CABINS(150000, 185000, 230000, 395000), 'A short South-East Asia cruise to Penang and Phuket from Singapore. Meals on board are included.'),

  // ---- Event tickets ----
  P('event', 'Cricket Match, Enclosure Seat', 'Event organiser', 'Lahore', 'Lahore', 'Enclosure seating', 'Match day', 'As scheduled', 3000, 3000, 'person',
    'A reserved enclosure seat for a scheduled match at the stadium.', SAMPLE_EVENT),
  P('event', 'Qawwali Night, Reserved Seating', 'Event organiser', 'Lahore', 'Lahore', 'Reserved seat', 'Evening', 'As scheduled', 4500, 4500, 'person',
    'An evening of live qawwali in a reserved seat.', SAMPLE_EVENT),
  P('event', 'Concert, General Admission', 'Event organiser', 'Dubai', 'Dubai', 'General admission', 'Evening', 'As scheduled', 18000, 18000, 'person',
    'General admission to a scheduled concert.', SAMPLE_EVENT),

  // ---- Car rental (per vehicle per day) ----
  P('car_rental', 'Economy Car with Driver', 'Partner rental company', 'Lahore', 'Lahore', 'Sedan (Toyota Corolla or similar), up to 3 passengers', '10 hours a day, within the city', 'Daily', 9000, 0, 'vehicle_day',
    'A car with a driver for city travel. Fuel and the driver are included within city limits.'),
  P('car_rental', 'SUV with Driver', 'Partner rental company', 'Islamabad', 'Islamabad', 'SUV, up to 5 passengers', '10 hours a day', 'Daily', 16000, 0, 'vehicle_day',
    'A larger vehicle with a driver, suited to families and groups.'),
  P('car_rental', 'Northern Areas 4x4 with Driver', 'Partner rental company', 'Islamabad', 'Gilgit-Baltistan', 'Toyota Prado or similar, up to 5 passengers', 'Per day', 'Daily', 22000, 0, 'vehicle_day',
    'A 4x4 with an experienced mountain driver for Hunza, Skardu and the northern valleys. Fuel is included on the agreed route.'),
  P('car_rental', 'Karachi Economy Car with Driver', 'Partner rental company', 'Karachi', 'Karachi', 'Sedan, up to 3 passengers', '10 hours a day, within the city', 'Daily', 9000, 0, 'vehicle_day',
    'A car with a driver for city travel in Karachi.'),
  P('car_rental', 'Self-Drive Compact Car, Dubai', 'Partner rental company', 'Dubai', 'Dubai', 'Compact (Nissan Sunny or similar)', 'Per day', 'Daily', 7500, 0, 'vehicle_day',
    'A compact self-drive car with basic insurance.', 'An International Driving Permit and a credit card in the driver’s name are required at pick-up.'),

  // ---- Airport transfers (per vehicle) ----
  P('airport_transfer', 'Lahore Airport (LHE) to City Hotel', 'Partner transfer company', 'Lahore', 'Lahore', 'Private sedan, up to 3 passengers', 'About 45 minutes', '24 hours', 3500, 0, 'vehicle',
    'Meet-and-greet at arrivals and a private car to your hotel in Lahore.'),
  P('airport_transfer', 'Islamabad Airport (ISB) to City Hotel', 'Partner transfer company', 'Islamabad', 'Islamabad', 'Private sedan, up to 3 passengers', 'About 45 minutes', '24 hours', 4500, 0, 'vehicle',
    'Meet-and-greet at arrivals and a private car to your hotel in Islamabad or Rawalpindi.'),
  P('airport_transfer', 'Karachi Airport (KHI) to City Hotel', 'Partner transfer company', 'Karachi', 'Karachi', 'Private sedan, up to 3 passengers', 'About 40 minutes', '24 hours', 3500, 0, 'vehicle',
    'Meet-and-greet at arrivals and a private car to your hotel in Karachi.'),
  P('airport_transfer', 'Dubai Airport (DXB) to Hotel', 'Partner transfer company', 'Dubai', 'Dubai', 'Private sedan, up to 3 passengers', 'About 30 minutes', '24 hours', 9000, 0, 'vehicle',
    'A private car from Dubai International Airport to your hotel.'),
  P('airport_transfer', 'Istanbul Airport (IST) to Hotel', 'Partner transfer company', 'Istanbul', 'Istanbul', 'Private van, up to 6 passengers', 'About 60 minutes', '24 hours', 14000, 0, 'vehicle',
    'A private van from Istanbul Airport to your hotel, suited to families.'),
  P('airport_transfer', 'Jeddah Airport (JED) to Makkah Hotel', 'Partner transfer company', 'Jeddah', 'Makkah', 'Private van, up to 6 passengers', 'About 90 minutes', '24 hours', 18000, 0, 'vehicle',
    'A private van from King Abdulaziz International Airport to your hotel in Makkah.'),

  // ---- Domestic bus ----
  P('domestic_bus', 'Lahore to Islamabad', 'Partner coach operator', 'Lahore', 'Islamabad', 'Business class (reclining seats, Wi-Fi)', '5 hours', 'Several departures a day', 2500, 2000, 'person',
    'Direct motorway coach between Lahore and Islamabad.'),
  P('domestic_bus', 'Karachi to Hyderabad', 'Partner coach operator', 'Karachi', 'Hyderabad', 'Standard AC', '3 hours', 'Several departures a day', 1200, 900, 'person',
    'Direct coach between Karachi and Hyderabad.'),
  P('domestic_bus', 'Lahore to Multan', 'Partner coach operator', 'Lahore', 'Multan', 'Standard AC', '6 hours', 'Several departures a day', 2200, 1800, 'person',
    'Direct motorway coach between Lahore and Multan.'),
  P('domestic_bus', 'Islamabad to Peshawar', 'Partner coach operator', 'Islamabad', 'Peshawar', 'Business class (reclining seats, Wi-Fi)', '2.5 hours', 'Several departures a day', 1500, 1200, 'person',
    'Direct motorway coach between Islamabad and Peshawar.'),
  P('domestic_bus', 'Quetta to Karachi', 'Partner coach operator', 'Quetta', 'Karachi', 'Sleeper', '14 hours', 'Daily (overnight)', 4800, 3800, 'person',
    'Overnight sleeper coach between Quetta and Karachi.'),
  P('domestic_bus', 'Rawalpindi to Gilgit', 'Partner coach operator', 'Rawalpindi', 'Gilgit', 'Executive', 'About 18 hours', 'Daily', 5500, 4500, 'person',
    'Coach along the Karakoram Highway to Gilgit. Road conditions can affect timings.'),

  // ---- Local options abroad (shown first to visitors connecting from that country) ----
  // United States
  P('attraction', 'Empire State Building Observatory', 'Attraction operator', 'New York', 'New York', 'Timed entry', '1 to 2 hours', 'Daily', 13500, 12000, 'person', 'Entry to the 86th-floor observatory.'),
  P('attraction', 'Statue of Liberty and Ellis Island Ferry Ticket', 'Attraction operator', 'New York', 'New York', 'Ferry and entry', 'Half day', 'Daily', 9000, 5000, 'person', 'Ferry to Liberty Island and Ellis Island with entry to the grounds and museum.'),
  P('excursion', 'Niagara Falls Day Trip from New York', 'Local operator', 'New York', 'Niagara Falls', 'Coach, small group', 'Full day', 'Several days a week', 55000, 48000, 'person', 'A long day trip to the American side of Niagara Falls.'),
  P('airport_transfer', 'New York JFK Airport to Manhattan Hotel', 'Partner transfer company', 'New York', 'New York', 'Private sedan, up to 3 passengers', 'About 60 minutes', '24 hours', 30000, 0, 'vehicle', 'A private car from JFK to your hotel in Manhattan.'),
  P('car_rental', 'Self-Drive Midsize Car, New York', 'Partner rental company', 'New York', 'New York', 'Midsize (Toyota Camry or similar)', 'Per day', 'Daily', 22000, 0, 'vehicle_day', 'A midsize self-drive car with basic insurance.', 'A valid driving licence and a credit card in the driver\u2019s name are required at pick-up.'),
  P('domestic_bus', 'New York to Washington DC', 'Partner coach operator', 'New York', 'Washington DC', 'Standard (Wi-Fi, power sockets)', '4.5 hours', 'Several departures a day', 9500, 9500, 'person', 'Intercity coach between New York and Washington DC.'),
  P('domestic_bus', 'New York to Boston', 'Partner coach operator', 'New York', 'Boston', 'Standard (Wi-Fi, power sockets)', '4.5 hours', 'Several departures a day', 8500, 8500, 'person', 'Intercity coach between New York and Boston.'),
  P('rail', 'New York to Washington DC', 'Rail operator', 'New York', 'Washington DC', 'Coach class', 'About 3.5 hours', 'Several departures a day', 28000, 14000, 'person', 'Intercity train on the Northeast Corridor.'),
  P('esim', 'USA eSIM, 10 GB for 30 days', 'eSIM provider', 'United States', 'United States', 'Data only', '30 days', 'Delivered before you travel', 7000, 7000, 'person', 'Mobile data across the United States.', 'Needs an unlocked phone that supports eSIM. Data only: no local phone number.'),
  // United Kingdom
  P('attraction', 'London Eye', 'Attraction operator', 'London', 'London', 'Standard entry', '30 minutes', 'Daily', 12000, 10000, 'person', 'A ride on the observation wheel on the South Bank.'),
  P('attraction', 'Tower of London', 'Attraction operator', 'London', 'London', 'Entry ticket', '2 to 3 hours', 'Daily', 12500, 6500, 'person', 'Entry to the fortress, including the Crown Jewels.'),
  P('excursion', 'Stonehenge and Bath Day Trip from London', 'Local operator', 'London', 'Bath', 'Coach, guided', 'Full day', 'Daily', 32000, 28000, 'person', 'Coach trip to Stonehenge and the city of Bath with a guide.'),
  P('airport_transfer', 'London Heathrow (LHR) to Central London Hotel', 'Partner transfer company', 'London', 'London', 'Private saloon, up to 3 passengers', 'About 60 minutes', '24 hours', 28000, 0, 'vehicle', 'A private car from Heathrow to your hotel in central London.'),
  P('car_rental', 'Self-Drive Compact Car, London', 'Partner rental company', 'London', 'London', 'Compact (Vauxhall Corsa or similar)', 'Per day', 'Daily', 18000, 0, 'vehicle_day', 'A compact self-drive car with basic insurance.', 'A valid driving licence and a credit card in the driver\u2019s name are required at pick-up.'),
  P('domestic_bus', 'London to Manchester', 'Partner coach operator', 'London', 'Manchester', 'Standard', '5 hours', 'Several departures a day', 6500, 6500, 'person', 'Intercity coach between London and Manchester.'),
  P('domestic_bus', 'London to Birmingham', 'Partner coach operator', 'London', 'Birmingham', 'Standard', '3 hours', 'Several departures a day', 4500, 4500, 'person', 'Intercity coach between London and Birmingham.'),
  P('rail', 'London to Manchester', 'Rail operator', 'London', 'Manchester', 'Standard class', 'About 2 hours', 'Several departures an hour', 26000, 13000, 'person', 'Intercity train between London Euston and Manchester Piccadilly.'),
  P('rail', 'London to Edinburgh', 'Rail operator', 'London', 'Edinburgh', 'Standard class', 'About 4.5 hours', 'Hourly', 34000, 17000, 'person', 'Intercity train between London King\u2019s Cross and Edinburgh.'),
  P('esim', 'UK eSIM, 10 GB for 30 days', 'eSIM provider', 'United Kingdom', 'United Kingdom', 'Data only', '30 days', 'Delivered before you travel', 6000, 6000, 'person', 'Mobile data across the United Kingdom.', 'Needs an unlocked phone that supports eSIM. Data only: no local phone number.'),
  // Canada
  P('excursion', 'Niagara Falls Day Trip from Toronto', 'Local operator', 'Toronto', 'Niagara Falls', 'Coach, small group', 'Full day', 'Daily', 30000, 25000, 'person', 'Day trip to Niagara Falls with free time at the falls.'),
  P('airport_transfer', 'Toronto Pearson (YYZ) to Downtown Hotel', 'Partner transfer company', 'Toronto', 'Toronto', 'Private sedan, up to 3 passengers', 'About 40 minutes', '24 hours', 22000, 0, 'vehicle', 'A private car from Pearson Airport to your hotel in downtown Toronto.'),
  P('car_rental', 'Self-Drive Midsize Car, Toronto', 'Partner rental company', 'Toronto', 'Toronto', 'Midsize', 'Per day', 'Daily', 19000, 0, 'vehicle_day', 'A midsize self-drive car with basic insurance.', 'A valid driving licence and a credit card in the driver\u2019s name are required at pick-up.'),
  P('domestic_bus', 'Toronto to Montreal', 'Partner coach operator', 'Toronto', 'Montreal', 'Standard', '6 hours', 'Several departures a day', 12000, 12000, 'person', 'Intercity coach between Toronto and Montreal.'),
  P('rail', 'Toronto to Montreal', 'Rail operator', 'Toronto', 'Montreal', 'Economy class', 'About 5 hours', 'Several departures a day', 24000, 12000, 'person', 'Intercity train between Toronto and Montreal.'),
  P('esim', 'Canada eSIM, 10 GB for 30 days', 'eSIM provider', 'Canada', 'Canada', 'Data only', '30 days', 'Delivered before you travel', 7500, 7500, 'person', 'Mobile data across Canada.', 'Needs an unlocked phone that supports eSIM. Data only: no local phone number.'),
  // Gulf
  P('domestic_bus', 'Dubai to Abu Dhabi', 'Partner coach operator', 'Dubai', 'Abu Dhabi', 'Standard', '2 hours', 'Several departures an hour', 2500, 2500, 'person', 'Intercity coach between Dubai and Abu Dhabi.'),
  P('airport_transfer', 'Abu Dhabi Airport (AUH) to Hotel', 'Partner transfer company', 'Abu Dhabi', 'Abu Dhabi', 'Private sedan, up to 3 passengers', 'About 30 minutes', '24 hours', 9500, 0, 'vehicle', 'A private car from Abu Dhabi airport to your hotel.'),
  P('domestic_bus', 'Makkah to Madinah', 'Partner coach operator', 'Makkah', 'Madinah', 'Standard', 'About 5 hours', 'Several departures a day', 6000, 6000, 'person', 'Intercity coach between Makkah and Madinah.'),
  P('airport_transfer', 'Madinah Airport (MED) to Hotel', 'Partner transfer company', 'Madinah', 'Madinah', 'Private sedan, up to 3 passengers', 'About 25 minutes', '24 hours', 9000, 0, 'vehicle', 'A private car from Madinah airport to your hotel.'),
  P('excursion', 'Doha Desert Safari and Inland Sea', 'Local operator', 'Doha', 'Doha', 'Shared 4x4', 'Half day', 'Daily', 18000, 14000, 'person', 'Dune drive to the Inland Sea with a stop at a desert camp.'),
  P('airport_transfer', 'Doha Hamad Airport (DOH) to Hotel', 'Partner transfer company', 'Doha', 'Doha', 'Private sedan, up to 3 passengers', 'About 25 minutes', '24 hours', 9500, 0, 'vehicle', 'A private car from Hamad International Airport to your hotel.'),
  // Europe, Australia, Malaysia
  P('attraction', 'Eiffel Tower, Summit Access', 'Attraction operator', 'Paris', 'Paris', 'Timed entry', '2 hours', 'Daily', 13000, 6500, 'person', 'Lift access to the summit of the Eiffel Tower.'),
  P('airport_transfer', 'Paris CDG Airport to Central Paris Hotel', 'Partner transfer company', 'Paris', 'Paris', 'Private sedan, up to 3 passengers', 'About 50 minutes', '24 hours', 26000, 0, 'vehicle', 'A private car from Charles de Gaulle airport to your hotel.'),
  P('airport_transfer', 'Frankfurt Airport (FRA) to City Hotel', 'Partner transfer company', 'Frankfurt', 'Frankfurt', 'Private sedan, up to 3 passengers', 'About 25 minutes', '24 hours', 20000, 0, 'vehicle', 'A private car from Frankfurt airport to your hotel.'),
  P('rail', 'Frankfurt to Berlin', 'Rail operator', 'Frankfurt', 'Berlin', 'Second class', 'About 4 hours', 'Hourly', 30000, 15000, 'person', 'High-speed train between Frankfurt and Berlin.'),
  P('rail', 'Paris to Lyon', 'Rail operator', 'Paris', 'Lyon', 'Second class', 'About 2 hours', 'Hourly', 24000, 12000, 'person', 'High-speed train between Paris and Lyon.'),
  P('international_bus', 'Berlin to Prague', 'Partner coach operator', 'Berlin', 'Prague', 'Standard', '4.5 hours', 'Several departures a day', 9000, 9000, 'person', 'Coach between Berlin and Prague, both inside the Schengen Area.'),
  P('attraction', 'Sydney Opera House Guided Tour', 'Attraction operator', 'Sydney', 'Sydney', 'Guided tour', '1 hour', 'Daily', 11000, 7000, 'person', 'A guided tour inside the Sydney Opera House.'),
  P('airport_transfer', 'Sydney Airport (SYD) to City Hotel', 'Partner transfer company', 'Sydney', 'Sydney', 'Private sedan, up to 3 passengers', 'About 30 minutes', '24 hours', 22000, 0, 'vehicle', 'A private car from Sydney airport to your hotel.'),
  P('rail', 'Sydney to Melbourne', 'Rail operator', 'Sydney', 'Melbourne', 'Economy seat', 'About 11 hours', 'Twice a day', 22000, 11000, 'person', 'Intercity train between Sydney and Melbourne.'),
  P('esim', 'Australia eSIM, 10 GB for 30 days', 'eSIM provider', 'Australia', 'Australia', 'Data only', '30 days', 'Delivered before you travel', 7000, 7000, 'person', 'Mobile data across Australia.', 'Needs an unlocked phone that supports eSIM. Data only: no local phone number.'),
  P('airport_transfer', 'Kuala Lumpur Airport (KUL) to City Hotel', 'Partner transfer company', 'Kuala Lumpur', 'Kuala Lumpur', 'Private sedan, up to 3 passengers', 'About 60 minutes', '24 hours', 9500, 0, 'vehicle', 'A private car from KLIA to your hotel in Kuala Lumpur.'),
  P('international_bus', 'Kuala Lumpur to Singapore', 'Partner coach operator', 'Kuala Lumpur', 'Singapore', 'Executive', 'About 6 hours', 'Several departures a day', 6000, 6000, 'person', 'Coach between Kuala Lumpur and Singapore.', 'Singapore entry rules apply.'),
  // For overseas visitors coming to Pakistan
  P('esim', 'Pakistan eSIM, 15 GB for 30 days', 'eSIM provider', 'Pakistan', 'Pakistan', 'Data only', '30 days', 'Delivered before you travel', 4500, 4500, 'person', 'Mobile data for your visit to Pakistan.', 'Needs an unlocked phone that supports eSIM. Data only: no local phone number.'),

  // ---- International bus ----
  P('international_bus', 'Lahore to Delhi (via Wagah)', 'Partner coach operator', 'Lahore', 'Delhi', 'Economy', '10 hours', 'Twice a week', 6000, 5000, 'person',
    'Cross-border coach via the Wagah border, including the border formalities stop.', VISA_IN('Indian')),
  P('international_bus', 'Lahore to Amritsar', 'Partner coach operator', 'Lahore', 'Amritsar', 'Economy', '4 hours', 'Daily', 3500, 3000, 'person',
    'Cross-border coach via the Wagah border.', VISA_IN('Indian')),
  P('international_bus', 'Quetta to Taftan and Zahedan', 'Partner coach operator', 'Quetta', 'Zahedan', 'Standard', 'About 12 hours', 'Several days a week', 5500, 4500, 'person',
    'Coach to the Taftan border and on to Zahedan, used by pilgrims travelling by road to Iran.', VISA_IN('Iranian')),
  P('international_bus', 'Islamabad to Kashgar (via Khunjerab)', 'Partner coach operator', 'Islamabad', 'Kashgar', 'Standard', 'About 3 days (with overnight stops)', 'May to November', 28000, 24000, 'person',
    'Coach along the Karakoram Highway via the Khunjerab Pass to Kashgar in western China.', VISA_IN('Chinese')),

  // ---- Rail ----
  P('rail', 'Lahore to Karachi', 'Pakistan Railways', 'Lahore', 'Karachi', 'Business class', '18 hours', 'Daily (overnight)', 6500, 5000, 'person',
    'Overnight intercity train between Lahore and Karachi.'),
  P('rail', 'Rawalpindi to Peshawar', 'Pakistan Railways', 'Rawalpindi', 'Peshawar', 'Economy AC', '4 hours', 'Daily', 1800, 1400, 'person',
    'Daytime intercity train between Rawalpindi and Peshawar.'),
  P('rail', 'Karachi to Quetta', 'Pakistan Railways', 'Karachi', 'Quetta', 'Sleeper', '20 hours', 'Daily (overnight)', 5000, 4000, 'person',
    'Overnight intercity train between Karachi and Quetta.'),
  P('rail', 'Lahore to Rawalpindi', 'Pakistan Railways', 'Lahore', 'Rawalpindi', 'AC Standard', '4.5 hours', 'Several departures a day', 2000, 1600, 'person',
    'Daytime intercity train between Lahore and Rawalpindi.'),
  P('rail', 'Haramain High-Speed Railway, Jeddah to Madinah', 'Rail operator', 'Jeddah', 'Madinah', 'Economy', 'About 2 hours', 'Several departures a day', 14000, 10000, 'person',
    'High-speed train between Jeddah and Madinah, popular with Umrah travellers.', 'A valid Saudi visa (Umrah or tourist) is required.'),

  // ---- Ferry ----
  P('ferry', 'Piraeus (Athens) to Santorini', 'Partner ferry operator', 'Athens', 'Santorini', 'Economy seat', '5 to 8 hours', 'Daily (more often in summer)', 18000, 9000, 'person',
    'Ferry from the port of Athens to Santorini.', VISA_IN('Schengen')),
  P('ferry', 'Bodrum to Kos', 'Partner ferry operator', 'Bodrum', 'Kos', 'Economy', 'About 1 hour', 'Daily (summer)', 14000, 7000, 'person',
    'Short crossing from Turkey to the Greek island of Kos. You leave Turkey and enter the Schengen Area.', 'Valid Turkish and Schengen visas are required.'),
  P('ferry', 'Penang to Langkawi', 'Partner ferry operator', 'Penang', 'Langkawi', 'Economy', 'About 3 hours', 'Daily', 9000, 6000, 'person',
    'Ferry between Penang and Langkawi in Malaysia.'),
  P('ferry', 'Singapore to Batam', 'Partner ferry operator', 'Singapore', 'Batam', 'Economy', 'About 1 hour', 'Several sailings a day', 8000, 6000, 'person',
    'Ferry from Singapore to Batam island in Indonesia.', 'Indonesian entry rules apply.'),
  P('ferry', 'Istanbul: Eminonu to Kadikoy', 'City ferry', 'Istanbul', 'Istanbul', 'Standard', 'About 20 minutes', 'Every 20 minutes', 600, 300, 'person',
    'The classic city ferry across the Bosphorus between the European and Asian sides of Istanbul.'),

  // ---- eSIM ----
  P('esim', 'UAE eSIM, 10 GB for 30 days', 'eSIM provider', 'United Arab Emirates', 'United Arab Emirates', 'Data only', '30 days', 'Delivered before you travel', 5500, 5500, 'person',
    'Mobile data in the UAE, activated when you land.', 'Needs an unlocked phone that supports eSIM. Data only: no local phone number.'),
  P('esim', 'Saudi Arabia eSIM, 10 GB for 30 days', 'eSIM provider', 'Saudi Arabia', 'Saudi Arabia', 'Data only', '30 days', 'Delivered before you travel', 6000, 6000, 'person',
    'Mobile data in Saudi Arabia, suited to Umrah travellers.', 'Needs an unlocked phone that supports eSIM. Data only: no local phone number.'),
  P('esim', 'Europe eSIM, 20 GB for 30 days', 'eSIM provider', 'Europe (Schengen countries)', 'Europe (Schengen countries)', 'Data only', '30 days', 'Delivered before you travel', 9500, 9500, 'person',
    'Mobile data across the Schengen countries on one eSIM.', 'Needs an unlocked phone that supports eSIM. Data only: no local phone number.'),
  P('esim', 'Turkey eSIM, 10 GB for 15 days', 'eSIM provider', 'Turkey', 'Turkey', 'Data only', '15 days', 'Delivered before you travel', 5000, 5000, 'person',
    'Mobile data in Turkey.', 'Needs an unlocked phone that supports eSIM. Data only: no local phone number.'),
  P('esim', 'Asia eSIM, 15 GB for 30 days', 'eSIM provider', 'Thailand, Malaysia, Singapore, Indonesia', 'Thailand, Malaysia, Singapore, Indonesia', 'Data only', '30 days', 'Delivered before you travel', 7500, 7500, 'person',
    'Mobile data across four South-East Asian countries.', 'Needs an unlocked phone that supports eSIM. Data only: no local phone number.'),
];

// Where each product takes place (ISO country codes), from its departure city. Visitors see their own country's
// options first; the server works their country out from the connection (lib/geo.js).
const CITY_CC = { Lahore: 'PK', Karachi: 'PK', Islamabad: 'PK', Rawalpindi: 'PK', Quetta: 'PK', Hunza: 'PK', Skardu: 'PK', Pakistan: 'PK',
  Dubai: 'AE', 'Abu Dhabi': 'AE', 'United Arab Emirates': 'AE', Jeddah: 'SA', Makkah: 'SA', Madinah: 'SA', 'Saudi Arabia': 'SA', Doha: 'QA',
  Istanbul: 'TR', Bodrum: 'TR', Turkey: 'TR', Singapore: 'SG', Penang: 'MY', 'Kuala Lumpur': 'MY', Athens: 'GR', Barcelona: 'ES',
  'New York': 'US', 'United States': 'US', London: 'GB', 'United Kingdom': 'GB', Toronto: 'CA', Canada: 'CA',
  Paris: 'FR', Frankfurt: 'DE', Berlin: 'DE', Sydney: 'AU', Australia: 'AU' };
const MULTI_CC = { 'Europe (Schengen countries)': ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'GR', 'PT', 'SE', 'DK', 'NO', 'FI', 'CH', 'PL', 'CZ', 'HU', 'IE'], 'Thailand, Malaysia, Singapore, Indonesia': ['TH', 'MY', 'SG', 'ID'] };
for (const p of TRANSPORT_PRODUCTS) p.countries = MULTI_CC[p.origin] || [CITY_CC[p.origin]].filter(Boolean);

// Price for a booking. Used by the server and, copied as text, by the browser demo.
function ticketQuote(p, o) {
  const unit = p.unit || 'person';
  const whole = (v, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : d; };
  if (unit === 'cabin') {
    const cabins = (p.details && p.details.cabins) || [];
    const i = Math.min(Math.max(0, whole(o.cabin, 0)), Math.max(0, cabins.length - 1));
    const c = cabins[i] || { type: '', price: p.priceAdult, guests: 2 };
    const quantity = Math.max(1, whole(o.quantity, 1));
    const adult = Math.max(0, whole(o.adult, 0)), child = Math.max(0, whole(o.child, 0));
    return { unit, quantity, days: 1, adult, child, cabin: i, cabinType: c.type, maxGuests: c.guests * quantity, total: c.price * quantity };
  }
  if (unit === 'vehicle' || unit === 'vehicle_day') {
    const quantity = Math.max(1, whole(o.quantity, 1));
    const days = unit === 'vehicle_day' ? Math.max(1, whole(o.days, 1)) : 1;
    return { unit, quantity, days, adult: 0, child: 0, total: p.priceAdult * quantity * days };
  }
  const adult = Math.max(0, whole(o.adult, 0)), child = Math.max(0, whole(o.child, 0));
  return { unit, quantity: adult + child, days: 1, adult, child, total: adult * p.priceAdult + child * p.priceChild };
}

module.exports = { TICKET_GROUPS, TRANSPORT_CATEGORIES, TRANSPORT_PRODUCTS, ticketQuote };

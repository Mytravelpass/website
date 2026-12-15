'use strict';
// Starting catalogue for standalone Tickets: excursions sold on their own (not bundled into a Make
// Your Tour package), domestic bus, international bus passes and rail. Managed afterwards in
// Admin › Ticket catalogue (prices, routes, on/off). Prices are PKR placeholders.
//
// Fields: [category, name, operator, origin, destination, classLabel, duration, frequency, priceAdult, priceChild, description, notes]

const TRANSPORT_CATEGORIES = [
  { key: 'excursion', label: 'Excursions', note: 'Standalone activities and day trips, bookable without a flight or hotel.' },
  { key: 'domestic_bus', label: 'Domestic Bus', note: 'Intercity coach travel within Pakistan.' },
  { key: 'international_bus', label: 'International Bus', note: 'Cross-border coach routes. A valid visa for the destination country is the traveller’s own responsibility.' },
  { key: 'rail', label: 'Rail', note: 'Intercity train travel within Pakistan.' },
];

const TRANSPORT_PRODUCTS = [
  // ---- Excursions (standalone activities) ----
  ['excursion', 'Lahore Old City Food Street Walking Tour', 'Local Guide', 'Lahore', 'Lahore', 'Guided, small group', '3 hours', 'Daily (evenings)', 3500, 2000,
    'A guided walk through the Walled City’s food street, sampling Lahori specialities with a local guide.'],
  ['excursion', 'Karachi Harbour Sunset Cruise', 'Local Operator', 'Karachi', 'Karachi', 'Boat, shared', '2 hours', 'Daily', 4500, 3000,
    'A boat cruise along the Karachi coastline at sunset, with light refreshments on board.'],
  ['excursion', 'Islamabad Margalla Hills Guided Hike', 'Local Guide', 'Islamabad', 'Islamabad', 'Guided, small group', 'Half day', 'Daily (weather permitting)', 3000, 2000,
    'A guided hike on the Margalla Trail with a local guide, ending at a viewpoint over the city.'],
  ['excursion', 'Hunza Valley Day Excursion', 'Local Operator', 'Hunza', 'Hunza', 'Private car with driver-guide', 'Full day', 'Seasonal (April to October)', 8000, 5000,
    'A full day covering Karimabad, Altit and Baltit forts and the Attabad Lake viewpoint.'],
  ['excursion', 'Skardu Valley Jeep Safari', 'Local Operator', 'Skardu', 'Skardu', '4x4 jeep, shared', 'Full day', 'Seasonal (May to September)', 9500, 6000,
    'A jeep safari to Shangrila and Upper Kachura Lake with a local driver-guide.'],

  // ---- Domestic Bus ----
  ['domestic_bus', 'Lahore → Islamabad', 'Partner Coach Operator', 'Lahore', 'Islamabad', 'Business Class (reclining seats, Wi-Fi)', '5 hours', 'Multiple daily departures', 2500, 2000,
    'Direct motorway coach service between Lahore and Islamabad.'],
  ['domestic_bus', 'Karachi → Hyderabad', 'Partner Coach Operator', 'Karachi', 'Hyderabad', 'Standard AC', '3 hours', 'Multiple daily departures', 1200, 900,
    'Direct coach service along the national highway between Karachi and Hyderabad.'],
  ['domestic_bus', 'Lahore → Multan', 'Partner Coach Operator', 'Lahore', 'Multan', 'Standard AC', '6 hours', 'Multiple daily departures', 2200, 1800,
    'Direct motorway coach service between Lahore and Multan.'],
  ['domestic_bus', 'Islamabad → Peshawar', 'Partner Coach Operator', 'Islamabad', 'Peshawar', 'Business Class (reclining seats, Wi-Fi)', '2.5 hours', 'Multiple daily departures', 1500, 1200,
    'Direct motorway coach service between Islamabad and Peshawar.'],
  ['domestic_bus', 'Quetta → Karachi', 'Partner Coach Operator', 'Quetta', 'Karachi', 'Sleeper', '14 hours', 'Daily (overnight)', 4800, 3800,
    'Overnight sleeper coach service between Quetta and Karachi.'],

  // ---- International Bus (passes/cross-border routes) ----
  ['international_bus', 'Lahore → Delhi (via Wagah)', 'Partner Coach Operator', 'Lahore', 'Delhi', 'Economy', '10 hours', 'Twice weekly (Mon/Thu)', 6000, 5000,
    'Cross-border coach service via the Wagah border crossing, including the border formalities stop.',
    'A valid Indian visa, held by every traveller before booking, is required. We do not arrange this visa as part of the ticket.'],
  ['international_bus', 'Lahore → Amritsar', 'Partner Coach Operator', 'Lahore', 'Amritsar', 'Economy', '4 hours', 'Daily', 3500, 3000,
    'Cross-border coach service via the Wagah border crossing.',
    'A valid Indian visa, held by every traveller before booking, is required. We do not arrange this visa as part of the ticket.'],
  ['international_bus', 'Quetta → Kandahar', 'Partner Coach Operator', 'Quetta', 'Kandahar', 'Standard', '8 hours', 'Mon/Wed/Fri', 4500, 3800,
    'Cross-border coach service via the Chaman border crossing.',
    'A valid Afghan visa, held by every traveller before booking, is required. We do not arrange this visa as part of the ticket.'],

  // ---- Rail ----
  ['rail', 'Lahore → Karachi', 'Pakistan Railways', 'Lahore', 'Karachi', 'Business Class', '18 hours', 'Daily (overnight)', 6500, 5000,
    'Overnight intercity rail service between Lahore and Karachi.'],
  ['rail', 'Rawalpindi → Peshawar', 'Pakistan Railways', 'Rawalpindi', 'Peshawar', 'Economy AC', '4 hours', 'Daily', 1800, 1400,
    'Daytime intercity rail service between Rawalpindi and Peshawar.'],
  ['rail', 'Karachi → Quetta', 'Pakistan Railways', 'Karachi', 'Quetta', 'Sleeper', '20 hours', 'Daily (overnight)', 5000, 4000,
    'Overnight intercity rail service between Karachi and Quetta.'],
  ['rail', 'Lahore → Islamabad', 'Pakistan Railways', 'Lahore', 'Islamabad', 'AC Standard', '4 hours', 'Multiple daily departures', 2000, 1600,
    'Daytime intercity rail service between Lahore and Islamabad.'],
];

module.exports = { TRANSPORT_CATEGORIES, TRANSPORT_PRODUCTS };

'use strict';
// Hotel destinations offered in the search. Add rows as needed:
// [code, city, country code, country, latitude, longitude, typical 3-star nightly rate in PKR (demo pricing only), landmark, areas]
// Live suppliers (e.g. Hotelbeds) search by the coordinates, so any city can be added here.
const CITIES = [
  ['MKK', 'Makkah', 'SA', 'Saudi Arabia', 21.4225, 39.8262, 26000, 'Masjid al-Haram', ['Ajyad', 'Ibrahim Al Khalil Road', 'Jabal Omar', 'Misfalah', 'Aziziyah']],
  ['MED', 'Madinah', 'SA', 'Saudi Arabia', 24.4672, 39.6111, 20000, 'Masjid an-Nabawi', ['Markazia North', 'Markazia South', 'Bab Al Salam', 'Quba']],
  ['DXB', 'Dubai', 'AE', 'United Arab Emirates', 25.2048, 55.2708, 22000, 'Burj Khalifa', ['Deira', 'Bur Dubai', 'Downtown Dubai', 'Dubai Marina', 'Al Barsha', 'Jumeirah Beach Residence']],
  ['IST', 'Istanbul', 'TR', 'Turkey', 41.0082, 28.9784, 18000, 'Sultanahmet Square', ['Sultanahmet', 'Taksim', 'Beyoglu', 'Sisli', 'Kadikoy']],
  ['LON', 'London', 'GB', 'United Kingdom', 51.5074, -0.1278, 42000, 'Trafalgar Square', ['Paddington', 'Kensington', 'Westminster', 'Bayswater', 'Stratford']],
  ['KUL', 'Kuala Lumpur', 'MY', 'Malaysia', 3.139, 101.6869, 11000, 'Petronas Twin Towers', ['Bukit Bintang', 'KLCC', 'Chinatown', 'Brickfields']],
  ['GYD', 'Baku', 'AZ', 'Azerbaijan', 40.4093, 49.8671, 13000, 'Old City (Icherisheher)', ['Old City', 'Fountain Square', 'Nizami Street', 'Seaside Boulevard']],
  ['BKK', 'Bangkok', 'TH', 'Thailand', 13.7563, 100.5018, 11000, 'Grand Palace', ['Sukhumvit', 'Silom', 'Pratunam', 'Riverside']],
  ['JED', 'Jeddah', 'SA', 'Saudi Arabia', 21.5433, 39.1728, 17000, 'Jeddah Corniche', ['Al Balad', 'Al Hamra', 'Corniche', 'Al Rawdah']],
  ['RUH', 'Riyadh', 'SA', 'Saudi Arabia', 24.7136, 46.6753, 19000, 'Kingdom Centre', ['Olaya', 'King Fahd Road', 'Al Malaz', 'Diplomatic Quarter']],
  ['AUH', 'Abu Dhabi', 'AE', 'United Arab Emirates', 24.4539, 54.3773, 19000, 'Sheikh Zayed Grand Mosque', ['Corniche', 'Al Maryah Island', 'Yas Island', 'Saadiyat Island']],
  ['SHJ', 'Sharjah', 'AE', 'United Arab Emirates', 25.3463, 55.4209, 12000, 'Al Majaz Waterfront', ['Al Majaz', 'Al Nahda', 'Al Khan']],
  ['DOH', 'Doha', 'QA', 'Qatar', 25.2854, 51.531, 20000, 'Souq Waqif', ['West Bay', 'Al Sadd', 'Msheireb', 'The Pearl']],
  ['MCT', 'Muscat', 'OM', 'Oman', 23.588, 58.3829, 15000, 'Muttrah Corniche', ['Muttrah', 'Qurum', 'Al Khuwair']],
  ['AYT', 'Antalya', 'TR', 'Turkey', 36.8969, 30.7133, 16000, 'Kaleici Old Town', ['Kaleici', 'Lara', 'Konyaalti', 'Belek']],
  ['TBS', 'Tbilisi', 'GE', 'Georgia', 41.7151, 44.8271, 10000, 'Freedom Square', ['Old Tbilisi', 'Rustaveli', 'Vake']],
  ['HKT', 'Phuket', 'TH', 'Thailand', 7.8804, 98.3923, 12000, 'Patong Beach', ['Patong', 'Kata', 'Karon', 'Phuket Town']],
  ['SIN', 'Singapore', 'SG', 'Singapore', 1.3521, 103.8198, 32000, 'Marina Bay', ['Marina Bay', 'Orchard Road', 'Little India', 'Chinatown']],
  ['DPS', 'Bali', 'ID', 'Indonesia', -8.4095, 115.1889, 12000, 'Kuta Beach', ['Kuta', 'Seminyak', 'Ubud', 'Nusa Dua']],
  ['MLE', 'Male (Maldives)', 'MV', 'Maldives', 4.1755, 73.5093, 30000, 'Male waterfront', ['Male', 'Hulhumale', 'North Male Atoll']],
  ['CMB', 'Colombo', 'LK', 'Sri Lanka', 6.9271, 79.8612, 10000, 'Galle Face Green', ['Fort', 'Kollupitiya', 'Mount Lavinia']],
  ['PAR', 'Paris', 'FR', 'France', 48.8566, 2.3522, 40000, 'Eiffel Tower', ['Opera', 'Champs-Elysees', 'Montmartre', 'Le Marais']],
  ['ROM', 'Rome', 'IT', 'Italy', 41.9028, 12.4964, 34000, 'Colosseum', ['Centro Storico', 'Termini', 'Trastevere', 'Vatican']],
  ['BCN', 'Barcelona', 'ES', 'Spain', 41.3874, 2.1686, 34000, 'Sagrada Familia', ['Eixample', 'Gothic Quarter', 'Barceloneta']],
  ['MAN', 'Manchester', 'GB', 'United Kingdom', 53.4808, -2.2426, 26000, 'Piccadilly Gardens', ['City Centre', 'Salford Quays', 'Northern Quarter']],
  ['NYC', 'New York', 'US', 'United States', 40.7128, -74.006, 52000, 'Times Square', ['Midtown', 'Lower Manhattan', 'Brooklyn', 'Queens']],
  ['TOR', 'Toronto', 'CA', 'Canada', 43.6532, -79.3832, 36000, 'CN Tower', ['Downtown', 'Midtown', 'Airport Area']],
  ['TYO', 'Tokyo', 'JP', 'Japan', 35.6762, 139.6503, 30000, 'Shinjuku Station', ['Shinjuku', 'Ginza', 'Shibuya', 'Asakusa']],
  ['CAI', 'Cairo', 'EG', 'Egypt', 30.0444, 31.2357, 11000, 'Tahrir Square', ['Downtown', 'Zamalek', 'Giza', 'Heliopolis']],
  ['KHI', 'Karachi', 'PK', 'Pakistan', 24.8607, 67.0011, 12000, 'Clifton Beach', ['Clifton', 'Shahrah-e-Faisal', 'Saddar', 'DHA']],
  ['LHE', 'Lahore', 'PK', 'Pakistan', 31.5204, 74.3587, 11000, 'Badshahi Mosque', ['Gulberg', 'Mall Road', 'DHA', 'Johar Town']],
  ['ISB', 'Islamabad', 'PK', 'Pakistan', 33.6844, 73.0479, 13000, 'Faisal Mosque', ['Blue Area', 'F-7', 'F-6', 'E-11']],
  ['MRE', 'Murree', 'PK', 'Pakistan', 33.9070, 73.3943, 9000, 'Mall Road, Murree', ['Mall Road', 'Bhurban', 'Nathia Gali', 'Patriata']],
  ['SWT', 'Swat', 'PK', 'Pakistan', 34.7717, 72.3600, 8000, 'Swat River', ['Mingora', 'Fizagat', 'Malam Jabba', 'Kalam']],
  ['HNZ', 'Hunza', 'PK', 'Pakistan', 36.3167, 74.6500, 9000, 'Baltit Fort', ['Karimabad', 'Aliabad', 'Gulmit', 'Passu']],
  ['SKD', 'Skardu', 'PK', 'Pakistan', 35.2971, 75.6333, 9500, 'Skardu Fort', ['Skardu City', 'Shangrila', 'Shigar', 'Satpara']],
].map(([code, city, countryCode, country, lat, lng, level, landmark, areas]) => ({ code, city, countryCode, country, lat, lng, level, landmark, areas }));

// Every other country: its main city (server/lib/world.js), so packages and hotel searches work worldwide
{
  const { WORLD, WORLD_RATE } = require('./world');
  const have = new Set(CITIES.map((c) => c.countryCode));
  WORLD.forEach(([iso, country, city, , lat, lng, band]) => {
    if (have.has(iso)) return;
    const name = city.replace(/ \(via .*\)$/, '');
    CITIES.push({ code: `W-${iso}`, city: name, countryCode: iso, country, lat, lng, level: WORLD_RATE[band], landmark: `${name} city centre`, areas: ['City Centre', 'Central District', 'Old Town', 'Airport Area'] });
  });
}

const byCity = new Map(CITIES.map((c) => [c.code, c]));

function searchCities(q, limit = 12) {
  const s = String(q || '').trim().toLowerCase();
  const list = !s ? CITIES : CITIES.filter((c) => c.city.toLowerCase().includes(s) || c.country.toLowerCase().includes(s) || c.code.toLowerCase() === s);
  return list.slice(0, limit).map(({ code, city, countryCode, country }) => ({ code, city, countryCode, country }));
}

module.exports = { CITIES, byCity, searchCities };

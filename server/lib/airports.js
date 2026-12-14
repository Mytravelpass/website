'use strict';
// Airport list used for search suggestions. Add more rows as needed: [IATA, city, airport name, country code, country]
const AIRPORTS = [
  ['KHI', 'Karachi', 'Jinnah International', 'PK', 'Pakistan'],
  ['LHE', 'Lahore', 'Allama Iqbal International', 'PK', 'Pakistan'],
  ['ISB', 'Islamabad', 'Islamabad International', 'PK', 'Pakistan'],
  ['PEW', 'Peshawar', 'Bacha Khan International', 'PK', 'Pakistan'],
  ['MUX', 'Multan', 'Multan International', 'PK', 'Pakistan'],
  ['LYP', 'Faisalabad', 'Faisalabad International', 'PK', 'Pakistan'],
  ['SKT', 'Sialkot', 'Sialkot International', 'PK', 'Pakistan'],
  ['UET', 'Quetta', 'Quetta International', 'PK', 'Pakistan'],
  ['GIL', 'Gilgit', 'Gilgit Airport', 'PK', 'Pakistan'],
  ['KDU', 'Skardu', 'Skardu International', 'PK', 'Pakistan'],
  ['GWD', 'Gwadar', 'New Gwadar International', 'PK', 'Pakistan'],
  ['DXB', 'Dubai', 'Dubai International', 'AE', 'United Arab Emirates'],
  ['DWC', 'Dubai', 'Al Maktoum International', 'AE', 'United Arab Emirates'],
  ['AUH', 'Abu Dhabi', 'Zayed International', 'AE', 'United Arab Emirates'],
  ['SHJ', 'Sharjah', 'Sharjah International', 'AE', 'United Arab Emirates'],
  ['DOH', 'Doha', 'Hamad International', 'QA', 'Qatar'],
  ['JED', 'Jeddah', 'King Abdulaziz International', 'SA', 'Saudi Arabia'],
  ['MED', 'Madinah', 'Prince Mohammad bin Abdulaziz', 'SA', 'Saudi Arabia'],
  ['RUH', 'Riyadh', 'King Khalid International', 'SA', 'Saudi Arabia'],
  ['DMM', 'Dammam', 'King Fahd International', 'SA', 'Saudi Arabia'],
  ['MCT', 'Muscat', 'Muscat International', 'OM', 'Oman'],
  ['BAH', 'Bahrain', 'Bahrain International', 'BH', 'Bahrain'],
  ['KWI', 'Kuwait City', 'Kuwait International', 'KW', 'Kuwait'],
  ['IST', 'Istanbul', 'Istanbul Airport', 'TR', 'Turkey'],
  ['SAW', 'Istanbul', 'Sabiha Gökçen', 'TR', 'Turkey'],
  ['AYT', 'Antalya', 'Antalya Airport', 'TR', 'Turkey'],
  ['GYD', 'Baku', 'Heydar Aliyev International', 'AZ', 'Azerbaijan'],
  ['TBS', 'Tbilisi', 'Tbilisi International', 'GE', 'Georgia'],
  ['TAS', 'Tashkent', 'Islam Karimov Tashkent International', 'UZ', 'Uzbekistan'],
  ['ALA', 'Almaty', 'Almaty International', 'KZ', 'Kazakhstan'],
  ['LHR', 'London', 'Heathrow', 'GB', 'United Kingdom'],
  ['LGW', 'London', 'Gatwick', 'GB', 'United Kingdom'],
  ['MAN', 'Manchester', 'Manchester Airport', 'GB', 'United Kingdom'],
  ['BHX', 'Birmingham', 'Birmingham Airport', 'GB', 'United Kingdom'],
  ['GLA', 'Glasgow', 'Glasgow Airport', 'GB', 'United Kingdom'],
  ['CDG', 'Paris', 'Charles de Gaulle', 'FR', 'France'],
  ['FRA', 'Frankfurt', 'Frankfurt Airport', 'DE', 'Germany'],
  ['MUC', 'Munich', 'Munich Airport', 'DE', 'Germany'],
  ['AMS', 'Amsterdam', 'Schiphol', 'NL', 'Netherlands'],
  ['MAD', 'Madrid', 'Adolfo Suárez Madrid–Barajas', 'ES', 'Spain'],
  ['BCN', 'Barcelona', 'Josep Tarradellas Barcelona–El Prat', 'ES', 'Spain'],
  ['FCO', 'Rome', 'Leonardo da Vinci–Fiumicino', 'IT', 'Italy'],
  ['MXP', 'Milan', 'Malpensa', 'IT', 'Italy'],
  ['ZRH', 'Zurich', 'Zurich Airport', 'CH', 'Switzerland'],
  ['VIE', 'Vienna', 'Vienna International', 'AT', 'Austria'],
  ['CPH', 'Copenhagen', 'Copenhagen Airport', 'DK', 'Denmark'],
  ['OSL', 'Oslo', 'Oslo Gardermoen', 'NO', 'Norway'],
  ['ARN', 'Stockholm', 'Arlanda', 'SE', 'Sweden'],
  ['ATH', 'Athens', 'Athens International', 'GR', 'Greece'],
  ['DUB', 'Dublin', 'Dublin Airport', 'IE', 'Ireland'],
  ['JFK', 'New York', 'John F. Kennedy International', 'US', 'United States'],
  ['EWR', 'Newark', 'Newark Liberty International', 'US', 'United States'],
  ['ORD', 'Chicago', "O'Hare International", 'US', 'United States'],
  ['IAD', 'Washington', 'Dulles International', 'US', 'United States'],
  ['IAH', 'Houston', 'George Bush Intercontinental', 'US', 'United States'],
  ['LAX', 'Los Angeles', 'Los Angeles International', 'US', 'United States'],
  ['SFO', 'San Francisco', 'San Francisco International', 'US', 'United States'],
  ['YYZ', 'Toronto', 'Toronto Pearson', 'CA', 'Canada'],
  ['YUL', 'Montreal', 'Montréal–Trudeau', 'CA', 'Canada'],
  ['YVR', 'Vancouver', 'Vancouver International', 'CA', 'Canada'],
  ['KUL', 'Kuala Lumpur', 'Kuala Lumpur International', 'MY', 'Malaysia'],
  ['BKK', 'Bangkok', 'Suvarnabhumi', 'TH', 'Thailand'],
  ['HKT', 'Phuket', 'Phuket International', 'TH', 'Thailand'],
  ['SIN', 'Singapore', 'Changi', 'SG', 'Singapore'],
  ['CGK', 'Jakarta', 'Soekarno–Hatta', 'ID', 'Indonesia'],
  ['DPS', 'Bali', 'Ngurah Rai International', 'ID', 'Indonesia'],
  ['MLE', 'Malé', 'Velana International', 'MV', 'Maldives'],
  ['CMB', 'Colombo', 'Bandaranaike International', 'LK', 'Sri Lanka'],
  ['DAC', 'Dhaka', 'Hazrat Shahjalal International', 'BD', 'Bangladesh'],
  ['KTM', 'Kathmandu', 'Tribhuvan International', 'NP', 'Nepal'],
  ['PEK', 'Beijing', 'Beijing Capital', 'CN', 'China'],
  ['PKX', 'Beijing', 'Daxing International', 'CN', 'China'],
  ['PVG', 'Shanghai', 'Pudong International', 'CN', 'China'],
  ['CAN', 'Guangzhou', 'Baiyun International', 'CN', 'China'],
  ['URC', 'Urumqi', 'Diwopu International', 'CN', 'China'],
  ['HKG', 'Hong Kong', 'Hong Kong International', 'HK', 'Hong Kong'],
  ['NRT', 'Tokyo', 'Narita International', 'JP', 'Japan'],
  ['HND', 'Tokyo', 'Haneda', 'JP', 'Japan'],
  ['ICN', 'Seoul', 'Incheon International', 'KR', 'South Korea'],
  ['SYD', 'Sydney', 'Sydney Airport', 'AU', 'Australia'],
  ['MEL', 'Melbourne', 'Melbourne Airport', 'AU', 'Australia'],
  ['PER', 'Perth', 'Perth Airport', 'AU', 'Australia'],
  ['AKL', 'Auckland', 'Auckland Airport', 'NZ', 'New Zealand'],
  ['CAI', 'Cairo', 'Cairo International', 'EG', 'Egypt'],
  ['ADD', 'Addis Ababa', 'Bole International', 'ET', 'Ethiopia'],
  ['NBO', 'Nairobi', 'Jomo Kenyatta International', 'KE', 'Kenya'],
  ['JNB', 'Johannesburg', 'O. R. Tambo International', 'ZA', 'South Africa'],
  ['CMN', 'Casablanca', 'Mohammed V International', 'MA', 'Morocco'],
  ['AMM', 'Amman', 'Queen Alia International', 'JO', 'Jordan'],
  ['BEY', 'Beirut', 'Rafic Hariri International', 'LB', 'Lebanon'],
  ['BGW', 'Baghdad', 'Baghdad International', 'IQ', 'Iraq'],
  ['NJF', 'Najaf', 'Al Najaf International', 'IQ', 'Iraq'],
  ['IKA', 'Tehran', 'Imam Khomeini International', 'IR', 'Iran'],
  ['MHD', 'Mashhad', 'Mashhad International', 'IR', 'Iran'],
].map(([code, city, name, countryCode, country]) => ({ code, city, name, countryCode, country }));

// Main international airport of every other country (server/lib/world.js)
{
  const { WORLD } = require('./world');
  const have = new Set(AIRPORTS.map((a) => a.code));
  WORLD.forEach(([iso, country, city, code]) => {
    if (have.has(code)) return;
    have.add(code);
    // "Monaco (via Nice)": the airport is in the gateway city, sometimes in a neighbouring country
    const via = (city.match(/\(via (.*)\)$/) || [])[1];
    const abroad = { NCE: ['FR', 'France'], BLQ: ['IT', 'Italy'] }[code];
    const name = via || city;
    AIRPORTS.push({ code, city: name, name: `${name} International`, countryCode: abroad ? abroad[0] : iso, country: abroad ? abroad[1] : country });
  });
}

const byCode = new Map(AIRPORTS.map((a) => [a.code, a]));

function searchAirports(q, limit = 8) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return AIRPORTS.slice(0, limit);
  const scored = [];
  for (const a of AIRPORTS) {
    let score = 0;
    if (a.code.toLowerCase() === s) score = 100;
    else if (a.city.toLowerCase().startsWith(s)) score = 80;
    else if (a.code.toLowerCase().startsWith(s)) score = 70;
    else if (a.name.toLowerCase().includes(s)) score = 50;
    else if (a.country.toLowerCase().startsWith(s)) score = 40;
    if (score) scored.push([score, a]);
  }
  return scored.sort((x, y) => y[0] - x[0]).slice(0, limit).map((x) => x[1]);
}

module.exports = { AIRPORTS, byCode, searchAirports };

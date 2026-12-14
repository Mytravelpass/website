'use strict';
// Every country a package can be planned for: main city and its international airport.
// [ISO code, country, city, IATA airport, latitude, longitude, cost level 1 (low) to 4 (high)]
// Pakistan is covered by the domestic destinations in tour-catalogue.js. Israel is included for travellers with other
// passports (Pakistani passports are not valid for travel there; the destination says so). Previously left out because
// Pakistani passports are not valid for travel there. Kept free of require() so the browser demo can use it.
const WORLD = [
  // Middle East and Gulf
  ['AE', 'United Arab Emirates', 'Dubai', 'DXB', 25.2048, 55.2708, 3], ['SA', 'Saudi Arabia', 'Riyadh', 'RUH', 24.7136, 46.6753, 3],
  ['QA', 'Qatar', 'Doha', 'DOH', 25.2854, 51.531, 3], ['OM', 'Oman', 'Muscat', 'MCT', 23.588, 58.3829, 3], ['BH', 'Bahrain', 'Manama', 'BAH', 26.2285, 50.586, 3],
  ['KW', 'Kuwait', 'Kuwait City', 'KWI', 29.3759, 47.9774, 3], ['JO', 'Jordan', 'Amman', 'AMM', 31.9539, 35.9106, 2], ['LB', 'Lebanon', 'Beirut', 'BEY', 33.8938, 35.5018, 2],
  ['IQ', 'Iraq', 'Baghdad', 'BGW', 33.3152, 44.3661, 2], ['IR', 'Iran', 'Tehran', 'IKA', 35.6892, 51.389, 1], ['SY', 'Syria', 'Damascus', 'DAM', 33.5138, 36.2765, 1],
  ['YE', 'Yemen', 'Aden', 'ADE', 12.7855, 45.0187, 1], ['TR', 'Turkey', 'Istanbul', 'IST', 41.0082, 28.9784, 2], ['EG', 'Egypt', 'Cairo', 'CAI', 30.0444, 31.2357, 1],
  // South and Central Asia
  ['AF', 'Afghanistan', 'Kabul', 'KBL', 34.5553, 69.2075, 1], ['IN', 'India', 'New Delhi', 'DEL', 28.6139, 77.209, 1], ['BD', 'Bangladesh', 'Dhaka', 'DAC', 23.8103, 90.4125, 1],
  ['LK', 'Sri Lanka', 'Colombo', 'CMB', 6.9271, 79.8612, 1], ['NP', 'Nepal', 'Kathmandu', 'KTM', 27.7172, 85.324, 1], ['BT', 'Bhutan', 'Paro', 'PBH', 27.4305, 89.4134, 2],
  ['MV', 'Maldives', 'Male', 'MLE', 4.1755, 73.5093, 4], ['KZ', 'Kazakhstan', 'Almaty', 'ALA', 43.222, 76.8512, 2], ['UZ', 'Uzbekistan', 'Tashkent', 'TAS', 41.2995, 69.2401, 1],
  ['KG', 'Kyrgyzstan', 'Bishkek', 'FRU', 42.8746, 74.5698, 1], ['TJ', 'Tajikistan', 'Dushanbe', 'DYU', 38.5598, 68.787, 1], ['TM', 'Turkmenistan', 'Ashgabat', 'ASB', 37.9601, 58.3261, 1],
  ['AZ', 'Azerbaijan', 'Baku', 'GYD', 40.4093, 49.8671, 2], ['GE', 'Georgia', 'Tbilisi', 'TBS', 41.7151, 44.8271, 1], ['AM', 'Armenia', 'Yerevan', 'EVN', 40.1792, 44.4991, 1],
  // East and South-East Asia
  ['CN', 'China', 'Beijing', 'PEK', 39.9042, 116.4074, 2], ['HK', 'Hong Kong', 'Hong Kong', 'HKG', 22.3193, 114.1694, 4], ['MO', 'Macau', 'Macau', 'MFM', 22.1987, 113.5439, 3],
  ['TW', 'Taiwan', 'Taipei', 'TPE', 25.033, 121.5654, 3], ['JP', 'Japan', 'Tokyo', 'NRT', 35.6762, 139.6503, 4], ['KR', 'South Korea', 'Seoul', 'ICN', 37.5665, 126.978, 3],
  ['MN', 'Mongolia', 'Ulaanbaatar', 'UBN', 47.8864, 106.9057, 2], ['TH', 'Thailand', 'Bangkok', 'BKK', 13.7563, 100.5018, 1], ['MY', 'Malaysia', 'Kuala Lumpur', 'KUL', 3.139, 101.6869, 1],
  ['SG', 'Singapore', 'Singapore', 'SIN', 1.3521, 103.8198, 4], ['ID', 'Indonesia', 'Bali', 'DPS', -8.4095, 115.1889, 1], ['VN', 'Vietnam', 'Ho Chi Minh City', 'SGN', 10.8231, 106.6297, 1],
  ['KH', 'Cambodia', 'Phnom Penh', 'PNH', 11.5564, 104.9282, 1], ['LA', 'Laos', 'Vientiane', 'VTE', 17.9757, 102.6331, 1], ['MM', 'Myanmar', 'Yangon', 'RGN', 16.8409, 96.1735, 1],
  ['PH', 'Philippines', 'Manila', 'MNL', 14.5995, 120.9842, 1], ['BN', 'Brunei', 'Bandar Seri Begawan', 'BWN', 4.9031, 114.9398, 2], ['TL', 'Timor-Leste', 'Dili', 'DIL', -8.5569, 125.5603, 2],
  // Europe
  ['GB', 'United Kingdom', 'London', 'LHR', 51.5074, -0.1278, 4], ['IE', 'Ireland', 'Dublin', 'DUB', 53.3498, -6.2603, 4], ['FR', 'France', 'Paris', 'CDG', 48.8566, 2.3522, 4],
  ['DE', 'Germany', 'Berlin', 'BER', 52.52, 13.405, 3], ['IT', 'Italy', 'Rome', 'FCO', 41.9028, 12.4964, 3], ['ES', 'Spain', 'Barcelona', 'BCN', 41.3874, 2.1686, 3],
  ['PT', 'Portugal', 'Lisbon', 'LIS', 38.7223, -9.1393, 3], ['NL', 'Netherlands', 'Amsterdam', 'AMS', 52.3676, 4.9041, 4], ['BE', 'Belgium', 'Brussels', 'BRU', 50.8503, 4.3517, 3],
  ['LU', 'Luxembourg', 'Luxembourg', 'LUX', 49.6116, 6.1319, 4], ['CH', 'Switzerland', 'Zurich', 'ZRH', 47.3769, 8.5417, 4], ['AT', 'Austria', 'Vienna', 'VIE', 48.2082, 16.3738, 3],
  ['DK', 'Denmark', 'Copenhagen', 'CPH', 55.6761, 12.5683, 4], ['NO', 'Norway', 'Oslo', 'OSL', 59.9139, 10.7522, 4], ['SE', 'Sweden', 'Stockholm', 'ARN', 59.3293, 18.0686, 4],
  ['FI', 'Finland', 'Helsinki', 'HEL', 60.1699, 24.9384, 3], ['IS', 'Iceland', 'Reykjavik', 'KEF', 64.1466, -21.9426, 4], ['GR', 'Greece', 'Athens', 'ATH', 37.9838, 23.7275, 3],
  ['CY', 'Cyprus', 'Larnaca', 'LCA', 34.9003, 33.6232, 3], ['MT', 'Malta', 'Valletta', 'MLA', 35.8989, 14.5146, 3], ['PL', 'Poland', 'Warsaw', 'WAW', 52.2297, 21.0122, 2],
  ['CZ', 'Czech Republic', 'Prague', 'PRG', 50.0755, 14.4378, 2], ['SK', 'Slovakia', 'Bratislava', 'BTS', 48.1486, 17.1077, 2], ['HU', 'Hungary', 'Budapest', 'BUD', 47.4979, 19.0402, 2],
  ['SI', 'Slovenia', 'Ljubljana', 'LJU', 46.0569, 14.5058, 2], ['HR', 'Croatia', 'Zagreb', 'ZAG', 45.815, 15.9819, 2], ['RO', 'Romania', 'Bucharest', 'OTP', 44.4268, 26.1025, 2],
  ['BG', 'Bulgaria', 'Sofia', 'SOF', 42.6977, 23.3219, 2], ['RS', 'Serbia', 'Belgrade', 'BEG', 44.7866, 20.4489, 2], ['BA', 'Bosnia and Herzegovina', 'Sarajevo', 'SJJ', 43.8563, 18.4131, 1],
  ['ME', 'Montenegro', 'Podgorica', 'TGD', 42.4304, 19.2594, 2], ['MK', 'North Macedonia', 'Skopje', 'SKP', 41.9981, 21.4254, 1], ['AL', 'Albania', 'Tirana', 'TIA', 41.3275, 19.8187, 1],
  ['XK', 'Kosovo', 'Pristina', 'PRN', 42.6629, 21.1655, 1], ['MD', 'Moldova', 'Chisinau', 'RMO', 47.0105, 28.8638, 1], ['UA', 'Ukraine', 'Kyiv', 'KBP', 50.4501, 30.5234, 2],
  ['BY', 'Belarus', 'Minsk', 'MSQ', 53.9006, 27.559, 1], ['RU', 'Russia', 'Moscow', 'SVO', 55.7558, 37.6173, 2], ['EE', 'Estonia', 'Tallinn', 'TLL', 59.437, 24.7536, 2],
  ['LV', 'Latvia', 'Riga', 'RIX', 56.9496, 24.1052, 2], ['LT', 'Lithuania', 'Vilnius', 'VNO', 54.6872, 25.2797, 2], ['MC', 'Monaco', 'Monaco (via Nice)', 'NCE', 43.7384, 7.4246, 4],
  ['AD', 'Andorra', 'Andorra la Vella (via Barcelona)', 'BCN', 42.5063, 1.5218, 3], ['SM', 'San Marino', 'San Marino (via Bologna)', 'BLQ', 43.9424, 12.4578, 3],
  ['LI', 'Liechtenstein', 'Vaduz (via Zurich)', 'ZRH', 47.141, 9.5215, 4], ['VA', 'Vatican City', 'Vatican City (via Rome)', 'FCO', 41.9029, 12.4534, 3],
  // Africa
  ['MA', 'Morocco', 'Marrakesh', 'RAK', 31.6295, -7.9811, 2], ['TN', 'Tunisia', 'Tunis', 'TUN', 36.8065, 10.1815, 1], ['DZ', 'Algeria', 'Algiers', 'ALG', 36.7538, 3.0588, 1],
  ['LY', 'Libya', 'Tripoli', 'MJI', 32.8872, 13.1913, 1], ['SD', 'Sudan', 'Port Sudan', 'PZU', 19.6158, 37.2164, 1], ['SS', 'South Sudan', 'Juba', 'JUB', 4.8594, 31.5713, 2],
  ['ET', 'Ethiopia', 'Addis Ababa', 'ADD', 9.03, 38.74, 1], ['ER', 'Eritrea', 'Asmara', 'ASM', 15.3229, 38.9251, 1], ['DJ', 'Djibouti', 'Djibouti', 'JIB', 11.5721, 43.1456, 2],
  ['SO', 'Somalia', 'Mogadishu', 'MGQ', 2.0469, 45.3182, 1], ['KE', 'Kenya', 'Nairobi', 'NBO', -1.2921, 36.8219, 2], ['UG', 'Uganda', 'Entebbe', 'EBB', 0.0512, 32.4637, 1],
  ['TZ', 'Tanzania', 'Zanzibar', 'ZNZ', -6.1659, 39.2026, 2], ['RW', 'Rwanda', 'Kigali', 'KGL', -1.9441, 30.0619, 2], ['BI', 'Burundi', 'Bujumbura', 'BJM', -3.3614, 29.3599, 1],
  ['ZA', 'South Africa', 'Cape Town', 'CPT', -33.9249, 18.4241, 2], ['NA', 'Namibia', 'Windhoek', 'WDH', -22.5609, 17.0658, 2], ['BW', 'Botswana', 'Gaborone', 'GBE', -24.6282, 25.9231, 2],
  ['ZW', 'Zimbabwe', 'Victoria Falls', 'VFA', -17.9243, 25.8572, 2], ['ZM', 'Zambia', 'Lusaka', 'LUN', -15.3875, 28.3228, 2], ['MW', 'Malawi', 'Lilongwe', 'LLW', -13.9626, 33.7741, 1],
  ['MZ', 'Mozambique', 'Maputo', 'MPM', -25.9692, 32.5732, 2], ['AO', 'Angola', 'Luanda', 'LAD', -8.839, 13.2894, 2], ['LS', 'Lesotho', 'Maseru', 'MSU', -29.3151, 27.4869, 1],
  ['SZ', 'Eswatini', 'Mbabane (via Manzini)', 'SHO', -26.3054, 31.1367, 1], ['MG', 'Madagascar', 'Antananarivo', 'TNR', -18.8792, 47.5079, 1], ['MU', 'Mauritius', 'Port Louis', 'MRU', -20.1609, 57.5012, 3],
  ['SC', 'Seychelles', 'Victoria', 'SEZ', -4.6191, 55.4513, 4], ['KM', 'Comoros', 'Moroni', 'HAH', -11.7172, 43.2473, 2], ['CV', 'Cabo Verde', 'Praia', 'RAI', 14.933, -23.5133, 2],
  ['NG', 'Nigeria', 'Lagos', 'LOS', 6.5244, 3.3792, 2], ['GH', 'Ghana', 'Accra', 'ACC', 5.6037, -0.187, 2], ['CI', "Cote d'Ivoire", 'Abidjan', 'ABJ', 5.36, -4.0083, 2],
  ['SN', 'Senegal', 'Dakar', 'DSS', 14.7167, -17.4677, 2], ['GM', 'Gambia', 'Banjul', 'BJL', 13.4549, -16.579, 1], ['GN', 'Guinea', 'Conakry', 'CKY', 9.6412, -13.5784, 1],
  ['GW', 'Guinea-Bissau', 'Bissau', 'OXB', 11.8817, -15.617, 1], ['SL', 'Sierra Leone', 'Freetown', 'FNA', 8.4657, -13.2317, 1], ['LR', 'Liberia', 'Monrovia', 'ROB', 6.3004, -10.7969, 1],
  ['ML', 'Mali', 'Bamako', 'BKO', 12.6392, -8.0029, 1], ['BF', 'Burkina Faso', 'Ouagadougou', 'OUA', 12.3714, -1.5197, 1], ['NE', 'Niger', 'Niamey', 'NIM', 13.5116, 2.1254, 1],
  ['TD', 'Chad', "N'Djamena", 'NDJ', 12.1348, 15.0557, 1], ['MR', 'Mauritania', 'Nouakchott', 'NKC', 18.0735, -15.9582, 1], ['TG', 'Togo', 'Lome', 'LFW', 6.1256, 1.2254, 1],
  ['BJ', 'Benin', 'Cotonou', 'COO', 6.3703, 2.3912, 1], ['CM', 'Cameroon', 'Douala', 'DLA', 4.0511, 9.7679, 1], ['CF', 'Central African Republic', 'Bangui', 'BGF', 4.3947, 18.5582, 1],
  ['GA', 'Gabon', 'Libreville', 'LBV', 0.4162, 9.4673, 2], ['GQ', 'Equatorial Guinea', 'Malabo', 'SSG', 3.7504, 8.7371, 2], ['CG', 'Republic of the Congo', 'Brazzaville', 'BZV', -4.2634, 15.2429, 1],
  ['CD', 'DR Congo', 'Kinshasa', 'FIH', -4.4419, 15.2663, 1], ['ST', 'Sao Tome and Principe', 'Sao Tome', 'TMS', 0.3365, 6.7273, 2],
  // Americas
  ['US', 'United States', 'New York', 'JFK', 40.7128, -74.006, 4], ['CA', 'Canada', 'Toronto', 'YYZ', 43.6532, -79.3832, 4], ['MX', 'Mexico', 'Mexico City', 'MEX', 19.4326, -99.1332, 2],
  ['GT', 'Guatemala', 'Guatemala City', 'GUA', 14.6349, -90.5069, 1], ['BZ', 'Belize', 'Belize City', 'BZE', 17.5046, -88.1962, 2], ['SV', 'El Salvador', 'San Salvador', 'SAL', 13.6929, -89.2182, 1],
  ['HN', 'Honduras', 'Tegucigalpa', 'TGU', 14.0723, -87.1921, 1], ['NI', 'Nicaragua', 'Managua', 'MGA', 12.1149, -86.2362, 1], ['CR', 'Costa Rica', 'San Jose', 'SJO', 9.9281, -84.0907, 2],
  ['PA', 'Panama', 'Panama City', 'PTY', 8.9824, -79.5199, 2], ['CU', 'Cuba', 'Havana', 'HAV', 23.1136, -82.3666, 2], ['JM', 'Jamaica', 'Montego Bay', 'MBJ', 18.4762, -77.8939, 3],
  ['HT', 'Haiti', 'Port-au-Prince', 'PAP', 18.5944, -72.3074, 1], ['DO', 'Dominican Republic', 'Punta Cana', 'PUJ', 18.5601, -68.3725, 2], ['BS', 'Bahamas', 'Nassau', 'NAS', 25.0443, -77.3504, 4],
  ['BB', 'Barbados', 'Bridgetown', 'BGI', 13.0975, -59.6167, 4], ['TT', 'Trinidad and Tobago', 'Port of Spain', 'POS', 10.6549, -61.5019, 3], ['LC', 'Saint Lucia', 'Castries', 'UVF', 14.0101, -60.9875, 4],
  ['GD', 'Grenada', "St George's", 'GND', 12.0561, -61.7486, 3], ['VC', 'Saint Vincent and the Grenadines', 'Kingstown', 'SVD', 13.1587, -61.2248, 3], ['DM', 'Dominica', 'Roseau', 'DOM', 15.3092, -61.3794, 3],
  ['AG', 'Antigua and Barbuda', "St John's", 'ANU', 17.1274, -61.8468, 4], ['KN', 'Saint Kitts and Nevis', 'Basseterre', 'SKB', 17.3026, -62.7177, 4],
  ['CO', 'Colombia', 'Bogota', 'BOG', 4.711, -74.0721, 2], ['VE', 'Venezuela', 'Caracas', 'CCS', 10.4806, -66.9036, 1], ['EC', 'Ecuador', 'Quito', 'UIO', -0.1807, -78.4678, 2],
  ['PE', 'Peru', 'Lima', 'LIM', -12.0464, -77.0428, 2], ['BO', 'Bolivia', 'La Paz', 'LPB', -16.4897, -68.1193, 1], ['BR', 'Brazil', 'Rio de Janeiro', 'GIG', -22.9068, -43.1729, 2],
  ['PY', 'Paraguay', 'Asuncion', 'ASU', -25.2637, -57.5759, 1], ['UY', 'Uruguay', 'Montevideo', 'MVD', -34.9011, -56.1645, 2], ['AR', 'Argentina', 'Buenos Aires', 'EZE', -34.6037, -58.3816, 2],
  ['CL', 'Chile', 'Santiago', 'SCL', -33.4489, -70.6693, 2], ['GY', 'Guyana', 'Georgetown', 'GEO', 6.8013, -58.1551, 2], ['SR', 'Suriname', 'Paramaribo', 'PBM', 5.852, -55.2038, 2],
  // Oceania
  ['AU', 'Australia', 'Sydney', 'SYD', -33.8688, 151.2093, 4], ['NZ', 'New Zealand', 'Auckland', 'AKL', -36.8485, 174.7633, 4], ['FJ', 'Fiji', 'Nadi', 'NAN', -17.7765, 177.4356, 3],
  ['PG', 'Papua New Guinea', 'Port Moresby', 'POM', -9.4438, 147.1803, 3], ['SB', 'Solomon Islands', 'Honiara', 'HIR', -9.4456, 159.9729, 3], ['VU', 'Vanuatu', 'Port Vila', 'VLI', -17.7334, 168.3273, 3],
  ['WS', 'Samoa', 'Apia', 'APW', -13.8333, -171.7667, 3], ['TO', 'Tonga', "Nuku'alofa", 'TBU', -21.1394, -175.2049, 3], ['KI', 'Kiribati', 'Tarawa', 'TRW', 1.4518, 172.9717, 3],
  ['FM', 'Micronesia', 'Pohnpei', 'PNI', 6.9248, 158.1611, 3], ['MH', 'Marshall Islands', 'Majuro', 'MAJ', 7.0897, 171.3803, 3], ['PW', 'Palau', 'Koror', 'ROR', 7.3419, 134.4792, 4],
  ['NR', 'Nauru', 'Yaren', 'INU', -0.5477, 166.9209, 3], ['TV', 'Tuvalu', 'Funafuti', 'FUN', -8.5211, 179.1983, 3],
  // Remaining countries
  ['IL', 'Israel', 'Tel Aviv', 'TLV', 32.0853, 34.7818, 4], ['PS', 'Palestine', 'Bethlehem', 'AMM', 31.7054, 35.2024, 2], ['KP', 'North Korea', 'Pyongyang', 'FNJ', 39.0392, 125.7625, 3],
  // Territories with their own airport
  ['PR', 'Puerto Rico', 'San Juan', 'SJU', 18.4655, -66.1057, 3], ['GU', 'Guam', 'Hagåtña', 'GUM', 13.4443, 144.7937, 3], ['MP', 'Northern Mariana Islands', 'Saipan', 'SPN', 15.1778, 145.7508, 3],
  ['AS', 'American Samoa', 'Pago Pago', 'PPG', -14.2756, -170.702, 3], ['VI', 'U.S. Virgin Islands', 'Charlotte Amalie', 'STT', 18.3419, -64.9307, 4],
  ['AW', 'Aruba', 'Oranjestad', 'AUA', 12.5092, -70.0086, 4], ['CW', 'Curaçao', 'Willemstad', 'CUR', 12.1224, -68.8824, 3], ['SX', 'Sint Maarten', 'Philipsburg', 'SXM', 18.026, -63.0458, 4],
  ['BQ', 'Caribbean Netherlands', 'Kralendijk', 'BON', 12.1443, -68.2655, 4], ['BM', 'Bermuda', 'Hamilton', 'BDA', 32.2949, -64.7814, 4], ['KY', 'Cayman Islands', 'George Town', 'GCM', 19.2866, -81.3744, 4],
  ['TC', 'Turks and Caicos Islands', 'Providenciales', 'PLS', 21.7739, -72.2658, 4], ['VG', 'British Virgin Islands', 'Road Town', 'EIS', 18.4286, -64.6185, 4], ['AI', 'Anguilla', 'The Valley', 'AXA', 18.2148, -63.0574, 4],
  ['MS', 'Montserrat', 'Brades', 'MNI', 16.7918, -62.2106, 3], ['BL', 'Saint Barthélemy', 'Gustavia', 'SBH', 17.8962, -62.8498, 4], ['MF', 'Saint Martin', 'Marigot', 'SFG', 18.0682, -63.0828, 4],
  ['GP', 'Guadeloupe', 'Pointe-à-Pitre', 'PTP', 16.2411, -61.5331, 3], ['MQ', 'Martinique', 'Fort-de-France', 'FDF', 14.6161, -61.0588, 3], ['GF', 'French Guiana', 'Cayenne', 'CAY', 4.9224, -52.3135, 3],
  ['PM', 'Saint Pierre and Miquelon', 'Saint-Pierre', 'FSP', 46.7811, -56.1764, 3], ['GL', 'Greenland', 'Nuuk', 'GOH', 64.1814, -51.6941, 4], ['FO', 'Faroe Islands', 'Tórshavn', 'FAE', 62.0079, -6.7909, 4],
  ['GI', 'Gibraltar', 'Gibraltar', 'GIB', 36.1408, -5.3536, 4], ['JE', 'Jersey', 'Saint Helier', 'JER', 49.1858, -2.1101, 4], ['GG', 'Guernsey', 'Saint Peter Port', 'GCI', 49.4555, -2.5368, 4],
  ['IM', 'Isle of Man', 'Douglas', 'IOM', 54.1523, -4.4861, 4], ['AX', 'Åland Islands', 'Mariehamn', 'MHQ', 60.0973, 19.9348, 3], ['FK', 'Falkland Islands', 'Stanley', 'MPN', -51.6977, -57.8519, 4],
  ['SH', 'Saint Helena', 'Jamestown', 'HLE', -15.9244, -5.7181, 4], ['RE', 'Réunion', 'Saint-Denis', 'RUN', -20.8823, 55.4504, 3], ['YT', 'Mayotte', 'Mamoudzou', 'DZA', -12.7806, 45.2279, 3],
  ['NC', 'New Caledonia', 'Nouméa', 'NOU', -22.2758, 166.458, 4], ['PF', 'French Polynesia', 'Papeete', 'PPT', -17.5516, -149.5585, 4], ['WF', 'Wallis and Futuna', 'Mata-Utu', 'WLS', -13.2825, -176.1736, 3],
  ['CK', 'Cook Islands', 'Avarua', 'RAR', -21.2075, -159.7754, 4], ['NU', 'Niue', 'Alofi', 'IUE', -19.0544, -169.8672, 3], ['NF', 'Norfolk Island', 'Kingston', 'NLK', -29.0408, 167.9547, 4],
  ['CX', 'Christmas Island', 'Flying Fish Cove', 'XCH', -10.4217, 105.6781, 3], ['CC', 'Cocos (Keeling) Islands', 'West Island', 'CCK', -12.1883, 96.8296, 3], ['EH', 'Western Sahara', 'Laayoune', 'EUN', 27.1253, -13.1625, 2],
];

// Countries whose visa is the Schengen short-stay visa (travel insurance is then compulsory)
const SCHENGEN = ['AT', 'BE', 'BG', 'HR', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IT', 'LV', 'LI', 'LT', 'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'CH', 'MC', 'SM', 'VA', 'AD'];

// Typical 3-star nightly rate in PKR for each cost level (demonstration pricing only)
const WORLD_RATE = { 1: 9000, 2: 14000, 3: 22000, 4: 34000 };

module.exports = { WORLD, SCHENGEN, WORLD_RATE };

'use strict';
const CARRIERS = {
  PK: 'Pakistan International Airlines', PA: 'airblue', ER: 'SereneAir', PF: 'AirSial', '9P': 'Fly Jinnah',
  EK: 'Emirates', FZ: 'flydubai', EY: 'Etihad Airways', G9: 'Air Arabia', QR: 'Qatar Airways',
  SV: 'Saudia', XY: 'flynas', F3: 'flyadeal', WY: 'Oman Air', GF: 'Gulf Air', KU: 'Kuwait Airways',
  TK: 'Turkish Airlines', PC: 'Pegasus', J2: 'Azerbaijan Airlines', HY: 'Uzbekistan Airways',
  BA: 'British Airways', VS: 'Virgin Atlantic', LH: 'Lufthansa', AF: 'Air France', KL: 'KLM',
  LX: 'SWISS', OS: 'Austrian Airlines', IB: 'Iberia', AZ: 'ITA Airways', SK: 'SAS',
  AA: 'American Airlines', UA: 'United Airlines', DL: 'Delta Air Lines', AC: 'Air Canada',
  MH: 'Malaysia Airlines', TG: 'Thai Airways', SQ: 'Singapore Airlines', CX: 'Cathay Pacific',
  CZ: 'China Southern', CA: 'Air China', MU: 'China Eastern', JL: 'Japan Airlines', NH: 'ANA',
  KE: 'Korean Air', QF: 'Qantas', UL: 'SriLankan Airlines', BG: 'Biman Bangladesh', ET: 'Ethiopian Airlines',
  MS: 'EgyptAir', KQ: 'Kenya Airways', RJ: 'Royal Jordanian', W5: 'Mahan Air', IR: 'Iran Air',
};
const carrierName = (code) => CARRIERS[code] || code;
module.exports = { CARRIERS, carrierName };

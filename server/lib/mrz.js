'use strict';
// Parses the MRZ (machine-readable zone) printed at the bottom of a passport's photo page (ICAO
// Doc 9303, TD3 format: two 44-character lines). Used only to prefill the visa application form
// from a photo the customer uploads (server/providers/documents) - every extracted field is shown
// back to the customer to check and correct before the application is submitted; this never writes
// to an application by itself. A line that fails its checksum is treated as unreadable, not guessed.

const WEIGHTS = [7, 3, 1];
function charValue(c) {
  if (c === '<') return 0;
  if (c >= '0' && c <= '9') return c.charCodeAt(0) - 48;
  if (c >= 'A' && c <= 'Z') return c.charCodeAt(0) - 55; // A=10 ... Z=35
  return null;
}
function checkDigit(s) {
  let sum = 0;
  for (let i = 0; i < s.length; i++) {
    const v = charValue(s[i]);
    if (v === null) return null;
    sum += v * WEIGHTS[i % 3];
  }
  return sum % 10;
}
const digitOf = (c) => (c >= '0' && c <= '9' ? c.charCodeAt(0) - 48 : null);

// MRZ dates are 2-digit years with no century marker. 00-30 is read as 2000-2030 and 31-99 as
// 1931-1999 - wide enough for both a birth date (nobody applying is over ~95) and an expiry date
// (passports are valid 10 years at most), without needing "today" to decide which applies.
function mrzDate(yyMMdd) {
  if (!/^\d{6}$/.test(yyMMdd)) return null;
  const yy = Number(yyMMdd.slice(0, 2)), mm = yyMMdd.slice(2, 4), dd = yyMMdd.slice(4, 6);
  if (mm < '01' || mm > '12' || dd < '01' || dd > '31') return null;
  const century = yy <= 30 ? 2000 : 1900;
  return `${century + yy}-${mm}-${dd}`;
}

// ISO 3166-1 alpha-3 (what the MRZ prints) -> alpha-2 (what this site's forms use).
const A3 = 'AFG,ALB,DZA,ASM,AND,AGO,AIA,ATA,ATG,ARG,ARM,ABW,AUS,AUT,AZE,BHS,BHR,BGD,BRB,BLR,BEL,BLZ,BEN,BMU,BTN,BOL,BES,BIH,BWA,BVT,BRA,IOT,BRN,BGR,BFA,BDI,CPV,KHM,CMR,CAN,CYM,CAF,TCD,CHL,CHN,CXR,CCK,COL,COM,COD,COG,COK,CRI,CIV,HRV,CUB,CUW,CYP,CZE,DNK,DJI,DMA,DOM,ECU,EGY,SLV,GNQ,ERI,EST,SWZ,ETH,FLK,FRO,FJI,FIN,FRA,GUF,PYF,ATF,GAB,GMB,GEO,DEU,GHA,GIB,GRC,GRL,GRD,GLP,GUM,GTM,GGY,GIN,GNB,GUY,HTI,HMD,VAT,HND,HKG,HUN,ISL,IND,IDN,IRN,IRQ,IRL,IMN,ISR,ITA,JAM,JPN,JEY,JOR,KAZ,KEN,KIR,PRK,KOR,KWT,KGZ,LAO,LVA,LBN,LSO,LBR,LBY,LIE,LTU,LUX,MAC,MDG,MWI,MYS,MDV,MLI,MLT,MHL,MTQ,MRT,MUS,MYT,MEX,FSM,MDA,MCO,MNG,MNE,MSR,MAR,MOZ,MMR,NAM,NRU,NPL,NLD,NCL,NZL,NIC,NER,NGA,NIU,NFK,MKD,MNP,NOR,OMN,PAK,PLW,PSE,PAN,PNG,PRY,PER,PHL,PCN,POL,PRT,PRI,QAT,REU,ROU,RUS,RWA,BLM,SHN,KNA,LCA,MAF,SPM,VCT,WSM,SMR,STP,SAU,SEN,SRB,SYC,SLE,SGP,SXM,SVK,SVN,SLB,SOM,ZAF,SGS,SSD,ESP,LKA,SDN,SUR,SJM,SWE,CHE,SYR,TWN,TJK,TZA,THA,TLS,TGO,TKL,TON,TTO,TUN,TUR,TKM,TCA,TUV,UGA,UKR,ARE,GBR,USA,UMI,URY,UZB,VUT,VEN,VNM,VGB,VIR,WLF,ESH,YEM,ZMB,ZWE,ALA'.split(',');
const A2 = 'AF,AL,DZ,AS,AD,AO,AI,AQ,AG,AR,AM,AW,AU,AT,AZ,BS,BH,BD,BB,BY,BE,BZ,BJ,BM,BT,BO,BQ,BA,BW,BV,BR,IO,BN,BG,BF,BI,CV,KH,CM,CA,KY,CF,TD,CL,CN,CX,CC,CO,KM,CD,CG,CK,CR,CI,HR,CU,CW,CY,CZ,DK,DJ,DM,DO,EC,EG,SV,GQ,ER,EE,SZ,ET,FK,FO,FJ,FI,FR,GF,PF,TF,GA,GM,GE,DE,GH,GI,GR,GL,GD,GP,GU,GT,GG,GN,GW,GY,HT,HM,VA,HN,HK,HU,IS,IN,ID,IR,IQ,IE,IM,IL,IT,JM,JP,JE,JO,KZ,KE,KI,KP,KR,KW,KG,LA,LV,LB,LS,LR,LY,LI,LT,LU,MO,MG,MW,MY,MV,ML,MT,MH,MQ,MR,MU,YT,MX,FM,MD,MC,MN,ME,MS,MA,MZ,MM,NA,NR,NP,NL,NC,NZ,NI,NE,NG,NU,NF,MK,MP,NO,OM,PK,PW,PS,PA,PG,PY,PE,PH,PN,PL,PT,PR,QA,RE,RO,RU,RW,BL,SH,KN,LC,MF,PM,VC,WS,SM,ST,SA,SN,RS,SC,SL,SG,SX,SK,SI,SB,SO,ZA,GS,SS,ES,LK,SD,SR,SJ,SE,CH,SY,TW,TJ,TZ,TH,TL,TG,TK,TO,TT,TN,TR,TM,TC,TV,UG,UA,AE,GB,US,UM,UY,UZ,VU,VE,VN,VG,VI,WF,EH,YE,ZM,ZW,AX'.split(',');
const A3_TO_A2 = Object.fromEntries(A3.map((c, i) => [c, A2[i]]));
// A few historical/irregular codes some passports still print
A3_TO_A2.GBD = 'GB'; A3_TO_A2.GBN = 'GB'; A3_TO_A2.GBO = 'GB'; A3_TO_A2.GBP = 'GB'; A3_TO_A2.GBS = 'GB'; A3_TO_A2.UNA = ''; A3_TO_A2.UNO = ''; A3_TO_A2.UNK = 'XK'; A3_TO_A2.XKX = 'XK';

// line1, line2: the two 44-character MRZ lines, already upper-cased. Returns null if either line is
// not a well-formed TD3 line or a check digit fails, rather than returning partially-wrong data.
function parseTD3(line1, line2) {
  if (line1.length !== 44 || line2.length !== 44) return null;
  if (line1[0] !== 'P') return null;
  if (!/^[A-Z0-9<]{44}$/.test(line1) || !/^[A-Z0-9<]{44}$/.test(line2)) return null;

  const nameField = line1.slice(5).replace(/<+$/, '');
  const parts = nameField.split('<<');
  if (parts.length < 1 || !parts[0]) return null;
  const surname = parts[0].replace(/</g, ' ').trim();
  const given = (parts[1] || '').replace(/</g, ' ').replace(/\s+/g, ' ').trim();
  const fullName = [given, surname].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  if (!fullName) return null;

  const passportNumberRaw = line2.slice(0, 9);
  const passportCheck = line2[9];
  const nationalityA3 = line2.slice(10, 13);
  const birthRaw = line2.slice(13, 19);
  const birthCheck = line2[19];
  const sex = line2[20];
  const expiryRaw = line2.slice(21, 27);
  const expiryCheck = line2[27];

  if (digitOf(passportCheck) !== checkDigit(passportNumberRaw)) return null;
  if (digitOf(birthCheck) !== checkDigit(birthRaw)) return null;
  if (digitOf(expiryCheck) !== checkDigit(expiryRaw)) return null;
  if (!['M', 'F'].includes(sex)) return null;

  const birthDate = mrzDate(birthRaw);
  const expiryDate = mrzDate(expiryRaw);
  if (!birthDate || !expiryDate) return null;
  const nationality = A3_TO_A2[nationalityA3] || '';

  return {
    passportNumber: passportNumberRaw.replace(/</g, ''),
    issuingCountry: A3_TO_A2[line1.slice(2, 5)] || '',
    nationality,
    fullName,
    surname,
    givenNames: given,
    birthDate,
    sex,
    expiryDate,
  };
}

// Finds two adjacent MRZ-shaped lines inside raw OCR text (which usually also contains the passport's
// visible printed text above the MRZ) and parses them. Returns null if no valid MRZ is found, rather
// than guessing from the printed text - printed text is not checksum-verified so is too easy to misread.
function findAndParse(text) {
  const lines = String(text || '')
    .toUpperCase()
    .split(/\r?\n/)
    .map((l) => l.replace(/[^A-Z0-9<]/g, ''))
    .filter((l) => l.length >= 30);
  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i].padEnd(44, '<').slice(0, 44);
    const b = lines[i + 1].padEnd(44, '<').slice(0, 44);
    if (a[0] !== 'P') continue;
    const parsed = parseTD3(a, b);
    if (parsed) return parsed;
  }
  return null;
}

module.exports = { parseTD3, findAndParse, mrzDate, checkDigit, A3_TO_A2 };

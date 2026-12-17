'use strict';
/*
 * Visa services offered, with the detailed document checklist for each (for Pakistani passport holders).
 * Compiled December 2026 from official sources where available (GOV.UK, Turkish missions in Pakistan,
 * VFS Global Schengen checklists for Pakistan, Qatar MOI/Hayya, Saudi MOFA, Thai e-Visa portal,
 * Malaysia eVISA portal, IRCC) and current practice of visa centres in Pakistan.
 * Requirements change: review each listing in Admin › Visa services before going live.
 * Fees are placeholders: set your own service fees in Admin.
 *
 * Each requirement: { key, label, required, details: [...] }
 *   required = true  → mandatory for every applicant
 *   required = false → only where it applies (shown as "If applicable")
 *
 * ---------------------------------------------------------------------------------------------
 * HAND_CATALOGUE below (our 12 original listings, UK/Schengen/US/Canada first) has a bespoke, deeply researched checklist for
 * each destination. GENERATED_CATALOGUE, further down, adds every other country and territory in
 * world.js, built from the same building blocks but from a GENERIC checklist matched to the entry
 * requirement CATEGORY only (visa-free / visa on arrival / eVisa / visa required), sourced from the
 * Wikipedia "Visa requirements for Pakistani citizens" article (Henley Passport Index data, Dec 2026).
 * These generated listings do NOT have an embassy-verified document list or a real government fee —
 * `fee` is left at 0 and must be set in Admin, same as the hand-researched listings above. Review and,
 * where it matters, replace the generic checklist with the embassy's own before relying on it with a
 * real customer; in the meantime the categorisation itself (free / on arrival / eVisa / required) is
 * accurate and the generic document list is a sound starting point for most destinations in the same
 * category. Israel is left out: a Pakistani passport is not valid for travel there (see world.js).
 */

const D = (key, label, details, required = true) => ({ key, label, required, details });

// ---------- building blocks ----------
const passport = (validity, extra = []) => D('passport', 'Passport (Bio-Data Page)', [
  `Original Pakistani passport valid for at least ${validity}.`,
  'Clear colour scan of the bio-data (photo) page, with all four corners visible and no glare, shadow or cropping.',
  'The passport must be signed by the holder and in good condition (no torn or damaged pages).',
  ...extra,
]);
const photo = (spec, extra = []) => D('photo', 'Photograph', [
  spec,
  'Recent colour photograph taken within the last six (6) months, against a plain white background.',
  'Full face, looking straight at the camera with a neutral expression; eyes open and clearly visible.',
  'No spectacles, caps or sunglasses. A religious head covering is permitted provided the full face, from chin to forehead, is visible.',
  'No editing, filters or retouching. Digital copy: high-resolution JPG.',
  ...extra,
]);
const cnic = (extra = []) => D('cnic', 'CNIC (National Identity Card)', [
  'Colour scan of the front and back of a valid (unexpired) CNIC or NICOP.',
  'For applicants under 18 years of age: Child Registration Certificate (B-Form) issued by NADRA.',
  ...extra,
]);
const frc = (required = true) => D('frc', 'Family Registration Certificate (FRC)', [
  'Family Registration Certificate issued by NADRA, in English.',
  'Married applicants: computerised Marriage Registration Certificate (MRC) issued by NADRA.',
  'Children travelling with parents: B-Form and FRC showing the relationship.',
], required);
const bank = (months, extra = [], required = true) => D('bank_statement', `Bank Statement (Last ${months} Months)`, [
  `Personal bank statement for the last ${months} months, in the applicant's own name.`,
  'Issued by the bank within the last seven (7) days, on bank letterhead, signed and stamped on every page.',
  'Account Maintenance Certificate from the same bank, signed and stamped.',
  'The account should show regular income and activity; large unexplained deposits shortly before the application are a common reason for refusal.',
  'If the trip is funded by a family member: the sponsor\'s bank statement, a signed sponsorship letter and proof of relationship (FRC).',
  ...extra,
], required);
const employment = (extra = []) => D('employment', 'Proof of Employment or Business', [
  'Employed applicants: letter on company letterhead stating designation, date of joining, monthly salary and approved leave dates, signed and stamped by HR; plus the last three (3) salary slips.',
  'Business owners: NTN certificate, proof of business registration (SECP, Chamber of Commerce or partnership deed) and a letter on business letterhead.',
  'Students: enrolment letter from the school, college or university, with approval of leave for the travel dates.',
  'Retired applicants: pension book or pension letter.',
  ...extra,
]);
const tax = (required = true) => D('tax', 'Tax Documents (NTN and FBR Returns)', [
  'National Tax Number (NTN) certificate.',
  'FBR acknowledgement of income tax returns for the last two (2) tax years.',
  'Applicants not required to file tax returns: proof of exemption, where applicable.',
], required);
const flight = (extra = []) => D('flight', 'Return Flight Reservation', [
  'Confirmed round-trip reservation with dates matching the intended travel dates.',
  'The passenger name must match the passport exactly.',
  ...extra,
]);
const hotel = (extra = []) => D('hotel', 'Hotel Booking', [
  'Confirmed hotel booking covering every night of the stay, in the applicant\'s name.',
  'Check-in and check-out dates must match the flight reservation.',
  ...extra,
]);
const coverLetter = (to) => D('cover_letter', 'Cover Letter', [
  `Signed letter addressed to ${to}.`,
  'States the purpose of the visit, travel dates, places to be visited and who will bear the cost of the trip.',
  'Explains ties to Pakistan (employment, business, family, property) and confirms the intention to return.',
]);
const invitation = (hostProof) => D('invitation', 'Invitation Letter (Visiting Family or Friends)', [
  'Signed letter from the host stating the relationship, the purpose and dates of the visit, and the address where the applicant will stay.',
  hostProof,
  'If the host is paying for the trip: the host\'s recent bank statements and proof of income.',
], false);
const travelHistory = () => D('previous_passports', 'Previous Passports and Travel History', [
  'Copies of all previous passports, with pages showing visas and entry/exit stamps.',
  'Previous visas for the UK, USA, Canada, Schengen countries, Australia or GCC states strengthen the application.',
], false);
const property = () => D('property', 'Property and Assets', [
  'Property ownership documents (registry or fard), vehicle registration, investment certificates or other assets.',
  'Strengthens evidence of ties to Pakistan.',
], false);

// ---------- the catalogue ----------
const HAND_CATALOGUE = [
  {
    country: 'United Kingdom', code: 'GB', type: 'Standard Visitor Visa – File Preparation', processing: '3–6 weeks', validity: '6 months', stay: 'Up to 6 months', fee: 35000,
    description: 'Preparation and review of a UK Standard Visitor visa application, submitted online on GOV.UK with biometrics at a VFS Global centre in Islamabad, Lahore or Karachi.',
    requirements: [
      passport('the whole of the intended stay, with at least one blank page'),
      travelHistory(),
      bank(6, ['UK guidance asks applicants to show the origin of their funds; salary or business income should be visible in the statements.']),
      employment(['UK guidance: the employer\'s letter should be on company headed paper, stating role, salary and length of employment.']),
      tax(false),
      frc(),
      coverLetter('UK Visas and Immigration'),
      invitation('Host\'s proof of legal status in the UK (British passport, or residence permit / eVisa share code) and proof of address.'),
      property(),
      D('translations', 'Translations of Documents Not in English', [
        'Every document not in English must be accompanied by a full translation.',
        'The translation must include the translator\'s confirmation of accuracy, the date, the translator\'s full name and signature, and contact details.',
      ], false),
    ],
    notes: [
      'Do not purchase flight tickets before the visa is issued. UK guidance treats hotel and flight bookings as of limited value for a visit application.',
      'Upload clear digital images of the original documents, not photocopies, wherever possible.',
      'A tuberculosis test is not required for visits of up to six (6) months.',
      'Biometrics (fingerprints and photograph) are given at the VFS Global centre after the online application is submitted.',
    ],
  },
  {
    country: 'Schengen Area', code: 'EU', type: 'Short-Stay Visa – File Preparation', processing: '15–45 days', validity: 'As issued', stay: 'Up to 90 days', fee: 40000,
    description: 'Preparation and review of a Schengen short-stay (type C) visa application, submitted to the embassy of the main destination through its visa application centre.',
    requirements: [
      passport('three (3) months beyond the intended date of departure from the Schengen Area', [
        'Issued within the last ten (10) years, with at least two (2) blank pages.',
        'Copies of previous passports showing earlier visas.',
      ]),
      photo('Biometric photograph, 35 × 45 mm, to ICAO standards.'),
      D('application_form', 'Visa Application Form', [
        'Completed and signed Schengen visa application form (prepared by our Visa Desk).',
        'Signed cover sheet / confirmation of the online application, where the embassy requires it.',
      ]),
      cnic(),
      frc(),
      coverLetter('the embassy of the main destination country'),
      bank(6),
      tax(),
      employment(),
      D('insurance', 'Travel Medical Insurance', [
        'Minimum cover of EUR 30,000 for medical expenses, including emergency treatment and repatriation.',
        'Valid in all Schengen states for the entire stay, with no exclusion of emergency treatment.',
      ]),
      flight(['Reservation only: do not purchase non-refundable tickets before the visa decision.']),
      hotel(['Or, if staying with a host: the host\'s invitation, identity document and proof of address.']),
      D('itinerary', 'Day-by-Day Travel Itinerary', ['Cities and dates of the planned trip, consistent with the hotel bookings and flights.'], false),
      invitation('Host\'s passport or residence permit and proof of address in the Schengen Area.'),
      property(),
    ],
    notes: [
      'Apply to the embassy of the country of main destination (longest stay), or the country of first entry if stays are of equal length.',
      'Applicants appear in person at the visa application centre (VFS Global or Gerry\'s) for biometrics.',
      'Each member state publishes its own checklist; our Visa Desk confirms the exact list for the embassy concerned.',
      'A Schengen visa permits stays of up to 90 days in any 180-day period.',
    ],
  },
  {
    country: 'United States', code: 'US', type: 'B1/B2 Visitor Visa – File Preparation', processing: 'Interview wait times vary by consulate', validity: 'As issued', stay: 'Set by the immigration officer on arrival', fee: 45000,
    description: 'Preparation and review of a US B1/B2 (business/tourist) visitor visa application: the DS-160 form, the MRV fee, and an interview at the US Embassy in Islamabad or a Consulate General in Karachi, Lahore or Peshawar.',
    requirements: [
      passport('six (6) months beyond the intended period of stay', ['Copies of every page bearing a visa or stamp.']),
      travelHistory(),
      photo('2x2 inch (51 x 51 mm) US visa photo specification, digital copy, taken within the last six (6) months.'),
      D('ds160', 'DS-160 Confirmation Page', [
        'Online Nonimmigrant Visa Application (DS-160), completed for each applicant (prepared by our Visa Desk).',
        'Confirmation page with the barcode, to be carried to the interview.',
      ]),
      D('mrv_fee', 'MRV Fee Receipt', [
        'Machine-Readable Visa (MRV) application fee, paid before the interview is scheduled.',
        'Receipt must be carried to the interview; the fee itself is non-refundable regardless of the outcome.',
      ]),
      bank(6, ['Statements should show a stable balance and regular income consistent with the applicant\'s declared occupation.']),
      employment(),
      tax(),
      frc(),
      coverLetter('the US Embassy or Consulate concerned'),
      invitation('Host\'s proof of status in the US (passport, green card or valid visa) and proof of address.'),
      property(),
    ],
    notes: [
      'An in-person interview is required for most applicants aged 14 to 79; interview wait times vary by consulate and season.',
      'Visa officers decide every application individually; strong, consistent ties to Pakistan (employment, business, family, property) are central to the decision.',
      'Fingerprint scans are taken at the interview. Do not purchase non-refundable flight or hotel bookings before the visa is issued.',
      'A B1/B2 visa, once issued, does not guarantee entry; the US Customs and Border Protection officer at the port of entry sets the permitted length of stay.',
    ],
  },
  {
    country: 'Canada', code: 'CA', type: 'Visitor Visa – File Preparation', processing: '4–12 weeks', validity: 'As issued', stay: 'Up to 6 months', fee: 45000,
    description: 'Preparation and review of a Canada visitor visa (temporary resident visa) application, submitted online through an IRCC secure account.',
    requirements: [
      passport('at least six (6) months beyond the intended travel date', ['Copies of every page bearing a visa or stamp.']),
      travelHistory(),
      photo('Digital photograph meeting IRCC specifications.'),
      D('forms', 'Application Forms (IMM 5257 and IMM 5645)', [
        'Application for Visitor Visa (IMM 5257), completed for each applicant, including children (prepared by our Visa Desk).',
        'Family Information Form (IMM 5645), completed and signed by every applicant aged 18 or over.',
      ]),
      bank(6),
      employment(),
      tax(),
      frc(),
      coverLetter('Immigration, Refugees and Citizenship Canada (letter of explanation)'),
      invitation('Host\'s proof of status in Canada (Canadian passport, PR card or valid permit) and proof of address.'),
      property(),
    ],
    notes: [
      'IRCC generates a personalised document checklist in the online account; additional documents may be requested.',
      'Biometrics (fingerprints and photograph) are given at a visa application centre in Islamabad, Lahore or Karachi after submission, following the biometric instruction letter.',
      'A medical examination may be requested in some cases.',
    ],
  },
  {
    country: 'United Arab Emirates', code: 'AE', type: 'Tourist Visa – 30 Days', processing: '3–5 working days', validity: '60 days from issue', stay: 'Up to 30 days', fee: 38000,
    description: 'Single-entry electronic tourist visa issued by the UAE authorities, valid for all seven Emirates.',
    requirements: [
      passport('six (6) months from the date of entry into the UAE', ['If requested: scans of the passport cover page and the signature page.']),
      photo('Passport-size photograph, digital copy.'),
      cnic(['Required by the UAE authorities for Pakistani applicants.']),
      flight(['The return date must fall before the visa expires.', 'A printed copy must be carried at the airport; immigration in Pakistan and the UAE may ask to see it.']),
      hotel(['If staying with relatives: the host\'s Emirates ID copy and tenancy contract (Ejari) instead of a hotel booking.']),
      bank(3, ['Recommended: carry a copy when travelling, as proof of sufficient funds may be requested at immigration.'], false),
      D('insurance', 'Travel Medical Insurance', ['Medical insurance valid in the UAE for the full stay, where required by the issuing authority.'], false),
    ],
    notes: [
      'The visa is issued electronically. Carry a printed copy together with the return ticket and hotel booking.',
      'Pakistan\'s mission in the UAE has advised visitors to carry a return ticket, a hotel booking and at least AED 3,000 (or equivalent) in funds.',
      'Overstaying the permitted period results in daily fines and may lead to a travel ban.',
      'The decision to issue the visa rests solely with the UAE authorities.',
    ],
  },
  {
    country: 'United Arab Emirates', code: 'AE', type: 'Tourist Visa – 60 Days', processing: '3–5 working days', validity: '60 days from issue', stay: 'Up to 60 days', fee: 62000,
    description: 'Single-entry electronic tourist visa for longer stays, valid for all seven Emirates.',
    requirements: [
      passport('six (6) months from the date of entry into the UAE', ['If requested: scans of the passport cover page and the signature page.']),
      photo('Passport-size photograph, digital copy.'),
      cnic(['Required by the UAE authorities for Pakistani applicants.']),
      flight(['The return date must fall before the visa expires.', 'A printed copy must be carried at the airport; immigration in Pakistan and the UAE may ask to see it.']),
      hotel(['If staying with relatives: the host\'s Emirates ID copy and tenancy contract (Ejari) instead of a hotel booking.']),
      bank(3, ['Recommended: carry a copy when travelling, as proof of sufficient funds may be requested at immigration.'], false),
      D('insurance', 'Travel Medical Insurance', ['Medical insurance valid in the UAE for the full stay, where required by the issuing authority.'], false),
    ],
    notes: [
      'The visa is issued electronically. Carry a printed copy together with the return ticket and hotel booking.',
      'Pakistan\'s mission in the UAE has advised visitors to carry a return ticket, a hotel booking and at least AED 3,000 (or equivalent) in funds.',
      'Overstaying the permitted period results in daily fines and may lead to a travel ban.',
      'The decision to issue the visa rests solely with the UAE authorities.',
    ],
  },
  {
    country: 'Saudi Arabia', code: 'SA', type: 'Tourist E-Visa', processing: '1–3 working days', validity: 'As issued', stay: 'As issued', fee: 60000,
    description: 'Electronic tourist visa, available to Pakistani passport holders who hold a valid, previously used US, UK or Schengen visa, or permanent residence in the US, UK or EU.',
    requirements: [
      D('qualifying_visa', 'Valid US, UK or Schengen Visa (Previously Used)', [
        'Mandatory eligibility condition for Pakistani passport holders.',
        'Scan of a valid US, UK or Schengen tourist or business visa, together with the entry stamp showing it has been used at least once.',
        'Alternatively: a valid US Green Card, UK permanent residence (ILR / settled status) or EU permanent residence card.',
      ]),
      passport('six (6) months from the date of arrival in Saudi Arabia'),
      photo('Passport-size photograph, digital copy (white background).'),
      D('flight', 'Return Flight Reservation', ['Confirmed return or onward ticket, to be carried when travelling.'], false),
      D('hotel', 'Hotel Booking', ['Confirmed accommodation for the stay, to be carried when travelling.'], false),
    ],
    notes: [
      'Pakistani passport holders are not eligible for the Saudi tourist e-Visa by nationality alone; the qualifying visa or residence above is mandatory.',
      'Validity, number of entries and permitted stay are determined by the Saudi authorities at the time of issue.',
    ],
  },
  {
    country: 'Qatar', code: 'QA', type: 'Hayya Tourist Entry', processing: '3–7 working days', validity: 'As issued', stay: 'Up to 30 days', fee: 25000,
    description: 'Hayya A1 tourist e-visa for Qatar, processed on the official Hayya platform.',
    requirements: [
      passport('six (6) months from the date of arrival in Qatar'),
      photo('Passport-size photograph, digital copy (white background).'),
      D('hotel', 'Hotel Booking through Discover Qatar', [
        'Mandatory for Pakistani nationals: the hotel must be booked through Discover Qatar, the official booking platform. Bookings made on other websites are not accepted for this route.',
        'The booking must cover every night of the stay and match the flight dates.',
      ]),
      flight(['Confirmed return or onward ticket.']),
      D('insurance', 'Health Insurance', [
        'Health insurance valid in Qatar for the full stay, from an insurer approved by Qatar\'s Ministry of Public Health. Mandatory for all visitors.',
      ]),
      D('polio', 'Polio Vaccination Certificate', [
        'Mandatory for travellers arriving in Qatar directly from Pakistan.',
        'Issued through NADRA\'s National Immunisation Management System (NIMS).',
      ]),
      bank(3, ['Proof of sufficient funds may be requested on arrival.'], false),
    ],
    notes: [
      'Carry printed copies of the Hayya approval, hotel booking, return ticket, health insurance and polio certificate.',
      'Entry conditions for Pakistani nationals are set by Qatar\'s Ministry of Interior and may change at short notice.',
    ],
  },
  {
    country: 'Azerbaijan', code: 'AZ', type: 'E-Visa (ASAN)', processing: '3–5 working days', validity: '90 days', stay: 'Up to 30 days', fee: 16000,
    description: 'Single-entry electronic visa issued through the official ASAN Visa system (evisa.gov.az).',
    requirements: [
      passport('three (3) months beyond the expiry date of the e-visa', ['Machine-readable and e-passports are both accepted.']),
      photo('Passport-size photograph, digital copy (white background), if requested by the portal.'),
      D('flight', 'Return Flight Reservation', ['Confirmed return or onward ticket, to be carried when travelling; immigration may ask to see it.'], false),
      D('hotel', 'Hotel Booking', ['Confirmed accommodation for the stay, to be carried when travelling.'], false),
    ],
    notes: [
      'The e-visa permits a single entry. Once you leave Azerbaijan, a new visa is required to return.',
      'Enter through an international airport or another authorised border point.',
      'Print the e-visa PDF and carry it with your passport.',
    ],
  },
  {
    country: 'Turkey', code: 'TR', type: 'Tourist Visa (Sticker)', processing: '10–15 working days', validity: 'As issued', stay: 'Up to 30 days', fee: 45000,
    description: 'Tourist sticker visa, applied for in person at the Turkish visa application centre in Pakistan.',
    requirements: [
      passport('six (6) months from the date of travel', [
        'At least two (2) empty pages back to back.',
        'The original passport is submitted at the visa application centre.',
        'Copies of all previous passports, including pages with visas and entry/exit stamps.',
      ]),
      photo('Two (2) printed biometric photographs, 50 × 60 mm (as per the Consulate General of Türkiye in Karachi checklist).'),
      cnic(),
      frc(),
      coverLetter('the Embassy of the Republic of Türkiye (visa request letter)'),
      bank(6),
      tax(),
      employment(),
      hotel(),
      flight(['Reservation only: do not purchase non-refundable tickets before the visa decision.']),
      D('insurance', 'Travel Health Insurance', [
        'Covering at least EUR 30,000 for medical expenses and repatriation.',
        'Valid in Türkiye for the entire stay.',
      ]),
      D('polio', 'Polio Vaccination Certificate', ['Issued through NADRA\'s National Immunisation Management System (NIMS).']),
    ],
    notes: [
      'Applicants must appear in person at the visa application centre to submit the file and provide biometrics. The visa interview form is provided at the centre.',
      'Holders of a valid US, UK, Schengen or Irish visa or residence permit may instead qualify for the Turkish e-Visa; please consult our Visa Desk.',
      'The Turkish mission may request additional documents or an interview.',
    ],
  },
  {
    country: 'Malaysia', code: 'MY', type: 'E-Visa – Single Entry', processing: '3–5 working days', validity: '3 months', stay: 'Up to 30 days', fee: 18000,
    description: 'Single-entry electronic tourist visa issued by the Immigration Department of Malaysia.',
    requirements: [
      passport('more than six (6) months from the date of entry into Malaysia'),
      photo('Studio photograph, digital copy (white background). The portal checks photos automatically.'),
      flight(['Confirmed return ticket to Pakistan; the stay must not exceed 30 days.']),
      hotel(['Proof of paid accommodation for the stay.']),
      bank(3),
      cnic(),
      D('minor', 'Birth Certificate or B-Form (Minors)', ['For applicants under 18 years of age: NADRA B-Form or birth certificate.'], false),
    ],
    notes: [
      'All travellers must complete the Malaysia Digital Arrival Card (MDAC) online within three (3) days before arrival.',
      'Carry a printed copy of the e-visa, return ticket, hotel booking and proof of funds.',
    ],
  },
  {
    country: 'Thailand', code: 'TH', type: 'Tourist E-Visa', processing: '7–10 working days', validity: '3 months', stay: 'Up to 60 days', fee: 22000,
    description: 'Tourist visa issued through the official Thai e-Visa system (thaievisa.go.th), processed by the Royal Thai Embassy in Islamabad or the Royal Thai Consulate-General in Karachi.',
    requirements: [
      passport('six (6) months from the date of entry into Thailand'),
      photo('Passport-size photograph taken within the last six (6) months, digital copy.'),
      D('location', 'Proof of Current Location in Pakistan', [
        'Applicants must be physically present in Pakistan at the time of application.',
        'For example: a recent utility bill, rental agreement, or the latest Pakistani entry stamp in the passport.',
      ]),
      bank(6, ['Funds equivalent to at least THB 20,000 per person must be shown.']),
      flight(['Showing entry to and exit from Thailand.']),
      hotel(),
      employment(),
      cnic(),
      frc(false),
    ],
    notes: [
      'Pakistani nationals are not eligible for a visa on arrival in Thailand; an approved e-Visa is required before departure.',
      'Immigration in Thailand may ask for proof of funds on arrival.',
    ],
  }
];

// Shown on every visa page
const GENERAL_NOTES = [
  'Before departure: all travellers leaving Pakistan must carry a polio vaccination certificate issued through NADRA\'s National Immunisation Management System (NIMS). A new dose is required if more than 12 months have passed since the last one.',
  'Names, dates of birth and passport numbers must be identical on every document and booking.',
  'Scans must be in colour, clear and complete. Accepted formats: PDF, JPG or PNG, up to 8 MB per file.',
  'Documents not in English must be accompanied by a translation.',
  'Visa decisions rest solely with the embassy or immigration authority. Requirements may change without notice; our Visa Desk will advise if anything further is needed.',
  'At the airport: FIA, passport and Protector of Emigrants staff now check departing passengers\' documents before immigration, for employment, tourism, Umrah and pilgrimage travel alike. Carry printed copies of your passport, visa, return ticket, hotel booking and proof of funds, and be ready to explain the purpose of your trip. "Protector" clearance itself is a separate requirement that applies to employment (work) visas, not to the tourist and family-visit visas listed here.',
];

/* =================================================================================================
 * GENERATED CATALOGUE: every remaining country and territory in world.js (everything not already
 * hand-authored above, and not Schengen — already covered by the single "Schengen Area" listing).
 * Category and stay length for Pakistani passport holders, from Wikipedia's "Visa requirements for
 * Pakistani citizens" (Henley Passport Index), retrieved December 2026. 'required' is used as the
 * safe default for a handful of small territories the source does not list individually.
 * ================================================================================================= */
const { WORLD, SCHENGEN } = require('./world');

// code -> [category, stay-or-null]   category: 'free' | 'voa' (on arrival) | 'evisa' | 'required'
const REQUIREMENT_DATA = {
  // Middle East and Gulf
  OM: ['required', null], BH: ['evisa', '14 days'], KW: ['required', null], JO: ['required', null], LB: ['required', null],
  IQ: ['evisa', '30 days'], IR: ['required', null], SY: ['evisa', null], YE: ['required', null], EG: ['required', null],
  // South and Central Asia
  AF: ['required', null], IN: ['required', null], BD: ['required', null], LK: ['evisa', '30 days'], NP: ['evisa', 'Up to 150 days'],
  BT: ['evisa', '90 days'], MV: ['voa', '30 days'], KZ: ['required', null], UZ: ['required', null], KG: ['evisa', '60 days'],
  TJ: ['evisa', '60 days'], TM: ['required', null], GE: ['evisa', null], AM: ['required', null],
  // East and South-East Asia
  CN: ['required', null], HK: ['evisa', null], MO: ['required', null], TW: ['required', null], JP: ['required', null],
  KR: ['required', null], MN: ['required', null], SG: ['required', null], ID: ['evisa', '60 days'], VN: ['evisa', null],
  KH: ['evisa', '30 days'], LA: ['required', null], MM: ['evisa', '28 days'], PH: ['required', null], BN: ['required', null],
  TL: ['voa', '30 days'],
  // Europe (non-Schengen)
  IE: ['required', null], CY: ['required', null], RS: ['evisa', '90 days'], BA: ['required', null], ME: ['required', null],
  MK: ['required', null], AL: ['evisa', '90 days'], XK: ['required', null], MD: ['required', null], UA: ['required', null],
  BY: ['required', null], RU: ['required', null],
  // Africa
  MA: ['required', null], TN: ['required', null], DZ: ['required', null], LY: ['required', null], SD: ['required', null],
  SS: ['evisa', null], ET: ['evisa', '90 days'], ER: ['required', null], DJ: ['evisa', '90 days'], SO: ['evisa', '30 days'],
  KE: ['evisa', '90 days'], UG: ['evisa', '3 months'], TZ: ['evisa', '90 days'], RW: ['free', '30 days'], BI: ['voa', '1 month'],
  ZA: ['evisa', null], NA: ['evisa', '3 months'], BW: ['evisa', '3 months'], ZW: ['evisa', '1 month'], ZM: ['evisa', '90 days'],
  MW: ['evisa', '90 days'], MZ: ['required', null], AO: ['evisa', '30 days'], LS: ['required', null], SZ: ['required', null],
  MG: ['evisa', '90 days'], MU: ['required', null], SC: ['evisa', '3 months'], KM: ['voa', '45 days'], CV: ['required', null],
  NG: ['evisa', '30 days'], GH: ['required', null], CI: ['evisa', '3 months'], SN: ['voa', '1 month'], GM: ['free', '90 days'],
  GN: ['evisa', '90 days'], GW: ['voa', '90 days'], SL: ['evisa', '30 days'], LR: ['voa', '3 months'], ML: ['required', null],
  BF: ['required', null], NE: ['required', null], TD: ['evisa', null], MR: ['evisa', '30 days'], TG: ['evisa', '15 days'],
  BJ: ['evisa', '30 days'], CM: ['evisa', null], CF: ['required', null], GA: ['evisa', '90 days'], GQ: ['evisa', null],
  CG: ['required', null], CD: ['evisa', '7 days'], ST: ['evisa', null],
  // Americas
  US: ['required', null], MX: ['required', null], GT: ['required', null], BZ: ['required', null], SV: ['required', null],
  HN: ['required', null], NI: ['required', null], CR: ['required', null], PA: ['required', null], CU: ['evisa', '90 days'],
  JM: ['required', null], HT: ['free', '3 months'], DO: ['required', null], BS: ['evisa', '3 months'], BB: ['free', '90 days'],
  TT: ['free', '90 days'], LC: ['required', null], GD: ['required', null], VC: ['free', '3 months'], DM: ['free', '6 months'],
  AG: ['evisa', null], KN: ['evisa', '30 days'], CO: ['evisa', null], VE: ['evisa', null], EC: ['evisa', null],
  PE: ['required', null], BO: ['evisa', null], BR: ['required', null], PY: ['required', null], UY: ['required', null],
  AR: ['required', null], CL: ['required', null], GY: ['evisa', null], SR: ['evisa', '90 days'],
  // Oceania
  AU: ['required', null], NZ: ['required', null], FJ: ['evisa', null], PG: ['evisa', '60 days'], SB: ['required', null],
  VU: ['free', '120 days'], WS: ['voa', '90 days'], TO: ['required', null], KI: ['required', null], FM: ['free', '30 days'],
  MH: ['required', null], PW: ['voa', '30 days'], NR: ['required', null], TV: ['voa', '30 days'],
  // Remaining
  PS: ['required', null], KP: ['required', null],
  // Territories
  PR: ['required', null], GU: ['required', null], MP: ['required', null], AS: ['required', null], VI: ['required', null],
  AW: ['required', null], CW: ['required', null], SX: ['required', null], BQ: ['required', null], BM: ['required', null],
  KY: ['required', null], TC: ['required', null], VG: ['required', null], AI: ['evisa', null], MS: ['free', '180 days'],
  BL: ['required', null], MF: ['required', null], GP: ['required', null], MQ: ['required', null], GF: ['required', null],
  PM: ['required', null], GL: ['required', null], FO: ['required', null], GI: ['required', null], JE: ['required', null],
  GG: ['required', null], IM: ['required', null], AX: ['required', null], FK: ['required', null], SH: ['evisa', null],
  RE: ['required', null], YT: ['required', null], NC: ['required', null], PF: ['required', null], WF: ['required', null],
  CK: ['free', '31 days'], NU: ['free', '30 days'], NF: ['required', null], CX: ['required', null], CC: ['required', null],
  EH: ['required', null],
};

// A handful of destinations need one extra line of caution beyond the generic notes for their category.
const EXTRA_NOTE = {
  IN: 'Visas between Pakistan and India are granted only in very limited circumstances (chiefly specific family visits) and are not generally available for tourism; our Visa Desk can advise on current eligibility before any application is started.',
  KP: 'Independent tourism is not possible; entry is only through a small number of approved tour operators running escorted group itineraries, and availability for Pakistani passport holders should be confirmed before any plan is made.',
  AM: 'Entry has historically depended on an invitation and case-by-case clearance rather than a standard tourist visa; our Visa Desk can advise on the current route.',
  LY: 'Admission is restricted and entry requirements are unusually strict; confirm current eligibility with the embassy before applying.',
  JO: 'An e-Visa route exists but, for Pakistani passport holders, is generally only available to applicants already holding a qualifying visa or residence permit from the US, Canada, the UK, a Schengen country, Australia, Japan or South Korea; without one of these, the ordinary embassy visa route applies.',
  OM: 'Oman and Pakistan signed a visa exemption agreement in October 2026, but it covers only diplomatic, special, service and official passports — ordinary tourist passport holders still need a full visa.',
};

const CAT_LABEL = { free: 'Visa-Free Entry', voa: 'Visa on Arrival', evisa: 'Tourist eVisa', required: 'Tourist Visa' };
const CAT_PROCESSING = { free: 'Not applicable', voa: 'On arrival', evisa: '3–10 working days (varies by country)', required: '2–6 weeks (varies by country)' };

function genericRequirements(cat) {
  if (cat === 'free') return [passport('six (6) months from the date of entry'), photo('Passport-size photograph, digital copy.')];
  if (cat === 'voa') return [
    passport('six (6) months from the date of entry'),
    photo('Passport-size photograph, digital copy.'),
    flight(['Confirmed return or onward ticket, to be carried when travelling.']),
    hotel(['Confirmed accommodation for the stay, to be carried when travelling.'], false),
    bank(3, ['Proof of sufficient funds may be requested on arrival.'], false),
  ];
  if (cat === 'evisa') return [
    passport('six (6) months from the date of entry'),
    photo('Passport-size photograph, digital copy (white background).'),
    flight(['Confirmed return or onward ticket.'], false),
    hotel(['Confirmed accommodation for the stay.'], false),
    bank(3, ['Proof of sufficient funds, where requested by the portal.'], false),
    cnic([], false),
  ];
  return [
    passport('six (6) months from the date of travel'),
    photo('Passport-size photograph, digital copy (white background).'),
    cnic(),
    frc(),
    bank(6),
    tax(false),
    employment(),
    coverLetter('the embassy or consulate concerned'),
    flight(['Reservation only: do not purchase non-refundable tickets before the visa decision.'], false),
    hotel(['Or, if staying with a host, the host\'s invitation and proof of address.'], false),
    travelHistory(),
  ];
}

const COVERED_CODES = new Set(['AE', 'SA', 'QA', 'AZ', 'TR', 'MY', 'TH', 'GB', 'CA', 'US', ...SCHENGEN]);

const GENERATED_CATALOGUE = WORLD
  .filter(([code]) => code !== 'IL' && !COVERED_CODES.has(code))
  .map(([code, country]) => {
    const [cat, stay] = REQUIREMENT_DATA[code] || ['required', null];
    const notes = [
      'This listing was added from public visa-policy data, not an embassy-verified checklist; our Visa Desk confirms the exact document list when the application is opened.',
      'Visa decisions, government fees and processing times are determined solely by the embassy or immigration authority concerned.',
    ];
    if (EXTRA_NOTE[code]) notes.unshift(EXTRA_NOTE[code]);
    return {
      country, code, type: CAT_LABEL[cat], processing: CAT_PROCESSING[cat], validity: 'As issued', stay: stay || 'As issued', fee: 0,
      description: cat === 'free'
        ? `Pakistani passport holders may enter ${country} without a visa for short tourist stays.`
        : cat === 'voa'
          ? `Visa on arrival for Pakistani passport holders travelling to ${country}.`
          : cat === 'evisa'
            ? `Electronic visa for Pakistani passport holders travelling to ${country}, applied for online before departure.`
            : `Tourist visa for Pakistani passport holders travelling to ${country}, applied for through the embassy or consulate concerned.`,
      requirements: genericRequirements(cat),
      notes,
    };
  });

// ---------- student visas (the "Student Visas" sub-section of Visa) ----------
// Compiled December 2026 from GOV.UK (Student visa), travel.state.gov and fmjfee.com (F-1), IRCC (study permit), the Australian
// Department of Home Affairs (subclass 500) and the German missions in Pakistan. Government fees and the funds to be shown change
// every year: re-check each listing before relying on it. Service fees are placeholders, as above.
// These are added at the END of the catalogue so that the ids of the listings above never change.
const admission = (label, details) => D('admission', label, details);
const funds = (details) => D('funds', 'Proof of Funds', details);
const academics = (extra = []) => D('academics', 'Academic Documents', [
  'Degrees, transcripts and certificates for every qualification listed in the application (Matric, Intermediate, Bachelor\'s and above).',
  'Attestation by the issuing board or university, and by HEC and IBCC where the institution or embassy asks for it.',
  ...extra,
]);
const english = (details) => D('english', 'English Language Evidence', details);
const STUDENT_CATALOGUE = [
  {
    country: 'United Kingdom', code: 'GB', category: 'student', level: 'undergraduate', type: 'Student Visa – File Preparation', processing: 'Usually 3 weeks', validity: 'Length of the course', stay: 'Course plus a short period after', fee: 300000,
    description: 'Preparation and review of a UK Student visa application for a course at a licensed sponsor: the online GOV.UK form, the financial evidence, and biometrics at a visa application centre in Pakistan.',
    // A curated shortlist of affordable, eligible institutions that accept HSSC/FA/FSc/Intermediate (12 years
    // schooling) directly, with no foundation year - see the Important Information note below. "fee" above is
    // our own one-time processing fee, flat regardless of institution. Tuition and the government/mandatory
    // charges below are estimates only - paid by the applicant directly to the institution/UK government/
    // airline, never collected by us.
    externalCosts: [
      { label: 'Student Visa Fee (UKVI)', amount: 199122 },
      { label: 'Immigration Health Surcharge (3 years)', amount: 830747 },
      { label: 'Biometric Residence Permit Fee', amount: 6852 },
      { label: 'Flight to the United Kingdom (estimate, one-way)', amount: 152020 },
    ],
    universities: [
      { name: 'University of East London', program: 'BSc (Hons) Business and Finance', tuition: 5552586,
        scholarships: [{ name: 'UEL International Scholarship', benefit: 'GBP 500 to 5,000 off tuition (about PKR 178,000 to 1,784,000)', eligibility: 'Assessed automatically on application; based on academic merit.' }] },
      { name: 'University of Gloucestershire', program: 'BA (Hons) Business Studies', tuition: 6137820,
        scholarships: [{ name: 'Gloucestershire International Grant Award', benefit: 'A GBP 3,000 award (about PKR 1,070,000); Pakistani applicants have been offered a half-fee waiver each year under this award', eligibility: 'Open to international applicants; confirm the current terms for Pakistan with the university before applying.' }] },
      { name: 'Manchester Metropolitan University', program: 'BA (Hons) International Relations', tuition: 6066450,
        scholarships: [{ name: 'Manchester Met International Scholarship', benefit: 'A tuition fee reduction assessed case by case', eligibility: 'Assessed automatically when you apply; no separate form. Ask the university for the current amount for your course.' }] },
      { name: 'University of Greenwich', program: 'BSc (Hons) Computing', tuition: 6414379,
        scholarships: [] },
    ],
    requirements: [
      passport('the whole of the intended stay, with at least one blank page'),
      admission('Confirmation of Acceptance for Studies (CAS)', [
        'CAS reference number issued by the university or college (a licensed student sponsor).',
        'The CAS must be used within six (6) months of issue; apply no more than six (6) months before the course starts.',
        'Check every detail on the CAS (name, passport number, course, fees paid) against your passport and receipts.',
      ]),
      funds([
        'Course fees for the first academic year (or the whole course if shorter), less anything already paid and shown on the CAS.',
        'Living costs for up to nine (9) months at the monthly amount set by UK Visas and Immigration (higher for study in London).',
        'The full amount must be held for at least 28 consecutive days, ending no more than 31 days before the application date.',
        'Statements in your own name or a parent\'s; with a parent\'s account add a birth certificate or FRC and a signed letter of consent.',
        'An official financial sponsor (government, university or international company) is shown by a sponsor letter instead.',
      ]),
      D('tb_test', 'Tuberculosis (TB) Test Certificate', [
        'Required for applicants from Pakistan coming to the UK for more than six (6) months.',
        'The test must be taken at a clinic approved by the UK Home Office; the certificate is valid for six (6) months.',
      ]),
      academics(['The qualifications named on the CAS, where the CAS says they were used to assess the application.']),
      english([
        'Evidence named on the CAS. Where a test is required it must be a Secure English Language Test (SELT) from an approved provider.',
        'Universities may assess English themselves for degree-level courses; the CAS will say so.',
      ]),
      D('atas', 'ATAS Certificate', [
        'Academic Technology Approval Scheme certificate for certain postgraduate science, engineering and technology courses.',
        'The offer letter or CAS states whether the course needs one.',
      ], false),
      D('consent', 'Parental Consent (Applicants Under 18)', [
        'Signed consent from both parents or legal guardians for the application, the travel and the living arrangements in the UK.',
      ], false),
      D('translations', 'Translations of Documents Not in English', [
        'Every document not in English must be accompanied by a full translation with the translator\'s confirmation, date, name, signature and contact details.',
      ], false),
    ],
    notes: [
      'Government charges are paid separately and directly: the Student visa fee (GBP 558 from 8 April 2026) and the Immigration Health Surcharge (GBP 776 for each year of the visa).',
      'A decision usually takes about three (3) weeks from the biometrics appointment; a priority service may be offered at extra cost.',
      'Do not move the funds out of the account until the visa has been decided.',
      'The visa is issued as an eVisa linked to a UKVI account; keep the passport used in the application.',
      'The universities listed above are a shortlist of affordable, eligible institutions we have researched that accept Intermediate/HSSC/FA/FSc directly, with no foundation year, at the grades they ask for - not every UK university that could be eligible (many UK universities require A-Levels or a foundation year for this qualification). Tuition, the visa fee, the Immigration Health Surcharge, the biometric fee and the flight are all estimates for budgeting only, not a quotation or fare from any institution, government body or airline - your actual cost may be higher once your chosen school finalises your offer and you book your flight. These are paid directly by you to the institution, UKVI and the airline; we never collect or hold this money. Our one-time processing fee is for preparing and submitting your file only.',
    ],
  },
  {
    country: 'United States', code: 'US', category: 'student', level: 'undergraduate', type: 'F-1 Student Visa – File Preparation', processing: 'Interview wait times vary', validity: 'As issued', stay: 'Duration of status', fee: 300000,
    description: 'Preparation and review of a US F-1 student visa application: the DS-160 form, the SEVIS and visa fee receipts, the financial file, and preparation for the interview at the US Embassy in Islamabad or the Consulate General in Karachi.',
    // A curated shortlist of affordable, eligible institutions (not every US university - see the
    // Important Information note below). "fee" above is our own one-time processing fee, flat regardless of
    // institution. Tuition and the government/mandatory charges below are estimates only - paid by the
    // applicant directly to the school/US government, never collected by us.
    externalCosts: [
      { label: 'SEVIS Fee', amount: 96740 },
      { label: 'Visa (MRV) Fee', amount: 51134 },
      { label: 'School Health Insurance (estimate)', amount: 414600 },
      { label: 'Flight to the United States (estimate, one-way)', amount: 179660 },
    ],
    universities: [
      { name: 'Northwest Missouri State University', program: 'Bachelor of Computer Science', tuition: 2598160,
        scholarships: [{ name: 'Northwest International Achievement Scholarship', benefit: 'Covers the gap between in-state and out-of-state tuition, cutting the effective tuition shown here substantially', eligibility: 'Automatic for admitted international undergraduates; no separate application.' }] },
      { name: 'Minot State University', program: 'Bachelor of Business Administration', tuition: 2625800, scholarships: [] },
      { name: 'Metropolitan State University (Minnesota)', program: 'Bachelor of Information Systems', tuition: 3040400, scholarships: [] },
      { name: 'South Dakota State University', program: 'Bachelor of Engineering', tuition: 3316800, scholarships: [] },
    ],
    requirements: [
      passport('six (6) months beyond the intended period of stay', ['Copies of every page bearing a visa or stamp.']),
      admission('Form I-20 from a SEVP-Approved School', [
        'Form I-20 signed by the school\'s Designated School Official and by the student.',
        'The name, date of birth and SEVIS number must match the passport and the DS-160 exactly.',
      ]),
      D('sevis', 'SEVIS I-901 Fee Receipt', [
        'The I-901 SEVIS fee (USD 350 for F-1 students) is paid online at fmjfee.com before the interview.',
        'Print the payment confirmation; it is checked at the interview and at the port of entry.',
      ]),
      D('ds160', 'DS-160 Confirmation and Visa Fee Receipt', [
        'DS-160 confirmation page with barcode, completed online.',
        'Receipt for the visa application (MRV) fee of USD 185 and the interview appointment confirmation.',
      ]),
      photo('One (1) photograph, 2 x 2 inches (51 x 51 mm), uploaded with the DS-160 and carried to the interview.'),
      funds([
        'Evidence of funds for at least the first year of tuition and living costs shown on the I-20.',
        'Bank statements and an Account Maintenance Certificate for the sponsor, with a signed affidavit of support and proof of relationship.',
        'Scholarship, assistantship or education loan letters, where they apply.',
        'Evidence of how the sponsor earns the money: salary slips, business registration and tax returns.',
      ]),
      academics(['Standardised test scores the school asked for (SAT, GRE or GMAT), where they apply.']),
      english(['TOEFL, IELTS or Duolingo score report, or the school\'s waiver letter.']),
      D('ties', 'Ties to Pakistan', [
        'Family, property, career plans or a job offer that show the intention to return after studies.',
        'The consular officer decides on the interview answers first; documents are looked at only if asked for.',
      ], false),
    ],
    notes: [
      'Government charges are paid separately and directly: the SEVIS I-901 fee (USD 350) and the visa application fee (USD 185). A separate Visa Integrity Fee of USD 250 was created by US law in 2025; confirm with the Embassy whether it is being collected when your visa is issued.',
      'An F-1 visa can be issued up to 365 days before the programme start date, but entry to the United States is allowed only within 30 days of it.',
      'Keep social media accounts listed on the DS-160 accurate; consular officers review them.',
      'The universities listed above are a shortlist of affordable, eligible institutions we have researched, not every university in the United States that could be eligible. Tuition, SEVIS and visa fees, school health insurance and the flight are all estimates for budgeting only, not a quotation or fare from any institution or airline - your actual cost may be higher once your chosen school finalises your offer and you book your flight. These are paid directly by you to the school, the US government and the airline; we never collect or hold this money. Our one-time processing fee is for preparing and submitting your file only.',
    ],
  },
  {
    country: 'Canada', code: 'CA', category: 'student', level: 'undergraduate', type: 'Study Permit – File Preparation', processing: 'Varies; see IRCC processing times', validity: 'Length of the programme plus 90 days', stay: 'Length of the programme', fee: 300000,
    description: 'Preparation and review of a Canadian study permit application submitted online to IRCC, with biometrics at a visa application centre in Pakistan.',
    // A curated shortlist of affordable, eligible institutions (not every Canadian university - see the
    // Important Information note below). "fee" above is our own one-time processing fee, flat regardless of
    // institution. Tuition and the government/mandatory charges below are estimates only - paid by the
    // applicant directly to the institution/IRCC, never collected by us.
    externalCosts: [
      { label: 'Study Permit Fee (IRCC)', amount: 29851 },
      { label: 'Biometrics Fee', amount: 16916 },
      { label: 'Health Insurance (estimate)', amount: 119405 },
      { label: 'Mandatory Campus Fees (estimate)', amount: 59702 },
      { label: 'Flight to Canada (estimate, one-way)', amount: 193480 },
    ],
    universities: [
      { name: 'Vancouver Island University', program: 'Bachelor of Social Work', tuition: 3184128, scholarships: [] },
      { name: 'Memorial University of Newfoundland', program: 'Bachelor of Commerce', tuition: 3781152, scholarships: [] },
      { name: 'University of Northern British Columbia', program: 'Bachelor of Science', tuition: 3383136, scholarships: [] },
      { name: 'Cape Breton University', program: 'Bachelor of Health Sciences (Public Health)', tuition: 3422938, scholarships: [] },
      { name: 'University of Prince Edward Island', program: 'Bachelor of Arts', tuition: 3317463, scholarships: [] },
      { name: 'Brandon University', program: 'Bachelor of Arts', tuition: 3482640, scholarships: [] },
      { name: 'University of Winnipeg', program: 'Bachelor of Business Administration', tuition: 3582144,
        scholarships: [{ name: 'Special Entrance Scholarship for International Students', benefit: 'CAD 1,000 to 3,000 depending on grade average (85% to 95%+)', eligibility: 'Automatic for new international undergraduates straight from high school; no separate application.' }] },
      { name: 'University of Manitoba', program: 'Bachelor of Science', tuition: 3602045,
        scholarships: [{ name: 'International Undergraduate Student Entrance Scholarship', benefit: 'A tiered award based on high school grade average; higher averages receive larger awards', eligibility: 'Automatic for admitted international undergraduates entering straight from high school. Ask the university for the current tiers and amounts.' }] },
    ],
    requirements: [
      passport('the whole of the intended stay', ['Copies of every page bearing a visa or stamp.']),
      admission('Letter of Acceptance from a Designated Learning Institution (DLI)', [
        'Letter of acceptance showing the DLI number, programme, start and end dates and tuition.',
        'The institution confirms the letter to IRCC directly; an unverified letter leads to refusal.',
      ]),
      D('pal', 'Provincial or Territorial Attestation Letter (PAL/TAL)', [
        'Issued by the province or territory where the institution is located, usually through the institution.',
        'Not required for master\'s and doctoral students at public institutions (from 1 January 2026) and some other exempt groups.',
        'Study in Quebec: the Quebec Acceptance Certificate (CAQ) takes its place.',
      ]),
      funds([
        'First-year tuition, plus living expenses of CAD 23,448 for a single applicant outside Quebec (applications from 1 September 2026), plus travel costs.',
        'More is required for each accompanying family member; Quebec sets its own amounts.',
        'Accepted evidence includes a Guaranteed Investment Certificate (GIC), bank statements for the last four (4) months, an education loan letter, or proof of tuition already paid.',
        'With a sponsor: a signed letter of support, the sponsor\'s statements and proof of income, and proof of relationship (FRC).',
      ]),
      academics(),
      english(['IELTS, TOEFL, PTE or other test report accepted by the institution.']),
      D('study_plan', 'Letter of Explanation (Study Plan)', [
        'Why this programme and institution, how it fits earlier education or work, and plans after graduation.',
        'Explains any gap in studies or employment.',
      ]),
      D('medical', 'Immigration Medical Examination', [
        'Examination by an IRCC panel physician in Pakistan, for stays of more than six (6) months.',
      ]),
      D('police', 'Police Clearance Certificate', [
        'Police certificate for each country lived in for six (6) months or more since the age of 18, if requested.',
      ], false),
    ],
    notes: [
      'Government charges are paid separately and directly to IRCC: the study permit fee (CAD 150) and the biometrics fee (CAD 85).',
      'Canada caps the number of study permit applications it accepts each year; apply as soon as the letter of acceptance and attestation letter are in hand.',
      'The study permit itself is issued at the border on arrival; the approval letter and visa are what you travel with.',
      'The universities listed above are a shortlist of affordable, eligible institutions we have researched, not every Canadian university that could be eligible. Tuition, the study permit and biometrics fees, health insurance, mandatory campus fees and the flight are all estimates for budgeting only, not a quotation or fare from any institution or airline - your actual cost may be higher once your chosen school finalises your offer and you book your flight. These are paid directly by you to the institution, IRCC and the airline; we never collect or hold this money. Our one-time processing fee is for preparing and submitting your file only.',
    ],
  },
  {
    country: 'Australia', code: 'AU', category: 'student', level: 'undergraduate', type: 'Student Visa (Subclass 500) – File Preparation', processing: 'Varies; see Home Affairs processing times', validity: 'Length of the course', stay: 'Course plus a short period after', fee: 300000,
    description: 'Preparation and review of an Australian Student visa (subclass 500) application lodged online through ImmiAccount, with biometrics and health examinations in Pakistan.',
    // A curated shortlist of affordable, eligible institutions that accept HSSC/FA/FSc/Intermediate (12 years
    // schooling) directly, with no foundation year - see the Important Information note below. "fee" above is
    // our own one-time processing fee, flat regardless of institution. Tuition and the government/mandatory
    // charges below are estimates only - paid by the applicant directly to the institution/Australian
    // government/airline, never collected by us.
    externalCosts: [
      { label: 'Student Visa Application Charge (Subclass 500)', amount: 450000 },
      { label: 'Overseas Student Health Cover - OSHC (estimate, 1 year)', amount: 126000 },
      { label: 'Health Examination and Biometrics (estimate)', amount: 72000 },
      { label: 'Flight to Australia (estimate, one-way)', amount: 207300 },
    ],
    universities: [
      { name: 'Victoria University (Melbourne)', program: 'Bachelor of Business', tuition: 4968000,
        scholarships: [{ name: 'VU Block Model International Scholarship', benefit: 'Up to 30% off tuition for the entire first year', eligibility: 'Automatically assessed for new eligible international students; no separate application.' }] },
      { name: 'Federation University Australia', program: 'Bachelor of Community and Human Services', tuition: 5202000,
        scholarships: [{ name: 'Federation Merit Scholarship', benefit: '25% off annual tuition fees', eligibility: 'For high-achieving new international students; check current eligibility and the Pakistan-specific Federation Excellence Scholarship with the university.' }] },
    ],
    requirements: [
      passport('the whole of the intended stay'),
      admission('Confirmation of Enrolment (CoE)', [
        'Electronic Confirmation of Enrolment for each course, issued by a CRICOS-registered provider after the offer is accepted and the deposit is paid.',
        'The application cannot be lodged without a valid CoE.',
      ]),
      D('genuine_student', 'Genuine Student Statement', [
        'Answers to the Genuine Student questions in the application: current circumstances, why this course and provider, and how the course will help you.',
        'Supporting evidence for each answer: academic record, employment history and ties to Pakistan.',
      ]),
      funds([
        'Living costs of AUD 29,710 for twelve (12) months, the first twelve months of course fees, and travel costs.',
        'Shown by deposits, an education loan from a financial institution, a scholarship, or evidence of a parent\'s or spouse\'s annual income where that option applies.',
        'Evidence of the source of the money and of the relationship to anyone providing it.',
      ]),
      D('oshc', 'Overseas Student Health Cover (OSHC)', [
        'Health cover from an approved Australian provider for the whole period of the visa.',
        'The policy number and dates are entered in the application.',
      ]),
      english(['IELTS, TOEFL iBT, PTE Academic or another accepted test at the score required for the course and visa, unless exempt.']),
      academics(),
      D('medical', 'Health Examination and Biometrics', [
        'Health examination with a panel physician and biometrics at a collection centre in Pakistan, after the request is issued.',
      ]),
      D('consent', 'Welfare Arrangements (Applicants Under 18)', [
        'Evidence of accommodation and welfare arrangements approved by the provider, and parental consent.',
      ], false),
    ],
    notes: [
      'The government application charge is paid separately and directly to the Department of Home Affairs: AUD 2,500 for the main applicant for applications lodged from 1 July 2026.',
      'A refused application can affect later applications; every statement must be supported by a document.',
      'Work is limited to the hours set by the visa conditions during study periods.',
      'The universities listed above are a shortlist of affordable, eligible institutions we have researched that accept Intermediate/HSSC/FA/FSc directly, with no foundation year, at the grades they ask for - not every Australian university that could be eligible (most require higher grades or a foundation/diploma pathway for this qualification). Tuition, the visa charge, OSHC, the health examination and the flight are all estimates for budgeting only, not a quotation or fare from any institution, government body or airline - your actual cost may be higher once your chosen school finalises your offer and you book your flight. These are paid directly by you to the institution, the Department of Home Affairs and the airline; we never collect or hold this money. Our one-time processing fee is for preparing and submitting your file only.',
    ],
  },
  {
    country: 'Germany', code: 'DE', category: 'student', level: 'undergraduate', type: 'Student Visa (National) – File Preparation', processing: 'Several weeks to a few months', validity: 'As issued', stay: 'Extended in Germany as a residence permit', fee: 300000,
    description: 'Preparation and review of a German national (type D) visa application for university studies, submitted in person at the German Embassy in Islamabad or the Consulate General in Karachi.',
    requirements: [
      passport('at least twelve (12) months', ['Issued within the last ten (10) years, with at least two (2) blank pages.']),
      admission('Letter of Admission', [
        'Admission letter from a German university, or admission to a preparatory course (Studienkolleg) or language course followed by studies.',
        'Conditional admission is accepted with evidence of how the condition will be met.',
      ]),
      funds([
        'A blocked account (Sperrkonto) holding EUR 11,904 for the first year (EUR 992 a month), with the bank\'s blocking confirmation.',
        'Or a scholarship award letter, or a formal declaration of commitment from a sponsor resident in Germany.',
        'The Embassy may ask for a higher blocked amount in individual cases.',
      ]),
      D('insurance', 'Health Insurance', [
        'Travel health insurance valid from the date of entry until enrolment at the university.',
        'Confirmation of German statutory or private student health insurance for the period of studies.',
      ]),
      academics(['Certificates must be attested; the Embassy may verify documents, which adds to the processing time.']),
      D('language', 'Language Evidence', [
        'German-taught programmes: a recognised German certificate at the level the university requires.',
        'English-taught programmes: IELTS, TOEFL or the university\'s confirmation of the language of instruction.',
      ]),
      photo('Two (2) biometric photographs, 35 x 45 mm.'),
      D('motivation', 'Letter of Motivation and CV', [
        'Signed letter explaining the choice of programme and university and plans after graduation.',
        'Curriculum vitae in table form with no unexplained gaps.',
      ]),
      D('forms', 'Application Forms', [
        'National visa application form, completed and signed, with the Embassy\'s checklist and declaration.',
      ]),
    ],
    notes: [
      'The government visa fee (EUR 75, payable in Pakistani rupees) is paid separately and directly at the Embassy or Consulate.',
      'Appointments are limited and waiting times can be long; book as soon as the admission letter is issued.',
      'After arrival the visa is converted into a residence permit at the local immigration office (Ausländerbehörde).',
    ],
  },
  {
    country: 'Ireland', code: 'IE', category: 'student', level: 'undergraduate', type: 'Long Stay (D) Study Visa – File Preparation', processing: 'Usually 4–8 weeks', validity: 'Length of the course', stay: 'Course plus a short period after', fee: 300000,
    description: 'Preparation and review of an Irish Long Stay (D) study visa application for a course at a recognised institution, with biometrics at a visa application centre in Pakistan and Irish Residence Permit (IRP) registration after arrival.',
    // A curated shortlist of affordable, eligible institutions that accept HSSC/FA/FSc/Intermediate (12 years
    // schooling) directly, with no foundation year - see the Important Information note below. "fee" above is
    // our own one-time processing fee, flat regardless of institution. Tuition and the government/mandatory
    // charges below are estimates only - paid by the applicant directly to the institution/Irish government/
    // airline, never collected by us.
    externalCosts: [
      { label: 'Study Visa Fee (Multiple Entry)', amount: 29790 },
      { label: 'Irish Residence Permit (IRP) Registration Fee', amount: 89370 },
      { label: 'Health Insurance (estimate)', amount: 119160 },
      { label: 'Flight to Ireland (estimate, one-way)', amount: 152020 },
    ],
    universities: [
      { name: 'Atlantic Technological University', program: 'Bachelor in Applied Data Technologies', tuition: 3872700,
        scholarships: [{ name: 'ATU Claddagh Scholarship', benefit: 'EUR 2,500 off annual tuition for undergraduates', eligibility: 'A limited number of awards (around eight) for new international undergraduates; apply to the university first, then for this scholarship.' }] },
      { name: 'Technological University of the Shannon', program: 'Bachelor of Business (Hons)', tuition: 4021650,
        scholarships: [{ name: 'TUS Merit-Based Academic Scholarship', benefit: 'Up to EUR 3,000 off tuition', eligibility: 'For new international undergraduates on academic merit; selective, ask TUS Global for current terms.' }] },
    ],
    requirements: [
      passport('at least twelve (12) months beyond the intended period of stay', ['Copies of every page bearing a visa or stamp.']),
      admission('Letter of Offer/Acceptance', [
        'Letter of offer or acceptance from a recognised Irish institution on the Interim List of Eligible Programmes (ILEP).',
        'Must show the course, its duration, the fees charged and confirmation the place is accepted.',
      ]),
      funds([
        'Evidence of at least EUR 10,000 for living costs, held for a reasonable period before the application.',
        'The first year\'s tuition fees, paid or evidenced as payable, shown by a receipt or payment confirmation from the institution.',
        'Bank statements in your own name, or a sponsor\'s statements with a signed letter of support and proof of relationship.',
      ]),
      D('insurance', 'Private Medical Insurance', [
        'Private medical insurance valid for the whole period of the visa, from an approved provider.',
      ]),
      academics(['The qualifications named on the offer letter, where the offer says they were used to assess the application.']),
      english(['IELTS, TOEFL, PTE or another test report accepted by the institution and named on the offer letter.']),
      photo('Two (2) recent passport-sized photographs meeting Irish visa specifications.'),
      D('consent', 'Parental Consent (Applicants Under 18)', [
        'Signed consent from both parents or legal guardians for the application, the travel and the living arrangements in Ireland.',
      ], false),
      D('translations', 'Translations of Documents Not in English', [
        'Every document not in English must be accompanied by a full translation with the translator\'s confirmation, date, name, signature and contact details.',
      ], false),
    ],
    notes: [
      'Government charges are paid separately and directly: the visa fee (EUR 60 single entry or EUR 100 multiple entry) and, after arrival, the Irish Residence Permit (IRP) registration fee (EUR 300).',
      'Citizens of some countries face an interview at the visa office in addition to biometrics; confirm current requirements with the visa application centre before applying.',
      'The visa, once granted, allows travel to Ireland; the IRP card is the actual proof of permission to remain and is obtained after arrival.',
      'The universities listed above are a shortlist of affordable, eligible institutions we have researched that accept Intermediate/HSSC/FA/FSc directly, with no foundation year, at the grades they ask for - not every Irish institution that could be eligible (many require a foundation year or a partly completed Pakistani bachelor\'s degree for this qualification). Tuition, the visa fee, the IRP fee, health insurance and the flight are all estimates for budgeting only, not a quotation or fare from any institution, government body or airline - your actual cost may be higher once your chosen school finalises your offer and you book your flight. These are paid directly by you to the institution, the Irish immigration service and the airline; we never collect or hold this money. Our one-time processing fee is for preparing and submitting your file only.',
    ],
  },
  {
    country: 'Portugal', code: 'PT', category: 'student', level: 'undergraduate', type: 'National (D4) Student Visa – File Preparation', processing: 'Usually 4–8 weeks', validity: 'Up to 4 months, then a residence permit', stay: 'Length of the course', fee: 300000,
    description: 'Preparation and review of a Portuguese National (D4) student visa application for a bachelor\'s programme under a Portuguese public university\'s International Student Statute, with biometrics at a visa application centre in Pakistan and a residence-permit application with AIMA after arrival.',
    // Portugal's International Student Statute (Decree-Law 36/2014, as amended) accepts any qualification that
    // gives its holder the right to apply to higher education in the country where it was issued - Pakistani
    // Intermediate/HSSC/FA/FSc qualifies, since it is what Pakistani students use to enter Pakistani
    // universities, with no extra year or foundation course required first (unlike Germany, Norway, Iceland,
    // Japan or Malaysia, which were checked and did not meet this bar). "fee" above is our own one-time
    // processing fee, flat regardless of institution. Tuition and the government/mandatory charges below are
    // estimates only - paid by the applicant directly to the institution/Portuguese government/airline, never
    // collected by us.
    externalCosts: [
      { label: 'National (D4) Visa Fee', amount: 32770 },
      { label: 'AIMA Residence Permit Fee', amount: 47660 },
      { label: 'Health/Travel Insurance (estimate, 1 year)', amount: 89370 },
      { label: 'Flight to Portugal (estimate, one-way)', amount: 165000 },
    ],
    universities: [
      { name: 'University of Évora', program: 'Bachelor\'s Degree in Management', tuition: 744750,
        scholarships: [{ name: 'Évora International Student Merit Scholarship', benefit: 'A reduced tuition rate for international students', eligibility: 'Automatic for international-status students with an entry average of 15/20 or higher; ask the university for the current reduced fee.' }] },
      { name: 'University of Porto (FEUP)', program: 'Bachelor of Engineering', tuition: 1787400, scholarships: [] },
    ],
    requirements: [
      passport('at least the length of the intended stay', ['Copies of every page bearing a visa or stamp.']),
      admission('Letter of Acceptance (International Student Statute)', [
        'Letter confirming a place on a bachelor\'s programme under the university\'s International Student Statute special admission round.',
        'Shows the course, its duration and the annual tuition fee for international students.',
      ]),
      funds([
        'Evidence of funds covering tuition and living costs, linked to Portugal\'s minimum wage (about EUR 11,040 for twelve months in 2026), plus tuition.',
        'Bank statements in your own name, or a sponsor\'s statements with a signed letter of support and proof of relationship.',
      ]),
      D('insurance', 'Travel/Health Insurance', [
        'Valid travel insurance covering necessary medical expenses, including urgent medical assistance and repatriation, valid at least six (6) months from the appointment date.',
      ]),
      academics(['Your Intermediate/HSSC/FA/FSc certificate and mark sheets, attested by IBCC, showing it gives access to higher education in Pakistan.']),
      english(['IELTS, TOEFL or another test report accepted by the institution and named on the letter of acceptance.']),
      D('police', 'Police Clearance Certificate', [
        'Issued less than ninety (90) days before submission, with a Hague Apostille.',
      ]),
      D('consent', 'Parental Consent (Applicants Under 18)', [
        'Signed consent from both parents or legal guardians for the application, the travel and the living arrangements in Portugal.',
      ], false),
      D('translations', 'Translations of Documents Not in English or Portuguese', [
        'Every document not in English or Portuguese must be accompanied by a full translation with the translator\'s confirmation, date, name, signature and contact details.',
      ], false),
    ],
    notes: [
      'Government charges are paid separately and directly: the National (D4) visa fee (EUR 110) and, after arrival, the AIMA residence-permit fee.',
      'The D4 visa lets you travel to Portugal; you must then apply for the actual residence permit with AIMA, Portugal\'s immigration agency, before the visa expires.',
      'The universities listed above are a shortlist of affordable public universities we have researched where Intermediate/HSSC/FA/FSc, on its own, is accepted for the International Student Statute admission round, with no extra year of study or foundation course required first - not every Portuguese university or faculty, which each set their own international tuition fees and entry grades independently. Tuition, the visa fee, the residence-permit fee, insurance and the flight are all estimates for budgeting only, not a quotation or fare from any institution, government body or airline - your actual cost may be higher once your chosen school finalises your offer and you book your flight. These are paid directly by you to the institution, the Portuguese government and the airline; we never collect or hold this money. Our one-time processing fee is for preparing and submitting your file only.',
    ],
  },
  {
    country: 'Cyprus', code: 'CY', category: 'student', level: 'undergraduate', type: 'Student Entry Permit & Residence Permit – File Preparation', processing: 'Usually 6–10 weeks', validity: 'Length of the course, renewed yearly', stay: 'Course plus a short period after', fee: 300000,
    description: 'Preparation and review of a Cyprus student entry permit and the first temporary residence permit application, with biometrics at the Civil Registry and Migration Department after arrival.',
    // A curated shortlist of affordable, eligible institutions in the Republic of Cyprus (an EU member state) -
    // not Northern Cyprus, which is a different, unrecognised jurisdiction with its own separate travel and
    // entry rules not covered here. University of Nicosia's own published admission requirements accept a
    // "High School Leaving Certificate (Lower & Higher secondary with mark sheets)" - exactly what Pakistani
    // Matric plus Intermediate/HSSC/FA/FSc provides - with no foundation year. "fee" above is our own one-time
    // processing fee, flat regardless of institution. Tuition and the government/mandatory charges below are
    // estimates only - paid by the applicant directly to the institution/Cypriot government/airline, never
    // collected by us.
    externalCosts: [
      { label: 'Student Visa & University Processing Fees', amount: 62560 },
      { label: 'Residence Permit Charge (paid after arrival)', amount: 41710 },
      { label: 'Health & Accident Insurance (estimate, 1 year)', amount: 52130 },
      { label: 'Flight to Cyprus (estimate, one-way)', amount: 145000 },
    ],
    universities: [
      { name: 'University of Nicosia', program: 'Bachelor of Business Administration', tuition: 2019940, scholarships: [] },
    ],
    requirements: [
      passport('at least the length of the intended stay', ['Copies of every page bearing a visa or stamp.']),
      admission('Letter of Acceptance', [
        'Letter of acceptance from the university showing the course, its duration and the annual tuition fee.',
        'The university files the entry permit application with the Civil Registry and Migration Department on your behalf.',
      ]),
      funds([
        'Evidence of funds covering tuition and living costs for the first year, shown as bank statements or a tuition fee payment receipt.',
        'Bank statements in your own name, or a sponsor\'s statements with a signed letter of support and proof of relationship.',
      ]),
      D('insurance', 'Health Insurance', [
        'Health insurance valid in Cyprus for the whole period of study, from a provider accepted by the university and the Migration Department.',
      ]),
      academics(['Your Matric and Intermediate/HSSC/FA/FSc certificates and mark sheets, attested by IBCC.']),
      english(['IELTS, TOEFL or another test report accepted by the institution and named on the letter of acceptance.']),
      photo('Two (2) recent passport-sized photographs for the entry permit and residence permit.'),
      D('medical', 'Medical Examination (After Arrival)', [
        'A medical examination in Cyprus is required for the residence permit; the university\'s international office will advise on arranging it.',
      ]),
      D('consent', 'Parental Consent (Applicants Under 18)', [
        'Signed consent from both parents or legal guardians for the application, the travel and the living arrangements in Cyprus.',
      ], false),
      D('translations', 'Translations of Documents Not in English or Greek', [
        'Every document not in English or Greek must be accompanied by a full translation with the translator\'s confirmation, date, name, signature and contact details.',
      ], false),
    ],
    notes: [
      'This listing is for the Republic of Cyprus (EU member) only, not Northern Cyprus, which is a separate, internationally unrecognised jurisdiction with its own distinct travel and visa procedures.',
      'Government and university charges are paid separately and directly: the student visa and university processing fees, and the residence-permit charge paid in cash after arrival.',
      'The entry permit lets you travel to Cyprus; you must then register and obtain the actual temporary residence permit from the Civil Registry and Migration Department, usually within a week of arrival.',
      'The university listed above is one affordable, eligible institution we have researched where Intermediate/HSSC/FA/FSc is accepted directly, with no foundation year - not every university in Cyprus. Tuition, the visa and permit fees, insurance and the flight are all estimates for budgeting only, not a quotation or fare from any institution, government body or airline - your actual cost may be higher once your chosen school finalises your offer and you book your flight. These are paid directly by you to the institution, the Cypriot government and the airline; we never collect or hold this money. Our one-time processing fee is for preparing and submitting your file only.',
    ],
  },
  {
    country: 'Hungary', code: 'HU', category: 'student', level: 'undergraduate', type: 'National (D) Student Visa & Residence Permit – File Preparation', processing: 'Minimum 20 working days, often longer', validity: 'Single-entry, valid 3 months', stay: 'Length of the course, renewed yearly as a residence permit', fee: 300000,
    description: 'Preparation and review of a Hungarian National (D) student visa and residence-permit application for a bachelor\'s programme, including the HEC nomination paperwork for applicants applying for the Stipendium Hungaricum scholarship.',
    // Hungary accepts 12 years of schooling (Intermediate/HSSC/FA/FSc) on its own for bachelor's admission, with
    // no extra year of study first - confirmed both by the Hungarian government's own Stipendium Hungaricum
    // scholarship rules for Pakistan (bachelor's degree "after 12 years education", islamabad.mfa.gov.hu) and by
    // Pakistan's own HEC, whose published eligibility for the scholarship asks only for "HSSC/Intermediate or
    // equivalent" (hec.gov.pk). "fee" above is our own one-time processing fee, flat regardless of institution or
    // whether a scholarship is won. Tuition and the government/mandatory charges below are estimates only - paid
    // by the applicant directly to the institution/Hungarian government/airline, never collected by us.
    externalCosts: [
      { label: 'National (D) Residence Permit Visa Fee', amount: 34200 },
      { label: 'University Application & Entrance Exam Fee (University of Debrecen)', amount: 138200 },
      { label: 'Flight to Hungary (estimate, one-way)', amount: 145000 },
    ],
    universities: [
      { name: 'University of Debrecen', program: 'Bachelor of Science in Business Administration and Management', tuition: 1934800,
        scholarships: [{ name: 'Stipendium Hungaricum Scholarship', benefit: 'A full Hungarian-government scholarship: a complete tuition fee waiver, a monthly stipend of HUF 43,700 (about EUR 120), free dormitory housing (or a HUF 40,000/month housing contribution where no dormitory place is available) and medical insurance, for the whole length of the degree.', eligibility: 'Pakistani applicants apply through Pakistan\'s Higher Education Commission (HEC), which nominates candidates each year, usually by a January deadline, for HSSC/Intermediate (12-year schooling) and above; it is competitive and merit-based, not automatic - check the current HEC call for the exact grades, documents and deadline before applying, and budget for the tuition shown here in case a scholarship is not won.' }] },
    ],
    requirements: [
      passport('at least the length of the intended stay', ['Copies of every page bearing a visa or stamp.']),
      admission('Letter of Acceptance', [
        'Letter of acceptance from the Hungarian university (or, for Stipendium Hungaricum applicants, the Tempus Public Foundation\'s scholarship award letter) showing the course, its duration and the annual tuition fee.',
      ]),
      funds([
        'Evidence of funds covering tuition (where not covered by a scholarship) and living costs for the first year.',
        'Bank statements in your own name, or a sponsor\'s statements with a signed letter of support and proof of relationship.',
      ]),
      D('insurance', 'Health Insurance', [
        'Health insurance valid in Hungary for the residence permit; included in University of Debrecen\'s published tuition fee for international students, or covered by the Stipendium Hungaricum scholarship for scholarship holders.',
      ]),
      academics(['Your Matric and Intermediate/HSSC/FA/FSc certificates and mark sheets, attested by IBCC.']),
      english(['IELTS, TOEFL or another test report accepted by the institution, if the programme asks for one.']),
      photo('Recent passport-sized photographs for the visa and residence-permit applications.'),
      D('police', 'Police Clearance Certificate', [
        'A certificate of good conduct, apostilled or legalised as the Embassy currently asks.',
      ], false),
      D('consent', 'Parental Consent (Applicants Under 18)', [
        'Signed consent from both parents or legal guardians for the application, the travel and the living arrangements in Hungary.',
      ], false),
      D('translations', 'Translations of Documents Not in English or Hungarian', [
        'Every document not in English or Hungarian must be accompanied by a full translation with the translator\'s confirmation, date, name, signature and contact details.',
      ], false),
    ],
    notes: [
      'Pakistani students applying for the Stipendium Hungaricum scholarship apply through HEC, not directly to Hungary; HEC\'s nomination deadline is normally in January for the intake that starts the following September, so this is a listing to prepare well in advance.',
      'Government and university charges are paid separately and directly: the national visa/residence-permit fee, and the university\'s own application and entrance-exam fees.',
      'The university listed above is one affordable, eligible institution we have researched where Intermediate/HSSC/FA/FSc is accepted directly, with no foundation year - not every university in Hungary, which each set their own international tuition fees, entrance tests and entry grades independently. Tuition, the visa fee, the university\'s fees and the flight are all estimates for budgeting only, not a quotation or fare from any institution, government body or airline - your actual cost may be higher once your chosen school finalises your offer and you book your flight. These are paid directly by you to the institution, the Hungarian government and the airline; we never collect or hold this money. Our one-time processing fee is for preparing and submitting your file only.',
    ],
  },
  {
    country: 'China', code: 'CN', category: 'student', level: 'undergraduate', type: 'Student Visa (X1) – File Preparation', processing: 'Usually 4 working days, longer for express/rush service', validity: 'As issued', stay: 'Length of the course, renewed yearly as a residence permit', fee: 300000,
    description: 'Preparation and review of a Chinese X1 student visa application for a bachelor\'s programme, including the JW201/JW202 admission paperwork, and (where applicable) the Chinese Government Scholarship nomination.',
    // China's own universities ask only for "a high school diploma or above" for bachelor's admission (Shandong
    // University's official application instructions, istudy.sdu.edu.cn) - no extra year of study or foundation
    // course is required first, unlike Germany, Norway, Iceland, Japan or Malaysia. Pakistan's own HEC confirms
    // the same bar for the Chinese Government Scholarship: "intermediate/A-level/FA-FSC (12 years) of education"
    // (hec.gov.pk). A university-run "preparatory programme" exists but is optional, for students who want extra
    // language or subject preparation before enrolling - it is not a mandatory gate the way Germany's
    // Studienkolleg is. "fee" above is our own one-time processing fee, flat regardless of institution or
    // whether a scholarship is won. Tuition and the government/mandatory charges below are estimates only - paid
    // by the applicant directly to the institution/Chinese government/airline, never collected by us.
    externalCosts: [
      { label: 'Visa Application Service Fee (CVASC) - the Chinese visa fee itself is currently waived for Pakistani passport holders', amount: 13200 },
      { label: 'University Application Fee & First-Year Medical Insurance (Shandong University)', amount: 47400 },
      { label: 'Flight to China (estimate, one-way)', amount: 140000 },
    ],
    universities: [
      { name: 'Shandong University', program: 'Bachelor of Economics in International Trade', tuition: 1027000,
        scholarships: [{ name: 'Chinese Government Scholarship (CGS/CSC)', benefit: 'A full Chinese-government scholarship: a complete tuition fee waiver, free on-campus accommodation (or an accommodation subsidy), a monthly living stipend and comprehensive medical insurance, for the whole length of the degree.', eligibility: 'Awarded either through Pakistan\'s Higher Education Commission (HEC) bilateral nomination or by direct nomination from the university itself; competitive and merit-based, not automatic - check the current China Scholarship Council (CSC) or HEC call for the exact grades, documents and deadline before applying, and budget for the tuition shown here in case a scholarship is not won.' }] },
    ],
    requirements: [
      passport('at least 6 months beyond the intended stay, with blank visa pages', ['Copies of every page bearing a visa or stamp.']),
      admission('Letter of Acceptance and JW201/JW202 Form', [
        'Admission letter from the Chinese university, together with the "Visa Application for Study in China" form (JW201 for a government-sponsored place, JW202 for a self-funded place).',
      ]),
      funds([
        'Evidence of funds covering tuition (where not covered by a scholarship) and living costs for the first year.',
        'Bank statements in your own name, or a sponsor\'s statements with a signed letter of support and proof of relationship.',
      ]),
      D('insurance', 'Medical Insurance', [
        'Comprehensive medical insurance for international students in China, for the whole period of study - the first year\'s premium is included in Shandong University\'s published fees for self-funded students, or covered by the Chinese Government Scholarship for scholarship holders.',
      ]),
      academics(['Your Matric and Intermediate/HSSC/FA/FSc certificates and mark sheets, attested by IBCC, showing you hold a high-school diploma or above.']),
      english(['IELTS, TOEFL or another test report accepted by the institution, for an English-medium programme.']),
      photo('Recent passport-sized photographs with a white background, for the visa and residence-permit applications.'),
      D('medical', 'Foreigner Physical Examination Form', [
        'A medical examination on the form supplied by the university, completed at a hospital designated or accepted by the Chinese authorities, usually after arrival for the residence permit.',
      ], false),
      D('police', 'Police Clearance Certificate', [
        'A certificate of good conduct, where the university or embassy asks for one.',
      ], false),
      D('consent', 'Parental Consent (Applicants Under 18)', [
        'Signed consent from both parents or legal guardians for the application, the travel and the living arrangements in China.',
      ], false),
      D('translations', 'Translations of Documents Not in English or Chinese', [
        'Every document not in English or Chinese must be accompanied by a full translation with the translator\'s confirmation, date, name, signature and contact details.',
      ], false),
    ],
    notes: [
      'The Chinese visa fee itself is currently waived for ordinary Pakistani passport holders (an exemption the Chinese Embassy in Pakistan has listed as running to 31 December 2026); only the visa centre\'s own service fee is charged. This exemption can change, so it is confirmed again when your file is opened.',
      'Pakistani students applying for the Chinese Government Scholarship apply either through HEC\'s bilateral nomination or directly through the chosen university; deadlines are normally between January and April for the intake that starts the following September, so this is a listing to prepare well in advance.',
      'The X1 visa lets you travel to China; you must then register for the actual residence permit for study purposes with the local Public Security Bureau, usually within 30 days of arrival.',
      'The university listed above is one affordable, eligible institution we have researched where a high-school diploma (Intermediate/HSSC/FA/FSc) is accepted directly for its English-medium bachelor\'s programmes, with no foundation year required - not every university in China, which each set their own international tuition fees, entry grades and available programmes independently. Tuition, the visa and university fees, insurance and the flight are all estimates for budgeting only, not a quotation or fare from any institution, government body or airline - your actual cost may be higher once your chosen school finalises your offer and you book your flight. These are paid directly by you to the institution, the Chinese government and the airline; we never collect or hold this money. Our one-time processing fee is for preparing and submitting your file only.',
    ],
  },
  {
    country: 'Georgia', code: 'GE', category: 'student', level: 'undergraduate', type: 'Study Visa (D3) & Residence Permit – File Preparation', processing: 'Visa usually 10 working days; residence permit decision within 30 days of applying in Georgia', validity: '90 days (D3 visa), then a 1-year residence permit, renewed yearly', stay: 'Length of the course', fee: 300000,
    description: 'Preparation and review of a Georgian long-term immigration (D3) study visa application, and guidance on the study residence permit applied for with Georgia\'s Public Service Hall after arrival.',
    // Tbilisi State University's own eligibility rules (tsu.ge) accept "foreign citizens...who completed
    // general secondary education abroad" on its own for its first (and most common) applicant group - no
    // prior higher-education study is asked for, unlike the second group, which is for applicants who already
    // hold some university credit. Pakistani Intermediate/HSSC/FA/FSc is general secondary education, so it
    // clears this bar with no foundation year, unlike Germany, Norway, Iceland, Japan or Malaysia. English-medium
    // programmes separately ask for an English-language certificate or exam, which is a language requirement,
    // not an extra year of study. "fee" above is our own one-time processing fee, flat regardless of
    // institution. Tuition and the government/mandatory charges below are estimates only - paid by the
    // applicant directly to the institution/Georgian government/airline, never collected by us.
    externalCosts: [
      { label: 'D3 Study Visa & Study Residence Permit Fees (mandatory total)', amount: 43670 },
      { label: 'Health Insurance (estimate, 1 year, required by law for all international students)', amount: 55000 },
      { label: 'Flight to Georgia (estimate, one-way)', amount: 115000 },
    ],
    universities: [
      { name: 'Tbilisi State University', program: 'Bachelor of Computer Science (English Programme)', tuition: 1105600, scholarships: [] },
    ],
    requirements: [
      passport('at least the length of the intended stay', ['Copies of every page bearing a visa or stamp.']),
      admission('Letter of Acceptance', [
        'Letter of acceptance (or Rector\'s order/invitation letter) from the Georgian university, showing the programme, its duration and the annual tuition fee.',
      ]),
      funds([
        'Evidence of funds covering tuition and living costs for the first year.',
        'Bank statements in your own name, or a sponsor\'s statements with a signed letter of support and proof of relationship.',
      ]),
      D('insurance', 'Health Insurance', [
        'Health insurance from a Georgian insurance company, which the university requires of every international student before registration.',
      ]),
      academics(['Your Matric and Intermediate/HSSC/FA/FSc certificates and mark sheets, attested by IBCC, showing you completed general secondary education.']),
      english(['IELTS, TOEFL, an English-level exam set by the university, or a letter confirming your previous education was in English, for an English-medium programme.']),
      photo('A biometric/passport-sized photograph for the visa application.'),
      D('accommodation', 'Proof of Accommodation in Georgia', [
        'A booking, rental agreement or university dormitory confirmation for your address in Georgia.',
      ]),
      D('police', 'Police Clearance Certificate', [
        'A certificate of good conduct, where the university or embassy asks for one.',
      ], false),
      D('consent', 'Parental Consent (Applicants Under 18)', [
        'Signed consent from both parents or legal guardians for the application, the travel and the living arrangements in Georgia.',
      ], false),
      D('translations', 'Translations of Documents Not in English or Georgian', [
        'Every document not in English or Georgian must be accompanied by a full translation with the translator\'s confirmation, date, name, signature and contact details.',
      ], false),
    ],
    notes: [
      'The D3 visa lets you travel to Georgia; you must then apply for the actual study residence permit at the Public Service Hall (House of Justice), usually within 45 days of arrival.',
      'Government and university charges are paid separately and directly: the D3 visa and residence-permit fees, and the university\'s own tuition.',
      'The university listed above is one affordable, eligible institution we have researched where general secondary education (Intermediate/HSSC/FA/FSc) is accepted directly for its English-medium bachelor\'s programmes, with no foundation year required - not every university in Georgia, which each set their own international tuition fees, entry requirements and available programmes independently. Tuition, the visa and permit fees, insurance and the flight are all estimates for budgeting only, not a quotation or fare from any institution, government body or airline - your actual cost may be higher once your chosen school finalises your offer and you book your flight. These are paid directly by you to the institution, the Georgian government and the airline; we never collect or hold this money. Our one-time processing fee is for preparing and submitting your file only.',
    ],
  },
];

// ---------- visiting Pakistan (for international travellers; every other listing is for travel out of Pakistan) ----------
// Compiled December 2026 from the Embassy of Pakistan, Washington DC (mofa.gov.pk/washington-visa) and the Consulate General
// of Pakistan, Guangzhou (mofa.gov.pk/guangzhou-consular-affairs). The free "Visa Prior to Arrival" ended on 1 January 2026.
// The government fee depends on nationality and is not quoted here. Kept at the END so earlier ids never change.
const INBOUND_CATALOGUE = [
  {
    country: 'Pakistan', code: 'PK', type: 'Tourist Visa (Online) for International Travellers', processing: '7–10 working days', validity: 'As issued', stay: 'Up to 3 months', fee: 15000,
    description: 'For travellers of other nationalities visiting Pakistan. The visa is applied for online through the Pakistan Online Visa System; we prepare your file, your hotel booking or invitation letter, and guide the application to the Visa Grant Notice.',
    requirements: [
      D('passport', 'Passport (Bio-Data Page)', [
        'A valid passport of your own country.',
        'Clear colour scan of the bio-data (photo) page, with all four corners visible and no glare, shadow or cropping.',
        'Choose the correct passport type in the application (Ordinary, not Diplomatic or Official); the wrong type is rejected automatically.',
      ]),
      D('photo', 'Photograph', [
        'A recent passport-style colour photograph, as a digital copy.',
        'The online system checks the photograph when it is uploaded and rejects one that does not meet its standard.',
      ]),
      D('stay', 'Hotel Booking or Invitation Letter', [
        'Travelling on your own: a confirmed hotel booking in Pakistan for your stay.',
        'Or, if you are hosted: a signed invitation letter from your host or sponsor in Pakistan, with their CNIC, address and telephone number. Some missions ask for the letter to be notarised.',
        'Only one of the two is needed.',
      ]),
      D('group_invitation', 'Tour Operator Invitation Letter (Group Tours)', [
        'Travellers coming as a tour group need an invitation letter from a tour operator designated by the Department of Tourist Services.',
        'This letter is arranged as part of a group tour booked with us.',
      ], false),
      D('minor', 'Children Under 16', [
        'The child\'s birth certificate.',
        'A notarised parental consent form.',
      ], false),
      D('residence', 'Proof of Residence', [
        'Some Pakistani missions process applications only for residents of their own area and ask for proof, such as a residence permit or a locally issued identity card.',
      ], false),
    ],
    notes: [
      'The application is made in your own account on the Pakistan Online Visa System, the only official portal. The decision is sent to you by email as a Visa Grant Notice.',
      'The government visa fee depends on your nationality and the number of entries. It is shown by the official system and paid there by card; it is not refundable and is separate from our service fee.',
      'The free Visa Prior to Arrival ended on 1 January 2026. Apply for the online visa before you travel.',
      'Do not make firm travel plans until the Visa Grant Notice has been received.',
      'If the mission asks for a further document, it must be uploaded within 7 days or the application is cancelled automatically. An interview may be requested.',
      'A tourist visa can be extended beyond the first stay, subject to approval by the Pakistani authorities.',
      'Some areas of Pakistan are restricted and need a separate permit. Tell us your route so this can be checked.',
      'Visa decisions, government fees and processing times are determined solely by the Pakistani authorities. Requirements differ slightly between missions and may change without notice.',
    ],
  },
];

const VISA_CATALOGUE = [...HAND_CATALOGUE, ...GENERATED_CATALOGUE, ...STUDENT_CATALOGUE, ...INBOUND_CATALOGUE];

// Flag emoji for every code in the catalogue: the hand-picked ones above, plus one computed from the
// ISO code (regional indicator symbols) for every generated entry. 'EU' has no ISO flag, so it stays hardcoded.
// DE, PT and HU are Schengen countries covered by the generic Schengen visa product, so they're skipped by
// GENERATED_CATALOGUE below and need their flag added by hand here for the student-visa listings that use them.
const HAND_FLAGS = { AE: '🇦🇪', SA: '🇸🇦', QA: '🇶🇦', AZ: '🇦🇿', TR: '🇹🇷', MY: '🇲🇾', TH: '🇹🇭', GB: '🇬🇧', EU: '🇪🇺', CA: '🇨🇦', US: '🇺🇸', DE: '🇩🇪', PT: '🇵🇹', HU: '🇭🇺' };
const flagEmoji = (code) => [...code.toUpperCase()].map((c) => String.fromCodePoint(127397 + c.charCodeAt(0))).join('');
const FLAGS = { ...HAND_FLAGS };
GENERATED_CATALOGUE.forEach((v) => { FLAGS[v.code] = FLAGS[v.code] || flagEmoji(v.code); });
INBOUND_CATALOGUE.forEach((v) => { FLAGS[v.code] = FLAGS[v.code] || flagEmoji(v.code); });

// The general notes are about leaving Pakistan, so a listing for travel INTO Pakistan does not show them.
const generalNotesFor = (code) => (code === 'PK' ? [] : GENERAL_NOTES);

module.exports = { VISA_CATALOGUE, GENERAL_NOTES, FLAGS, generalNotesFor };

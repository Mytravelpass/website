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

const VISA_CATALOGUE = [...HAND_CATALOGUE, ...GENERATED_CATALOGUE];

// Flag emoji for every code in the catalogue: the hand-picked ones above, plus one computed from the
// ISO code (regional indicator symbols) for every generated entry. 'EU' has no ISO flag, so it stays hardcoded.
const HAND_FLAGS = { AE: '🇦🇪', SA: '🇸🇦', QA: '🇶🇦', AZ: '🇦🇿', TR: '🇹🇷', MY: '🇲🇾', TH: '🇹🇭', GB: '🇬🇧', EU: '🇪🇺', CA: '🇨🇦', US: '🇺🇸' };
const flagEmoji = (code) => [...code.toUpperCase()].map((c) => String.fromCodePoint(127397 + c.charCodeAt(0))).join('');
const FLAGS = { ...HAND_FLAGS };
GENERATED_CATALOGUE.forEach((v) => { FLAGS[v.code] = FLAGS[v.code] || flagEmoji(v.code); });

module.exports = { VISA_CATALOGUE, GENERAL_NOTES, FLAGS };

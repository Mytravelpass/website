'use strict';
/*
 * Visa services offered, with the detailed document checklist for each (for Pakistani passport holders).
 * Compiled December 2026 from official sources where available (GOV.UK, Turkish missions in Pakistan,
 * VFS Global Schengen checklists for Pakistan, Qatar MOI/Hayya, Saudi MOH/Nusuk, Thai e-Visa portal,
 * Malaysia eVISA portal, IRCC) and current practice of visa centres in Pakistan.
 * Requirements change: review each listing in Admin › Visa services before going live.
 * Fees are placeholders: set your own service fees in Admin.
 *
 * Each requirement: { key, label, required, details: [...] }
 *   required = true  → mandatory for every applicant
 *   required = false → only where it applies (shown as "If applicable")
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
const VISA_CATALOGUE = [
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
    country: 'Saudi Arabia', code: 'SA', type: 'Umrah Visa', processing: '2–4 working days', validity: '90 days', stay: 'Up to 90 days', fee: 55000,
    description: 'Umrah visa issued through a licensed Umrah operator, with hotel and transport registered on the Nusuk platform.',
    requirements: [
      passport('six (6) months from the date of arrival in Saudi Arabia'),
      photo('Passport-size photograph, digital copy (white background).'),
      cnic(),
      D('meningitis', 'Meningitis (ACWY) Vaccination Certificate', [
        'Quadrivalent meningococcal (ACWY) vaccination, mandatory for every pilgrim.',
        'Must be administered at least ten (10) days before arrival in Saudi Arabia.',
        'Polysaccharide vaccine: valid for 3 years. Conjugate vaccine: valid for 5 years.',
        'Certificate must be NADRA-linked and verifiable, as required for pilgrims departing Pakistan.',
      ]),
      D('polio', 'Polio Vaccination Certificate', [
        'Mandatory for all Pakistani pilgrims, regardless of age.',
        'Issued through NADRA\'s National Immunisation Management System (NIMS) after a polio dose.',
      ]),
      D('mahram', 'Proof of Relationship (Women and Minors)', [
        'Children under 18 years of age must travel with a parent or guardian: B-Form and FRC showing the relationship.',
        'Women travelling with a mahram: FRC or Marriage Registration Certificate (MRC) showing the relationship.',
      ], false),
    ],
    notes: [
      'Umrah visas for Pakistani passport holders are processed through a licensed Umrah operator. Hotel and transport bookings are registered on Nusuk and are arranged by our Visa Desk as part of the package.',
      'Return flight booking is required and is arranged with the package.',
      'Umrah visas may be suspended or restricted during the Hajj season.',
      'A permit to visit Al-Rawdah Al-Sharif must be booked separately through the Nusuk app.',
      'Original vaccination certificates must be carried during travel.',
    ],
  },
  {
    country: 'Saudi Arabia', code: 'SA', type: 'Tourist E-Visa', processing: '1–3 working days', validity: 'As issued', stay: 'As issued', fee: 60000,
    description: 'Electronic tourist visa, available to Pakistani passport holders who hold a valid, previously used US, UK or Schengen visa, or permanent residence in the US, UK or EU. Umrah may be performed outside the Hajj season.',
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
      'To perform Umrah on a tourist visa, an Umrah permit must be booked through the Nusuk app. Umrah is not permitted on a tourist visa during the Hajj season.',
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
  },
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
];

// Shown on every visa page
const GENERAL_NOTES = [
  'Before departure: all travellers leaving Pakistan must carry a polio vaccination certificate issued through NADRA\'s National Immunisation Management System (NIMS). A new dose is required if more than 12 months have passed since the last one.',
  'Names, dates of birth and passport numbers must be identical on every document and booking.',
  'Scans must be in colour, clear and complete. Accepted formats: PDF, JPG or PNG, up to 8 MB per file.',
  'Documents not in English must be accompanied by a translation.',
  'Visa decisions rest solely with the embassy or immigration authority. Requirements may change without notice; our Visa Desk will advise if anything further is needed.',
];

const FLAGS = { AE: '🇦🇪', SA: '🇸🇦', QA: '🇶🇦', AZ: '🇦🇿', TR: '🇹🇷', MY: '🇲🇾', TH: '🇹🇭', GB: '🇬🇧', EU: '🇪🇺', CA: '🇨🇦' };

module.exports = { VISA_CATALOGUE, GENERAL_NOTES, FLAGS };

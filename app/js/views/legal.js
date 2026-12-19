// Legal pages: terms, privacy, cookies and the policies for each service. Plain text only, no contact details of any kind.
// Drafted in a formal register (19 Dec 2026, owner's request): defined terms, numbered clauses, "shall". The numbering is
// added when a page is drawn, so the text below stays clean. The substance must stay true to how the business works, and the
// three retention phrases in the Privacy Policy are checked by tests/legal.test.js against server/lib/maintenance.js.
// scripts/build-demo.js reads each page's title and summary from this file: keep `summary: ..., sections` on one line.
import { esc } from '../ui.js';
import { state } from '../api.js';

const UPDATED = '19 December 2026';
const CO = 'My Travel Pass (SMC-Private) Limited';
const READ_WITH = 'Expressions defined in the Website Terms and Conditions bear the same meaning in this document, which shall be read together with those Terms.';

export const PAGES = [
  { slug: 'terms', title: 'Website Terms and Conditions', summary: `The terms and conditions governing the use of the ${CO} website and mobile applications and the purchase of travel services through them.`, sections: [
    ['Definitions and Interpretation', [
      `In these Terms, unless the context otherwise requires: "Company" means ${CO}; "Customer" means any person who uses the Platform, and any traveller on whose behalf a booking or application is made; "Platform" means the website and mobile applications operated by the Company; "Service" means any travel service offered on the Platform, including flights, hotel accommodation, tours, visa application facilitation, immigration programme information, travel insurance, excursions, transfers, cruises, rail and bus tickets and travel eSIMs; and "Supplier" means the airline, hotel, insurer, operator, embassy or other authority that provides a Service or decides upon it.`,
      `Headings are for convenience only and shall not affect interpretation. Words in the singular include the plural and the reverse.`]],
    ['Status of the Company', [
      `The Company is a private company registered with the Securities and Exchange Commission of Pakistan. The Company is not a government body and is not affiliated with any embassy, consulate or government department.`,
      `In respect of most Services the Company acts as an agent. The Service is provided by the Supplier, and the conditions of the Supplier shall apply in addition to these Terms.`]],
    ['Use of the Platform', [
      `The Customer may use the Platform to search for, compare and book Services for the Customer and for the travellers named in the booking.`,
      `The Customer shall provide accurate particulars, exactly as they appear in the passport of each traveller, and shall be responsible for keeping the account password confidential.`,
      `The Customer shall not misuse the Platform. In particular, the automated collection of prices, any attempt to interfere with the security or operation of the Platform, and any booking made for resale without the written agreement of the Company are prohibited.`]],
    ['Prices and Payment', [
      `All prices are charged in Pakistani rupees. Prices displayed in any other currency are approximations only; the amount charged by the bank of the Customer shall depend on the exchange rate applied by that bank.`,
      `Every total includes applicable taxes and charges and is displayed before the booking is made.`,
      `Every booking shall be paid in full at the time it is made. Upon booking, the price shall be held for 30 minutes pending payment; where payment is not received within that period, the price shall be released.`,
      `Upon receipt of payment the Company shall book the Services at the prices displayed, and those prices shall not thereafter be increased. A flight booking shall be subject to the ticketing time limit set by the airline.`,
      `The Company accepts Visa and Mastercard credit and debit cards and bank transfer. Card details are entered on the secure payment page of the bank; the Company does not receive or store them.`]],
    ['Confirmation of Bookings', [
      `A booking is confirmed when its confirmation is issued to the account of the Customer.`,
      `The Customer shall verify every name, date and other particular immediately upon confirmation. The correction of an error thereafter may be subject to a charge levied by the Supplier and, for certain tickets, may not be possible.`]],
    ['Travel Documents and Obligations of the Customer', [
      `The Customer shall be responsible for holding a valid passport and every visa, permit, vaccination certificate or other document required by each country of travel, and for arriving at the airport and boarding in good time.`,
      `Entry requirements are subject to change. The Travel Requirements page of the Platform provides a link to the official IATA Travel Centre.`]],
    ['Amendments and Cancellations', [
      `Amendments and cancellations shall be governed by the rules of the Supplier, which are displayed before the booking is made.`,
      `The Flight Cancellation and Refund Policy, the Hotel Booking and Cancellation Policy, the Tour Booking and Cancellation Policy, the Rail, Bus, Car Rental and Tickets Policy, the Visa Application Agreement, the Immigration Services Agreement and the Travel Insurance Disclosures shall apply to the respective Services.`]],
    ['Liability', [
      `The Company shall exercise reasonable care in arranging the Services booked and in displaying information accurately. The Company does not control airlines, hotels, insurers, embassies or other Suppliers.`,
      `The Company shall not be liable for any delay, cancellation, refusal of entry or visa decision made by another party, nor for any event beyond its reasonable control, including weather, strikes, war, epidemics and acts of government.`,
      `Nothing in these Terms shall exclude any right of the Customer under the laws of Pakistan that cannot lawfully be excluded, nor limit liability for fraud or for death or personal injury caused by negligence.`]],
    ['Intellectual Property', [
      `The Platform, together with its logo, text, design and software, is the property of the Company or its licensors. Photographs and illustrations are used under licence. No part thereof may be copied or reused without the written permission of the Company.`]],
    ['Personal Data', [
      `The handling of personal data is set out in the Privacy Policy and the Cookie Policy.`]],
    ['Amendment of these Terms', [
      `The Company may amend these Terms from time to time. The version in force at the time of a booking shall apply to that booking. The date shown at the head of this document is the date of its latest amendment.`]],
    ['Governing Law and Jurisdiction', [
      `These Terms shall be governed by the laws of Pakistan, and the courts of Pakistan shall have jurisdiction, without prejudice to any right of the Customer to bring a claim in the place of the Customer's residence where the law confers that right.`]],
  ], ref: 'MTP-POL-01' },
  { slug: 'privacy', title: 'Privacy Policy', summary: 'The personal data collected by the Company, the purposes for which it is used, the parties to whom it is disclosed, the period for which it is retained and the measures by which it is protected.', sections: [
    ['Responsible Party', [
      `${CO} (the "Company") is the party responsible for the personal data described in this Policy. ${READ_WITH}`]],
    ['Personal Data Collected', [
      `Account data: name, email address, mobile number and password. The password is stored solely in the form of a one-way hash.`,
      `Traveller data entered for a booking or application: names, dates of birth, passport and national identity particulars, contact details and, for visa and immigration applications, the documents required by the embassy or authority.`,
      `Booking and payment records: the Services purchased, the amounts, the method of payment and its status. The Company does not receive or store full card numbers.`,
      `Technical data: the country from which the connection appears to originate, the type of device and browser, and security logs of sign-ins.`]],
    ['Purposes of Processing', [
      `Personal data is processed in order to make bookings and applications, to receive payment, to issue tickets and vouchers, to prevent fraud, to maintain the records required by law, to protect the Platform and to improve it.`,
      `The Company does not sell personal data.`]],
    ['Disclosure to Third Parties', [
      `Personal data is disclosed only to those parties necessary to deliver the Service purchased: airlines and ticketing systems, hotels and their booking suppliers, insurers, embassies and visa authorities, transfer and tour operators, payment processors and banks. Each such party handles the data under its own privacy rules.`,
      `The Company may also disclose personal data where a law, a court or a regulator so requires.`,
      `Certain Suppliers are located in other countries. Personal data may accordingly be transferred outside Pakistan for the purposes of the journey.`]],
    ['Security Measures', [
      `Passport, identity and contact particulars, and uploaded documents, are encrypted in storage. Access by staff is limited to what each member of staff requires, staff sign-in is subject to two-step verification, the actions of staff are logged, and backups are encrypted.`,
      `No method of storage or transmission is completely secure. The Company nonetheless endeavours to keep personal data safe and to identify and remedy any defect without delay.`]],
    ['Retention', [
      `Documents submitted for a visa application shall be deleted 12 months after the application closes.`,
      `Booking and payment records shall be kept for 6 years for accounting and legal purposes, after which the personal particulars contained in them shall be erased.`,
      `Security logs shall be kept for 2 years.`,
      `Where the Customer closes the account, personal data shall be removed, and booking and payment records shall be retained in anonymised form as required by law.`]],
    ['Rights of the Customer', [
      `The Customer may view and correct personal particulars, change the password and close the account from within the account.`,
      `Where the law confers further rights, including the right of access to, or correction of, the data held, the Company shall give effect to them.`]],
    ['Cookies', [
      `The use of cookies and browser storage is set out in the Cookie Policy.`]],
    ['Minors', [
      `The Platform is intended for use by adults. A booking for a child shall be made by a parent or guardian.`]],
    ['Amendment of this Policy', [
      `This Policy shall be amended whenever the practices of the Company change. The date shown at the head of this document is the date of its latest amendment.`]],
  ], ref: 'MTP-POL-02' },
  { slug: 'cookies', title: 'Cookie Policy', summary: 'The cookies and browser storage used by the website and mobile applications of the Company, and the purpose of each category.', sections: [
    ['Scope', [
      `This Policy describes the cookies and browser storage used on the Platform. ${READ_WITH}`]],
    ['Categories in Use', [
      `Strictly necessary storage: keeps the Customer signed in, records the step reached in a booking and protects against fraud. The Platform cannot function properly without it.`,
      `Preference storage: records choices such as the display currency and recent searches. It is held in the browser of the Customer.`,
      `Third-party resources: fonts and pictures are loaded from third-party services so that pages display correctly. Such a service may receive the IP address of the Customer when it supplies a file.`]],
    ['Categories Not in Use', [
      `The Company does not use advertising cookies or cross-site tracking cookies, and does not sell information about the browsing of the Customer.`]],
    ['Control by the Customer', [
      `Cookies and site storage may be cleared or blocked in the settings of the browser. Where strictly necessary storage is blocked, sign-in and booking shall not function.`]],
    ['Amendment of this Policy', [
      `Should the Company introduce analytics or any other category of cookie, that category shall be listed in this Policy before it is used.`]],
  ], ref: 'MTP-POL-03' },
  { slug: 'flight-booking', title: 'Flight Booking and Ticket Issuance Policy', summary: 'The conditions under which a flight fare is held, paid for and ticketed, and the particulars the Customer is required to verify.', sections: [
    ['Scope', [
      `This Policy applies to every flight booked on the Platform. ${READ_WITH}`]],
    ['Fare Hold', [
      `Upon selection of a fare, the price shall be held for 30 minutes pending completion of the booking. Where the airline sets an earlier ticketing time limit, that limit shall be displayed on the booking and shall prevail.`,
      `Where payment is not received before the applicable time expires, the fare shall be released and may no longer be available at the same price.`]],
    ['Payment and Ticket Issuance', [
      `Every flight shall be paid in full at the time of booking. Upon receipt of payment the Company shall issue the ticket with the airline at the price displayed, and the electronic ticket shall be made available in the account of the Customer.`,
      `Until the ticket is issued the Customer holds a reservation only, and the seat is not guaranteed by the airline.`]],
    ['Names and Particulars of Passengers', [
      `Each name shall correspond exactly to the passport of the passenger. The Customer shall verify names, dates, routes and times before payment.`,
      `Any correction of a name or other change after ticket issuance shall be subject to the rules and fees of the airline and may not be possible.`]],
    ['Fare Rules', [
      `Baggage allowance and the conditions for change, cancellation and refund differ from fare to fare and are displayed before booking. They are the conditions of the airline and shall apply to the ticket.`]],
    ['Schedule Changes and Operational Events', [
      `An airline may change its schedule, aircraft or routing, or cancel a flight. In that event the notice of the airline shall be shown on the booking, and the entitlements of the Customer shall be determined by the conditions of the airline.`]],
    ['Obligations Before Travel', [
      `The Customer shall check in within the time required by the airline, carry the passport and every visa required by each country of travel, and consult the Travel Requirements page for entry rules.`,
      `An airline or border officer may refuse carriage or entry where documents are not in order. Such refusal shall not constitute a ground for refund.`]],
  ], ref: 'MTP-POL-04' },
  { slug: 'flight-refunds', title: 'Flight Cancellation and Refund Policy', summary: 'The conditions governing the cancellation or change of a flight, flights cancelled by the airline, and the method and time of refunds.', sections: [
    ['Scope', [
      `This Policy applies to the cancellation, change and refund of every flight booked on the Platform. ${READ_WITH}`]],
    ['Applicable Fare Rules', [
      `Whether a ticket may be cancelled, changed or refunded, and the amount deducted by the airline or Supplier, shall be determined by the fare rules of that ticket, which are displayed before booking. Certain fares are not refundable.`,
      `The amount refundable depends on the time at which the cancellation is made. The amounts refundable at each stage before departure, and the consequence of a failure to board, are those set by the airline and are displayed with the booking.`]],
    ['Cancellation or Change by the Customer', [
      `A request for cancellation shall be made from the booking. The Company shall submit the request to the airline, and the outcome shall be shown on the booking.`,
      `The refundable amount shall be the amount returned by the airline after deduction of its penalties and of any taxes it does not refund. Any charge levied by the airline or the ticketing system for processing the request shall also be deducted.`]],
    ['Cancellation or Change by the Airline', [
      `Where an airline cancels a flight or changes it significantly, the entitlement of the Customer to a refund or to an alternative flight shall be determined by the conditions of the airline and by any rights conferred by the law applicable to the journey.`,
      `The Company shall submit the claim on behalf of the Customer and shall remit the refund to the Customer upon its receipt from the airline.`]],
    ['Method and Time of Refund', [
      `A refund shall be made by the method used for payment, after the airline has refunded the Company. Refund times are set by each airline and may extend to several weeks.`,
      `The Company shall not refund any amount that the airline has not paid to it.`]],
    ['Failure to Board', [
      `Where the passenger does not board, the ticket shall be treated under the no-show rule of the airline, under which a refund is frequently not payable.`]],
    ['Review of a Refund Decision', [
      `A Customer who considers a refund decision to be incorrect may follow the refund escalation procedure set out in the Customer Complaints Policy.`]],
  ], ref: 'MTP-POL-05' },
  { slug: 'hotel-booking', title: 'Hotel Booking and Cancellation Policy', summary: 'The conditions governing hotel rates, payment, cancellation, amendment and the obligations of guests at the property.', sections: [
    ['Scope', [
      `This Policy applies to every hotel booking made on the Platform. ${READ_WITH}`]],
    ['Rates and Inclusions', [
      `Every room is displayed with its total price, its inclusions and its cancellation terms before booking. Rooms are priced for the guests and dates entered in the search.`,
      `Any local tax or resort fee collected by the hotel on arrival, where applicable, is shown on the room.`]],
    ['Payment', [
      `Every hotel booking shall be paid in full at the time of booking. The price shall be held for 30 minutes from the time of booking pending payment.`,
      `Upon receipt of payment the Company shall confirm the room with the Supplier at the price displayed.`]],
    ['Cancellation and Amendment', [
      `Each room states whether it may be cancelled without charge and the time until which it may be so cancelled. Those terms shall apply to the booking.`,
      `After the time for free cancellation, or in the case of a non-refundable room, the hotel may charge for the entire stay. A change of dates or of guests is at the discretion of the hotel and may require a new booking at a new price.`]],
    ['Conditions at the Hotel', [
      `Each guest shall present the confirmation voucher and a passport or identity document. Check-in and check-out times, deposits and age requirements are those of the hotel.`,
      `A hotel may refuse a guest who does not meet its requirements, and the Company cannot refund a stay that the hotel has lawfully refused.`]],
    ['Photographs and Descriptions', [
      `Photographs and descriptions of a hotel are supplied by the hotel or its Supplier, or are marked as illustrations. Facilities and works are subject to change without notice.`]],
    ['Difficulties During the Stay', [
      `The guest shall notify the hotel of any difficulty at once so that it may be remedied, and may thereafter report the matter to the Company from the booking in accordance with the Customer Complaints Policy.`]],
  ], ref: 'MTP-POL-06' },
  { slug: 'visa-agreement', title: 'Visa Application Agreement', summary: 'The scope of the visit visa and student visa application service, its limits, the fees and their non-refundable nature, and the obligations of the applicant.', sections: [
    ['Scope of the Service', [
      `The Company informs the applicant of the requirements of each embassy or issuing authority, checks the documents uploaded against the list of that authority, completes and submits the application, and tracks its progress. ${READ_WITH}`,
      `The Company is a private company. It is not an embassy and is not a government body.`]],
    ['Limits of the Service', [
      `The decision to grant a visa, the time taken and the fee charged rest solely with the embassy or issuing authority. The Company cannot influence or guarantee any decision, any processing time or admission at the border.`,
      `The processing times displayed are the published or customary times of the authority and are subject to change.`,
      `In the case of a student visa, admission, the offer of a place, tuition fees and any scholarship are decided solely by the university or institution concerned. The Company cannot influence or guarantee any such decision, and the tuition figures displayed are the estimates of the institution.`]],
    ['Obligations of the Applicant', [
      `The applicant shall provide complete, true and current information and genuine documents. A false statement or a forged document may result in refusal, a ban on entry and legal proceedings, and in that event the Company shall cease work on the application.`,
      `The applicant shall disclose any previous refusal, deportation or criminal conviction wherever the application form so requires.`]],
    ['Fees', [
      `Where applicable, the price displays the fee of the government or embassy and the service fee of the Company separately.`,
      `Every visa application shall be paid in full before it is submitted.`,
      `The service fee of the Company is not refundable in any circumstances, including where the visa is refused, the application is withdrawn or the decision is delayed, and whatever the decision of the consulate, issuing authority or university.`,
      `No amount paid by the applicant to an embassy, consulate, issuing authority, visa application centre, university or other third-party platform is refundable by the Company.`]],
    ['Withdrawal Before Submission', [
      `Where the applicant withdraws before the Company has submitted the application, the service fee shall remain non-refundable. Any government fee held by the Company and not yet paid to the authority shall be returned by the method used for payment.`]],
    ['Visas and Tours', [
      `A tour abroad may be booked only where every traveller already holds the visa required. A visa shall be applied for separately in the Visa section before the tour is made, and is never priced within a tour.`]],
    ['Documents and Personal Data', [
      `The documents of the applicant are used solely for the application, are held in encrypted form, and are deleted 12 months after the application closes, as set out in the Privacy Policy.`]],
  ], ref: 'MTP-POL-07' },
  { slug: 'immigration-agreement', title: 'Immigration Services Agreement', summary: 'The terms governing immigration programme information and application support, including regulatory limits, fees and the obligations of the applicant.', sections: [
    ['Nature of the Service', [
      `The Immigration section describes migration programmes country by country, including skilled and points-based routes and investment, business, family and work-permit routes. ${READ_WITH}`,
      `The Company provides information and, where the listing so states, assistance with the preparation and submission of an application. The Company is not a law firm and does not give legal advice.`]],
    ['Regulatory Limits', [
      `Immigration advice and representation are regulated differently in each country of destination. The Company shall offer only such service as it is lawfully permitted to offer in respect of that country.`,
      `Where a country restricts advice to registered or licensed advisers, the listing shall so state, and the Company shall refer the applicant to such an adviser and shall not itself advise.`]],
    ['No Guarantee', [
      `Immigration applications are decided solely by the consulate, government or other authority concerned. The Company cannot guarantee approval, any time frame, any points score, any offer of employment or any residence outcome.`,
      `Rules, fees and requirements as to funds change frequently. The figures displayed are those verified at the date shown on the listing.`]],
    ['Obligations of the Applicant', [
      `The applicant shall provide honest and complete information and genuine documents, and shall meet every deadline set by the authority.`,
      `A misrepresentation may result in refusal and in a long-term ban, for which the Company shall not be responsible.`]],
    ['Fees', [
      `The service fee of the Company and the fees of the government are displayed separately. Where a staged fee is stated, each stage shall be paid when that stage begins.`,
      `The service fee of the Company is not refundable in any circumstances, whatever the decision of the authority and including where the application is refused, withdrawn or delayed.`,
      `No amount paid by the applicant to a government, authority or other third-party platform is refundable by the Company.`]],
    ['Third-Party Services', [
      `Credential assessment, language tests, medical examinations, police certificates and the services of any registered adviser are separate services, each subject to its own fees and conditions.`]],
  ], ref: 'MTP-POL-08' },
  { slug: 'insurance-disclosures', title: 'Travel Insurance Disclosures', summary: 'The disclosures applicable to travel insurance plans offered on the Platform, to be read before a plan is purchased.', sections: [
    ['Insurer and Capacity of the Company', [
      `Travel insurance is provided by the insurer named on the plan. The Company introduces and sells the plan as an agent; the insurer is responsible for the cover and for every decision on a claim. ${READ_WITH}`]],
    ['Policy Wording', [
      `Each plan displays its cover, limits, excess and exclusions before purchase. The policy wording constitutes the contract.`,
      `Cover begins and ends on the dates stated in the policy and applies only to the travellers named in it.`]],
    ['Common Exclusions', [
      `Plans ordinarily exclude pre-existing medical conditions that have not been declared or accepted, travel against medical advice, injury sustained under the influence of alcohol or drugs, hazardous activities not listed in the policy, war and terrorism in certain cases, and travel to places against which the authorities have advised.`,
      `The Customer shall consult the exclusions of the plan selected.`]],
    ['Medical Declarations', [
      `Every question concerning health shall be answered truthfully. An incorrect answer may result in the refusal of a claim.`]],
    ['Use for Visa Purposes', [
      `Certain plans are designed to meet the cover required for Schengen and other visas. Whether a policy is accepted is decided by the embassy; the Customer shall verify the requirement applicable to the visa.`]],
    ['Claims and Emergencies', [
      `Claims are made to the insurer under the policy. In an emergency the Customer shall follow the emergency procedure set out in the policy documents and shall retain every receipt and report.`]],
    ['Cancellation', [
      `Whether a policy may be cancelled, and any refund, depends on the plan. Once cover has commenced or a claim has been made, a policy is ordinarily not refundable.`,
      `Travel insurance is required for every tour abroad.`]],
  ], ref: 'MTP-POL-09' },
  { slug: 'complaints', title: 'Customer Complaints Policy', summary: 'The procedure for lodging a complaint, the manner in which it is handled, the escalation of refund complaints and the external remedies available to the Customer.', sections: [
    ['Prompt Notification', [
      `Where a difficulty arises during a journey, the Customer shall notify the Supplier concerned (the hotel, airline or operator) at once so that it may be remedied without delay, and shall thereafter report the matter to the Company, quoting the booking reference. ${READ_WITH}`]],
    ['Handling of Complaints', [
      `The Company shall record each complaint against the booking to which it relates, review it fairly, investigate it with the Supplier where necessary, and inform the Customer of the outcome and of the reasons for it.`,
      `Every complaint shall be treated seriously, and no Customer shall be penalised for making one.`]],
    ['Evidence', [
      `The Customer should retain the booking reference, tickets, photographs, receipts and any note issued by the Supplier. Such material assists the prompt resolution of the complaint.`]],
    ['Refund Escalation', [
      `A Customer who considers that a refund has been wrongly refused or is overdue shall so state in the complaint, quoting the booking and the refund expected.`,
      `A refund complaint shall be reviewed afresh by a member of staff senior to the one who made the original decision. The refund of airline, hotel and other Supplier charges depends on the amount returned to the Company by the Supplier.`]],
    ['External Remedies', [
      `A Customer who remains dissatisfied may refer the matter to a consumer court or other body in Pakistan having authority over it, and to the regulators applicable to the Service concerned.`,
      `The card issuer or bank of the Customer may also operate a dispute procedure, as to which the Payment Dispute Policy applies.`]],
    ['Emergencies Abroad', [
      `In an emergency the Customer shall first contact the local emergency services and the insurer, and shall thereafter report the matter to the Company so that assistance may be given with amended bookings, to the extent permitted by the Suppliers.`]],
  ], ref: 'MTP-POL-10' },
  { slug: 'payment-disputes', title: 'Payment Dispute Policy', summary: 'The procedure for querying a charge or payment, disputes raised with a bank or card issuer, and the status of a booking while a dispute is under review.', sections: [
    ['Preliminary Verification', [
      `Most queries are answered by the booking itself, whose total, fees, exchange rate and payment record are available in the account of the Customer. The Customer should consult them before disputing a charge with the bank. ${READ_WITH}`]],
    ['Notification to the Company', [
      `Where a charge appears to be incorrect, the Customer shall notify the Company of the booking reference and the amount. The Company shall examine the payment and shall either explain it or correct it.`,
      `This procedure is quicker than a chargeback and preserves the booking.`]],
    ['Disputes with a Bank or Card Issuer', [
      `The Customer is entitled to dispute a card payment with the bank. In that event the Company shall provide the bank with the booking record, the terms accepted, the confirmation and the tickets or vouchers delivered, as the rules of the card network permit.`,
      `While a dispute is open, Services not yet used may be withheld. Where a dispute is decided against the Customer, any amount that the Company cannot recover from the Supplier shall be payable by the Customer.`]],
    ['Unauthorised Payments', [
      `A Customer who did not make a payment shall notify the bank and the Company at once.`,
      `Card details, one-time codes and the account password shall not be disclosed to any person, including any person claiming to represent the Company.`]],
    ['Bank Transfers', [
      `A booking paid by bank transfer is confirmed when the transfer has been received and verified. A transfer made after the price hold has expired may not secure the booking and may be returned to the Customer.`]],
    ['Currency', [
      `All charges are made in Pakistani rupees. Where the card of the Customer is denominated in another currency, the exchange rate and fees are determined by the bank.`]],
  ], ref: 'MTP-POL-11' },
  { slug: 'tour-booking', title: 'Tour Booking and Cancellation Policy', summary: 'The conditions governing tours made on the Platform: composition, payment, the refund payable according to the time of cancellation, and failure to travel.', sections: [
    ['Scope', [
      `This Policy applies to every tour made in the Make Your Tour section of the Platform. ${READ_WITH}`]],
    ['Composition of a Tour', [
      `A tour is composed of the flights, hotel accommodation, excursions, private guide and transport selected by the Customer. Each component is provided by its own Supplier, whose conditions shall apply to it.`,
      `Meals are not included in any tour.`]],
    ['Visa and Insurance', [
      `A tour abroad may be booked only where every traveller already holds the visa required. A visa shall be applied for separately in the Visa section and is never priced within a tour.`,
      `Travel insurance is required for every tour abroad.`]],
    ['Payment', [
      `Every tour shall be paid in full at the time of booking. The price shall be held for 30 minutes from the time of booking pending payment.`,
      `Upon receipt of payment the Company shall book the flights, hotel accommodation, excursions and transport at the prices displayed, and those prices shall not thereafter be increased.`]],
    ['Cancellation and Refund', [
      `The refund payable upon cancellation of a tour depends on the time at which the cancellation is made. The amounts refundable at each stage before departure (for example, one week before departure and 24 hours before departure) are displayed with the booking.`,
      `Those amounts are determined by the rules of the airlines and hotels, and of the other Suppliers, that provide the components of the tour. The Company shall not refund any amount that a Supplier has not returned to it.`,
      `A refund shall be made by the method used for payment, after the Suppliers have refunded the Company.`]],
    ['Failure to Travel', [
      `The consequence of a failure to travel, to board a flight or to arrive at a hotel is displayed with the booking and is that set by the airline, hotel or other Supplier concerned. In such a case a refund is frequently not payable.`]],
    ['Amendments', [
      `A change to a tour after booking is subject to the rules of the Supplier of each component affected and may require a new booking at a new price.`]],
    ['Changes by Suppliers', [
      `Where an airline or other Supplier changes or cancels a component of a tour, the entitlements of the Customer in respect of that component shall be determined by the conditions of that Supplier, and the Flight Cancellation and Refund Policy and the Hotel Booking and Cancellation Policy shall apply accordingly.`]],
  ], ref: 'MTP-POL-12' },
  { slug: 'tickets-transport', title: 'Rail, Bus, Car Rental and Tickets Policy', summary: 'The conditions governing rail and bus tickets, car rental, transfers, excursions, cruises and travel eSIMs booked on the Platform, including cancellation and failure to travel.', sections: [
    ['Scope', [
      `This Policy applies to rail tickets, bus tickets, car rental, airport transfers, excursions, attractions, events, cruises, ferries and travel eSIMs booked on the Platform. ${READ_WITH}`]],
    ['Payment', [
      `Every booking under this Policy shall be paid in full at the time of booking. Each Service is provided by its operator, whose conditions shall apply to it.`]],
    ['Rail Tickets', [
      `The change, cancellation and refund of a rail ticket, and the consequence of a failure to travel, shall be governed by the rules of the railway operator.`]],
    ['Bus Tickets', [
      `A bus ticket is not refundable where the passenger fails to board the service for which it was issued.`]],
    ['Car Rental', [
      `A car rental booking may be cancelled only on the day on which the booking was made. No cancellation shall be accepted on any later day.`]],
    ['Other Tickets and Services', [
      `Airport transfers, excursions, attractions, events, cruises, ferries and travel eSIMs shall be governed, as to change, cancellation and refund, by the conditions of the operator concerned.`]],
    ['Refunds', [
      `Where a refund is payable, it shall be made by the method used for payment, after the operator has refunded the Company. The Company shall not refund any amount that the operator has not returned to it.`]],
  ], ref: 'MTP-POL-13' },
  { slug: 'agent-partner-terms', title: 'Agent Partner Terms', summary: 'The terms on which individual travel agents register as agent partners, book airline tickets on the Platform and receive the discount and cashback of the programme.', sections: [
    ['Scope', [
      `These Terms apply to every individual travel agent who registers on the Platform as an agent partner (an "Agent Partner"). ${READ_WITH}`]],
    ['Registration', [
      `Any individual may register as an Agent Partner and may, upon registration, book airline tickets on the Platform. The programme is open to individual travel agents and not to agencies.`]],
    ['Status of the Agent Partner', [
      `An Agent Partner is independent of the Company. An Agent Partner is not an employee of the Company, and nothing in these Terms creates a relationship of employment, partnership or joint venture between the Agent Partner and the Company.`,
      `An Agent Partner is not entitled to any salary or employment benefit, and shall not represent himself or herself as an employee of the Company nor undertake any obligation on its behalf.`]],
    ['Discount and Cashback', [
      `An Agent Partner shall receive a discount of 2.5 per cent on every airline ticket issued through the Platform, on any airline.`,
      `Once the ticket sales of an Agent Partner reach Rs 3,000,000, the Agent Partner shall in addition receive a cashback of 1 per cent on every airline ticket issued through the Platform, on any airline.`]],
    ['Bookings Made by an Agent Partner', [
      `Every ticket booked by an Agent Partner is subject to the fare rules of the airline, to the Flight Booking and Ticket Issuance Policy and to the Flight Cancellation and Refund Policy.`,
      `The Agent Partner shall be responsible for the accuracy of the particulars of each passenger and for informing the passenger of the conditions applicable to the ticket.`]],
    ['Amendment of these Terms', [
      `The Company may amend these Terms from time to time. The version in force at the time a ticket is issued shall apply to that ticket.`]],
  ], ref: 'MTP-POL-14' },
];

const bySlug = Object.fromEntries(PAGES.map((p) => [p.slug, p]));

export function page(view, params) {
  const p = bySlug[params.slug];
  if (!p) return index(view);
  document.title = `${p.title} | ${state.config?.appName || 'My Travel Pass'}`;
  view.innerHTML = `<section class="hero hero-sm hero-travel"><div class="hero-inner"><h1>${esc(p.title)}</h1><p>Document No. ${esc(p.ref)} · Last updated ${UPDATED}</p></div></section>
  <div class="page page-overlap legal-page"><article class="card legal-body">
    <p class="legal-lead">${esc(p.summary)}</p>
    <p class="legal-issued">Issued by ${esc(CO)}, a private company registered with the Securities and Exchange Commission of Pakistan. This is not a government document.</p>
    ${p.sections.map(([h, paras], i) => `<section><h2>${i + 1}. ${esc(h)}</h2>${paras.map((t, j) => `<p class="legal-clause"><span class="legal-no">${i + 1}.${j + 1}</span>${esc(t)}</p>`).join('')}</section>`).join('')}
  </article>
  <nav class="card legal-more" aria-label="Other policies"><h2>Other policies</h2>${PAGES.filter((x) => x.slug !== p.slug).map((x) => `<a href="#/legal/${x.slug}">${esc(x.title)}</a>`).join('')}</nav></div>`;
}

export function index(view) {
  view.innerHTML = `<section class="hero hero-sm hero-travel"><div class="hero-inner"><h1>Legal and Policies</h1><p>The terms, policies and agreements governing the use of ${esc(state.config?.appName || 'My Travel Pass')}.</p></div></section>
  <div class="page page-overlap legal-page"><nav class="card legal-more" aria-label="Policies">${PAGES.map((x) => `<a href="#/legal/${x.slug}"><strong>${esc(x.title)}</strong><span>${esc(x.summary)}</span></a>`).join('')}</nav></div>`;
}

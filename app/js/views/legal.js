// Legal pages: terms, privacy, cookies and the policies for each service. Plain text only, no contact details of any kind.
import { esc } from '../ui.js';
import { state } from '../api.js';

const UPDATED = '17 December 2026';
const CO = 'My Travel Pass (SMC-Private) Limited';

export const PAGES = [
  { slug: 'terms', title: 'Website Terms and Conditions', summary: `The terms for using the ${CO} website and apps and for buying travel services through them.`, sections: [
    ['Who we are', [`${CO} ("My Travel Pass", "we", "us") is a private travel company registered with the Securities and Exchange Commission of Pakistan. We are not a government body and are not affiliated with any embassy, consulate or government department.`, 'We arrange flights, hotels, tours, visa applications, immigration programme information, travel insurance, excursions, transfers, cruises, rail and bus tickets and travel eSIMs. For most of these we act as an agent: the airline, hotel, insurer, operator or authority supplies the service and its own conditions apply as well as these terms.']],
    ['Using the website and apps', ['You may use the website and apps to search, compare and book for yourself and for the travellers named in your booking. You must give accurate details, exactly as they appear on each traveller\'s passport, and you are responsible for keeping your account password private.', 'You must not misuse the service: no automated scraping of prices, no attempt to interfere with its security or operation, and no booking made to resell without our written agreement.']],
    ['Prices and payment', ['Prices are charged in Pakistani rupees. Prices in other currencies are shown as approximations only; the amount your bank charges depends on its own exchange rate. Every total includes taxes and charges and is shown before you book.', 'Every booking is paid in full when it is made. Once you book, the price is held for 30 minutes while you pay; if payment is not made in that time the price is released. As soon as payment is received we book the services at the prices shown, so they cannot rise afterwards. Flight bookings count down to the time limit set by the airline.', 'We accept Visa and Mastercard credit and debit cards and bank transfer. Card details are entered on the bank\'s secure payment page; we do not see or store them.']],
    ['Your booking', ['A booking is confirmed when you receive its confirmation in your account. Check every name, date and detail straight away; correcting an error afterwards may carry a charge from the supplier and, for some tickets, may not be possible.', 'You are responsible for holding a valid passport and any visa, permit, vaccination or other document each country requires, and for arriving at the airport and boarding on time. Entry requirements change; the Travel Requirements page links to the official IATA Travel Centre.']],
    ['Changes and cancellations', ['The rules of the supplier apply to changes and cancellations and are shown before you book. See our Flight Cancellation and Refund Policy, Hotel Booking and Cancellation Policy, Visa Application Agreement and Travel Insurance Disclosures for each service.']],
    ['Our responsibility', ['We take reasonable care to arrange what you booked and to show information accurately, but we do not control airlines, hotels, insurers, embassies or other suppliers. We are not responsible for delays, cancellations, refusals of entry or visa decisions made by others, or for events outside our reasonable control such as weather, strikes, war, epidemics or government action.', 'Nothing in these terms removes any right you have under the law of Pakistan that cannot lawfully be excluded, or limits liability for fraud or for death or personal injury caused by negligence.']],
    ['Intellectual property', ['The website, the apps, the logo, text, design and software belong to us or our licensors. Photographs and illustrations are used under licence. You may not copy or reuse them without our written permission.']],
    ['Privacy and cookies', ['How we handle your information is set out in the Privacy Policy and the Cookie Policy.']],
    ['Changes to these terms', ['We may update these terms. The version in force when you book applies to that booking. The date at the top shows when this page last changed.']],
    ['Governing law', ['These terms are governed by the laws of Pakistan, and the courts of Pakistan have jurisdiction, without affecting any right you have to bring a claim where you live where the law gives you that right.']],
  ]},
  { slug: 'privacy', title: 'Privacy Policy', summary: 'What personal information we collect, why, who receives it, how long we keep it and how it is protected.', sections: [
    ['Who is responsible', [`${CO} is responsible for the personal information described here.`]],
    ['What we collect', ['Account details: name, email address, mobile number and password (stored only as a one-way hash).', 'Traveller details you enter for a booking or application: names, dates of birth, passport and national identity details, contact details and, for visas and immigration, the documents the embassy requires.', 'Booking and payment records: what you bought, amounts, payment method and status. We do not see or store full card numbers.', 'Technical information: the country your connection appears to come from, device and browser type, and security logs of sign-ins.']],
    ['Why we use it', ['To make your bookings and applications, take payment, send your tickets and vouchers, prevent fraud, keep our records as the law requires, protect the service, and improve it. We do not sell personal information.']],
    ['Who receives it', ['Only those needed to deliver what you bought: airlines and ticketing systems, hotels and their booking suppliers, insurers, embassies and visa authorities, transfer and tour operators, payment processors and banks. They use it under their own privacy rules. We may also disclose information where a law, court or regulator requires it.', 'Some of these suppliers are in other countries, so your information may be sent abroad for your trip.']],
    ['How it is protected', ['Passport, identity and contact details, and uploaded documents, are encrypted in storage. Staff access is limited to what each person needs, staff sign-in uses two-step verification, staff actions are logged, and backups are encrypted. No method of storage or transmission is completely secure, but we work to keep your information safe and to find and fix problems quickly.']],
    ['How long we keep it', ['Visa documents are deleted 12 months after the application closes. Booking and payment records are kept for 6 years for accounting and legal reasons, after which the personal details in them are erased. Security logs are kept for 2 years. Where you close your account, personal information is removed and booking and payment records are kept in anonymised form as the law requires.']],
    ['Your choices', ['You can see and correct your details in your account, change your password, and close your account there. Where the law gives you further rights, such as access to or correction of the information we hold, we will honour them.']],
    ['Cookies', ['See the Cookie Policy.']],
    ['Children', ['The service is for adults. Bookings for children are made by a parent or guardian.']],
    ['Changes', ['We will update this page when our practices change. The date at the top shows the latest version.']],
  ]},
  { slug: 'cookies', title: 'Cookie Policy', summary: 'The small files and browser storage the website and apps use, and what each is for.', sections: [
    ['What we use', ['Strictly necessary storage: keeps you signed in, remembers the step you are on in a booking, and protects against fraud. The website does not work properly without it.', 'Preferences: remembers choices such as your display currency and recent searches, kept in your browser.', 'Fonts and pictures are loaded from third-party services so the pages display correctly; these services may see your IP address when they serve a file.']],
    ['What we do not use', ['We do not use advertising or cross-site tracking cookies, and we do not sell information about your browsing.']],
    ['Your control', ['You can clear or block cookies and site storage in your browser settings. If you block the necessary ones, sign-in and booking will not work.']],
    ['Changes', ['If we add analytics or other cookies, we will list them here before they are used.']],
  ]},
  { slug: 'flight-booking', title: 'Flight Booking and Ticket Issuance Policy', summary: 'How flight bookings are held, paid for and ticketed, and what you must check.', sections: [
    ['Holding a fare', ['When you choose a fare, the price is held for 30 minutes while you complete the booking. Where an airline sets an earlier ticketing time limit, your booking shows it and counts down to it. If payment is not received before the clock ends, the fare is released and may no longer be available at the same price.']],
    ['Payment and ticketing', ['Every flight is paid in full when booked. As soon as payment is received we ticket the booking with the airline at the price shown. Your e-ticket is then available in your account. Until it is issued, you have a reservation only and the airline has not guaranteed your seat.']],
    ['Names and details', ['Each name must match the traveller\'s passport exactly. Check names, dates, routes and times before paying. A name correction or change after ticketing is subject to the airline\'s rules and fees and is not always possible.']],
    ['Fare rules', ['Baggage allowance, changes, cancellation and refund conditions differ by fare and are shown before you book. They are the airline\'s conditions and apply to your ticket.']],
    ['Schedule changes and airline events', ['Airlines may change schedules, aircraft or routes, or cancel flights. Where this happens we pass on the airline\'s notice shown on your booking; the airline\'s own conditions decide what you are entitled to.']],
    ['Before you travel', ['Check in with the airline in the time it requires, carry the passport and any visa each country needs, and check entry rules on the Travel Requirements page. Airlines and border officers may refuse travel where documents are not in order, and that is not a ground for a refund.']],
  ]},
  { slug: 'flight-refunds', title: 'Flight Cancellation and Refund Policy', summary: 'What happens when you cancel, change or lose a flight, and how refunds work.', sections: [
    ['The fare rule decides', ['Whether a ticket can be cancelled, changed or refunded, and what the airline or supplier deducts, is set by the fare rules for that ticket, which are shown before you book. Some fares are not refundable.']],
    ['If you cancel or change', ['Cancel from your booking. We submit the request to the airline and you will see the outcome on your booking. The refundable amount is what the airline returns after its penalties and taxes it does not refund. Charges made by the airline or the ticketing system for processing the request are deducted.']],
    ['If the airline cancels or changes a flight', ['Where an airline cancels your flight or changes it significantly, the airline\'s conditions and any rights you have under the law that applies to your journey decide whether you can take a refund or another flight. We submit the claim on your behalf and pass the refund to you once the airline pays it.']],
    ['Refund method and time', ['Refunds are returned by the method used to pay, after the airline has refunded us. Airlines set their own refund times, and these can be several weeks. We do not return amounts the airline has not paid us.']],
    ['No-shows', ['If you do not board, the ticket is treated under the airline\'s no-show rule, which often means no refund.']],
    ['If you think a refund is wrong', ['Follow the Refund Escalation steps in the Customer Complaints Policy.']],
  ]},
  { slug: 'hotel-booking', title: 'Hotel Booking and Cancellation Policy', summary: 'How hotel bookings, payment, cancellation and changes work.', sections: [
    ['Rates and what they include', ['Every room shows its total price, what it includes and its cancellation terms before you book. Rooms are priced for the guests and dates you searched. Local taxes or resort fees that the hotel collects on arrival, where they apply, are shown on the room.']],
    ['Payment', ['Hotel bookings are paid in full when booked. The price is held for 30 minutes from the moment you book while you pay. Once payment is received, we confirm the room with the supplier at the price shown.']],
    ['Cancellation and changes', ['Each room shows whether it can be cancelled free of charge and until when. Those terms apply to your booking. After the free-cancellation time, or for non-refundable rooms, the hotel may charge the full stay. Date or guest changes depend on the hotel and may mean a new booking at a new price.']],
    ['At the hotel', ['Take your confirmation voucher and a passport or identity document for each guest. Check-in and check-out times, deposits and age rules are the hotel\'s. Hotels may refuse guests who do not meet them, and we cannot refund a stay the hotel has lawfully refused.']],
    ['Photos and descriptions', ['Hotel photos and descriptions come from the hotel or its supplier, or are marked as illustrations. Facilities and works can change without notice.']],
    ['Problems during your stay', ['Tell the hotel at once so it can put the problem right, and report it to us from your booking afterwards under the Customer Complaints Policy.']],
  ]},
  { slug: 'visa-agreement', title: 'Visa Application Agreement', summary: 'What we do for a visa application, what we cannot do, fees and what you must provide.', sections: [
    ['What we do', ['We tell you what each embassy or authority asks for, check the documents you upload against its list, complete and submit the application, and track it. We are a private company, not an embassy or government body.']],
    ['What we cannot do', ['The embassy or issuing authority alone decides whether to grant a visa, how long it takes and what it costs. We cannot influence or guarantee a decision, a processing time or an entry at the border. Processing times shown are the authority\'s published or typical times and can change.']],
    ['Your responsibilities', ['Give complete, true and current information and genuine documents. A false statement or forged document can cause refusal, a ban and legal action, and we will stop work on the application. You must tell us about earlier refusals, deportations or criminal convictions where the form asks.']],
    ['Fees', ['The price shows the government or embassy fee and our service fee separately where that applies. Visa applications are paid in full before they are submitted. Visa fees are not refundable once the application has been submitted to the embassy or issuing authority, including where the visa is refused.']],
    ['Before submission', ['If you withdraw before we have submitted your application, the service work not yet done is not charged, and any government fee not yet paid to the authority is returned by the method you paid with.']],
    ['Visas and tours', ['A tour abroad can be booked only when every traveller already holds the visa. Visas are applied for separately in the Visa section, before the tour is made, and are never priced inside a tour.']],
    ['Documents and data', ['Your documents are used only for your application, kept encrypted, and deleted 12 months after the application closes, as set out in the Privacy Policy.']],
  ]},
  { slug: 'immigration-agreement', title: 'Immigration Services Agreement', summary: 'The terms for immigration programme information and application support.', sections: [
    ['What the service is', ['The Immigration section describes migration programmes country by country: skilled and points-based routes, investment, business, family and work-permit routes. We provide information and help with preparing and submitting applications where the listing says so. We are not a law firm and do not give legal advice.']],
    ['Licensing', ['Immigration advice and representation are regulated differently in each destination country. We only offer a service that we are lawfully permitted to offer for that country. Where a country restricts advice to registered or licensed advisers, we will say so on the listing and will refer you to one rather than advise you ourselves.']],
    ['No guarantee', ['Governments alone decide immigration applications. We cannot guarantee approval, a time frame, a points score, a job or a residence outcome. Rules, fees and funds requirements change often; the figures shown are those checked at the date on the listing.']],
    ['Your responsibilities', ['Give honest, complete information and genuine documents, and meet the deadlines set by the authority. A misrepresentation can cause refusal and long-term bans, for which we are not responsible.']],
    ['Fees', ['Our service fee and the government fees are shown separately. Government fees are paid to the authority and are not refundable once paid. Where we state a staged fee, each stage is paid when that stage begins. Service fees are refundable only for work not yet started, as shown on the listing.']],
    ['Third parties', ['Credential assessment, language tests, medical examinations, police certificates and any registered adviser are separate services with their own fees and conditions.']],
  ]},
  { slug: 'insurance-disclosures', title: 'Travel Insurance Disclosures', summary: 'What to know about travel insurance plans before you buy.', sections: [
    ['Who provides the cover', ['Travel insurance is provided by the insurer named on the plan. We introduce and sell the plan as an agent; the insurer is responsible for the cover and for claims decisions.']],
    ['Read the policy', ['Each plan shows its cover, limits, excess and exclusions before you buy. The policy wording is the contract. Cover starts and ends on the dates in your policy and applies only to the travellers named on it.']],
    ['Common exclusions', ['Plans usually exclude pre-existing medical conditions that are not declared or accepted, travel against medical advice, injury while under the influence of alcohol or drugs, dangerous activities not listed, war and terrorism in some cases, and travel to places the authorities have advised against. Check the exclusions for your plan.']],
    ['Medical declarations', ['Answer every health question truthfully. An incorrect answer can cause a claim to be refused.']],
    ['Visa use', ['Some plans are designed to meet the cover needed for Schengen and other visas. Embassies decide whether a policy is accepted; check the requirement for your visa.']],
    ['Claims and emergencies', ['Claims are made to the insurer under the policy. In an emergency, follow the emergency steps on your policy documents and keep every receipt and report.']],
    ['Cancelling', ['Whether a policy can be cancelled and any refund depends on the plan; once cover has started or a claim has been made it is usually not refundable. Travel insurance is required for every tour abroad.']],
  ]},
  { slug: 'complaints', title: 'Customer Complaints Policy', summary: 'How to raise a complaint, what happens next and how to escalate if you are not satisfied.', sections: [
    ['Raise it early', ['If something goes wrong during a trip, tell the supplier on the spot (the hotel, airline or operator) so it can be fixed straight away. Then report the problem to us, quoting your booking reference.']],
    ['How we handle a complaint', ['We record each complaint against the booking it concerns, review it fairly, look into it with the supplier where needed, and tell you the outcome and our reasons. We treat every complaint seriously and will not penalise you for making one.']],
    ['Evidence', ['Keep your booking reference, tickets, photographs, receipts and any notes from the supplier. They help us to resolve the complaint quickly.']],
    ['Refund escalation', ['If you believe a refund has been wrongly refused or is overdue, say so in your complaint and quote the booking and the refund you expect. A refund complaint is reviewed again by a more senior member of our team than the one who first decided it. Refunds of airline, hotel and other supplier charges depend on what the supplier returns to us.']],
    ['If you are still not satisfied', ['You may take the matter to a consumer court or other body in Pakistan that has authority over it, and to the regulators that apply to the particular service. Your card issuer or bank may also have a dispute process: see the Payment Dispute Policy.']],
    ['Emergencies abroad', ['In an emergency, contact the local emergency services and your insurer first. Then report the problem to us so we can help with changed bookings, to the extent the suppliers allow.']],
  ]},
  { slug: 'payment-disputes', title: 'Payment Dispute Policy', summary: 'How to question a charge or a payment, and what happens to a booking while it is reviewed.', sections: [
    ['Check first', ['Most queries are explained by the booking itself: its total, fees, exchange rate and payment record are in your account. Check them before disputing a charge with your bank.']],
    ['Tell us first', ['If a charge looks wrong, tell us the booking reference and the amount. We will check the payment and either explain it or correct it. This is quicker than a chargeback and keeps your booking safe.']],
    ['Bank or card disputes', ['You have the right to dispute a card payment with your bank. If you do, we give the bank the booking record, the terms you accepted, the confirmation and the tickets or vouchers delivered, as the card network rules allow. While a dispute is open, services not yet used may be held, and if a dispute is decided against you, any amount we cannot recover from the supplier is yours to pay.']],
    ['Unauthorised payments', ['If you did not make a payment, tell your bank and us at once. Do not share card details, one-time codes or your password with anyone, including anyone claiming to be us.']],
    ['Bank transfers', ['A bank-transfer booking is confirmed when the transfer is received and checked. A transfer made after the price hold has ended may not secure the booking and can be returned to you.']],
    ['Currency', ['All charges are made in Pakistani rupees. Your bank decides its own exchange rate and fees where your card is in another currency.']],
  ]},
];

const bySlug = Object.fromEntries(PAGES.map((p) => [p.slug, p]));

export function page(view, params) {
  const p = bySlug[params.slug];
  if (!p) return index(view);
  document.title = `${p.title} | ${state.config?.appName || 'My Travel Pass'}`;
  view.innerHTML = `<section class="hero hero-sm hero-travel"><div class="hero-inner"><h1>${esc(p.title)}</h1><p>Last updated ${UPDATED}</p></div></section>
  <div class="page page-overlap legal-page"><article class="card legal-body">
    <p class="legal-lead">${esc(p.summary)}</p>
    ${p.sections.map(([h, paras]) => `<section><h2>${esc(h)}</h2>${paras.map((t) => `<p>${esc(t)}</p>`).join('')}</section>`).join('')}
  </article>
  <nav class="card legal-more" aria-label="Other policies"><h2>Other policies</h2>${PAGES.filter((x) => x.slug !== p.slug).map((x) => `<a href="#/legal/${x.slug}">${esc(x.title)}</a>`).join('')}</nav></div>`;
}

export function index(view) {
  view.innerHTML = `<section class="hero hero-sm hero-travel"><div class="hero-inner"><h1>Legal and Policies</h1><p>The terms and policies that apply when you use ${esc(state.config?.appName || 'My Travel Pass')}.</p></div></section>
  <div class="page page-overlap legal-page"><nav class="card legal-more" aria-label="Policies">${PAGES.map((x) => `<a href="#/legal/${x.slug}"><strong>${esc(x.title)}</strong><span>${esc(x.summary)}</span></a>`).join('')}</nav></div>`;
}

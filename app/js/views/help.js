// Help Centre: answers to common questions. Self-service only: no phone, email, chat or contact form.
import { icon } from '../icons.js';
import { esc } from '../ui.js';
import { state } from '../api.js';

const TOPICS = [
  ['card', 'Booking and Payment', [
    ['How does booking work?', 'Search, compare and choose your flight, hotel, tour, visa or insurance. You see the full price, including taxes and charges, before you book. When you book, you pay in full and we book everything at the prices shown straight away.'],
    ['How long are prices held?', 'Once you book, the prices are held for 30 minutes while you pay. A clock on the booking shows the time left. If payment is not made in time, the prices are released and you can search again.'],
    ['Which payment methods can I use?', 'Visa and Mastercard credit and debit cards, and bank transfer. Card details are entered on the bank\'s secure payment page and confirmed by your bank; we never see or store your card number.'],
    ['In which currency am I charged?', 'Prices are charged in Pakistani rupees. You can view approximate prices in other currencies with the currency selector; the amount your bank charges depends on its own exchange rate.'],
  ]],
  ['passport', 'Visas', [
    ['How do I apply for a visa?', 'Open Visa, choose the country and visa type, read the document checklist and submit your application with the documents for each traveller.'],
    ['Do I need a visa before I make a tour?', 'Yes. A tour abroad can be booked once every traveller holds a valid visa for the dates. If you do not have it yet, apply in the Visa section first, then make your tour.'],
    ['Who decides on my visa?', 'Visa decisions, government fees and processing times are set solely by the embassy or issuing authority. We prepare and submit your application; we cannot influence the decision.'],
    ['Are visa fees refundable?', 'No. Our service fee is not refundable in any case, whatever the decision of the consulate, authority or university. Fees you pay to an embassy, authority, university or other platform are not refundable by us either.'],
    ['Will I need Protector of Emigrants clearance?', 'No, not for the tourist and family-visit visas offered here. "Protector" clearance is a separate requirement under Pakistani law that applies to employment (work) visas only. If your trip is for work rather than tourism, check with the Protector of Emigrants before travelling.'],
    ['What does FIA check before I leave Pakistan?', 'FIA, passport and Protector of Emigrants staff now check departing passengers\' documents before immigration, for employment, tourism, Umrah and pilgrimage travel alike. Carry printed copies of your passport, visa, return ticket, hotel booking and proof of funds, and be ready to explain the purpose of your trip, even when your visa is already approved.'],
    ['Can I get my documents checked by FIA before I fly?', 'Yes. FIA\'s Pre-Departure Facilitation Desks, at all 11 of its zonal offices across Pakistan, review travellers\' documents in person, as well as by phone and email, before departure; current contact details are posted at FIA offices, airports and on the FIA website. FIA has also said an e-immigration (eIMMI) app is planned, which would let travellers check their own eligibility in advance; if it has reached your app store, that is a government service you use directly and separately from any booking here. We are a private travel agency and cannot carry out this check on your behalf.'],
  ]],
  ['sparkle', 'Make Your Tour', [
    ['What is included in a tour?', 'Exactly what you choose: flights, hotels, excursions, a private guide and how you get around, plus travel insurance for tours abroad. Meals are not included.'],
    ['Can I arrange part of the trip myself?', 'Yes. You can choose to arrange your own flights or accommodation; the tour page lists what is arranged by you.'],
    ['Is travel insurance required?', 'Yes, travel insurance is required for every tour abroad and is added on the review step, with the plan and its cover shown.'],
  ]],
  ['plane', 'Flights and Hotels', [
    ['Can I change or cancel a flight?', 'The airline\'s fare rules apply. Baggage, change and refund conditions are shown with every fare before you book.'],
    ['Can I cancel a hotel?', 'Each room shows whether it can be cancelled free of charge and until when. Those terms apply to your booking.'],
    ['When do I get my tickets and vouchers?', 'Once your booking is paid and confirmed, your e-tickets and hotel vouchers are available with your booking.'],
  ]],
  ['compass', 'Excursions, Transfers, Cruises, Rail, Buses and eSIM', [
    ['What can I book under Excursions?', 'Excursions and day trips, attraction tickets and event tickets. Each can be booked on its own, without a flight or hotel.'],
    ['What can I book under Transfers?', 'Private airport transfers, and car rental with a driver or self-drive.'],
    ['Where do I find cruises, rail and bus tickets?', 'Each has its own section in the menu: Cruises (which also lists ferry tickets), Rail and Buses.'],
    ['What is a travel eSIM?', 'Mobile data for your trip, delivered to your phone before you travel. Your phone must be unlocked and support eSIM. It is data only, with no local phone number.'],
    ['How are these priced?', 'Excursions, attractions, events, bus, rail and ferry tickets are priced per person, with child prices where they apply. Airport transfers are priced per vehicle, car rental per vehicle per day, and cruises per cabin for the whole cruise.'],
    ['How do cruise cabins work?', 'Choose the number of cabins and guests, then the cabin type: Interior, Ocean View, Balcony or Suite. Each cabin type shows how many guests it sleeps. Every guest needs a visa, or visa-free entry, for each country the ship visits.'],
    ['Why do I see options for my own country first?', 'The website shows buses, trains, transfers and attractions in the country you are connecting from first, and prices in your local currency where available. You can still book for any other country; all payments are charged in Pakistani rupees.'],
    ['Do I need a visa for international buses, ferries and cruises?', 'Yes, where the destination requires one. Every traveller must already hold the visa before booking; it is not arranged as part of the ticket. Visas are applied for in the Visa section.'],
    ['How does a travel eSIM work?', 'After booking you receive a QR code to install on your phone before you travel. Your phone must be unlocked and support eSIM. The eSIMs are data only and do not include a local phone number.'],
  ]],
  ['shield', 'Safety and Trust', [
    ['Who is My Travel Pass?', 'My Travel Pass (SMC-Private) Limited is a private travel company registered with the Securities and Exchange Commission of Pakistan. Its registration details are shown at the foot of every page.'],
    ['Is this a government website?', 'No. My Travel Pass is a private travel agency and is not affiliated with any embassy, consulate or government department.'],
    ['How is my personal data used?', 'Your details are used only to make your bookings and applications and are shared only with the airlines, hotels, insurers and authorities involved.'],
  ]],
];

export function page(view) {
  const name = state.config?.appName || 'My Travel Pass';
  view.innerHTML = `<section class="hero hero-sm hero-travel"><div class="hero-inner"><h1>Help Centre</h1><p>Answers about booking, payment, visas and tours with ${esc(name)}.</p></div></section>
  <div class="page page-overlap help-page">
    <div class="card search-card"><label class="field"><small>Search help</small><input type="search" id="hq" placeholder="e.g. refund, visa, payment" aria-label="Search help"></label></div>
    <div id="help-list"></div>
  </div>`;
  const list = view.querySelector('#help-list');
  const draw = (term = '') => {
    const s = term.toLowerCase();
    const html = TOPICS.map(([ic, title, qs]) => {
      const hits = qs.filter(([q, a]) => !s || (q + ' ' + a).toLowerCase().includes(s));
      return hits.length ? `<section class="help-topic"><h2><span class="fi">${icon(ic)}</span>${esc(title)}</h2>
        ${hits.map(([q, a]) => `<details class="card help-q"${s ? ' open' : ''}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>` : '';
    }).join('');
    list.innerHTML = html || `<p class="muted help-none">No answers match “${esc(term)}”. Try another word, such as visa, payment or hotel.</p>`;
  };
  draw();
  view.querySelector('#hq').addEventListener('input', (e) => draw(e.target.value.trim()));
}

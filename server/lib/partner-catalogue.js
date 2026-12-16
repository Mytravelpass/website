'use strict';
// Starting catalogue of partner categories, shown on the Partner With Us page. Managed afterwards in
// Admin > Partners (add, edit, reorder, close categories). Placeholder content: adjust wording before launch.
//
// Fields: [slug, title, icon, summary, description, requirements[]]
// Icons are from app/js/icons.js.

const PARTNER_CATEGORIES = [
  ['travel-agents', 'Travel Agents', 'suitcase',
    'Retail and online travel agents anywhere in the world, booking flights, hotels and tours through us.',
    'We work with travel agents and agencies worldwide who want access to our flight, hotel, tour and visa content under their own trade terms, with their own booking and commission arrangement.',
    ['Registered travel agency or a genuine track record of travel sales', 'Able to provide business registration documents on request', 'Clear communication in English', 'Existing customer base or sales channel']],
  ['visa-immigration-consultants', 'Visa & Immigration Consultants', 'passport',
    'Visa facilitation companies and immigration consultants who refer clients to us, or process applications with us.',
    'If you advise clients on visas and immigration, we want to work with you: referring applicants to our Visa section, or processing applications together under an agreed arrangement.',
    ['Experience with visa or immigration casework', 'Able to provide business registration or professional accreditation on request', 'Clear, accurate handling of client documents', 'Good standing with no record of fraudulent applications']],
  ['drivers-transport', 'Drivers & Transport Partners', 'car',
    'Private drivers, car rental operators and transport companies offering airport transfers, car rental and private tours.',
    'We list airport transfers, car rental and private transport under Getting Around. If you or your fleet can offer safe, reliable transport in your city or country, we want to hear from you.',
    ['Valid driving licence and vehicle registration/fitness documents', 'Appropriate commercial insurance where locally required', 'Clean driving record', 'Vehicle(s) in good condition, with photos available on request']],
  ['tour-guides', 'Tour Guides & Local Experts', 'guide',
    'Licensed local guides and tour operators who can run excursions, day trips and private tours for our customers.',
    'Listed under Things to Do, local guides and small tour operators bring destinations to life for our customers. We want guides with real local knowledge and a track record of looking after travellers well.',
    ['Local tour guide licence where required by law', 'Fluent in English or a language your customers need', 'References or a record of past tours', 'Public liability cover where locally available']],
  ['hotels-properties', 'Hotels & Property Partners', 'hotel',
    'Independent hotels, guesthouses and property owners who want to list rooms directly with us.',
    'Alongside our hotel supplier content, we also work directly with independent hotels, guesthouses and serviced apartments who want to list their own rooms and rates with us.',
    ['Legally operating accommodation with trade licence/registration where required', 'Photos of the property and rooms', 'Ability to confirm bookings reliably and quickly', 'Fair cancellation terms shown clearly to guests']],
  ['affiliates-referral', 'Affiliates & Referral Partners', 'globe',
    'Bloggers, influencers, communities and websites anywhere in the world who want to refer travellers to us.',
    'If you reach travellers - through a blog, a social following, a community or a website - and want to refer them to us for flights, hotels, tours, visas or insurance, we offer a referral arrangement.',
    ['An active audience, community or website relevant to travel', 'Honest representation of our services', 'Able to share basic reach/traffic figures on request']],
];

module.exports = { PARTNER_CATEGORIES };

'use strict';
// Starting catalogue of open roles, shown on the Careers page. Managed afterwards in
// Admin › Careers (open/close roles, edit descriptions). Placeholder content: replace before launch.
//
// Fields: [title, department, location, employmentType, summary, description, requirements[]]

const JOB_POSTINGS = [
  ['Customer Support Executive', 'Customer Service', 'Lahore', 'full_time',
    'Help customers with bookings, payments and general queries by chat and in-app messaging.',
    'You will be the first point of contact for customers using My Travel Pass, helping them with booking questions, payment issues and general travel queries through in-app channels.',
    ['1–3 years in a customer support role, travel industry experience a plus', 'Clear written English and Urdu', 'Comfortable working with booking systems and basic troubleshooting', 'Patient, polite and detail-oriented']],
  ['Visa Processing Officer', 'Visa Services', 'Lahore', 'full_time',
    'Review visa applications and supporting documents, and track applications through to decision.',
    'You will check visa applications and documents against embassy checklists, submit applications to the relevant authority or facilitation centre, and keep customers updated on status.',
    ['Experience with visa documentation or immigration paperwork preferred', 'High attention to detail', 'Organised, able to track many applications at once', 'Discretion when handling personal and travel documents']],
  ['Flight and Hotel Booking Executive', 'Reservations', 'Karachi', 'full_time',
    'Handle flight and hotel booking requests, fare quotations and reservation changes.',
    'You will search fares and hotel rates, advise customers on options, and process bookings, changes and cancellations in line with airline and hotel policies.',
    ['Prior GDS or airline/hotel booking experience preferred', 'Comfortable with fare rules and booking conditions', 'Good numerical accuracy for pricing', 'Calm under pressure during peak travel seasons']],
  ['Digital Marketing Executive', 'Marketing', 'Lahore', 'full_time',
    'Run social media, content and performance marketing campaigns for My Travel Pass.',
    'You will plan and run campaigns across social media and search, create content for destinations and offers, and track performance against booking targets.',
    ['1–3 years in digital marketing, travel or e-commerce preferred', 'Experience with social media management and basic analytics', 'Strong writing skills in English', 'Creative, data-curious, deadline-driven']],
  ['Backend Developer (Node.js)', 'Engineering', 'Remote (Pakistan)', 'full_time',
    'Build and maintain the booking platform that powers the website and mobile apps.',
    'You will work on the Node.js backend shared by the website and the iOS/Android apps: booking flows, payments, supplier integrations and the admin panel.',
    ['Solid JavaScript/Node.js experience', 'Comfortable with SQL and REST API design', 'Experience with payment or booking systems a plus', 'Can work independently in a small team']],
  ['Visa and Travel Internship', 'Visa Services', 'Lahore', 'internship',
    'A paid internship for students or recent graduates interested in the travel and visa facilitation industry.',
    'You will support the visa processing and customer support teams, learning the full lifecycle of a visa application and a travel booking.',
    ['Recent graduate or final-year student', 'Good communication skills in English and Urdu', 'Willingness to learn and take instruction', 'Available for a minimum of 3 months']],
];

module.exports = { JOB_POSTINGS };

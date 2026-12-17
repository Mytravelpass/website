// API Partners: a public accreditation page listing the free, open third-party data APIs the site uses
// (not the agency's business partner programme - that is Partner With Us, app/js/views/partners.js).
// Several of these are used under a licence that requires attribution when the data is shown publicly
// (OpenStreetMap's ODbL, World Bank's and DB-IP's CC BY 4.0), so this page is the accreditation record
// for all of them in one place, alongside the short per-feature credit lines already shown where the data
// itself appears (the hotel location map, Country Facts, the Safe Travel Guide, Picture of the Day).
//
// No third-party company logos or trademarks are shown here - only the project's own icon set and each
// provider's name - to avoid using any mark (NASA's insignia in particular carries its own federal
// restrictions on use, 18 U.S.C. § 711a) without that provider's explicit permission.
import { icon } from '../icons.js';
import { esc } from '../ui.js';

const PROVIDERS = [
  { name: 'OpenStreetMap', ic: 'pin', usedFor: 'Hotel location maps on the hotel details page.', licence: 'Map data © OpenStreetMap contributors, used under the Open Database Licence (ODbL).', url: 'https://www.openstreetmap.org/copyright' },
  { name: 'World Bank Open Data', ic: 'globe', usedFor: 'Population, GDP and life expectancy figures on the Country Facts tab of Travel News.', licence: 'Data licensed under Creative Commons Attribution 4.0 (CC BY 4.0).', url: 'https://data.worldbank.org' },
  { name: 'USGS Earthquake Hazards Program', ic: 'shield', usedFor: 'Recent significant earthquakes shown on the Safe Travel Guide, for general travel safety awareness.', licence: 'A United States government work; generally in the public domain.', url: 'https://earthquake.usgs.gov' },
  { name: 'NASA (science.nasa.gov)', ic: 'star', usedFor: 'The daily photo and explanation on the Picture of the Day tab of Travel News.', licence: 'NASA\u2019s own text and imagery are generally public domain; individual photographs are credited to their photographers, who retain copyright, as shown on each entry.', url: 'https://science.nasa.gov' },
  { name: 'DB-IP', ic: 'compass', usedFor: 'Looking up which country a visit comes from, to choose the currency shown by default.', licence: 'IP to Country Lite database, licensed under Creative Commons Attribution 4.0 (CC BY 4.0).', url: 'https://db-ip.com' },
  { name: 'Nager.Date', ic: 'passport', usedFor: 'Upcoming public holidays shown on the Country Facts tab of Travel News.', licence: 'Public Holiday API, released under the MIT Licence.', url: 'https://date.nager.at' },
  { name: 'Wikipedia', ic: 'globe', usedFor: 'The short country introduction shown on the Country Facts tab of Travel News.', licence: 'Summaries are from Wikipedia, used under Creative Commons Attribution-ShareAlike (CC BY-SA), with a link back to the full article on each entry.', url: 'https://en.wikipedia.org' },
];

function providerCard(p) {
  return `<div class="card api-partner">
    <div class="trip-top partner-top"><span class="pc-ic">${icon(p.ic)}</span><strong>${esc(p.name)}</strong></div>
    <p>${esc(p.usedFor)}</p>
    <p class="muted small mt">${esc(p.licence)}</p>
    <a class="btn btn-ghost btn-sm mt" href="${esc(p.url)}" target="_blank" rel="noopener">Visit ${esc(p.name)}</a>
  </div>`;
}

export function page(view) {
  view.innerHTML = `
  <section class="hero hero-sm hero-travel">
    <div class="hero-inner">
      <span class="overline">Partners</span>
      <h1>API Partners</h1>
      <p>Our data sourcing partners supply the information shown alongside our own content, credited here as each one's licence requires. These are separate from our travel suppliers (airlines, hotels and insurers), whose own terms apply to what you book.</p>
    </div>
  </section>
  <div class="page">
    <div class="plan-grid">${PROVIDERS.map(providerCard).join('')}</div>
  </div>`;
}

import { icon } from '../icons.js';

// Official travel requirements: links to the IATA Travel Centre (powered by IATA Timatic), free for individual travellers.
const IATA_TRAVEL_CENTRE = 'https://www.iatatravelcentre.com/';

export async function page(view) {
  view.innerHTML = `
  <section class="hero hero-sm hero-travel">
    <div class="hero-inner">
      <span class="overline">Official Travel Requirements</span>
      <h1>Check Travel Requirements</h1>
      <p>Verify passport, visa and health requirements for your journey before travel.</p>
    </div>
  </section>
  <div class="page page-overlap">
    <div class="card req-card">
      <div class="req-head"><span class="fi">${icon('globe')}</span>
        <div><h2>IATA Travel Centre</h2><p>Official passport, visa and health requirements, published by the International Air Transport Association (IATA).</p></div></div>
      <p>The IATA Travel Centre is powered by IATA Timatic, the travel document database used by airlines to verify passenger documents at check-in. Requirements are displayed according to your nationality, destination and transit points.</p>
      <a class="btn btn-primary btn-lg req-go" href="${IATA_TRAVEL_CENTRE}" target="_blank" rel="noopener noreferrer" id="iata-link">Check Requirements on IATA Travel Centre ${icon('external', 'sm')}</a>
      <p class="muted small">You will be directed to the official IATA website, which opens in a new window. The service is provided by IATA free of charge to individual travellers.</p>
    </div>

    <section class="section">
      <div class="section-head"><h2>How to Check. <span class="h2-more">Three steps.</span></h2></div>
      <ol class="steps">
        <li><strong>Enter your nationality and travel document</strong><span>Select the country that issued your passport and the type of document you hold.</span></li>
        <li><strong>Enter your destination and transit points</strong><span>Include every country in which you will change flights, as transit visa requirements may apply.</span></li>
        <li><strong>Review the requirements</strong><span>Passport validity, visa, transit and health requirements applicable to your journey are displayed.</span></li>
      </ol>
    </section>

    <div class="alert alert-info"><strong>Important Notice.</strong> The information provided by the IATA Travel Centre is for guidance purposes. Travellers are responsible for holding valid travel documents for their entire journey. The final decision on boarding rests with the airline, and the final decision on entry rests with the immigration authorities of the country concerned.</div>

    <section class="section features">
      <div><span class="fi">${icon('passport')}</span><h4>Visa Required?</h4><p>Applications for a range of destinations may be submitted through our Visa section.</p><a class="link-arrow" href="#/visa">Visa →</a></div>
      <div><span class="fi">${icon('shield')}</span><h4>Travel Insurance Required?</h4><p>Travel insurance, including cover that meets Schengen visa requirements, is available online.</p><a class="link-arrow" href="#/insurance">Travel Insurance →</a></div>
      <div><span class="fi">${icon('sparkle')}</span><h4>Planning a Whole Trip?</h4><p>Make your own tour: choose flights, hotels, excursions and transport, with the visa and insurance included.</p><a class="link-arrow" href="#/packages">Make Your Tour →</a></div>
    </section>
  </div>`;
}

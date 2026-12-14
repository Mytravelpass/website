// Public website only (copied into the build by scripts/build-demo.js --public). Not used by the iPhone/Android app or the server.
// Enquiry mode: until live booking and payment are connected, every booking
// step ends here. The traveller's details are sent to the travel desk on WhatsApp
// (or by email); nothing is stored on this website.
import { icon } from '../icons.js';
import { api } from '../api.js';
import { $, esc, toast, crumbs } from '../ui.js';

export const DESK = { whatsapp: '923335639369', phoneLabel: '+92 333 5639369', email: 'connect@mytravelpasss.com' };

const CABINS = { economy: 'Economy', premium_economy: 'Premium Economy', business: 'Business', first: 'First' };
const LABELS = {
  origin: 'From', destination: 'To', departDate: 'Departure', returnDate: 'Return', adults: 'Adults', children: 'Children',
  infants: 'Infants', cabin: 'Class', city: 'City', checkIn: 'Check-in', checkOut: 'Check-out', rooms: 'Rooms', guests: 'Guests',
  budget: 'Budget per person (PKR)', startDate: 'Departure', nights: 'Nights', theme: 'Theme', region: 'Region',
  start: 'Cover starts', end: 'Cover ends', std: 'Travellers (up to 65)', sen: 'Travellers (66+)', plan: 'Plan',
};

// Turns the search the traveller made into readable lines
function rowsFrom(query) {
  const rows = [];
  for (const [k, v] of query.entries()) {
    if (v === '' || v == null || (/^(children|infants|sen)$/.test(k) && v === '0')) continue;
    if (k === 'legs') {
      try { JSON.parse(v).forEach((l, i) => rows.push([`Flight ${i + 1}`, `${l.origin} → ${l.destination}, ${l.date}`])); } catch {}
      continue;
    }
    rows.push([LABELS[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()), k === 'cabin' ? (CABINS[v] || v) : v]);
  }
  return rows;
}

function render(view, { kind, back, backLabel, title, rows = [], intro }) {
  view.innerHTML = `<div class="page narrow">
    ${crumbs([[backLabel, back], ['Request a Quotation']])}
    <div class="results-head"><a href="${back}" class="back" aria-label="Back">‹</a><div><h2>${esc(title)}</h2><small>Our travel desk will confirm availability and the final price</small></div></div>
    <div class="alert alert-info">${esc(intro || 'Online booking is opening soon. Send us your request and our travel desk will reply with confirmed options and prices.')}</div>
    ${rows.length ? `<div class="card"><h4>Your Request</h4>${rows.map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}</div>` : ''}
    <form id="enq" class="card" novalidate>
      <h4>Your Contact Details</h4>
      <div class="grid-2">
        <label class="field"><small>Full Name</small><input name="name" autocomplete="name" maxlength="80" required></label>
        <label class="field"><small>Mobile Number</small><input name="phone" type="tel" autocomplete="tel" maxlength="20" placeholder="03xx xxxxxxx" required></label>
      </div>
      <label class="field"><small>Anything else we should know? (optional)</small><textarea name="notes" rows="3" maxlength="600"></textarea></label>
      <button class="btn btn-primary btn-lg block" type="submit">${icon('chat', 'sm')} Send on WhatsApp</button>
      <p class="muted small mt center">Prefer email? <a id="enq-mail" href="#">Send by email instead</a> · Or call ${esc(DESK.phoneLabel)}</p>
    </form>
    <p class="muted small">Please do not send passport numbers or card details here. Our team will ask for documents securely when needed.</p>
  </div>`;

  const form = $('#enq', view);
  const message = () => {
    const f = Object.fromEntries(new FormData(form));
    return [`Assalam o Alaikum, I would like a quotation for: ${kind}.`, ...rows.map(([k, v]) => `${k}: ${v}`),
      `Name: ${f.name.trim()}`, `Mobile: ${f.phone.trim()}`, f.notes.trim() && `Notes: ${f.notes.trim()}`].filter(Boolean).join('\n');
  };
  const valid = () => {
    const missing = [...form.querySelectorAll('[required]')].find((el) => !el.value.trim());
    if (missing) { missing.focus(); toast('Please enter your name and mobile number.', 'error'); return false; }
    return true;
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!valid()) return;
    window.open(`https://wa.me/${DESK.whatsapp}?text=${encodeURIComponent(message())}`, '_blank', 'noopener');
  });
  $('#enq-mail', view).addEventListener('click', (e) => {
    e.preventDefault();
    if (!valid()) return;
    location.href = `mailto:${DESK.email}?subject=${encodeURIComponent(`Quotation request: ${kind}`)}&body=${encodeURIComponent(message())}`;
  });
}

export const flight = (view, _p, q) => render(view, { kind: 'Flight', back: '#/', backLabel: 'Flights', title: 'Flight Quotation', rows: rowsFrom(q) });
export const hotel = (view, _p, q) => render(view, { kind: 'Hotel', back: '#/hotels', backLabel: 'Hotels', title: 'Hotel Quotation', rows: rowsFrom(q) });
export const hotelRequest = (view) => render(view, { kind: 'Hotel', back: '#/hotels', backLabel: 'Hotels', title: 'Hotel Reservation Request', intro: 'Tell us the city, dates, number of rooms and guests, and any hotel you prefer. Our reservations desk will send you a quotation.' });
export const tourPackage = (view, _p, q) => render(view, { kind: 'Tour Package', back: '#/packages', backLabel: 'Tour Packages', title: 'Tour Package Quotation', rows: rowsFrom(q) });
export const insurance = (view, _p, q) => render(view, { kind: 'Travel Insurance', back: '#/insurance', backLabel: 'Travel Insurance', title: 'Travel Insurance Quotation', rows: rowsFrom(q) });

export async function visa(view, { id }) {
  let rows = [];
  try { const { product: p } = await api(`/api/visa/products/${encodeURIComponent(id)}`); rows = [['Country', p.country], ['Visa Type', p.visaType]]; } catch {}
  render(view, { kind: 'Visa', back: `#/visa/${encodeURIComponent(id)}`, backLabel: 'Visa Services', title: 'Visa Application Request', rows, intro: 'Send us your request and our visa desk will guide you on the documents and the next steps.' });
}

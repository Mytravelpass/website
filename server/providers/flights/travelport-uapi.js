'use strict';
/*
 * Travelport Universal API (uAPI, SOAP/XML) adapter.
 *
 * Flow:
 *   Search -> LowFareSearchReq        (AirService)
 *   Price  -> AirPriceReq             (AirService)
 *   Book   -> AirCreateReservationReq (AirService)   creates Universal Record + GDS PNR
 *   Ticket -> AirTicketingReq         (AirService)   needs ticketing rights on your branch
 *   Cancel -> UniversalRecordCancelReq (UniversalRecordService)
 *
 * Credentials: Universal API/uAPIxxxx username, password and Target Branch from your Travelport welcome letter.
 * Set TP_UAPI_ENDPOINT to your region's pre-production or production gateway.
 */
const crypto = require('crypto');
const config = require('../../config');
const { fetchWithTimeout } = require('../../lib/net');
const X = require('../../lib/xml');
const { carrierName } = require('./carriers');

const I = require('../../lib/integrations');
const c = new Proxy({}, { get: (_, k) => I.get('travelport_uapi')[k] }); // live values from Admin › Integrations / .env
const NS = new Proxy({}, { get: (_, k) => `http://www.travelport.com/schema/${{ air: 'air', com: 'common', univ: 'universal' }[k]}_${c.schemaVersion || 'v52_0'}` });

class ProviderError extends Error { constructor(msg, status = 502) { super(msg); this.status = status; } }

function ensureConfigured() {
  const missing = [['username', 'TP_UAPI_USERNAME'], ['password', 'TP_UAPI_PASSWORD'], ['targetBranch', 'TP_UAPI_TARGET_BRANCH']].filter(([k]) => !c[k]).map(([k]) => ({ username: 'Username', password: 'Password', targetBranch: 'Target Branch' }[k]));
  if (missing.length) throw new ProviderError(`Travelport Universal API is not configured. Add these in Admin › Integrations: ${missing.join(', ')}`, 503);
}

async function soap(service, bodyXml) {
  ensureConfigured();
  const envelope = `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Header/><soapenv:Body>${bodyXml}</soapenv:Body></soapenv:Envelope>`;
  const res = await fetchWithTimeout(`${c.endpoint.replace(/\/$/, '')}/${service}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      SOAPAction: '',
      Authorization: 'Basic ' + Buffer.from(`${c.username}:${c.password}`).toString('base64'),
      'Accept-Encoding': 'gzip',
    },
    body: envelope,
  }, service === 'AirService' ? 45000 : 30000, 'The airline system');
  const text = await res.text();
  const doc = X.parse(text);
  const fault = X.find(doc, 'Fault');
  if (fault || !res.ok) {
    const msg = X.find(fault || doc, 'faultstring')?.text || X.find(doc, 'Description')?.text || `Travelport error ${res.status}`;
    throw new ProviderError(msg.trim());
  }
  return { doc, text };
}

const pos = '<com:BillingPointOfSaleInfo OriginApplication="UAPI"/>';
const rootAttrs = () => `xmlns:air="${NS.air}" xmlns:com="${NS.com}" TargetBranch="${X.escape(c.targetBranch)}" TraceId="${crypto.randomUUID()}" AuthorizedBy="${X.escape(config.appName)}"`;
const money = (s) => { const m = /^([A-Z]{3})([\d.]+)/.exec(s || ''); return m ? { currency: m[1], amount: Number(m[2]) } : { currency: null, amount: 0 }; };

function passengersXml(q, withRefs) {
  const out = [];
  let n = 0;
  const add = (code, age) => { n += 1; out.push(`<com:SearchPassenger Code="${code}"${age ? ` Age="${age}"` : ''}${withRefs ? ` BookingTravelerRef="P${n}" Key="P${n}"` : ` BookingTravelerRef="P${n}"`}/>`); };
  for (let i = 0; i < q.adults; i++) add('ADT');
  for (let i = 0; i < q.children; i++) add('CNN', 8);
  for (let i = 0; i < q.infants; i++) add('INF', 1);
  return out.join('');
}

const CABIN = { Economy: 'Economy', PremiumEconomy: 'PremiumEconomy', Business: 'Business', First: 'First' };

// ---- Search ----
async function search(q) {
  const leg = (from, to, date) => `<air:SearchAirLeg><air:SearchOrigin><com:CityOrAirport Code="${from}" PreferCity="true"/></air:SearchOrigin><air:SearchDestination><com:CityOrAirport Code="${to}" PreferCity="true"/></air:SearchDestination><air:SearchDepTime PreferredTime="${date}"/><air:AirLegModifiers><air:PreferredCabins><com:CabinClass Type="${CABIN[q.cabin] || 'Economy'}"/></air:PreferredCabins></air:AirLegModifiers></air:SearchAirLeg>`;
  const body = `<air:LowFareSearchReq ${rootAttrs()} SolutionResult="true">${pos}${q.legs.map((l) => leg(l.origin, l.destination, l.date)).join('')}<air:AirSearchModifiers><air:PreferredProviders><com:Provider Code="${c.provider}"/></air:PreferredProviders></air:AirSearchModifiers>${passengersXml(q, false)}<air:AirPricingModifiers CurrencyType="${config.currency}"/></air:LowFareSearchReq>`;
  const { doc } = await soap('AirService', body);
  return parseSearch(doc, q);
}

function segmentFrom(node, booking) {
  const a = node.attrs;
  const dep = (a.DepartureTime || '').slice(0, 16), arr = (a.ArrivalTime || '').slice(0, 16);
  return {
    carrier: a.Carrier, carrierName: carrierName(a.Carrier), flightNumber: `${a.Carrier}${a.FlightNumber}`,
    origin: a.Origin, destination: a.Destination, departAt: dep, arriveAt: arr,
    durationMin: Number(a.FlightTime || 0), cabin: booking?.CabinClass, bookingClass: booking?.BookingCode, aircraft: a.Equipment,
  };
}

function parseSearch(doc, q) {
  const segNodes = new Map(X.findAll(doc, 'AirSegment').filter((s) => s.attrs.Carrier).map((s) => [s.attrs.Key, s]));
  const fareInfos = new Map(X.findAll(doc, 'FareInfo').filter((f) => f.attrs.Key).map((f) => [f.attrs.Key, f]));
  const offers = [];
  for (const sol of X.findAll(doc, 'AirPricingSolution')) {
    const pinfo = X.kids(sol, 'AirPricingInfo')[0];
    const bookings = new Map(X.findAll(sol, 'BookingInfo').map((b) => [b.attrs.SegmentRef, b.attrs]));
    const journeys = X.kids(sol, 'Journey');
    const slices = [];
    const segAttrs = [];
    for (const j of journeys) {
      const refs = X.kids(j, 'AirSegmentRef').map((r) => r.attrs.Key);
      const segs = refs.map((k) => segNodes.get(k)).filter(Boolean);
      if (!segs.length) continue;
      const mapped = segs.map((s) => segmentFrom(s, bookings.get(s.attrs.Key)));
      segs.forEach((s, i) => segAttrs.push({ ...s.attrs, ClassOfService: bookings.get(s.attrs.Key)?.BookingCode, _connection: i < segs.length - 1 }));
      const first = mapped[0], last = mapped[mapped.length - 1];
      slices.push({
        origin: first.origin, destination: last.destination, departAt: first.departAt, arriveAt: last.arriveAt,
        // uAPI times carry UTC offsets, so this gives true door-to-door time including layovers
        durationMin: Math.round((Date.parse(segs[segs.length - 1].attrs.ArrivalTime) - Date.parse(segs[0].attrs.DepartureTime)) / 60000) || mapped.reduce((s, x) => s + x.durationMin, 0),
        stops: mapped.length - 1, segments: mapped,
      });
    }
    if (!slices.length) continue;
    const total = money(sol.attrs.TotalPrice);
    const base = money(sol.attrs.ApproximateBasePrice || sol.attrs.BasePrice);
    const taxes = money(sol.attrs.Taxes || sol.attrs.ApproximateTaxes);
    const firstBooking = X.findAll(sol, 'BookingInfo')[0];
    const fi = firstBooking && fareInfos.get(firstBooking.attrs.FareInfoRef);
    const weight = fi && X.find(fi, 'MaxWeight');
    const pieces = fi && X.find(fi, 'NumberOfPieces');
    offers.push({
      id: crypto.randomUUID(),
      provider: 'travelport_uapi',
      validatingCarrier: pinfo?.attrs.PlatingCarrier || slices[0].segments[0].carrier,
      price: { base: base.amount, taxes: taxes.amount, total: total.amount, currency: total.currency || config.currency },
      slices,
      baggage: weight?.attrs.Value ? `${weight.attrs.Value} ${String(weight.attrs.Unit || 'kg').toLowerCase().startsWith('k') ? 'kg' : weight.attrs.Unit}` : pieces?.text ? `${pieces.text} piece(s)` : undefined,
      refundable: pinfo ? pinfo.attrs.Refundable === 'true' : undefined,
      fareBrand: fi ? X.find(fi, 'Brand')?.attrs.Name : undefined,
      providerData: { segments: segAttrs, query: { adults: q.adults, children: q.children, infants: q.infants } },
    });
  }
  return offers.filter((o) => o.price.total > 0).sort((a, b) => a.price.total - b.price.total).slice(0, 60);
}

const SEG_ATTRS = ['Key', 'Group', 'Carrier', 'FlightNumber', 'Origin', 'Destination', 'DepartureTime', 'ArrivalTime', 'FlightTime', 'Distance', 'ETicketability', 'Equipment', 'ChangeOfPlane', 'ParticipantLevel', 'LinkAvailability', 'PolledAvailabilityOption', 'OptionalServicesIndicator', 'AvailabilitySource', 'AvailabilityDisplayType', 'ClassOfService'];
function segmentXml(s) {
  const attrs = SEG_ATTRS.filter((k) => s[k] != null).map((k) => `${k}="${X.escape(s[k])}"`).join(' ');
  return `<air:AirSegment ${attrs} ProviderCode="${c.provider}">${s._connection ? '<air:Connection/>' : ''}</air:AirSegment>`;
}

// ---- Price ----
async function price(offer) {
  const pd = offer.providerData;
  const body = `<air:AirPriceReq ${rootAttrs()}>${pos}<air:AirItinerary>${pd.segments.map(segmentXml).join('')}</air:AirItinerary><air:AirPricingModifiers CurrencyType="${config.currency}"/>${passengersXml(pd.query, true)}<air:AirPricingCommand/></air:AirPriceReq>`;
  const { doc } = await soap('AirService', body);
  const sol = X.find(X.find(doc, 'AirPriceResult') || doc, 'AirPricingSolution');
  if (!sol) return { ...offer, priceConfirmed: false };
  const itinSegs = X.kids(X.find(doc, 'AirItinerary'), 'AirSegment');
  // Build the AirPricingSolution XML to send back unchanged when booking, with full segments in place of refs.
  let solXml = sol.raw;
  for (const s of itinSegs) {
    solXml = solXml.replace(new RegExp(`<[\\w:]*AirSegmentRef\\s+Key="${s.attrs.Key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*/>`), s.raw);
  }
  const rootNode = X.find(doc, 'AirPriceRsp');
  const nsDecl = Object.entries(rootNode?.attrs || {}).filter(([k]) => k.startsWith('xmlns:')).map(([k, v]) => `${k}="${X.escape(v)}"`).join(' ');
  const total = money(sol.attrs.TotalPrice);
  return {
    ...offer,
    priceConfirmed: true,
    price: { base: money(sol.attrs.ApproximateBasePrice || sol.attrs.BasePrice).amount, taxes: money(sol.attrs.Taxes).amount, total: total.amount, currency: total.currency || offer.price.currency },
    providerData: { ...pd, pricedSolutionXml: solXml, nsDecl },
  };
}

// ---- Book ----
function docsDate(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  const mon = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.getUTCMonth()];
  return `${String(d.getUTCDate()).padStart(2, '0')}${mon}${String(d.getUTCFullYear()).slice(2)}`;
}

async function book({ offer, passengers, contact }) {
  if (!offer.providerData.pricedSolutionXml) offer = await price(offer);
  const pd = offer.providerData;
  const carrier = offer.validatingCarrier;
  const travelers = passengers.map((p, i) => {
    const type = p.type === 'child' ? 'CNN' : p.type === 'infant' ? 'INF' : 'ADT';
    const g = p.gender === 'F' ? 'F' : 'M';
    const docs = p.passportNumber
      ? `<com:SSR Type="DOCS" Status="HK" Carrier="${carrier}" FreeText="P/${p.passportCountry}/${X.escape(p.passportNumber)}/${p.nationality}/${docsDate(p.birthDate)}/${g}${type === 'INF' ? 'I' : ''}/${docsDate(p.passportExpiry)}/${X.escape(p.lastName.toUpperCase())}/${X.escape(p.firstName.toUpperCase())}"/>`
      : '';
    const contactXml = i === 0
      ? `${contact.phone ? `<com:PhoneNumber Number="${X.escape(String(contact.phone).replace(/[^\d]/g, ''))}" Type="Mobile"/>` : ''}${contact.email ? `<com:Email EmailID="${X.escape(contact.email)}"/>` : ''}`
      : '';
    return `<com:BookingTraveler Key="P${i + 1}" TravelerType="${type}" DOB="${p.birthDate}" Gender="${g}"><com:BookingTravelerName Prefix="${X.escape(p.title || '')}" First="${X.escape(p.firstName.toUpperCase())}" Last="${X.escape(p.lastName.toUpperCase())}"/>${contactXml}${docs}</com:BookingTraveler>`;
  }).join('');
  const ticketDate = new Date(Date.now() + 3600000).toISOString().slice(0, 19);
  const body = `<univ:AirCreateReservationReq xmlns:univ="${NS.univ}" ${rootAttrs()} ${pd.nsDecl || ''} RetainReservation="Both">${pos}${travelers}${pd.pricedSolutionXml}<com:ActionStatus Type="TAU" TicketDate="${ticketDate}" ProviderCode="${c.provider}"/></univ:AirCreateReservationReq>`;
  const { doc } = await soap('AirService', body);
  const ur = X.find(doc, 'UniversalRecord');
  const gds = X.find(doc, 'ProviderReservationInfo');
  const air = X.find(doc, 'AirReservation');
  if (!ur || !gds) {
    const msg = X.find(doc, 'ResponseMessage')?.text;
    throw new ProviderError(msg ? msg.trim() : 'Booking was not confirmed by Travelport');
  }
  return {
    pnr: gds.attrs.LocatorCode,
    timeLimit: X.find(doc, 'TicketingModifiers')?.attrs?.TicketDate || null,
    providerData: { universalRecord: ur.attrs.LocatorCode, urVersion: ur.attrs.Version, airReservation: air?.attrs.LocatorCode },
  };
}

// ---- Ticket ----
async function ticket({ booking }) {
  const pd = booking.provider_data || {};
  if (!pd.airReservation) throw new ProviderError('No air reservation locator stored on this booking', 400);
  const body = `<air:AirTicketingReq ${rootAttrs()}>${pos}<air:AirReservationLocatorCode>${X.escape(pd.airReservation)}</air:AirReservationLocatorCode></air:AirTicketingReq>`;
  const { doc } = await soap('AirService', body);
  const nums = X.findAll(doc, 'Ticket').map((t) => t.attrs.TicketNumber).filter(Boolean);
  if (!nums.length) {
    const msg = X.findAll(doc, 'TicketFailureInfo').map((f) => f.attrs.Message).filter(Boolean).join('; ');
    throw new ProviderError(msg || 'Ticketing failed');
  }
  return { ticketNumbers: nums };
}

// ---- Cancel ----
async function cancel({ booking }) {
  const pd = booking.provider_data || {};
  if (!pd.universalRecord) throw new ProviderError('No Universal Record locator stored on this booking', 400);
  const body = `<univ:UniversalRecordCancelReq xmlns:univ="${NS.univ}" xmlns:com="${NS.com}" TargetBranch="${X.escape(c.targetBranch)}" UniversalRecordLocatorCode="${X.escape(pd.universalRecord)}" Version="${X.escape(pd.urVersion || '0')}">${pos}</univ:UniversalRecordCancelReq>`;
  await soap('UniversalRecordService', body);
  return { cancelled: true };
}

// Connection test with uAPI's SystemService PingReq
async function ping() {
  const body = `<sys:PingReq xmlns:sys="http://www.travelport.com/schema/system_v32_0" xmlns:com="${NS.com}" TargetBranch="${X.escape(c.targetBranch)}" TraceId="${crypto.randomUUID()}">${pos}<sys:Payload>ping</sys:Payload></sys:PingReq>`;
  const { doc } = await soap('SystemService', body);
  if (!X.find(doc, 'PingRsp')) throw new ProviderError('Travelport answered, but not with a ping response. Check the endpoint.');
  return 'Connected to Travelport Universal API successfully.';
}

module.exports = { ping, name: 'travelport_uapi', label: 'Travelport Universal API', search, price, book, ticket, cancel, _parseSearch: parseSearch };

'use strict';
// Checks the Travelport response parsers against small sample responses.
// Run: npm test
process.env.DATA_DIR = require('path').join(require('os').tmpdir(), 'tp-test-' + process.pid);
const test = require('node:test');
const assert = require('node:assert');
const X = require('../server/lib/xml');
const uapi = require('../server/providers/flights/travelport-uapi');
const tpj = require('../server/providers/flights/travelport-json');

const q = { origin: 'KHI', destination: 'DXB', departDate: '2027-01-10', adults: 1, children: 0, infants: 0, cabin: 'Economy' };

test('uAPI LowFareSearch response is parsed into offers', () => {
  const xml = `<SOAP:Envelope xmlns:SOAP="http://schemas.xmlsoap.org/soap/envelope/"><SOAP:Body>
  <air:LowFareSearchRsp xmlns:air="http://www.travelport.com/schema/air_v52_0" CurrencyType="PKR">
   <air:FlightDetailsList/>
   <air:AirSegmentList>
    <air:AirSegment Key="S1" Group="0" Carrier="EK" FlightNumber="601" Origin="KHI" Destination="DXB" DepartureTime="2027-01-10T04:25:00.000+05:00" ArrivalTime="2027-01-10T05:35:00.000+04:00" FlightTime="130" Equipment="77W"/>
   </air:AirSegmentList>
   <air:FareInfoList><air:FareInfo Key="F1" FareBasis="TLOWPK"><air:BaggageAllowance><air:MaxWeight Value="30" Unit="Kilograms"/></air:BaggageAllowance><air:Brand Name="Economy Saver"/></air:FareInfo></air:FareInfoList>
   <air:AirPricingSolution Key="P1" TotalPrice="PKR85000" ApproximateBasePrice="PKR60000" Taxes="PKR25000">
    <air:Journey TravelTime="P0DT2H10M0S"><air:AirSegmentRef Key="S1"/></air:Journey>
    <air:AirPricingInfo Key="I1" PlatingCarrier="EK" Refundable="true"><air:BookingInfo BookingCode="T" CabinClass="Economy" FareInfoRef="F1" SegmentRef="S1"/></air:AirPricingInfo>
   </air:AirPricingSolution>
  </air:LowFareSearchRsp></SOAP:Body></SOAP:Envelope>`;
  const offers = uapi._parseSearch(X.parse(xml), q);
  assert.equal(offers.length, 1);
  const o = offers[0];
  assert.equal(o.price.total, 85000);
  assert.equal(o.price.currency, 'PKR');
  assert.equal(o.slices[0].segments[0].flightNumber, 'EK601');
  assert.equal(o.slices[0].durationMin, 130);
  assert.equal(o.baggage, '30 kg');
  assert.equal(o.refundable, true);
  assert.equal(o.providerData.segments[0].ClassOfService, 'T');
});

test('Travelport JSON search response is parsed into offers', () => {
  const data = { CatalogProductOfferingsResponse: {
    CatalogProductOfferings: { Identifier: { value: 'cat-123' }, CatalogProductOffering: [
      { id: 'o1', sequence: 1, Departure: 'KHI', Arrival: 'DXB', ProductBrandOptions: [{ flightRefs: ['s1'], ProductBrandOffering: [
        { Brand: { BrandRef: 'b1' }, Product: [{ productRef: 'p1' }], Price: { TotalPrice: 91000, Base: 70000, TotalTaxes: 21000, CurrencyCode: { value: 'PKR' } } },
        { Brand: { BrandRef: 'b1' }, Product: [{ productRef: 'p2' }], Price: { TotalPrice: 99000, Base: 78000, TotalTaxes: 21000, CurrencyCode: { value: 'PKR' } } },
      ] }] },
    ] },
    ReferenceList: [
      { '@type': 'ReferenceListFlight', Flight: [{ id: 's1', carrier: 'FZ', number: '332', duration: 'PT2H15M', equipment: '7M8', Departure: { location: 'KHI', date: '2027-01-10', time: '06:00:00' }, Arrival: { location: 'DXB', date: '2027-01-10', time: '07:15:00' } }] },
      { '@type': 'ReferenceListProduct', Product: [{ id: 'p1', PassengerFlight: [{ FlightProduct: [{ classOfService: 'O', cabin: 'Economy' }] }], FlightSegment: [{ Flight: { FlightRef: 's1' } }] }] },
      { '@type': 'ReferenceListBrand', Brand: [{ id: 'b1', name: 'Value' }] },
    ],
  } };
  const offers = tpj._parseSearch(data, q);
  assert.equal(offers.length, 1);
  assert.equal(offers[0].price.total, 91000);
  assert.equal(offers[0].slices[0].segments[0].flightNumber, 'FZ332');
  assert.equal(offers[0].slices[0].durationMin, 135);
  assert.deepEqual(offers[0].providerData, { catalogId: 'cat-123', selections: [{ offeringId: 'o1', productIds: ['p1'] }] });
});

test('XML parser keeps raw element text for re-sending', () => {
  const d = X.parse('<a:Root xmlns:a="x"><a:Item Key="1">v &amp; w</a:Item><a:Item Key="2"/></a:Root>');
  const items = X.findAll(d, 'Item');
  assert.equal(items.length, 2);
  assert.equal(items[0].text, 'v & w');
  assert.equal(items[1].raw, '<a:Item Key="2"/>');
});

test('Travelport JSON multi-city (3 flights) combines one option per flight', () => {
  const fl = (id, c, n, from, to, date) => ({ id, carrier: c, number: n, duration: 'PT2H0M', Departure: { location: from, date, time: '08:00:00' }, Arrival: { location: to, date, time: '10:00:00' } });
  const offering = (id, seq, flightRef, productRef, price, combo) => ({ id, sequence: seq, ProductBrandOptions: [{ flightRefs: [flightRef], ProductBrandOffering: [{ Brand: { BrandRef: 'b1' }, Product: [{ productRef }], CombinabilityCode: [combo], Price: { TotalPrice: price, Base: price - 100, TotalTaxes: 100, CurrencyCode: { value: 'PKR' } } }] }] });
  const data = { CatalogProductOfferingsResponse: {
    CatalogProductOfferings: { Identifier: { value: 'cat-mc' }, CatalogProductOffering: [
      offering('o1', 1, 's1', 'p1', 30000, 'A'), offering('o2', 2, 's2', 'p2', 20000, 'A'), offering('o3', 2, 's2', 'p3', 15000, 'B'), offering('o4', 3, 's3', 'p4', 25000, 'A'),
    ] },
    ReferenceList: [
      { '@type': 'ReferenceListFlight', Flight: [fl('s1', 'EK', '601', 'KHI', 'DXB', '2027-01-10'), fl('s2', 'TK', '761', 'DXB', 'IST', '2027-01-15'), fl('s3', 'PK', '714', 'IST', 'KHI', '2027-01-20')] },
      { '@type': 'ReferenceListProduct', Product: ['p1', 'p2', 'p3', 'p4'].map((id) => ({ id, PassengerFlight: [{ FlightProduct: [{ classOfService: 'Y', cabin: 'Economy' }] }] })) },
      { '@type': 'ReferenceListBrand', Brand: [{ id: 'b1', name: 'Value' }] },
    ],
  } };
  const legs = [{ origin: 'KHI', destination: 'DXB', date: '2027-01-10' }, { origin: 'DXB', destination: 'IST', date: '2027-01-15' }, { origin: 'IST', destination: 'KHI', date: '2027-01-20' }];
  const offers = tpj._parseSearch(data, { ...q, legs });
  assert.equal(offers.length, 1);
  assert.equal(offers[0].slices.length, 3);
  assert.deepEqual(offers[0].slices.map((s) => s.origin), ['KHI', 'DXB', 'IST']);
  assert.equal(offers[0].price.total, 75000); // 30000 + 20000 (combinable "A", not the cheaper "B") + 25000
  assert.deepEqual(offers[0].providerData.selections.map((s) => s.offeringId), ['o1', 'o2', 'o4']);
});

test('Stored integration secrets are encrypted and decrypt back', () => {
  const I = require('../server/lib/integrations');
  const enc = I._encrypt('sk_live_123456');
  assert.ok(enc.startsWith('enc:') && !enc.includes('sk_live'));
  assert.equal(I._decrypt(enc), 'sk_live_123456');
});

test('Duffel offers are parsed into the app format', () => {
  const duffel = require('../server/providers/flights/duffel');
  const seg = (from, to, dep, arr, fn) => ({ origin: { iata_code: from }, destination: { iata_code: to }, departing_at: dep, arriving_at: arr, duration: 'PT3H10M', marketing_carrier: { iata_code: 'TG', name: 'Thai Airways' }, marketing_carrier_flight_number: fn, aircraft: { name: 'Boeing 777' }, passengers: [{ cabin_class: 'economy', baggages: [{ type: 'checked', quantity: 2 }] }] });
  const offer = {
    id: 'off_123', total_amount: '410.50', tax_amount: '120.50', base_amount: '290.00', total_currency: 'USD', owner: { iata_code: 'TG' },
    passengers: [{ id: 'pas_1', type: 'adult' }], payment_requirements: { requires_instant_payment: false }, conditions: { refund_before_departure: { allowed: true } },
    slices: [{ duration: 'PT3H10M', segments: [seg('KHI', 'BKK', '2027-01-10T23:00:00', '2027-01-11T06:10:00', '342')] }],
  };
  const out = duffel._parseOffers([offer], { ...q, legs: [{ origin: 'KHI', destination: 'BKK', date: '2027-01-10' }] });
  assert.equal(out.length, 1);
  assert.equal(out[0].provider, 'duffel');
  assert.equal(out[0].price.total, 410.5);
  assert.equal(out[0].price.currency, 'USD');
  assert.equal(out[0].slices[0].segments[0].flightNumber, 'TG342');
  assert.equal(out[0].baggage, '2 checked bags');
  assert.equal(out[0].providerData.offerId, 'off_123');
});

test('Sources are merged: same flight keeps the cheaper fare, foreign fares convert at admin rates', () => {
  const F = require('../server/providers/flights');
  const I = require('../server/lib/integrations');
  const mk = (provider, fn, total, currency) => ({ provider, price: { base: total, taxes: 0, total, currency }, slices: [{ segments: [{ flightNumber: fn, departAt: '2027-01-10T08:00' }] }] });
  const merged = F._merge([[mk('travelport_json', 'EK601', 90000, 'PKR'), mk('travelport_json', 'PK213', 70000, 'PKR')], [mk('duffel', 'EK601', 85000, 'PKR')]]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((o) => o.slices[0].segments[0].flightNumber === 'EK601').provider, 'duffel');
  I.save('fx', { rates: 'USD=280, GBP=355' });
  const conv = F._toAppCurrency(mk('duffel', 'TG342', 400, 'USD'));
  assert.equal(conv.price.currency, 'PKR');
  assert.equal(conv.price.total, 112000);
  assert.equal(conv.supplierPrice.total, 400);
});

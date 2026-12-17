'use strict';
// Admin > Accounts calculations (app/js/accounts-calc.js). Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const load = () => import(require('url').pathToFileURL(path.join(__dirname, '../app/js/accounts-calc.js')).href);

const sale = (o) => ({ type: 'Flight', ref: 'TPF-1', status: 'ticketed', date: '2026-12-10', currency: 'PKR', total: 115000, cost: 100000, ...o });

test('tax is worked out from inside a price that already includes it', async () => {
  const { taxOf } = await load();
  // 100,000 cost, 115,000 price: on the service charge the charge is 15,000 / 1.05 and the tax 5% of that
  assert.equal(taxOf(sale({}), { rate: 5, basis: 'margin' }), 714.29);
  // on the whole price: 115,000 x 5 / 105
  assert.equal(taxOf(sale({}), { rate: 5, basis: 'full' }), 5476.19);
  assert.equal(taxOf(sale({}), { rate: 0, basis: 'full' }), 0);
  // a sale with no recorded cost can only be taxed on the whole price
  assert.equal(taxOf(sale({ cost: null }), { rate: 5, basis: 'margin' }), 5476.19);
  // a loss-making sale has no service charge, so no tax on that basis
  assert.equal(taxOf(sale({ total: 90000 }), { rate: 5, basis: 'margin' }), 0);
});

test('only paid, ticketed or confirmed PKR sales count', async () => {
  const { counted } = await load();
  assert.ok(counted(sale({})));
  assert.ok(!counted(sale({ status: 'pending_payment' })));
  assert.ok(!counted(sale({ status: 'cancelled' })));
  assert.ok(!counted(sale({ currency: 'USD' })));
  assert.ok(counted(sale({ type: 'Hotel', status: 'confirmed' })));
});

test('monthly summary: sales, cost, tax, profit and what is owed', async () => {
  const { summary } = await load();
  const tax = { rate: 5, basis: 'margin' };
  const sales = [sale({ ref: 'A' }), sale({ ref: 'B', total: 230000, cost: 200000, date: '2026-12-20' }), sale({ ref: 'OLD', date: '2026-11-05' }),
    sale({ ref: 'T1', type: 'Tour', status: 'paid', cost: null, total: 50000 }), sale({ ref: 'X', status: 'cancelled' })];
  const payments = [{ kind: 'supplier', ref: 'A', amount: 100000 }, { kind: 'supplier', ref: 'B', amount: 50000 }, { kind: 'tax', ref: '2026-12', amount: 1000 }];
  const s = summary({ sales, payments, tax }, '2026-12');
  assert.equal(s.count, 3);
  assert.equal(s.revenue, 395000);
  assert.equal(s.cost, 300000);
  assert.equal(s.noCost, 1);
  assert.equal(s.taxDue, 4523.81); // 714.29 (A) + 1,428.57 (B) + 2,380.95 (the tour, taxed on its whole price)
  assert.equal(s.taxPaid, 1000);
  assert.equal(s.taxDueBy, '2027-01-15');
  assert.equal(s.profit, 345000 - 300000 - (714.29 + 1428.57));
  // owed: A is fully paid; B still owes 150,000; OLD (November) still owes its 100,000
  assert.deepEqual(s.ledger.map((h) => [h.supplier, h.tickets, h.cost, h.paid, h.balance]), [['Unassigned', 3, 400000, 150000, 250000]]);
  assert.equal(s.owedTotal, 250000);
  assert.equal(s.toPay, 250000 + s.taxLeft);
});

test('tax is due on the 15th of the next month, across a year end', async () => {
  const { taxDueDate } = await load();
  assert.equal(taxDueDate('2026-11'), '2026-12-15');
  assert.equal(taxDueDate('2026-12'), '2027-01-15');
});

test('CSV quotes values and lists the tax inside each price', async () => {
  const { csv } = await load();
  const out = csv([{ date: '2026-12-10', ref: 'A"B', type: 'Flight', status: 'paid', total: 115000, cost: null, tax: 5476.19 }]);
  assert.match(out, /^"Date","Reference"/);
  assert.match(out, /"A""B"/);
});

test('supplier accounts: every paid ticket adds its cost to its supplier, payments come off', async () => {
  const { summary } = await import('../app/js/accounts-calc.js');
  const mk = (ref, supplier, cost, status = 'ticketed') => ({ type: 'Flight', ref, status, date: '2026-12-10', currency: 'PKR', total: cost * 1.05, cost, supplier });
  const sales = [
    ...[1, 2, 3, 4, 5].map((n) => mk('M' + n, 'Mystifly', 200000)),           // 5 tickets, 1,000,000
    mk('J1', 'Jas Travel', 1200000), mk('J2', 'Jas Travel', 800000),          // 2 tickets, 2,000,000
    mk('X1', 'Mystifly', 90000, 'cancelled'),                                  // cancelled: not counted
  ];
  const tax = { rate: 5, basis: 'margin' };
  let s = summary({ sales, payments: [], tax }, '2026-12');
  assert.deepEqual(s.ledger.map((h) => [h.supplier, h.tickets, h.balance]), [['Jas Travel', 2, 2000000], ['Mystifly', 5, 1000000]]);
  assert.equal(s.owedTotal, 3000000);
  // a payment to the Jas Travel account, and one against a single Mystifly ticket
  const payments = [{ id: 1, kind: 'supplier_head', ref: 'Jas Travel', amount: 1500000 }, { id: 2, kind: 'supplier', ref: 'M1', amount: 200000 }];
  s = summary({ sales, payments, tax }, '2026-12');
  assert.deepEqual(s.ledger.map((h) => [h.supplier, h.paid, h.balance]), [['Mystifly', 200000, 800000], ['Jas Travel', 1500000, 500000]]);
  assert.equal(s.owedTotal, 1300000);
  // paying more than is owed leaves an advance, which does not reduce what is owed to others
  s = summary({ sales, payments: [{ id: 3, kind: 'supplier_head', ref: 'Jas Travel', amount: 2500000 }], tax }, '2026-12');
  assert.equal(s.ledger.find((h) => h.supplier === 'Jas Travel').balance, -500000);
  assert.equal(s.owedTotal, 1000000);
});

test('vendor invoices join the payables and every account has a statement with a running balance', async () => {
  const { summary, statementCsv } = await import('../app/js/accounts-calc.js');
  const sales = [{ type: 'Flight', ref: 'M1', status: 'ticketed', date: '2026-12-01', currency: 'PKR', total: 210000, cost: 200000, supplier: 'Mystifly' }];
  const bills = [{ ref: 'KPH-1', head: 'Print House (V-0009)', amount: 48500, currency: 'PKR', date: '2026-12-05', status: 'approved' }, { ref: 'USD-1', head: 'Print House (V-0009)', amount: 100, currency: 'USD', date: '2026-12-06', status: 'approved' }];
  const payments = [{ id: 1, kind: 'supplier_head', ref: 'Mystifly', amount: 50000, note: 'bank transfer', paid_at: '2026-12-10' }, { id: 2, kind: 'supplier', ref: 'M1', amount: 10000, paid_at: '2026-12-02' }];
  const s = summary({ sales, payments, tax: { rate: 5, basis: 'margin' }, bills }, '2026-12');
  assert.equal(s.owedTotal, 140000 + 48500, 'ticket cost less payments, plus the approved vendor invoice (USD invoice not counted)');
  const m = s.ledger.find((h) => h.supplier === 'Mystifly');
  assert.deepEqual(m.entries.map((e) => [e.what, e.balance]), [['Ticket', 200000], ['Payment', 190000], ['Payment', 140000]]);
  assert.ok(statementCsv(m).split('\r\n')[1].includes('Ticket'));
  assert.equal(s.ledger.find((h) => h.supplier.startsWith('Print House')).balance, 48500);
});

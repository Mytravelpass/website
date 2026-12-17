// Accounting calculations for Admin > Accounts. Pure functions (no screen, no server), shared by the app and the tests.
// Prices shown to customers include the Sindh sales tax, so the tax is worked out from inside the price:
//   service charge ("margin" basis):  charge = (price - cost) / (1 + rate), tax = charge x rate
//   whole price ("full" basis):       tax = price x rate / (1 + rate)
// Only PKR sales are counted. Cancelled, failed and unpaid bookings are left out.

export const COUNTED = {
  Flight: ['paid', 'ticketed'],
  Hotel: ['paid', 'confirmed'],
  Tour: ['paid', 'in_progress', 'confirmed', 'completed', 'visa_processing'],
};
const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function counted(sale) { return (COUNTED[sale.type] || []).includes(sale.status) && sale.currency === 'PKR'; }

// Tax inside one sale. A sale with no recorded cost can only be taxed on the whole price.
export function taxOf(sale, tax) {
  const rate = Number(tax.rate) / 100;
  if (!(rate > 0)) return 0;
  if (tax.basis === 'full' || sale.cost == null) return r2(sale.total * rate / (1 + rate));
  const charge = Math.max(0, sale.total - sale.cost) / (1 + rate);
  return r2(charge * rate);
}

export function monthOf(date) { return String(date || '').slice(0, 7); }

// The 15th of the month after `month` (YYYY-MM): when the return and payment are due.
export function taxDueDate(month) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 15));
  return d.toISOString().slice(0, 10);
}

export function summary({ sales, payments, tax, bills }, month) {
  const all = sales.filter(counted);
  const inMonth = all.filter((s) => monthOf(s.date) === month);
  let revenue = 0, cost = 0, taxDue = 0, noCost = 0;
  for (const s of inMonth) {
    revenue += s.total;
    taxDue += taxOf(s, tax);
    if (s.cost == null) noCost += 1; else cost += s.cost;
  }
  const costed = inMonth.filter((s) => s.cost != null);
  const costedRevenue = costed.reduce((a, s) => a + s.total, 0);
  const costedTax = costed.reduce((a, s) => a + taxOf(s, tax), 0);
  const profit = costedRevenue - cost - costedTax;       // profit before income tax, on sales whose cost is known
  const taxPaid = payments.filter((p) => p.kind === 'tax' && p.ref === month).reduce((a, p) => a + p.amount, 0);
  const paidFor = (ref) => payments.filter((p) => p.kind === 'supplier' && p.ref === ref).reduce((a, p) => a + p.amount, 0);
  // Supplier accounts ("heads"): each paid ticket or hotel adds its cost to the supplier it was bought from (Mystifly, Jas Travel...),
  // and each approved vendor invoice adds its amount to that vendor's account, from any month. Payments recorded against one booking,
  // or against the account as a whole, come off the balance. Every account keeps a dated statement with a running balance.
  const heads = new Map();
  const head = (name) => { if (!heads.has(name)) heads.set(name, { supplier: name, tickets: 0, cost: 0, paid: 0, sales: [], entries: [] }); return heads.get(name); };
  for (const x of all.filter((v) => v.cost != null && v.cost > 0)) {
    const h = head(x.supplier || 'Unassigned'); h.tickets += 1; h.cost += x.cost; h.sales.push(x);
    h.entries.push({ date: x.date, ref: x.ref, what: x.type === 'Hotel' ? 'Hotel' : x.type === 'Tour' ? 'Tour' : 'Ticket', debit: x.cost, credit: 0 });
    for (const p of payments.filter((q) => q.kind === 'supplier' && q.ref === x.ref)) { h.paid += p.amount; h.entries.push({ date: p.paid_at || x.date, ref: x.ref, what: 'Payment', note: p.note || '', debit: 0, credit: p.amount }); }
  }
  for (const b of (bills || []).filter((v) => v.currency === 'PKR')) {
    const h = head(b.head); h.tickets += 1; h.cost += b.amount;
    h.entries.push({ date: b.date, ref: b.ref, what: 'Invoice', debit: b.amount, credit: 0 });
  }
  for (const p of payments.filter((x) => x.kind === 'supplier_head')) { const h = head(p.ref); h.paid += p.amount; h.entries.push({ date: p.paid_at || '', ref: '', what: 'Payment', note: p.note || '', debit: 0, credit: p.amount }); }
  const ledger = [...heads.values()].map((h) => {
    let run = 0;
    const entries = h.entries.sort((a, b) => String(a.date).localeCompare(String(b.date)) || (b.debit > 0) - (a.debit > 0)).map((e) => { run = r2(run + e.debit - e.credit); return { ...e, balance: run }; });
    return { ...h, cost: r2(h.cost), paid: r2(h.paid), balance: r2(h.cost - h.paid), entries, sales: h.sales.sort((a, b) => a.date.localeCompare(b.date)) };
  }).sort((a, b) => b.balance - a.balance || a.supplier.localeCompare(b.supplier));
  const owedTotal = ledger.reduce((a, h) => a + Math.max(0, h.balance), 0);
  return {
    month, count: inMonth.length, revenue: r2(revenue), cost: r2(cost), taxDue: r2(taxDue), taxPaid: r2(taxPaid),
    taxLeft: r2(Math.max(0, taxDue - taxPaid)), taxDueBy: taxDueDate(month), profit: r2(profit), noCost,
    ledger, owedTotal: r2(owedTotal), toPay: r2(owedTotal + Math.max(0, taxDue - taxPaid)),
    otherCurrency: sales.filter((s) => s.currency !== 'PKR' && (COUNTED[s.type] || []).includes(s.status)).length,
    rows: inMonth.sort((a, b) => a.date.localeCompare(b.date)).map((s) => ({ ...s, tax: taxOf(s, tax) })),
  };
}

export function monthsOf(sales) {
  const set = new Set(sales.filter(counted).map((s) => monthOf(s.date)).filter(Boolean));
  set.add(new Date().toISOString().slice(0, 7));
  return [...set].sort().reverse();
}

export function csv(rows) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Date', 'Reference', 'Type', 'Status', 'Customer paid', 'Supplier cost', 'Sales tax inside price'];
  return [head, ...rows.map((s) => [s.date, s.ref, s.type, s.status, s.total, s.cost ?? '', s.tax])].map((r) => r.map(q).join(',')).join('\r\n');
}

// One supplier's statement as CSV: every cost and payment in date order with a running balance.
export function statementCsv(h) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Date', 'Reference', 'Entry', 'Note', 'Cost added', 'Paid', 'Balance'];
  return [head, ...h.entries.map((e) => [e.date, e.ref, e.what, e.note || '', e.debit || '', e.credit || '', e.balance])].map((r) => r.map(q).join(',')).join('\r\n');
}

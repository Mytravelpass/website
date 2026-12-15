'use strict';
// Admin › Finance: company-level accounting on top of the service tables.
// Flights and hotels already carry base_amount (supplier cost) and markup_amount (our profit) per booking.
// Tour Packages, Visa Services and Travel Insurance don't price with a markup, so they get a cost_amount
// column (server/db.js) that staff fill in once the real supplier/government/insurer cost is known; until
// then that booking's profit is left out of the totals and counted under "cost not yet recorded" instead
// of silently being treated as pure profit.
const { one, all, run } = require('../db');
const { fail } = require('../lib/http');
const { requireStaff, requireAdmin } = require('../lib/auth');
const { str } = require('../lib/util');

function num(v, name, { min = 0 } = {}) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min) fail(400, `${name} must be a number${min === 0 ? ' of zero or more' : ''}.`);
  return Math.round(n * 100) / 100;
}

function ensureDefaultAccounts() {
  if (!one('SELECT COUNT(*) n FROM cash_accounts').n) {
    run(`INSERT INTO cash_accounts(name, opening_balance) VALUES ('Cash', 0)`);
    run(`INSERT INTO cash_accounts(name, opening_balance) VALUES ('Bank', 0)`);
  }
}

function accountBalance(id, opening) {
  const t = one(
    `SELECT COALESCE(SUM(CASE WHEN type IN ('income','investment','receivable_collection') THEN amount
                              WHEN type IN ('expense','payable_payment') THEN -amount ELSE 0 END), 0) s
     FROM cash_transactions WHERE account_id = ?`, id
  ).s;
  return Math.round((opening + t) * 100) / 100;
}

const ITEM_TABLE = { package: 'package_bookings', visa: 'visa_applications', insurance: 'insurance_policies' };

module.exports = (r) => {
  // ---- Profit & revenue summary across every service ----
  r.get('/api/admin/finance/summary', (ctx) => {
    requireStaff(ctx);
    ensureDefaultAccounts();

    const flights = one(`SELECT COUNT(*) n, COALESCE(SUM(total_amount),0) revenue, COALESCE(SUM(base_amount),0) cost
                          FROM bookings WHERE status IN ('paid','ticketed')`);
    const hotels = one(`SELECT COUNT(*) n, COALESCE(SUM(total_amount),0) revenue, COALESCE(SUM(base_amount),0) cost
                         FROM hotel_bookings WHERE status IN ('paid','confirmed')`);
    const packages = one(`SELECT COUNT(*) n, COALESCE(SUM(total_amount),0) revenue, COALESCE(SUM(cost_amount),0) cost,
                           SUM(CASE WHEN cost_amount IS NULL THEN 1 ELSE 0 END) pending
                           FROM package_bookings WHERE status IN ('paid','in_progress','confirmed','completed')`);
    const visa = one(`SELECT COUNT(*) n, COALESCE(SUM(amount),0) revenue, COALESCE(SUM(cost_amount),0) cost,
                       SUM(CASE WHEN cost_amount IS NULL THEN 1 ELSE 0 END) pending
                       FROM visa_applications WHERE status NOT IN ('awaiting_payment','payment_review','package_pending','rejected','cancelled')`);
    const insurance = one(`SELECT COUNT(*) n, COALESCE(SUM(amount),0) revenue, COALESCE(SUM(cost_amount),0) cost,
                            SUM(CASE WHEN cost_amount IS NULL THEN 1 ELSE 0 END) pending
                            FROM insurance_policies WHERE status IN ('paid','issued')`);

    const byCategory = [
      { category: 'Flights', bookings: flights.n, revenue: flights.revenue, cost: flights.cost, profit: flights.revenue - flights.cost, pendingCost: 0 },
      { category: 'Hotels', bookings: hotels.n, revenue: hotels.revenue, cost: hotels.cost, profit: hotels.revenue - hotels.cost, pendingCost: 0 },
      { category: 'Tour Packages', bookings: packages.n, revenue: packages.revenue, cost: packages.cost, profit: packages.revenue - packages.cost, pendingCost: packages.pending || 0 },
      { category: 'Visa Services', bookings: visa.n, revenue: visa.revenue, cost: visa.cost, profit: visa.revenue - visa.cost, pendingCost: visa.pending || 0 },
      { category: 'Travel Insurance', bookings: insurance.n, revenue: insurance.revenue, cost: insurance.cost, profit: insurance.revenue - insurance.cost, pendingCost: insurance.pending || 0 },
    ].map((c) => ({ ...c, revenue: Math.round(c.revenue * 100) / 100, cost: Math.round(c.cost * 100) / 100, profit: Math.round(c.profit * 100) / 100 }));

    const revenue = byCategory.reduce((s, c) => s + c.revenue, 0);
    const cost = byCategory.reduce((s, c) => s + c.cost, 0);

    const accounts = all('SELECT * FROM cash_accounts ORDER BY id').map((a) => ({ ...a, balance: accountBalance(a.id, a.opening_balance) }));
    const cashOnHand = accounts.reduce((s, a) => s + a.balance, 0);

    const totalInvestments = one('SELECT COALESCE(SUM(amount),0) s FROM investments').s;
    const payables = one(`SELECT COALESCE(SUM(amount),0) s, COUNT(*) n FROM payables WHERE status = 'pending'`);
    const receivables = one(`SELECT COALESCE(SUM(amount),0) s, COUNT(*) n FROM receivables WHERE status = 'pending'`);

    return {
      revenue: Math.round(revenue * 100) / 100,
      cost: Math.round(cost * 100) / 100,
      profit: Math.round((revenue - cost) * 100) / 100,
      byCategory,
      accounts,
      cashOnHand: Math.round(cashOnHand * 100) / 100,
      totalInvestments,
      payablesPending: { amount: payables.s, count: payables.n },
      receivablesPending: { amount: receivables.s, count: receivables.n },
    };
  });

  // ---- Record the real supplier/government/insurer cost for Packages, Visa and Insurance ----
  // (Flights and hotels already track this automatically via base_amount.)
  r.put('/api/admin/finance/cost/:itemType/:ref', (ctx) => {
    requireStaff(ctx);
    const table = ITEM_TABLE[ctx.params.itemType];
    if (!table) fail(400, 'Unknown item type');
    const row = one(`SELECT id FROM ${table} WHERE ref = ?`, ctx.params.ref) || fail(404, 'No record was found with this reference.');
    const cost = num(ctx.body.costAmount, 'Cost amount');
    run(`UPDATE ${table} SET cost_amount = ? WHERE id = ?`, cost, row.id);
    return { ok: true };
  });

  // ---- Vendors (airlines, agents, insurers, tour operators you pay) ----
  r.get('/api/admin/finance/vendors', (ctx) => { requireStaff(ctx); return { vendors: all('SELECT * FROM vendors ORDER BY name') }; });
  r.post('/api/admin/finance/vendors', (ctx) => {
    requireStaff(ctx);
    const name = str(ctx.body.name, 'Vendor name', { max: 200 });
    const category = str(ctx.body.category, 'Category', { required: false, max: 80 });
    const contact = str(ctx.body.contact, 'Contact', { required: false, max: 200 });
    const { lastInsertRowid } = run('INSERT INTO vendors(name, category, contact) VALUES (?,?,?)', name, category, contact);
    return { id: lastInsertRowid };
  });

  // ---- Payables: who we owe, and when ----
  r.get('/api/admin/finance/payables', (ctx) => {
    requireStaff(ctx);
    const status = ctx.query.get('status');
    const rows = all(
      `SELECT p.*, v.name AS vendorName FROM payables p JOIN vendors v ON v.id = p.vendor_id
       WHERE (? IS NULL OR p.status = ?) ORDER BY (p.status = 'paid'), (p.due_date IS NULL), p.due_date, p.id DESC`,
      status || null, status || null
    );
    return { payables: rows };
  });
  r.post('/api/admin/finance/payables', (ctx) => {
    requireStaff(ctx);
    const vendorId = Number(ctx.body.vendorId);
    if (!one('SELECT id FROM vendors WHERE id = ?', vendorId)) fail(400, 'Unknown vendor');
    const amount = num(ctx.body.amount, 'Amount', { min: 0.01 });
    const notes = str(ctx.body.notes, 'Notes', { required: false, max: 1000 });
    const { lastInsertRowid } = run('INSERT INTO payables(vendor_id, amount, due_date, notes) VALUES (?,?,?,?)', vendorId, amount, ctx.body.dueDate || null, notes);
    return { id: lastInsertRowid };
  });
  r.post('/api/admin/finance/payables/:id/pay', (ctx) => {
    requireStaff(ctx);
    const p = one('SELECT * FROM payables WHERE id = ?', ctx.params.id) || fail(404, 'Not found');
    if (p.status === 'paid') fail(400, 'Already marked paid');
    const accountId = Number(ctx.body.accountId);
    if (!one('SELECT id FROM cash_accounts WHERE id = ?', accountId)) fail(400, 'Unknown account');
    run(`UPDATE payables SET status = 'paid', paid_at = datetime('now'), paid_account_id = ? WHERE id = ?`, accountId, p.id);
    run(
      `INSERT INTO cash_transactions(account_id, type, amount, category, description, created_by) VALUES (?,?,?,?,?,?)`,
      accountId, 'payable_payment', p.amount, 'Vendor Payment', ctx.body.note || `Payable #${p.id} settled`, ctx.user.id
    );
    return { ok: true };
  });

  // ---- Receivables: who still owes us, and when ----
  r.get('/api/admin/finance/receivables', (ctx) => {
    requireStaff(ctx);
    const status = ctx.query.get('status');
    const rows = all(
      `SELECT re.*, u.name AS userName FROM receivables re LEFT JOIN users u ON u.id = re.user_id
       WHERE (? IS NULL OR re.status = ?) ORDER BY (re.status = 'collected'), (re.due_date IS NULL), re.due_date, re.id DESC`,
      status || null, status || null
    );
    return { receivables: rows.map((row) => ({ ...row, customerName: row.userName || row.customer_name })) };
  });
  r.post('/api/admin/finance/receivables', (ctx) => {
    requireStaff(ctx);
    const customerName = str(ctx.body.customerName, 'Customer name', { max: 200 });
    const amount = num(ctx.body.amount, 'Amount', { min: 0.01 });
    const notes = str(ctx.body.notes, 'Notes', { required: false, max: 1000 });
    const { lastInsertRowid } = run('INSERT INTO receivables(customer_name, amount, due_date, notes) VALUES (?,?,?,?)', customerName, amount, ctx.body.dueDate || null, notes);
    return { id: lastInsertRowid };
  });
  r.post('/api/admin/finance/receivables/:id/collect', (ctx) => {
    requireStaff(ctx);
    const re = one('SELECT * FROM receivables WHERE id = ?', ctx.params.id) || fail(404, 'Not found');
    if (re.status === 'collected') fail(400, 'Already marked collected');
    const accountId = Number(ctx.body.accountId);
    if (!one('SELECT id FROM cash_accounts WHERE id = ?', accountId)) fail(400, 'Unknown account');
    run(`UPDATE receivables SET status = 'collected', collected_at = datetime('now'), collected_account_id = ? WHERE id = ?`, accountId, re.id);
    run(
      `INSERT INTO cash_transactions(account_id, type, amount, category, description, created_by) VALUES (?,?,?,?,?,?)`,
      accountId, 'receivable_collection', re.amount, 'Customer Collection', ctx.body.note || `Receivable #${re.id} collected`, ctx.user.id
    );
    return { ok: true };
  });

  // ---- Investments ----
  r.get('/api/admin/finance/investments', (ctx) => { requireStaff(ctx); return { investments: all('SELECT * FROM investments ORDER BY id DESC') }; });
  r.post('/api/admin/finance/investments', (ctx) => {
    requireAdmin(ctx);
    const investorName = str(ctx.body.investorName, 'Investor name', { max: 200 });
    const amount = num(ctx.body.amount, 'Amount', { min: 0.01 });
    const notes = str(ctx.body.notes, 'Notes', { required: false, max: 1000 });
    const accountId = ctx.body.accountId ? Number(ctx.body.accountId) : null;
    if (accountId && !one('SELECT id FROM cash_accounts WHERE id = ?', accountId)) fail(400, 'Unknown account');
    const { lastInsertRowid } = run('INSERT INTO investments(investor_name, amount, account_id, notes) VALUES (?,?,?,?)', investorName, amount, accountId, notes);
    if (accountId) {
      run(
        `INSERT INTO cash_transactions(account_id, type, amount, category, description, created_by) VALUES (?,?,?,?,?,?)`,
        accountId, 'investment', amount, 'Investment', `Investment from ${investorName}`, ctx.user.id
      );
    }
    return { id: lastInsertRowid };
  });

  // ---- Cash accounts & manual ledger (office expenses, misc income not tied to a booking) ----
  r.get('/api/admin/finance/accounts', (ctx) => {
    requireStaff(ctx);
    ensureDefaultAccounts();
    return { accounts: all('SELECT * FROM cash_accounts ORDER BY id').map((a) => ({ ...a, balance: accountBalance(a.id, a.opening_balance) })) };
  });
  r.post('/api/admin/finance/accounts', (ctx) => {
    requireAdmin(ctx);
    const name = str(ctx.body.name, 'Account name', { max: 100 });
    const opening = num(ctx.body.openingBalance ?? 0, 'Opening balance');
    const { lastInsertRowid } = run('INSERT INTO cash_accounts(name, opening_balance) VALUES (?,?)', name, opening);
    return { id: lastInsertRowid };
  });

  r.get('/api/admin/finance/transactions', (ctx) => {
    requireStaff(ctx);
    const rows = all(
      `SELECT t.*, a.name AS accountName, u.name AS createdByName FROM cash_transactions t
       JOIN cash_accounts a ON a.id = t.account_id LEFT JOIN users u ON u.id = t.created_by
       ORDER BY t.id DESC LIMIT 300`
    );
    return { transactions: rows };
  });
  r.post('/api/admin/finance/transactions', (ctx) => {
    requireStaff(ctx);
    const accountId = Number(ctx.body.accountId);
    if (!one('SELECT id FROM cash_accounts WHERE id = ?', accountId)) fail(400, 'Unknown account');
    const type = ctx.body.type === 'expense' ? 'expense' : 'income';
    const amount = num(ctx.body.amount, 'Amount', { min: 0.01 });
    const category = str(ctx.body.category, 'Category', { required: false, max: 100 });
    const description = str(ctx.body.description, 'Description', { required: false, max: 1000 });
    const { lastInsertRowid } = run(
      'INSERT INTO cash_transactions(account_id, type, amount, category, description, created_by) VALUES (?,?,?,?,?,?)',
      accountId, type, amount, category, description, ctx.user.id
    );
    return { id: lastInsertRowid };
  });
};

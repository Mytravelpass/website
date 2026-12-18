import { icon } from '../icons.js';
// Staff/admin panel: bookings, visa files, payment verification, visa services, markup, users.
import { api, state, openFile, downloadFile } from '../api.js';
import { routeText, $, $$, esc, money, date, time, dateTime, toast, busy, loading, empty, badge, payBadge, formData, prepareUpload, confirmSheet, sheet, STATUS, statusLabel, stars } from '../ui.js';
import { go } from '../nav.js';
import { statusPill } from './vendor.js';
import { summary, monthsOf, csv, statementCsv } from '../accounts-calc.js';

const isStaff = () => ['staff', 'admin'].includes(state.user?.role);
const isAdmin = () => state.user?.role === 'admin';
function guard() { if (!state.user) { const e = new Error('Sign in'); e.status = 401; throw e; } if (!isStaff()) throw new Error('Staff access only'); }

const NAV = [['', 'Dashboard'], ['bookings', 'Flights'], ['hotels', 'Hotels'], ['packages', 'Tours'], ['visa', 'Visa files'], ['insurance', 'Insurance'], ['payments', 'Payments'], ['accounts', 'Accounts'], ['vendor-invoices', 'Vendor invoices'], ['products', 'Visa services'], ['plans', 'Insurance plans'], ['package-setup', 'Package setup'], ['partners', 'Partnerships'], ['partner-categories', 'Partner categories'], ['integrations', 'Integrations'], ['settings', 'Pricing'], ['users', 'Users'], ['system', 'System']];
// Who may open each part of Admin: an administrator, or a staff account an administrator gave that area (Admin > Users).
const may = (area) => isAdmin() || (state.user?.role === 'staff' && (state.user.permissions || []).includes(area));
const ACCESS = { bookings: 'bookings', hotels: 'hotels', packages: 'tours', visa: ['visa_visit', 'visa_student'], insurance: 'insurance', payments: 'payments', accounts: 'accounts', 'vendor-invoices': 'accounts', partners: 'content',
  products: 'admin', plans: 'admin', 'package-setup': 'admin', 'partner-categories': 'admin', integrations: 'admin', settings: 'admin', users: 'admin', system: 'admin' };
const allowed = (k) => { const r = ACCESS[k]; if (!r) return true; if (r === 'admin') return isAdmin(); return [].concat(r).some(may); };
function shell(active, inner) {
  return `<div class="page admin"><div class="admin-nav">${NAV.filter(([k]) => allowed(k)).map(([k, l]) => `<a href="#/admin${k ? '/' + k : ''}" class="${active === k ? 'active' : ''}">${l}</a>`).join('')}</div>${inner}</div>`;
}
const opts = (list, sel) => list.map((s) => `<option value="${s}" ${s === sel ? 'selected' : ''}>${esc(STATUS[s]?.[0] || s)}</option>`).join('');

export async function dashboard(view) {
  guard();
  view.innerHTML = shell('', loading());
  const s = await api('/api/admin/stats');
  view.innerHTML = shell('', `<h1 class="page-title">Dashboard</h1><p class="muted small">Flight source: ${esc(s.provider)} · Hotel source: ${esc(s.hotelProvider)}</p>
    <div class="stats">
      ${may('bookings') ? `<a class="stat" href="#/admin/bookings?status=paid"><strong>${s.bookings.awaitingTicket}</strong><span>Paid flights · need ticketing</span></a>` : ''}
      ${may('payments') ? `<a class="stat" href="#/admin/payments?status=review"><strong>${s.paymentsToReview}</strong><span>Payments to verify</span></a>` : ''}
      ${may('hotels') ? `<a class="stat" href="#/admin/hotels?status=quote_requested"><strong>${s.hotels.toQuote}</strong><span>Hotel requests · need quotation</span></a>` : ''}
      ${may('hotels') ? `<a class="stat" href="#/admin/hotels?status=paid"><strong>${s.hotels.toConfirm}</strong><span>Paid hotels · need confirmation</span></a>` : ''}
      ${may('tours') ? `<a class="stat" href="#/admin/packages?status=paid"><strong>${s.packages?.toConfirm ?? 0}</strong><span>Tours · need action</span></a>` : ''}
      ${may('insurance') ? `<a class="stat" href="#/admin/insurance?status=paid"><strong>${s.insurance.toIssue}</strong><span>Paid insurance · need policy</span></a>` : ''}
      ${may('visa_visit') || may('visa_student') ? `<a class="stat" href="#/admin/visa"><strong>${s.visa.open}</strong><span>Open visa files</span></a>
      <a class="stat" href="#/admin/visa"><strong>${s.visa.newToday}</strong><span>New visa files today</span></a>` : ''}
      ${isAdmin() ? `<a class="stat" href="#/admin/bookings"><strong>${s.bookings.total + s.hotels.total + s.insurance.total}</strong><span>Total bookings (all services)</span></a>` : ''}
      ${may('payments') || may('accounts') ? `<div class="stat"><strong>${s.revenue30d.map((r) => money(r.amount, r.currency)).join(' + ') || money(0)}</strong><span>Paid in last 30 days</span></div>` : ''}
    </div>`);
}

export async function section(view, { section: sec }, q) {
  guard();
  if (!allowed(sec)) throw new Error('Your account does not have access to this area.');
  const fn = { bookings, hotels, packages: packageOrders, 'package-setup': packageSetup, visa, insurance, payments, products, plans, partners: partnerApplications, 'partner-categories': partnerCategories, settings, users, integrations, system, accounts, 'vendor-invoices': vendorInvoices }[sec];
  if (!fn) return dashboard(view);
  return fn(view, q);
}

export async function item(view, { section: sec, ref }) {
  guard();
  if (!allowed(sec)) throw new Error('Your account does not have access to this area.');
  if (sec === 'bookings') return bookingItem(view, ref);
  if (sec === 'visa') return visaItem(view, ref);
  if (sec === 'products') return productItem(view, ref);
  if (sec === 'hotels') return hotelItem(view, ref);
  if (sec === 'insurance') return policyItem(view, ref);
  if (sec === 'plans') return planItem(view, ref);
  if (sec === 'packages') return packageOrder(view, ref);
  if (sec === 'package-setup') return destinationItem(view, ref);
  if (sec === 'partners') return partnerApplicationItem(view, ref);
  if (sec === 'partner-categories') return partnerCategoryItem(view, ref);
  return dashboard(view);
}

function filterBar(sec, statuses, q) {
  return `<form class="filters" id="filters"><input class="input" name="q" placeholder="Search ref, PNR, name, email" value="${esc(q.get('q') || '')}">
    <select class="input" name="status"><option value="">All statuses</option>${opts(statuses, q.get('status'))}</select><button class="btn btn-ghost">Filter</button></form>`;
}
function bindFilters(view, sec) {
  $('#filters', view)?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = formData(e.target);
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    go(`/admin/${sec}${p.toString() ? '?' + p : ''}`);
  });
}

// ---------- Bookings ----------
async function bookings(view, q) {
  view.innerHTML = shell('bookings', loading());
  const p = new URLSearchParams(); if (q.get('status')) p.set('status', q.get('status')); if (q.get('q')) p.set('q', q.get('q'));
  const { bookings: rows } = await api(`/api/admin/bookings?${p}`);
  view.innerHTML = shell('bookings', `<h1 class="page-title">Flight bookings</h1>${filterBar('bookings', ['pending_payment', 'payment_review', 'paid', 'ticketed', 'cancelled', 'failed'], q)}
    <div class="table-wrap"><table class="table"><thead><tr><th>Ref / PNR</th><th>Route</th><th>Travel</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead><tbody>
    ${rows.map((b) => { const s0 = b.offer.slices[0]; return `<tr data-href="#/admin/bookings/${b.ref}"><td><strong>${esc(b.ref)}</strong><br><small>${esc(b.pnr || '')}</small></td><td>${esc(routeText(b.offer.slices))}</td><td>${date(s0.departAt)}</td><td>${esc(b.customer?.name || '')}<br><small>${esc(b.customer?.email || '')}</small></td><td>${money(b.total, b.currency)}</td><td>${badge(b.status)}</td></tr>`; }).join('')}
    </tbody></table>${rows.length ? '' : empty('No bookings', 'Nothing matches this filter.')}</div>`);
  bindFilters(view, 'bookings');
  $$('tr[data-href]', view).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
}

async function bookingItem(view, ref) {
  view.innerHTML = shell('bookings', loading());
  const { booking: b, payments: pays } = await api(`/api/admin/bookings/${encodeURIComponent(ref)}`);
  view.innerHTML = shell('bookings', `<div class="results-head"><a class="back" href="#/admin/bookings">‹</a><div><h2>${esc(b.ref)} · PNR ${esc(b.pnr || '—')}</h2><small>${esc(b.provider)} · ${dateTime(b.createdAt)}</small></div>${badge(b.status)}</div>
    <div class="grid-2 admin-grid">
      <div>
        ${b.offer.slices.map((sl) => `<div class="card"><h4>${esc(sl.origin)} → ${esc(sl.destination)} · ${date(sl.departAt)}</h4>${sl.segments.map((g) => `<div class="kv"><span>${esc(g.flightNumber)} ${esc(g.origin)}–${esc(g.destination)}</span><span>${time(g.departAt)}–${time(g.arriveAt)} · ${esc(g.bookingClass || '')}</span></div>`).join('')}</div>`).join('')}
        <div class="card"><h4>Passengers</h4>${b.passengers.map((p) => `<div class="pax-line"><strong>${esc(p.title)} ${esc(p.firstName)} ${esc(p.lastName)}</strong> <small>${esc(p.type)} · ${esc(p.gender)} · DOB ${esc(p.birthDate)}</small>${p.passportNumber ? `<br><small>Passport ${esc(p.passportNumber)} (${esc(p.passportCountry)}) exp ${esc(p.passportExpiry)}</small>` : ''}</div>`).join('')}
          <h4 class="mt">Contact</h4><p class="small">${esc(b.contact.name)} · ${esc(b.contact.phone)} · ${esc(b.contact.email)}</p></div>
      </div>
      <div>
        <div class="card"><h4>Money</h4><div class="kv"><span>Supplier fare</span><span>${money(b.baseAmount, b.currency)}</span></div><div class="kv"><span>Markup</span><span>${money(b.markupAmount, b.currency)}</span></div><div class="kv total"><span>Customer paid</span><span>${money(b.total, b.currency)}</span></div>
          ${pays.map((p) => `<div class="kv"><span>${esc(p.method)} · ${esc(p.ref)}${p.details?.transactionId ? `<br><small>TID ${esc(p.details.transactionId)}</small>` : ''}</span><span>${payBadge(p.status)}</span></div>`).join('')}</div>
        <form class="card" id="upd"><h4>Update booking</h4>
          ${b.status === 'paid' ? '<button type="button" class="btn btn-primary block" id="ticket">Issue tickets via Travelport</button><p class="muted small">Or issue in Smartpoint and enter ticket numbers below.</p>' : ''}
          <label class="field"><small>Status</small><select name="status">${opts(['pending_payment', 'payment_review', 'paid', 'ticketed', 'cancelled', 'failed'], b.status)}</select></label>
          <label class="field"><small>Ticket numbers (one per passenger, in order)</small><textarea name="tickets" rows="3">${esc(b.ticketNumbers.join('\n'))}</textarea></label>
          <label class="field"><small>Internal notes</small><textarea name="adminNotes" rows="3">${esc(b.adminNotes || '')}</textarea></label>
          <button class="btn btn-primary block">Save</button>
          ${b.status !== 'cancelled' ? '<button type="button" class="btn btn-ghost block mt danger" id="cxl">Cancel booking</button>' : ''}
        </form>
      </div>
    </div>`);
  $('#upd', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    await busy(e.submitter, async () => {
      try { await api(`/api/admin/bookings/${b.ref}`, { method: 'PATCH', body: { status: f.status, adminNotes: f.adminNotes, ticketNumbers: f.tickets.split(/[\s,]+/).filter(Boolean) } }); toast('Saved', 'success'); bookingItem(view, ref); }
      catch (err) { toast(err.message, 'error'); }
    });
  });
  $('#ticket', view)?.addEventListener('click', async (e) => {
    await busy(e.currentTarget, async () => { try { await api(`/api/admin/bookings/${b.ref}/ticket`, { method: 'POST' }); toast('Tickets issued', 'success'); bookingItem(view, ref); } catch (err) { toast(err.message, 'error'); } });
  });
  $('#cxl', view)?.addEventListener('click', async (e) => {
    if (!(await confirmSheet(`Cancel ${b.ref}? This also cancels the PNR in Travelport when possible. Refunds are handled separately.`, { ok: 'Cancel booking', danger: true }))) return;
    await busy(e.target, async () => { try { await api(`/api/admin/bookings/${b.ref}/cancel`, { method: 'POST', body: {} }); toast('Cancelled'); bookingItem(view, ref); } catch (err) { toast(err.message, 'error'); } });
  });
}

// ---------- Visa ----------
const VISA_STATUSES = ['awaiting_payment', 'payment_review', 'package_pending', 'submitted', 'in_review', 'documents_required', 'processing', 'approved', 'rejected', 'cancelled'];
async function visa(view, q) {
  view.innerHTML = shell('visa', loading());
  const p = new URLSearchParams(); if (q.get('status')) p.set('status', q.get('status')); if (q.get('q')) p.set('q', q.get('q'));
  const { applications: rows } = await api(`/api/admin/visa?${p}`);
  view.innerHTML = shell('visa', `<h1 class="page-title">Visa files</h1>${filterBar('visa', VISA_STATUSES, q)}
    <div class="table-wrap"><table class="table"><thead><tr><th>Ref</th><th>Visa</th><th>Applicant</th><th>Travel</th><th>Created</th><th>Status</th></tr></thead><tbody>
    ${rows.map((a) => `<tr data-href="#/admin/visa/${a.ref}"><td><strong>${esc(a.ref)}</strong></td><td><span class="cc">${esc(a.product?.countryCode || '')}</span>${esc(a.product?.country || '')}<br><small>${esc(a.product?.visaType || '')}</small></td><td>${esc(a.applicant.fullName)}<br><small>${esc(a.applicant.phone)}</small></td><td>${date(a.travel.travelDate)}</td><td><small>${dateTime(a.createdAt)}</small></td><td>${badge(a.status)}</td></tr>`).join('')}
    </tbody></table>${rows.length ? '' : empty('No visa files', 'Nothing matches this filter.')}</div>`);
  bindFilters(view, 'visa');
  $$('tr[data-href]', view).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
}

async function visaItem(view, ref) {
  view.innerHTML = shell('visa', loading());
  const { application: a } = await api(`/api/admin/visa/${encodeURIComponent(ref)}`);
  const ap = a.applicant;
  view.innerHTML = shell('visa', `<div class="results-head"><a class="back" href="#/admin/visa">‹</a><div><h2>${esc(a.ref)} · ${esc(a.product?.country || '')}</h2><small>${esc(a.product?.visaType || '')}</small></div>${badge(a.status)}</div>
    ${a.packageRef ? `<div class="alert alert-info">Part of tour <a href="#/admin/packages/${esc(a.packageRef)}">${esc(a.packageRef)}</a>. The visa fee is paid with the package.</div>` : ''}
    <div class="grid-2 admin-grid">
      <div>
        <div class="card"><h4>Applicant</h4>
          ${[['Name', ap.fullName], ['Gender', ap.gender], ['Date of birth', ap.birthDate], ['Nationality', ap.nationality], ['Passport', `${ap.passportNumber} · exp ${ap.passportExpiry}`], ['Occupation', ap.occupation], ['Phone', ap.phone], ['Email', ap.email], ['City', ap.city], ['Travel date', a.travel.travelDate], ['Purpose', a.travel.purpose], ['Notes', a.travel.notes]].filter(([, v]) => v).map(([k, v]) => `<div class="kv"><span>${k}</span><span>${esc(v)}</span></div>`).join('')}</div>
        <div class="card"><h4>Documents (${a.documents.length})</h4>${a.documents.map((d) => `<button class="doc" data-open="${d.id}">${icon('doc', 'sm')} ${esc(d.doc_type.replace(/_/g, ' '))} — ${esc(d.filename)}<small>${d.uploaded_by} · ${Math.round(d.size / 1024)} KB · ${dateTime(d.created_at)}</small></button>`).join('') || '<p class="muted small">No documents yet.</p>'}
          <label class="btn btn-ghost btn-sm mt upload">Attach file for customer (e.g. issued visa)<input type="file" id="staff-up" accept="image/*,application/pdf" hidden></label></div>
      </div>
      <div>
        <form class="card" id="vupd"><h4>Update status</h4>
          <label class="field"><small>Status</small><select name="status">${opts(VISA_STATUSES, a.status)}</select></label>
          <label class="field"><small>Message to customer (optional)</small><textarea name="message" rows="3" placeholder="e.g. Please upload a clearer passport scan"></textarea></label>
          <button class="btn btn-primary block">Update & notify</button></form>
        <div class="card"><h4>Payments</h4>${a.payments.map((p) => `<div class="kv"><span>${esc(p.method)} · ${money(p.amount, p.currency)}${p.details?.transactionId ? `<br><small>TID ${esc(p.details.transactionId)}</small>` : ''}</span><span>${payBadge(p.status)}</span></div>`).join('') || '<p class="muted small">None</p>'}</div>
        <div class="card"><h4>Messages</h4><div class="messages">${a.messages.map((m) => `<div class="msg ${m.author_role !== 'customer' ? 'me' : ''}"><p>${esc(m.body)}</p><small>${esc(m.author_name || m.author_role)} · ${dateTime(m.created_at)}</small></div>`).join('') || '<p class="muted small">No messages</p>'}</div>
          <form id="vmsg" class="row gap mt"><input class="input grow" name="body" placeholder="Reply to customer…" required><button class="btn btn-primary">Send</button></form></div>
      </div>
    </div>`);
  $$('[data-open]', view).forEach((b) => { b.onclick = () => openFile(`/api/visa/documents/${b.dataset.open}`).catch((e) => toast(e.message, 'error')); });
  $('#vupd', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    await busy(e.submitter, async () => { try { await api(`/api/admin/visa/${a.ref}`, { method: 'PATCH', body: formData(e.target) }); toast('Updated', 'success'); visaItem(view, ref); } catch (err) { toast(err.message, 'error'); } });
  });
  $('#vmsg', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    await busy(e.submitter, async () => { try { await api(`/api/admin/visa/${a.ref}/messages`, { method: 'POST', body: formData(e.target) }); visaItem(view, ref); } catch (err) { toast(err.message, 'error'); } });
  });
  $('#staff-up', view).addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try { const up = await prepareUpload(file); await api(`/api/admin/visa/${a.ref}/documents`, { method: 'POST', body: { docType: 'issued_visa', ...up } }); toast('File attached', 'success'); visaItem(view, ref); }
    catch (err) { toast(err.message, 'error'); }
  });
}

// ---------- Payments ----------
async function payments(view, q) {
  view.innerHTML = shell('payments', loading());
  const status = q.get('status') || 'review';
  const { payments: rows } = await api(`/api/admin/payments?status=${encodeURIComponent(status === 'all' ? '' : status)}`);
  view.innerHTML = shell('payments', `<h1 class="page-title">Payments</h1>
    <div class="chips">${[['review', 'To verify'], ['pending', 'Pending'], ['paid', 'Paid'], ['failed', 'Failed'], ['all', 'All']].map(([k, l]) => `<a class="chip ${status === k ? 'active' : ''}" href="#/admin/payments?status=${k}">${l}</a>`).join('')}</div>
    ${rows.map((p) => `<div class="card pay-row"><div><strong>${money(p.amount, p.currency)}</strong> · ${esc(p.method.replace('_', ' '))} ${payBadge(p.status)}<br>
      <small>${esc(p.ref)} · ${p.itemType} <a href="#/admin/${{ booking: 'bookings', visa: 'visa', hotel: 'hotels', insurance: 'insurance' }[p.itemType] || 'payments'}/${esc(p.itemRef)}">${esc(p.itemRef)}</a> · ${esc(p.customer?.name || '')} · ${dateTime(p.createdAt)}</small>
      ${p.details?.transactionId ? `<br><small>TID <strong>${esc(p.details.transactionId)}</strong>${p.details.paidFrom ? ' from ' + esc(p.details.paidFrom) : ''}</small>` : ''}</div>
      <div class="row gap">${p.details?.slip ? `<button class="btn btn-ghost btn-sm" data-slip="${p.ref}">Slip</button>` : ''}
      ${['review', 'pending'].includes(p.status) ? `<button class="btn btn-primary btn-sm" data-approve="${p.ref}">Approve</button><button class="btn btn-ghost btn-sm danger" data-reject="${p.ref}">Reject</button>` : ''}</div></div>`).join('') || empty('Nothing here', 'No payments with this status.')}`);
  view.addEventListener('click', async function h(e) {
    const b = e.target.closest('[data-approve],[data-reject],[data-slip]'); if (!b) return;
    if (b.dataset.slip) return openFile(`/api/admin/payments/${b.dataset.slip}/slip`).catch((err) => toast(err.message, 'error'));
    const ref = b.dataset.approve || b.dataset.reject;
    if (b.dataset.approve && !(await confirmSheet(`Confirm you received payment ${ref} in your account?`, { ok: 'Yes, approve' }))) return;
    await busy(b, async () => {
      try { await api(`/api/admin/payments/${ref}/${b.dataset.approve ? 'approve' : 'reject'}`, { method: 'POST' }); toast('Done', 'success'); view.removeEventListener('click', h); payments(view, q); }
      catch (err) { toast(err.message, 'error'); }
    });
  });
}

// ---------- Visa services ----------
async function products(view) {
  view.innerHTML = shell('products', loading());
  const { products: rows } = await api('/api/admin/visa-products');
  view.innerHTML = shell('products', `<div class="row between"><h1 class="page-title">Visa</h1>${isAdmin() ? '<a class="btn btn-primary btn-sm" href="#/admin/products/new">+ Add visa</a>' : ''}</div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Country</th><th>Visa</th><th>Processing</th><th>Fee</th><th>Docs</th><th>Shown</th></tr></thead><tbody>
    ${rows.map((p) => `<tr data-href="#/admin/products/${p.id}"><td><span class="cc">${esc(p.countryCode)}</span>${esc(p.country)}</td><td>${esc(p.visaType)}</td><td>${esc(p.processingDays || '')}</td><td>${money(p.fee, p.currency)}</td><td>${p.requirements.length}</td><td>${p.active ? '✓' : '—'}</td></tr>`).join('')}</tbody></table></div>`);
  $$('tr[data-href]', view).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
}

// Visa documents as editable text:
//   Passport (Bio-Data Page)
//   - Valid for at least six months …
//   Invitation Letter (if applicable)
//   - …
const OPTIONAL_RE = /\s*\((if applicable|optional)\)\s*$/i;
function docsToText(reqs = []) {
  return reqs.map((r) => [r.label + (r.required ? '' : ' (if applicable)'), ...(r.details || []).map((d) => `- ${d}`)].join('\n')).join('\n\n');
}
function textToDocs(text, previous = []) {
  const docs = [];
  text.split('\n').forEach((raw) => {
    const line = raw.trim();
    if (!line) return;
    const detail = /^[-•*]\s*/.test(line);
    if (detail && docs.length) { docs[docs.length - 1].details.push(line.replace(/^[-•*]\s*/, '')); return; }
    const label = line.replace(/^[-•*]\s*/, '').replace(OPTIONAL_RE, '');
    const old = previous.find((r) => r.label.toLowerCase() === label.toLowerCase());
    docs.push({ key: old?.key, label, required: !OPTIONAL_RE.test(line), details: [] });
  });
  return docs;
}

async function productItem(view, id) {
  const isNew = id === 'new';
  let p = { country: '', countryCode: '', flag: '', visaType: '', processingDays: '', validity: '', stay: '', fee: 0, currency: state.config?.currency || 'PKR', requirements: [], notes: [], description: '', active: true, sort: 0 };
  if (!isNew) p = (await api('/api/admin/visa-products')).products.find((x) => String(x.id) === String(id)) || p;
  view.innerHTML = shell('products', `<div class="results-head"><a class="back" href="#/admin/products">‹</a><div><h2>${isNew ? 'New visa service' : esc(p.country + ' · ' + p.visaType)}</h2></div></div>
    <form class="card" id="pform">
      <div class="grid-3"><label class="field"><small>Country</small><input name="country" value="${esc(p.country)}" required></label>
      <label class="field"><small>Country code (2 letters)</small><input name="countryCode" value="${esc(p.countryCode)}" maxlength="2" required></label>
      <input type="hidden" name="flag" value="${esc(p.flag || '')}"></div>
      <label class="field"><small>Visa type</small><input name="visaType" value="${esc(p.visaType)}" required></label>
      <div class="grid-3"><label class="field"><small>Processing time</small><input name="processingDays" value="${esc(p.processingDays || '')}"></label>
      <label class="field"><small>Validity</small><input name="validity" value="${esc(p.validity || '')}"></label>
      <label class="field"><small>Stay</small><input name="stay" value="${esc(p.stay || '')}"></label></div>
      <div class="grid-3"><label class="field"><small>Fee (customer pays)</small><input name="fee" type="number" min="0" step="1" value="${p.fee}" required></label>
      <label class="field"><small>Currency</small><input name="currency" value="${esc(p.currency)}" maxlength="3"></label>
      <label class="field"><small>Sort order</small><input name="sort" type="number" value="${p.sort || 0}"></label></div>
      <label class="field"><small>Required documents</small><textarea name="requirements" rows="18" spellcheck="true">${esc(docsToText(p.requirements))}</textarea>
        <span class="help">Write each document name on its own line, followed by its details on lines starting with "- ". Add "(if applicable)" after a document name when it is not needed by every applicant.</span></label>
      <label class="field"><small>Important information (one point per line)</small><textarea name="notes" rows="5">${esc((p.notes || []).join('\n'))}</textarea></label>
      <label class="field"><small>Description shown to customers</small><textarea name="description" rows="3">${esc(p.description || '')}</textarea></label>
      <label class="check"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Show in app</label>
      ${isAdmin() ? '<button class="btn btn-primary block mt">Save</button>' : '<p class="muted small">Only admins can edit visa entries.</p>'}
    </form>`);
  $('#pform', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    const body = { ...f, countryCode: f.countryCode.toUpperCase(), currency: f.currency.toUpperCase(), fee: Number(f.fee), sort: Number(f.sort), active: e.target.active.checked,
      requirements: textToDocs(f.requirements, p.requirements), notes: f.notes.split('\n').map((l) => l.trim()).filter(Boolean) };
    await busy(e.submitter, async () => {
      try { await api(isNew ? '/api/admin/visa-products' : `/api/admin/visa-products/${p.id}`, { method: isNew ? 'POST' : 'PUT', body }); toast('Saved', 'success'); go('/admin/products'); }
      catch (err) { toast(err.message, 'error'); }
    });
  });
}

// ---------- Settings ----------
async function settings(view) {
  view.innerHTML = shell('settings', loading());
  const { markup, hotelMarkup } = await api('/api/admin/settings');
  view.innerHTML = shell('settings', `<h1 class="page-title">Settings</h1>
    <form class="card narrow-card" id="mk"><h4>Flight markup</h4><p class="muted small">Added on top of every Travelport fare. Customers see one total price.</p>
      <div class="grid-2"><label class="field"><small>Percent of fare (%)</small><input type="number" name="percent" min="0" max="50" step="0.1" value="${markup.percent}"></label>
      <label class="field"><small>Fixed amount per booking (${esc(state.config?.currency || '')})</small><input type="number" name="fixed" min="0" step="1" value="${markup.fixed}"></label></div>
      <h4 class="mt">Hotel markup</h4><p class="muted small">Added on top of every hotel supplier rate. Quotations for hotel requests are priced by staff directly.</p>
      <div class="grid-2"><label class="field"><small>Percent of rate (%)</small><input type="number" name="hpercent" min="0" max="50" step="0.1" value="${hotelMarkup.percent}"></label>
      <label class="field"><small>Fixed amount per booking (${esc(state.config?.currency || '')})</small><input type="number" name="hfixed" min="0" step="1" value="${hotelMarkup.fixed}"></label></div>
      <p class="muted small">Travel insurance premiums are set per plan under Insurance plans.</p>
      ${isAdmin() ? '<button class="btn btn-primary">Save markup</button>' : ''}</form>
    <div class="card narrow-card"><h4>Connections</h4><p class="small">Flight source: <strong>${esc(state.config?.flightProvider)}</strong><br>Hotel source: <strong>${esc(state.config?.hotelProvider)}</strong><br>Payment methods: <strong>${esc((state.config?.paymentMethods || []).map((m) => m.label).join(', '))}</strong></p>
    <p class="muted small">Supplier credentials and payment keys are set in Admin › Integrations (or the server's <code>.env</code> file), never in the customer app.</p></div>`);
  $('#mk', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    await busy(e.submitter, async () => { try { await api('/api/admin/settings', { method: 'PUT', body: { markup: { percent: Number(f.percent), fixed: Number(f.fixed) }, hotelMarkup: { percent: Number(f.hpercent), fixed: Number(f.hfixed) } } }); toast('Saved', 'success'); } catch (err) { toast(err.message, 'error'); } });
  });
}

// ---------- Accounts (administrators only) ----------
const pkr = (n) => money(n, 'PKR', { exact: true });
async function accounts(view, q) {
  if (!may('accounts')) throw new Error('Your account does not have access to this area.');
  view.innerHTML = shell('accounts', loading());
  const data = await api('/api/admin/accounts');
  const months = monthsOf(data.sales);
  const month = months.includes(q.get('month')) ? q.get('month') : months[0];
  const s = summary(data, month);
  const label = (m) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const basisText = data.tax.basis === 'full' ? 'the whole price' : 'our service charge (price minus supplier cost)';
  view.innerHTML = shell('accounts', `<h1 class="page-title">Accounts</h1>
    <p class="muted small">Calculations only. Nothing here is paid or filed for you. Prices already include the tax. Only PKR sales that are paid, ticketed or confirmed are counted.</p>
    <form class="filters" id="mf"><select class="input" name="month" aria-label="Month">${months.map((m) => `<option value="${m}" ${m === month ? 'selected' : ''}>${esc(label(m))}</option>`).join('')}</select>
      <button class="btn btn-ghost" type="button" id="csv">Download ${esc(label(month))} as CSV</button></form>
    <div class="stats">
      <div class="stat"><strong>${pkr(s.toPay)}</strong><span>We have to pay (suppliers + tax)</span></div>
      <div class="stat"><strong>${pkr(s.revenue)}</strong><span>Sales in ${esc(label(month))} · ${s.count} booking${s.count === 1 ? '' : 's'}</span></div>
      <div class="stat"><strong>${pkr(s.profit)}</strong><span>Profit after supplier cost and sales tax</span></div>
    </div>
    ${s.noCost ? `<p class="notice small">${s.noCost} sale${s.noCost === 1 ? ' has' : 's have'} no supplier cost recorded (tours), so ${s.noCost === 1 ? 'it is' : 'they are'} left out of profit and taxed on the whole price.</p>` : ''}
    ${s.otherCurrency ? `<p class="notice small">${s.otherCurrency} sale${s.otherCurrency === 1 ? '' : 's'} in other currencies ${s.otherCurrency === 1 ? 'is' : 'are'} not counted.</p>` : ''}
    <div class="mt">
      <div class="card"><h4>Sales tax for ${esc(label(month))}</h4>
        <p class="small">Tax inside this month's prices: <strong>${pkr(s.taxDue)}</strong><br>Already paid: <strong>${pkr(s.taxPaid)}</strong><br>Still to pay: <strong>${pkr(s.taxLeft)}</strong> by <strong>${esc(date(s.taxDueBy))}</strong></p>
        <form class="acct-pay" id="taxpay"><label class="field"><small>Amount paid (PKR)</small><input type="number" name="amount" min="1" step="1" value="${s.taxLeft || ''}" required></label>
          <button class="btn btn-primary btn-sm">Record tax payment</button></form>
        ${isAdmin() ? `<hr><form id="taxset"><h4>Tax setting</h4>
          <div class="grid-2"><label class="field"><small>Rate (%)</small><input type="number" name="rate" min="0" max="25" step="0.5" value="${data.tax.rate}"></label>
          <label class="field"><small>Tax applies to</small><select class="input" name="basis"><option value="margin" ${data.tax.basis === 'margin' ? 'selected' : ''}>Our service charge</option><option value="full" ${data.tax.basis === 'full' ? 'selected' : ''}>The whole price</option></select></label></div>
          <p class="muted small">Now applied to ${esc(basisText)}. Confirm the correct rate and basis with the Sindh Revenue Board or an accountant before relying on these numbers.</p>
          <button class="btn btn-ghost btn-sm">Save tax setting</button></form>` : ''}</div>
    </div>
    <div class="card mt"><h4>Owed to suppliers · ${pkr(s.owedTotal)}</h4>
        <p class="muted small">Each paid ticket or hotel adds its cost to the supplier it was bought from. Each approved vendor invoice adds to that vendor. What you pay comes off the balance. Open a Statement to see every entry.</p>
        <div class="table-wrap"><table class="table"><thead><tr><th>Supplier</th><th>Items</th><th>Cost</th><th>Paid</th><th>Balance</th><th></th></tr></thead><tbody>
        ${s.ledger.map((h) => `<tr><td><strong>${esc(h.supplier)}</strong></td><td>${h.tickets}</td><td>${pkr(h.cost)}</td><td>${pkr(h.paid)}</td><td><strong>${h.balance < 0 ? `${pkr(-h.balance)} advance` : pkr(h.balance)}</strong></td>
          <td><div class="row gap wrap"><button class="btn btn-ghost btn-sm" data-pay="${esc(h.supplier)}" data-amt="${Math.max(0, h.balance)}">Pay</button><button class="btn btn-ghost btn-sm" data-det="${esc(h.supplier)}">Statement</button></div></td></tr>`).join('')}
        </tbody></table>${s.ledger.length ? '' : empty('Nothing owed', 'Paid tickets and hotels appear here under their supplier.')}</div></div>
    <div class="card mt"><h4>Payments you have recorded</h4>
      <div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>For</th><th>Reference</th><th>Amount</th><th></th></tr></thead><tbody>
      ${data.payments.map((p) => `<tr><td><small>${esc(date(p.paid_at))}</small></td><td>${p.kind === 'tax' ? 'Sales tax' : p.kind === 'supplier_head' ? 'Supplier account' : 'Supplier booking'}</td><td>${esc(p.ref)}</td><td>${pkr(p.amount)}</td><td><button class="btn btn-ghost btn-sm" data-undo="${p.id}">Remove</button></td></tr>`).join('')}
      </tbody></table>${data.payments.length ? '' : empty('No payments recorded', 'Use Record payment or Record tax payment after you pay by hand.')}</div></div>
    <div class="card mt"><h4>Sales in ${esc(label(month))}</h4>
      <div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Ref</th><th>Type</th><th>Supplier</th><th>Customer paid</th><th>Supplier cost</th><th>Tax inside</th></tr></thead><tbody>
      ${s.rows.map((x) => `<tr><td><small>${esc(date(x.date))}</small></td><td>${esc(x.ref)}</td><td>${esc(x.type)}</td><td>${x.cost == null ? '<small class="muted">—</small>' : `<input class="input input-sm" list="sup-list" data-sup="${esc(x.ref)}" value="${esc(x.supplier)}" aria-label="Supplier for ${esc(x.ref)}">`}</td><td>${pkr(x.total)}</td><td>${x.cost == null ? '—' : pkr(x.cost)}</td><td>${pkr(x.tax)}</td></tr>`).join('')}
      </tbody></table><datalist id="sup-list">${[...new Set(data.sales.map((x) => x.supplier))].map((n) => `<option value="${esc(n)}">`).join('')}</datalist>${s.rows.length ? '' : empty('No sales this month', 'Paid and ticketed bookings appear here.')}</div></div>`);
  $('#mf', view).addEventListener('change', (e) => go(`/admin/accounts?month=${e.target.value}`));
  $('#csv', view).addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv(s.rows)], { type: 'text/csv' }));
    a.download = `sales-${month}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  const reload = () => accounts(view, new URLSearchParams({ month }));
  $('#taxpay', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    await busy(e.submitter, async () => { try { await api('/api/admin/accounts/payments', { method: 'POST', body: { kind: 'tax', ref: month, amount: Number(f.amount) } }); toast('Tax payment recorded'); reload(); } catch (err) { toast(err.message); } });
  });
  $('#taxset', view)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    await busy(e.submitter, async () => { try { await api('/api/admin/accounts/tax', { method: 'PUT', body: { rate: Number(f.rate), basis: f.basis } }); toast('Tax setting saved'); reload(); } catch (err) { toast(err.message); } });
  });
  $$('[data-pay]', view).forEach((b) => b.addEventListener('click', () => {
    const sh = sheet(`<h3>Payment to ${esc(b.dataset.pay)}</h3><form class="acct-pay"><label class="field"><small>Amount paid (PKR)</small><input type="number" name="amount" min="1" step="1" value="${b.dataset.amt || ''}" required autofocus></label>
      <label class="field"><small>Date paid</small><input type="date" name="paidAt" value="${new Date().toISOString().slice(0, 10)}" required></label>
      <label class="field"><small>Note (optional)</small><input name="note" maxlength="200" placeholder="e.g. bank transfer, cheque number"></label><button class="btn btn-primary block">Save payment</button></form>`);
    $('form', sh.el).addEventListener('submit', async (e) => {
      e.preventDefault(); const f = formData(e.target);
      try { await api('/api/admin/accounts/payments', { method: 'POST', body: { kind: 'supplier_head', ref: b.dataset.pay, amount: Number(f.amount), note: f.note, paidAt: f.paidAt } }); sh.close(); toast('Payment saved'); reload(); } catch (err) { toast(err.message); }
    });
  }));
  $$('[data-det]', view).forEach((b) => b.addEventListener('click', () => {
    const h = s.ledger.find((x) => x.supplier === b.dataset.det);
    const n = (v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
    const d = (v) => new Date(v + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const sh = sheet(`<div class="statement"><h3>${esc(h.supplier)}</h3><p class="muted small">Statement in PKR · ${h.balance < 0 ? `paid in advance <strong>${n(-h.balance)}</strong>` : `we owe <strong>${n(h.balance)}</strong>`}</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Entry</th><th>Cost</th><th>Paid</th><th>Balance</th></tr></thead><tbody>
      ${h.entries.map((e) => `<tr><td>${e.date ? esc(d(e.date)) : ''}</td><td>${esc(e.what)}${e.ref ? ` ${esc(e.ref)}` : ''}${e.note ? `<br><small class="muted">${esc(e.note)}</small>` : ''}</td><td>${e.debit ? n(e.debit) : ''}</td><td>${e.credit ? n(e.credit) : ''}</td><td><strong>${n(e.balance)}</strong></td></tr>`).join('')}</tbody></table></div>
      <div class="row gap wrap no-print"><button class="btn btn-ghost btn-sm" data-dl>Download CSV</button><button class="btn btn-ghost btn-sm" data-print>Print</button></div></div>`);
    $('[data-dl]', sh.el).onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([statementCsv(h)], { type: 'text/csv' })); a.download = `statement-${h.supplier.replace(/[^\w]+/g, '-')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    $('[data-print]', sh.el).onclick = () => window.print();
  }));
  $$('[data-sup]', view).forEach((inp) => inp.addEventListener('change', async () => {
    try { await api('/api/admin/accounts/supplier', { method: 'PUT', body: { ref: inp.dataset.sup, supplier: inp.value } }); toast('Supplier updated'); reload(); } catch (err) { toast(err.message); }
  }));
  $$('[data-undo]', view).forEach((b) => b.addEventListener('click', async () => {
    await busy(b, async () => { try { await api(`/api/admin/accounts/payments/${b.dataset.undo}`, { method: 'DELETE' }); toast('Payment removed'); reload(); } catch (err) { toast(err.message); } });
  }));
}

// ---------- Users ----------
async function users(view, q) {
  if (!isAdmin()) throw new Error('Admin access only');
  view.innerHTML = shell('users', loading());
  const [{ users: rows }, { areas }] = await Promise.all([api(`/api/admin/users${q.get('q') ? '?q=' + encodeURIComponent(q.get('q')) : ''}`), api('/api/admin/areas')]);
  const areaBox = (u) => `<details class="areas"><summary>${(u.permissions || []).length ? esc((u.permissions || []).map((a) => areas.find((x) => x.id === a)?.label || a).join(', ')) : 'No areas yet'}</summary>
    <form data-areas="${u.id}">${areas.map((a) => `<label class="check"><input type="checkbox" name="area" value="${a.id}" ${(u.permissions || []).includes(a.id) ? 'checked' : ''}> ${esc(a.label)}</label>`).join('')}
    <button class="btn btn-ghost btn-sm" type="submit">Save areas</button></form></details>`;
  view.innerHTML = shell('users', `<h1 class="page-title">Users</h1><form class="filters" id="uf"><input class="input" name="q" placeholder="Search name or email" value="${esc(q.get('q') || '')}"><button class="btn btn-ghost">Search</button></form>
    <p class="muted small">Staff see only the areas ticked for them: for example one person for Visit visas, one for Student visas, and an accountant with Accounts and Payments. A staff account with no areas sees nothing. Accounts, Payments and the setup pages stay closed unless ticked or you are an administrator.</p>
    <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th>Role</th><th>Areas</th></tr></thead><tbody>
    ${rows.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.phone || '')}</td><td><small>${dateTime(u.created_at)}</small></td><td>${u.id === state.user.id ? esc(u.role) : `<select class="input input-sm" data-role="${u.id}">${['customer', 'staff', 'admin', 'vendor'].map((r) => `<option ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select>`}</td><td>${u.role === 'staff' ? areaBox(u) : u.role === 'admin' ? '<small>Everything</small>' : '<small>—</small>'}</td></tr>`).join('')}</tbody></table></div>`);
  $('#uf', view).addEventListener('submit', (e) => { e.preventDefault(); const v = e.target.q.value.trim(); go(`/admin/users${v ? '?q=' + encodeURIComponent(v) : ''}`); });
  $$('[data-role]', view).forEach((s) => s.addEventListener('change', async () => {
    try { await api(`/api/admin/users/${s.dataset.role}`, { method: 'PATCH', body: { role: s.value } }); toast('Role updated', 'success'); users(view, q); } catch (e) { toast(e.message, 'error'); }
  }));
  $$('[data-areas]', view).forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const list = $$('input[name=area]:checked', f).map((c) => c.value);
    await busy(e.submitter, async () => { try { await api(`/api/admin/users/${f.dataset.areas}/areas`, { method: 'PUT', body: { areas: list } }); toast('Areas saved', 'success'); users(view, q); } catch (err) { toast(err.message, 'error'); } });
  }));
}

// ---------- Vendor invoices (accountants) ----------
async function vendorInvoices(view, q) {
  const st = q.get('status') || '';
  view.innerHTML = shell('vendor-invoices', loading());
  const { invoices } = await api(`/api/admin/vendor-invoices${st ? '?status=' + encodeURIComponent(st) : ''}`);
  view.innerHTML = shell('vendor-invoices', `<h1 class="page-title">Vendor invoices</h1>
    <p class="muted small">Scanned invoices uploaded by vendors from their own portal. Approve an invoice, reject it with a reason the vendor will see, or mark it paid once you have paid it. Nothing is paid from here.</p>
    <div class="row gap wrap">${[['', 'All'], ['submitted', 'Waiting'], ['approved', 'Approved'], ['paid', 'Paid'], ['rejected', 'Rejected']].map(([k, l]) => `<a class="btn btn-sm ${st === k ? 'btn-primary' : 'btn-ghost'}" href="#/admin/vendor-invoices${k ? '?status=' + k : ''}">${l}</a>`).join('')}</div>
    ${invoices.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Vendor</th><th>Invoice</th><th>Amount</th><th>Uploaded</th><th>Status</th><th>Action</th></tr></thead><tbody>
    ${invoices.map((i) => `<tr><td><strong>${esc(i.vendorId)}</strong><br><small>${esc(i.vendorName)}</small></td><td>${esc(i.invoiceNo)}${i.note ? `<br><small class="muted">${esc(i.note)}</small>` : ''}</td>
      <td>${money(i.amount, i.currency, { exact: true })}</td><td><small>${dateTime(i.createdAt)}</small></td><td>${statusPill(i.status)}${i.reviewNote ? `<br><small class="muted">${esc(i.reviewNote)}</small>` : ''}</td>
      <td><div class="row gap wrap"><button class="btn btn-ghost btn-sm" data-view="${i.id}">View</button>
      ${i.status === 'submitted' ? `<button class="btn btn-ghost btn-sm" data-set="approved" data-id="${i.id}">Approve</button><button class="btn btn-ghost btn-sm" data-set="rejected" data-id="${i.id}">Reject</button>` : ''}
      ${i.status === 'approved' ? `<button class="btn btn-ghost btn-sm" data-set="paid" data-id="${i.id}">Mark paid</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : empty('No invoices', 'Vendor uploads will appear here.')}`);
  $$('[data-view]', view).forEach((b) => { b.onclick = () => openFile(`/api/admin/vendor-invoices/${b.dataset.view}/file`).catch((e) => toast(e.message, 'error')); });
  $$('[data-set]', view).forEach((b) => b.addEventListener('click', async () => {
    const send = async (reviewNote) => { try { await api(`/api/admin/vendor-invoices/${b.dataset.id}/status`, { method: 'POST', body: { status: b.dataset.set, reviewNote } }); toast('Updated', 'success'); vendorInvoices(view, q); } catch (e) { toast(e.message, 'error'); } };
    if (b.dataset.set !== 'rejected') return send('');
    const sh = sheet(`<h3>Reject invoice</h3><form><label class="field"><small>Reason (the vendor will see this)</small><input name="why" required maxlength="300" autofocus></label><button class="btn btn-primary block">Reject invoice</button></form>`);
    $('form', sh.el).addEventListener('submit', async (e) => { e.preventDefault(); const why = e.target.why.value.trim(); if (!why) return; sh.close(); await send(why); });
  }));
}

// ---------- Integrations (admin) ----------
const GROUP_INTRO = {
  Flights: 'Connect your Travelport account. Switch "Flight content source" to go live.',
  Hotels: 'Connect a hotel supplier such as Hotelbeds. Hotel Reservation Requests (quotations by your staff) work without any supplier.',
  Payments: 'Choose how customers pay online: card or bank transfer.',
  Messaging: 'Send booking and visa updates to customers automatically.',
  Security: 'Protection that runs behind the scenes. Each one stays off until its keys are entered here.',
  Developers: 'Push events to any other system: CRM, accounting, Zapier or your own software.',
};

function sectionStatus(sec) {
  const required = sec.fields.filter((f) => !f.advanced && !f.optional && f.type !== 'select');
  const provider = sec.fields.find((f) => f.key === 'provider' && f.type === 'select');
  if (sec.id === 'flights' || sec.id === 'hotels') {
    const on = String(sec.fields[0].value || '').split(',').filter(Boolean);
    if (!on.length || (on.length === 1 && on[0] === 'mock')) return ['Demo mode', 'warn'];
    return on.includes('mock') ? [sec.id === 'hotels' ? 'Live + demo hotels' : 'Live + demo fares', 'warn'] : [`${on.length} source${on.length > 1 ? 's' : ''} live`, 'ok'];
  }
  if (sec.id === 'payments') return ['Active', 'ok'];
  if (provider && provider.value === 'none') return ['Off', 'muted'];
  // only values someone actually entered count (built-in defaults don't)
  const set = required.filter((f) => f.isSet && f.source !== 'default').length;
  if (sec.id === 'bank') { const placeholders = required.filter((f) => f.source === 'default').length; if (placeholders) return set ? ['Incomplete', 'warn'] : ['Using sample details', 'warn']; }
  if (!required.length || set === required.length) return ['Configured', 'ok'];
  return set ? ['Incomplete', 'warn'] : ['Not set up', 'muted'];
}

function fieldHtml(sec, f) {
  const id = `f-${sec.id}-${f.key}`;
  const src = f.source === 'env' ? `<span class="src">from .env</span>` : '';
  const help = f.help ? `<span class="help">${esc(f.help)}</span>` : '';
  if (f.type === 'select') return `<label class="field"><small>${esc(f.label)} ${src}</small><select id="${id}" name="${f.key}">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${v === f.value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>${help}</label>`;
  if (f.type === 'multi') {
    const on = String(f.value || '').split(',');
    return `<fieldset class="multi"><legend class="sr">${esc(f.label)}</legend>${f.options.map(([v, l]) => `<label class="check"><input type="checkbox" name="${f.key}" value="${esc(v)}" ${on.includes(v) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}${src}</fieldset>`;
  }
  if (f.type === 'secret') return `<label class="field"><small>${esc(f.label)} ${src}</small><input id="${id}" name="${f.key}" type="password" autocomplete="new-password" placeholder="${f.isSet ? `Saved (${esc(f.hint)}) — leave blank to keep` : 'Not set'}">${help}</label>`;
  return `<label class="field"><small>${esc(f.label)} ${src}</small><input id="${id}" name="${f.key}" value="${esc(f.value || '')}" autocomplete="off">${help}</label>`;
}

function sectionHtml(sec) {
  const [label, kind] = sectionStatus(sec);
  const basic = sec.fields.filter((f) => !f.advanced), adv = sec.fields.filter((f) => f.advanced);
  return `<form class="card integ" data-sec="${sec.id}" novalidate>
    <div class="integ-head"><span class="integ-ic">${icon(sec.icon || 'sliders')}</span><div class="grow"><h4>${esc(sec.title)}</h4><p class="muted small">${esc(sec.description)}</p></div><span class="badge badge-${kind}">${label}</span></div>
    <div class="grid-2">${basic.map((f) => fieldHtml(sec, f)).join('')}</div>
    ${adv.length ? `<details class="adv"><summary>Advanced</summary><div class="grid-2">${adv.map((f) => fieldHtml(sec, f)).join('')}</div></details>` : ''}
    ${sec.id === 'sms' && sec.testable ? '<label class="field"><small>Send test to (phone)</small><input name="__phone" type="tel" placeholder="With country code"></label>' : ''}
    <div class="row gap integ-actions"><button class="btn btn-primary btn-sm" type="submit">Save</button>${sec.testable ? '<button class="btn btn-ghost btn-sm" type="button" data-test>Test connection</button>' : ''}<span class="test-result small" aria-live="polite"></span></div>
  </form>`;
}

async function integrations(view) {
  if (!isAdmin()) throw new Error('Admin access only');
  view.innerHTML = shell('integrations', loading());
  let data = await api('/api/admin/integrations');
  const draw = () => {
    const groups = [...new Set(data.sections.map((x) => x.group))];
    view.innerHTML = shell('integrations', `<h1 class="page-title">Integrations</h1>
      <div class="card integ-summary"><div><small class="muted">Flights from</small><strong>${esc(data.activeFlights)}</strong></div><div><small class="muted">Payment methods live</small><strong>${esc(data.paymentMethods.join(', ') || 'None')}</strong></div></div>
      <p class="muted small">Keys and passwords are stored encrypted and never shown again after saving. Values marked "from .env" come from the server's settings file; saving here overrides them.</p>
      ${groups.map((g) => `<section class="section integ-group"><div class="section-head"><h2>${esc(g)}</h2></div><p class="muted">${esc(GROUP_INTRO[g] || '')}</p>${data.sections.filter((x) => x.group === g).map(sectionHtml).join('')}</section>`).join('')}`);
    $$('form.integ', view).forEach((form) => {
      const id = form.dataset.sec;
      const sec = data.sections.find((x) => x.id === id);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const values = {};
        for (const f of sec.fields) {
          if (f.type === 'multi') values[f.key] = $$(`input[name="${f.key}"]:checked`, form).map((c) => c.value);
          else { const el = form.elements[f.key]; if (el) values[f.key] = el.value; }
        }
        await busy(e.submitter, async () => {
          try { data = await api(`/api/admin/integrations/${id}`, { method: 'PUT', body: { values } }); toast('Saved', 'success'); draw(); $(`form[data-sec="${id}"]`, view)?.scrollIntoView({ block: 'center' }); }
          catch (err) { toast(err.message, 'error'); }
        });
      });
      $('[data-test]', form)?.addEventListener('click', async (e) => {
        const out = $('.test-result', form);
        out.textContent = ''; out.className = 'test-result small';
        await busy(e.currentTarget, async () => {
          try {
            const r = await api(`/api/admin/integrations/${id}/test`, { method: 'POST', body: { phone: form.elements.__phone?.value }, timeout: 60000 });
            out.textContent = (r.ok ? '✓ ' : '✕ ') + r.message; out.classList.add(r.ok ? 'ok-text' : 'bad-text');
          } catch (err) { out.textContent = '✕ ' + err.message; out.classList.add('bad-text'); }
        });
      });
    });
  };
  draw();
}

// ---------- System (admin) ----------
const fmtBytes = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const fmtUptime = (sec) => { const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`; };

async function system(view) {
  if (!isAdmin()) throw new Error('Admin access only');
  view.innerHTML = shell('system', loading());
  const s = await api('/api/admin/system');
  view.innerHTML = shell('system', `<h1 class="page-title">System</h1>
    <div class="stats">
      <div class="stat"><strong>${fmtUptime(s.app.uptimeSec)}</strong><span>Running without restart</span></div>
      <div class="stat"><strong>${fmtBytes(s.storage.databaseBytes)}</strong><span>Database</span></div>
      <div class="stat"><strong>${fmtBytes(s.storage.uploads.bytes)}</strong><span>${s.storage.uploads.files} uploaded documents</span></div>
    </div>
    <div class="grid-2 admin-grid mt">
      <div class="card"><h4>Server</h4>
        <div class="kv"><span>Hosting</span><span>${s.host.container ? 'Docker container' : 'Direct on server'}</span></div>
        <div class="kv"><span>Machine</span><span>${esc(s.host.hostname)}</span></div>
        <div class="kv"><span>System</span><span>${esc(s.host.platform)}</span></div>
        <div class="kv"><span>CPU cores</span><span>${s.host.cpus}</span></div>
        <div class="kv"><span>Memory</span><span>${s.host.freeMemoryMB} MB free of ${s.host.memoryMB} MB</span></div>
        <div class="kv"><span>Load (1/5/15 min)</span><span>${s.host.loadAvg.join(' · ')}</span></div>
        <div class="kv"><span>Node.js</span><span>${esc(s.app.node)}</span></div>
        <div class="kv"><span>Public address</span><span>${esc(s.app.url)}</span></div>
        <div class="kv"><span>Data folder</span><span><code>${esc(s.storage.dataDir)}</code></span></div>
      </div>
      <div>
        <div class="card"><h4>Backups</h4><p class="muted small">Download a complete copy of the database (flight and hotel bookings, insurance policies, customers, visa files, payments, settings). Uploaded documents live in the <code>uploads</code> folder inside the data folder. Back that up too.</p>
          <button class="btn btn-primary" id="backup">${icon('doc', 'sm')} Download database backup</button></div>
        <div class="card"><h4>Records</h4>
          <div class="kv"><span>Users</span><span>${s.counts.users}</span></div><div class="kv"><span>Flight bookings</span><span>${s.counts.bookings}</span></div><div class="kv"><span>Hotel bookings</span><span>${s.counts.hotelBookings}</span></div><div class="kv"><span>Insurance policies</span><span>${s.counts.insurancePolicies}</span></div>
          <div class="kv"><span>Visa applications</span><span>${s.counts.visaApplications}</span></div><div class="kv"><span>Payments</span><span>${s.counts.payments}</span></div></div>
        <div class="card"><h4>Where it can run</h4><p class="small"><strong>Cloud server:</strong> any cloud VM (AWS, Azure, Google Cloud, DigitalOcean) or a container platform, using the included Docker setup.</p><p class="small"><strong>Physical server:</strong> a computer or server in your office running Ubuntu + Docker, reachable over HTTPS through Cloudflare Tunnel. No open ports or fixed IP needed.</p><p class="muted small">Step-by-step guide: <code>DEPLOY.md</code> in the project.</p></div>
      </div>
    </div>`);
  $('#backup', view).onclick = async (e) => {
    await busy(e.currentTarget, async () => {
      try { await downloadFile('/api/admin/system/backup', `mytravelpass-backup-${new Date().toISOString().slice(0, 10)}.db`); toast('Backup downloaded', 'success'); }
      catch (err) { toast(err.message, 'error'); }
    });
  };
}

// ---------- Hotel bookings ----------
const HOTEL_STATUSES = ['quote_requested', 'pending_payment', 'payment_review', 'paid', 'confirmed', 'cancelled', 'failed'];
const hotelOpts = (sel) => HOTEL_STATUSES.map((s) => `<option value="${s}" ${s === sel ? 'selected' : ''}>${esc(statusLabel(s, 'hotel'))}</option>`).join('');
async function hotels(view, q) {
  view.innerHTML = shell('hotels', loading());
  const p = new URLSearchParams(); if (q.get('status')) p.set('status', q.get('status')); if (q.get('q')) p.set('q', q.get('q'));
  const { bookings: rows } = await api(`/api/admin/hotels?${p}`);
  view.innerHTML = shell('hotels', `<h1 class="page-title">Hotel bookings</h1>
    <form class="filters" id="filters"><input class="input" name="q" placeholder="Search ref, confirmation no., hotel, name, email" value="${esc(q.get('q') || '')}">
    <select class="input" name="status"><option value="">All statuses</option>${HOTEL_STATUSES.map((s) => `<option value="${s}" ${s === q.get('status') ? 'selected' : ''}>${esc(statusLabel(s, 'hotel'))}</option>`).join('')}</select><button class="btn btn-ghost">Filter</button></form>
    <div class="table-wrap"><table class="table"><thead><tr><th>Ref</th><th>Hotel</th><th>Stay</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead><tbody>
    ${rows.map((h) => `<tr data-href="#/admin/hotels/${h.ref}"><td><strong>${esc(h.ref)}</strong><br><small>${h.kind === 'request' ? 'Request' : esc(h.provider || '')}${h.supplierRef ? ' · ' + esc(h.supplierRef) : ''}</small></td>
      <td>${esc(h.hotel.name)}<br><small>${esc(h.stay.city)}</small></td><td>${date(h.stay.checkIn)} – ${date(h.stay.checkOut)}<br><small>${h.stay.nights} nights · ${h.stay.rooms} room(s)</small></td>
      <td>${esc(h.customer?.name || '')}<br><small>${esc(h.customer?.email || '')}</small></td><td>${h.total > 0 ? money(h.total, h.currency) : '—'}</td><td>${badge(h.status, 'hotel')}</td></tr>`).join('')}
    </tbody></table>${rows.length ? '' : empty('No hotel bookings', 'Nothing matches this filter.', '', 'hotel')}</div>`);
  bindFilters(view, 'hotels');
  $$('tr[data-href]', view).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
}

async function hotelItem(view, ref) {
  view.innerHTML = shell('hotels', loading());
  const { booking: b, payments: pays } = await api(`/api/admin/hotels/${encodeURIComponent(ref)}`);
  const h = b.hotel, st = b.stay;
  const isReq = b.kind === 'request';
  view.innerHTML = shell('hotels', `<div class="results-head"><a class="back" href="#/admin/hotels">‹</a><div><h2>${esc(b.ref)}${b.supplierRef ? ' · ' + esc(b.supplierRef) : ''}</h2><small>${isReq ? 'Hotel Reservation Request' : `Online booking · ${esc(b.provider)}`} · ${dateTime(b.createdAt)}</small></div>${badge(b.status, 'hotel')}</div>
    <div class="grid-2 admin-grid">
      <div>
        <div class="card"><h4>${esc(h.name)} ${stars(h.stars)}</h4>
          ${[['Requested hotel', h.requestedHotel], ['Address', h.address], ['Location', h.distance], ['Destination', st.city], ['Room', h.room], ['Meal plan', h.board], ['Check-in', st.checkIn], ['Check-out', st.checkOut], ['Nights', st.nights], ['Rooms', st.rooms],
            ['Guests', isReq ? `${st.adults} adult(s)${st.children ? `, ${st.children} child(ren)` : ''}` : `${st.adults} adult(s)${st.children ? ` + ${st.children} child(ren) aged ${(st.childAges || []).join(', ')}` : ''} per room`], ['Budget', h.budget], ['Cancellation', h.cancellation]]
            .filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `<div class="kv"><span>${k}</span><span>${esc(v)}</span></div>`).join('')}</div>
        <div class="card"><h4>Guests</h4>${b.guests.map((g, i) => `<div class="kv"><span>${esc(g.title)} ${esc(g.firstName)} ${esc(g.lastName)}</span><span class="muted small">${isReq ? 'Lead guest' : `Room ${i + 1}`}</span></div>`).join('')}
          <h4 class="mt">Contact</h4><p class="small">${esc(b.contact.name)} · ${esc(b.contact.phone)} · ${esc(b.contact.email)}</p>
          ${b.requests ? `<h4 class="mt">${isReq ? 'Requirements' : 'Special requests'}</h4><p class="small">${esc(b.requests)}</p>` : ''}</div>
        <div class="card"><h4>Documents for the customer (${b.attachments.length})</h4>${b.attachments.map((a) => `<button class="doc" data-att="${a.id}">${icon('doc', 'sm')} ${esc(a.label)} — ${esc(a.filename)}<small>${Math.round(a.size / 1024)} KB · ${dateTime(a.created_at)}</small></button>`).join('') || '<p class="muted small">No documents yet.</p>'}
          <label class="btn btn-ghost btn-sm mt upload">Attach hotel voucher<input type="file" id="h-up" accept="image/*,application/pdf" hidden></label></div>
      </div>
      <div>
        ${isReq && ['quote_requested', 'pending_payment'].includes(b.status) ? `<form class="card" id="quote"><h4>${b.status === 'quote_requested' ? 'Issue quotation' : 'Revise quotation'}</h4>
          <p class="muted small">The customer is notified and can pay online straight away.</p>
          <label class="field"><small>Hotel name</small><input name="hotelName" value="${esc(h.requestedHotel && h.name.startsWith('To be advised') ? h.requestedHotel : h.name.startsWith('To be advised') ? '' : h.name)}" required></label>
          <div class="grid-2"><label class="field"><small>Star rating</small><select name="stars"><option value="">—</option>${[5, 4, 3, 2, 1].map((n) => `<option ${Number(h.stars) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="field"><small>Address / area</small><input name="address" value="${esc(h.address || '')}"></label></div>
          <div class="grid-2"><label class="field"><small>Room type</small><input name="room" value="${esc(h.room && h.room !== 'No preference' ? h.room : '')}" required></label>
          <label class="field"><small>Meal plan</small><input name="board" value="${esc(h.board && h.board !== 'No preference' ? h.board : '')}" required></label></div>
          <label class="field"><small>Cancellation policy</small><input name="cancellation" value="${esc(h.cancellation || 'Non-refundable. No refund is applicable upon cancellation.')}" required></label>
          <label class="check"><input type="checkbox" name="refundable" ${h.refundable ? 'checked' : ''}> Refundable rate</label>
          <div class="grid-2 mt"><label class="field"><small>Total payable by customer (${esc(b.currency)})</small><input type="number" name="amount" min="1" step="1" value="${b.total || ''}" required></label>
          <label class="field"><small>Supplier cost (optional)</small><input type="number" name="cost" min="0" step="1" value="${b.baseAmount || ''}"></label></div>
          <label class="field"><small>Note to customer (optional)</small><input name="note" placeholder="e.g. Rate valid for 24 hours"></label>
          <button class="btn btn-primary block">${b.status === 'quote_requested' ? 'Issue quotation & notify' : 'Update quotation & notify'}</button></form>` : ''}
        <div class="card"><h4>Money</h4><div class="kv"><span>Supplier cost</span><span>${money(b.baseAmount, b.currency)}</span></div><div class="kv"><span>Markup</span><span>${money(b.markupAmount, b.currency)}</span></div><div class="kv total"><span>Customer pays</span><span>${money(b.total, b.currency)}</span></div>
          ${b.providerData?.supplierPrice && b.providerData.supplierPrice.currency !== b.currency ? `<p class="muted small">Supplier price: ${money(b.providerData.supplierPrice.total, b.providerData.supplierPrice.currency)}</p>` : ''}
          ${pays.map((p) => `<div class="kv"><span>${esc(p.method)} · ${esc(p.ref)}${p.details?.transactionId ? `<br><small>TID ${esc(p.details.transactionId)}</small>` : ''}</span><span>${payBadge(p.status)}</span></div>`).join('')}</div>
        <form class="card" id="hupd"><h4>Update booking</h4>
          ${b.status === 'paid' && b.supplierEnabled ? `<button type="button" class="btn btn-primary block" id="hconfirm">Confirm with ${esc(b.provider === 'mock' ? 'demo supplier' : b.provider)}</button><p class="muted small">Books the room with the supplier and records the confirmation number. Or reserve directly with the hotel and enter the number below.</p>` : ''}
          <label class="field"><small>Status</small><select name="status">${hotelOpts(b.status)}</select></label>
          <label class="field"><small>Hotel confirmation number</small><input name="supplierRef" value="${esc(b.supplierRef || '')}"></label>
          <label class="field"><small>Internal notes</small><textarea name="adminNotes" rows="3">${esc(b.adminNotes || '')}</textarea></label>
          <button class="btn btn-primary block">Save</button>
          ${b.status !== 'cancelled' ? '<button type="button" class="btn btn-ghost block mt danger" id="hcxl">Cancel booking</button>' : ''}
        </form>
      </div>
    </div>`);
  const reload = () => hotelItem(view, ref);
  $$('[data-att]', view).forEach((x) => { x.onclick = () => openFile(`/api/attachments/${x.dataset.att}`).catch((e) => toast(e.message, 'error')); });
  $('#quote', view)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    await busy(e.submitter, async () => { try { await api(`/api/admin/hotels/${b.ref}/quote`, { method: 'POST', body: { ...f, refundable: e.target.refundable.checked, amount: Number(f.amount), cost: f.cost === '' ? null : Number(f.cost) } }); toast('Quotation issued and customer notified', 'success'); reload(); } catch (err) { toast(err.message, 'error'); } });
  });
  $('#hupd', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    await busy(e.submitter, async () => { try { await api(`/api/admin/hotels/${b.ref}`, { method: 'PATCH', body: formData(e.target) }); toast('Saved', 'success'); reload(); } catch (err) { toast(err.message, 'error'); } });
  });
  $('#hconfirm', view)?.addEventListener('click', async (e) => {
    await busy(e.currentTarget, async () => { try { await api(`/api/admin/hotels/${b.ref}/confirm`, { method: 'POST' }); toast('Reservation confirmed with the supplier', 'success'); reload(); } catch (err) { toast(err.message, 'error'); } });
  });
  $('#hcxl', view)?.addEventListener('click', async (e) => {
    if (!(await confirmSheet(`Cancel ${b.ref}? A confirmed online booking is also cancelled with the supplier where possible. Refunds are handled separately.`, { ok: 'Cancel booking', danger: true }))) return;
    await busy(e.target, async () => { try { await api(`/api/admin/hotels/${b.ref}/cancel`, { method: 'POST', body: {} }); toast('Cancelled'); reload(); } catch (err) { toast(err.message, 'error'); } });
  });
  $('#h-up', view).addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try { const up = await prepareUpload(file); await api(`/api/admin/hotels/${b.ref}/attachments`, { method: 'POST', body: { label: 'Hotel Voucher', ...up } }); toast('Voucher attached', 'success'); reload(); }
    catch (err) { toast(err.message, 'error'); }
  });
}

// ---------- Insurance policies ----------
const POLICY_STATUSES = ['pending_payment', 'payment_review', 'paid', 'issued', 'cancelled', 'failed'];
async function insurance(view, q) {
  view.innerHTML = shell('insurance', loading());
  const p = new URLSearchParams(); if (q.get('status')) p.set('status', q.get('status')); if (q.get('q')) p.set('q', q.get('q'));
  const { policies: rows } = await api(`/api/admin/insurance?${p}`);
  view.innerHTML = shell('insurance', `<h1 class="page-title">Insurance policies</h1>
    <form class="filters" id="filters"><input class="input" name="q" placeholder="Search ref, policy no., traveller, email" value="${esc(q.get('q') || '')}">
    <select class="input" name="status"><option value="">All statuses</option>${POLICY_STATUSES.map((s) => `<option value="${s}" ${s === q.get('status') ? 'selected' : ''}>${esc(statusLabel(s, 'insurance'))}</option>`).join('')}</select><button class="btn btn-ghost">Filter</button></form>
    <div class="table-wrap"><table class="table"><thead><tr><th>Ref</th><th>Plan</th><th>Cover</th><th>Travellers</th><th>Premium</th><th>Status</th></tr></thead><tbody>
    ${rows.map((t) => `<tr data-href="#/admin/insurance/${t.ref}"><td><strong>${esc(t.ref)}</strong><br><small>${esc(t.policyNumber || '')}</small></td><td>${esc(t.plan.name)}<br><small>${esc(t.trip.destination)}</small></td>
      <td>${date(t.trip.startDate)} – ${date(t.trip.endDate)}<br><small>${t.trip.days} days</small></td><td>${esc(t.travellers.map((x) => `${x.firstName} ${x.lastName}`).join(', '))}<br><small>${esc(t.customer?.email || '')}</small></td>
      <td>${money(t.amount, t.currency)}</td><td>${badge(t.status, 'insurance')}</td></tr>`).join('')}
    </tbody></table>${rows.length ? '' : empty('No policies', 'Nothing matches this filter.', '', 'shield')}</div>`);
  bindFilters(view, 'insurance');
  $$('tr[data-href]', view).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
}

async function policyItem(view, ref) {
  view.innerHTML = shell('insurance', loading());
  const { policy: t, payments: pays } = await api(`/api/admin/insurance/${encodeURIComponent(ref)}`);
  view.innerHTML = shell('insurance', `<div class="results-head"><a class="back" href="#/admin/insurance">‹</a><div><h2>${esc(t.ref)}${t.policyNumber ? ' · ' + esc(t.policyNumber) : ''}</h2><small>${esc(t.plan.name)} · ${dateTime(t.createdAt)}</small></div>${badge(t.status, 'insurance')}</div>
    <div class="grid-2 admin-grid">
      <div>
        <div class="card"><h4>Cover</h4>${[['Plan', t.plan.name], ['Insurer', t.plan.insurer], ['Area of cover', t.plan.region], ['Headline cover', t.plan.coverage], ['Destination', t.trip.destination], ['Start date', t.trip.startDate], ['End date', t.trip.endDate], ['Days', t.trip.days]]
          .filter(([, v]) => v).map(([k, v]) => `<div class="kv"><span>${k}</span><span>${esc(v)}</span></div>`).join('')}</div>
        <div class="card"><h4>Travellers</h4>${t.travellers.map((x) => `<div class="pax-line"><strong>${esc(x.title)} ${esc(x.firstName)} ${esc(x.lastName)}</strong> <small>DOB ${esc(x.birthDate)} (age ${x.age}) · ${esc(x.nationality)}</small><br><small>Passport ${esc(x.passportNumber)}${x.cnic ? ` · CNIC ${esc(x.cnic)}` : ''} · Premium ${money(x.premium, t.currency)}</small></div>`).join('')}
          <h4 class="mt">Contact</h4><p class="small">${esc(t.contact.name)} · ${esc(t.contact.phone)} · ${esc(t.contact.email)}</p></div>
      </div>
      <div>
        <div class="card"><h4>Payment</h4><div class="kv total"><span>Premium</span><span>${money(t.amount, t.currency)}</span></div>
          ${pays.map((p) => `<div class="kv"><span>${esc(p.method)} · ${esc(p.ref)}${p.details?.transactionId ? `<br><small>TID ${esc(p.details.transactionId)}</small>` : ''}</span><span>${payBadge(p.status)}</span></div>`).join('')}</div>
        <form class="card" id="pupd"><h4>Issue / update policy</h4>
          ${t.status === 'paid' ? '<p class="muted small">Issue the policy in your insurer\'s portal, then enter the policy number, set the status to Policy Issued and attach the certificate.</p>' : ''}
          <label class="field"><small>Status</small><select name="status">${POLICY_STATUSES.map((s) => `<option value="${s}" ${s === t.status ? 'selected' : ''}>${esc(statusLabel(s, 'insurance'))}</option>`).join('')}</select></label>
          <label class="field"><small>Policy number</small><input name="policyNumber" value="${esc(t.policyNumber || '')}"></label>
          <label class="field"><small>Internal notes</small><textarea name="adminNotes" rows="3">${esc(t.adminNotes || '')}</textarea></label>
          <button class="btn btn-primary block">Save & notify</button></form>
        <div class="card"><h4>Documents for the customer (${t.attachments.length})</h4>${t.attachments.map((a) => `<button class="doc" data-att="${a.id}">${icon('doc', 'sm')} ${esc(a.label)} — ${esc(a.filename)}<small>${Math.round(a.size / 1024)} KB · ${dateTime(a.created_at)}</small></button>`).join('') || '<p class="muted small">No documents yet.</p>'}
          <label class="btn btn-ghost btn-sm mt upload">Attach policy certificate<input type="file" id="p-up" accept="image/*,application/pdf" hidden></label></div>
      </div>
    </div>`);
  const reload = () => policyItem(view, ref);
  $$('[data-att]', view).forEach((x) => { x.onclick = () => openFile(`/api/attachments/${x.dataset.att}`).catch((e) => toast(e.message, 'error')); });
  $('#pupd', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    await busy(e.submitter, async () => { try { await api(`/api/admin/insurance/${t.ref}`, { method: 'PATCH', body: formData(e.target) }); toast('Saved', 'success'); reload(); } catch (err) { toast(err.message, 'error'); } });
  });
  $('#p-up', view).addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try { const up = await prepareUpload(file); await api(`/api/admin/insurance/${t.ref}/attachments`, { method: 'POST', body: { label: 'Policy Certificate', ...up } }); toast('Certificate attached', 'success'); reload(); }
    catch (err) { toast(err.message, 'error'); }
  });
}

// ---------- Insurance plans ----------
async function plans(view) {
  view.innerHTML = shell('plans', loading());
  const { plans: rows } = await api('/api/admin/insurance-plans');
  const from = (p) => (p.pricing.bands?.length ? money(Math.min(...p.pricing.bands.map((b) => b[1])), p.currency) : '—');
  view.innerHTML = shell('plans', `<div class="row between"><h1 class="page-title">Insurance plans</h1>${isAdmin() ? '<a class="btn btn-primary btn-sm" href="#/admin/plans/new">+ Add plan</a>' : ''}</div>
    <p class="muted small">Premiums are set per traveller by trip length. Policies are issued in your insurer's portal; staff then attach the certificate to the customer's booking.</p>
    <div class="table-wrap"><table class="table"><thead><tr><th>Plan</th><th>Area of cover</th><th>Headline cover</th><th>From</th><th>Max days</th><th>Shown</th></tr></thead><tbody>
    ${rows.map((p) => `<tr data-href="#/admin/plans/${p.id}"><td>${esc(p.name)}<br><small>${esc(p.insurer || '')}</small></td><td>${esc(p.region || '')}</td><td>${esc(p.coverage || '')}</td><td>${from(p)}</td><td>${p.pricing.bands?.length ? p.pricing.bands[p.pricing.bands.length - 1][0] : '—'}</td><td>${p.active ? '✓' : '—'}</td></tr>`).join('')}</tbody></table></div>`);
  $$('tr[data-href]', view).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
}

async function planItem(view, id) {
  view.innerHTML = shell('plans', loading());
  const isNew = id === 'new';
  const p = isNew ? { name: '', insurer: '', region: '', coverage: '', benefits: [], pricing: { bands: [[7, 0], [15, 0], [31, 0]], seniorAge: 66, seniorPercent: 50, maxAge: 80 }, currency: state.config?.currency || 'PKR', description: '', active: true, sort: 0 }
    : (await api('/api/admin/insurance-plans')).plans.find((x) => String(x.id) === String(id));
  if (!p) throw new Error('Plan not found');
  const pr = p.pricing;
  view.innerHTML = shell('plans', `<div class="results-head"><a class="back" href="#/admin/plans">‹</a><div><h2>${isNew ? 'New insurance plan' : esc(p.name)}</h2></div></div>
    <form class="card narrow-card" id="plan">
      <label class="field"><small>Plan name</small><input name="name" value="${esc(p.name)}" required></label>
      <div class="grid-2"><label class="field"><small>Insurer (shown to customers)</small><input name="insurer" value="${esc(p.insurer || '')}" placeholder="e.g. your partner insurance company"></label>
      <label class="field"><small>Area of cover</small><input name="region" value="${esc(p.region || '')}"></label></div>
      <label class="field"><small>Headline cover</small><input name="coverage" value="${esc(p.coverage || '')}" placeholder="e.g. Medical expenses up to EUR 30,000"></label>
      <label class="field"><small>Benefits (one per line)</small><textarea name="benefits" rows="6">${esc(p.benefits.join('\n'))}</textarea></label>
      <label class="field"><small>Premium per traveller by trip length (one per line: days = premium)</small><textarea name="bands" rows="6">${esc(pr.bands.map(([d, v]) => `${d} = ${v}`).join('\n'))}</textarea>
        <span class="help">e.g. "7 = 2600" means trips of up to 7 days cost 2,600 per traveller. Trips longer than the last line cannot be covered.</span></label>
      <div class="grid-3"><label class="field"><small>Senior from age</small><input type="number" name="seniorAge" value="${pr.seniorAge || ''}" min="0"></label>
      <label class="field"><small>Senior loading (%)</small><input type="number" name="seniorPercent" value="${pr.seniorPercent || 0}" min="0" max="500"></label>
      <label class="field"><small>Maximum age</small><input type="number" name="maxAge" value="${pr.maxAge || ''}" min="0"></label></div>
      <div class="grid-3"><label class="field"><small>Currency</small><input name="currency" value="${esc(p.currency)}" maxlength="3"></label>
      <label class="field"><small>Display order</small><input type="number" name="sort" value="${p.sort || 0}"></label>
      <label class="field"><small>Shown to customers</small><select name="active"><option value="1" ${p.active ? 'selected' : ''}>Yes</option><option value="0" ${p.active ? '' : 'selected'}>No</option></select></label></div>
      <label class="field"><small>Internal description</small><textarea name="description" rows="2">${esc(p.description || '')}</textarea></label>
      ${isAdmin() ? `<button class="btn btn-primary block">${isNew ? 'Create plan' : 'Save plan'}</button>` : ''}
    </form>`);
  $('#plan', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    const body = {
      name: f.name, insurer: f.insurer, region: f.region, coverage: f.coverage, currency: f.currency.toUpperCase(), description: f.description, sort: Number(f.sort) || 0, active: f.active === '1',
      benefits: f.benefits.split('\n').map((x) => x.trim()).filter(Boolean),
      bands: f.bands.split('\n').map((l) => l.split(/[=:,]/).map((x) => Number(x.replace(/[^\d.]/g, '')))).filter((x) => x.length >= 2 && x[0] > 0),
      seniorAge: Number(f.seniorAge) || 0, seniorPercent: Number(f.seniorPercent) || 0, maxAge: Number(f.maxAge) || 0,
    };
    await busy(e.submitter, async () => {
      try {
        if (isNew) { const { plan } = await api('/api/admin/insurance-plans', { method: 'POST', body }); toast('Plan created', 'success'); go(`/admin/plans/${plan.id}`, { replace: true }); }
        else { await api(`/api/admin/insurance-plans/${p.id}`, { method: 'PUT', body }); toast('Saved', 'success'); }
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

// ---------- Partnerships: applications ----------
const PARTNER_APP_STATUSES = ['new', 'reviewing', 'approved', 'rejected'];
async function partnerApplications(view, q) {
  view.innerHTML = shell('partners', loading());
  const p = new URLSearchParams(); if (q.get('status')) p.set('status', q.get('status'));
  const { applications: rows } = await api(`/api/partners/applications?${p}`);
  view.innerHTML = shell('partners', `<h1 class="page-title">Partnership applications</h1>
    <form class="filters" id="filters"><input class="input" name="q" placeholder="Search is not available here yet" disabled style="display:none">
    <select class="input" name="status"><option value="">All statuses</option>${PARTNER_APP_STATUSES.map((s) => `<option value="${s}" ${s === q.get('status') ? 'selected' : ''}>${esc(statusLabel(s, 'partner'))}</option>`).join('')}</select><button class="btn btn-ghost">Filter</button></form>
    <div class="table-wrap"><table class="table"><thead><tr><th>Ref</th><th>Category</th><th>Applicant</th><th>Country</th><th>Status</th></tr></thead><tbody>
    ${rows.map((a) => `<tr data-href="#/admin/partners/${a.ref}"><td><strong>${esc(a.ref)}</strong><br><small>${dateTime(a.createdAt)}</small></td><td>${esc(a.categoryTitle)}</td>
      <td>${esc(a.name)}${a.businessName ? `<br><small>${esc(a.businessName)}</small>` : ''}</td><td>${esc(a.country)}${a.city ? `, ${esc(a.city)}` : ''}</td><td>${badge(a.status, 'partner')}</td></tr>`).join('')}
    </tbody></table>${rows.length ? '' : empty('No Applications', 'Nothing matches this filter.', '', 'globe')}</div>`);
  bindFilters(view, 'partners');
  $$('tr[data-href]', view).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
}

async function partnerApplicationItem(view, ref) {
  view.innerHTML = shell('partners', loading());
  const { applications } = await api('/api/partners/applications');
  const a = applications.find((x) => x.ref === ref);
  if (!a) throw new Error('Application not found');
  view.innerHTML = shell('partners', `<div class="results-head"><a class="back" href="#/admin/partners">‹</a><div><h2>${esc(a.ref)}</h2><small>${esc(a.categoryTitle)} · ${dateTime(a.createdAt)}</small></div>${badge(a.status, 'partner')}</div>
    <div class="grid-2 admin-grid">
      <div>
        <div class="card"><h4>Applicant</h4>${[['Contact name', a.name], ['Business / agency', a.businessName], ['Country', a.country], ['City', a.city], ['Email', a.email], ['Phone', a.phone], ['Website', a.website], ['Years of experience', a.yearsExperience]]
          .filter(([, v]) => v).map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div>
        ${a.message ? `<div class="card"><h4>What they offer</h4><p class="small">${esc(a.message)}</p></div>` : ''}
        ${a.document ? `<div class="card"><h4>Document</h4><button class="doc" id="doc-dl">${icon('doc', 'sm')} ${esc(a.document.filename)}<small>${Math.round(a.document.size / 1024)} KB</small></button></div>` : ''}
      </div>
      <form class="card" id="papp"><h4>Review</h4>
        <label class="field"><small>Status</small><select name="status">${PARTNER_APP_STATUSES.map((s) => `<option value="${s}" ${s === a.status ? 'selected' : ''}>${esc(statusLabel(s, 'partner'))}</option>`).join('')}</select></label>
        <label class="field"><small>Internal notes</small><textarea name="staffNotes" rows="4">${esc(a.staffNotes || '')}</textarea></label>
        <button class="btn btn-primary block">Save</button></form>
    </div>`);
  if (a.document) $('#doc-dl', view).onclick = () => openFile(`/api/partners/applications/${a.ref}/document`).catch((e) => toast(e.message, 'error'));
  $('#papp', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    await busy(e.submitter, async () => { try { await api(`/api/partners/applications/${a.ref}`, { method: 'PUT', body: formData(e.target) }); toast('Saved', 'success'); partnerApplicationItem(view, ref); } catch (err) { toast(err.message, 'error'); } });
  });
}

// ---------- Partnerships: categories ----------
async function partnerCategories(view) {
  view.innerHTML = shell('partner-categories', loading());
  const { categories: rows } = await api('/api/admin/partner-categories');
  view.innerHTML = shell('partner-categories', `<div class="row between"><h1 class="page-title">Partner categories</h1>${isAdmin() ? '<a class="btn btn-primary btn-sm" href="#/admin/partner-categories/new">+ Add category</a>' : ''}</div>
    <p class="muted small">Shown on the public Partner With Us page, in this order. Each category has its own application form.</p>
    <div class="table-wrap"><table class="table"><thead><tr><th>Category</th><th>Slug</th><th>Order</th><th>Shown</th></tr></thead><tbody>
    ${rows.map((c) => `<tr data-href="#/admin/partner-categories/${c.id}"><td>${icon(c.icon || 'globe', 'sm')} ${esc(c.title)}</td><td><code>${esc(c.slug)}</code></td><td>${c.sort}</td><td>${c.active ? '✓' : '—'}</td></tr>`).join('')}</tbody></table></div>`);
  $$('tr[data-href]', view).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
}

async function partnerCategoryItem(view, id) {
  view.innerHTML = shell('partner-categories', loading());
  const isNew = id === 'new';
  const c = isNew ? { slug: '', title: '', icon: 'globe', summary: '', description: '', requirements: [], active: true, sort: 0 }
    : (await api('/api/admin/partner-categories')).categories.find((x) => String(x.id) === String(id));
  if (!c) throw new Error('Category not found');
  view.innerHTML = shell('partner-categories', `<div class="results-head"><a class="back" href="#/admin/partner-categories">‹</a><div><h2>${isNew ? 'New partner category' : esc(c.title)}</h2></div></div>
    <form class="card narrow-card" id="cat">
      <label class="field"><small>Title</small><input name="title" value="${esc(c.title)}" required></label>
      <div class="grid-2"><label class="field"><small>Slug (used in the page address)</small><input name="slug" value="${esc(c.slug)}" pattern="[a-z0-9-]+" placeholder="e.g. travel-agents" required></label>
      <label class="field"><small>Icon</small><input name="icon" value="${esc(c.icon)}" placeholder="e.g. suitcase, passport, car, guide, hotel, globe"></label></div>
      <label class="field"><small>Summary (shown on the category card)</small><input name="summary" value="${esc(c.summary || '')}"></label>
      <label class="field"><small>Description</small><textarea name="description" rows="3">${esc(c.description || '')}</textarea></label>
      <label class="field"><small>What we're looking for (one per line)</small><textarea name="requirements" rows="5">${esc(c.requirements.join('\n'))}</textarea></label>
      <div class="grid-2"><label class="field"><small>Display order</small><input type="number" name="sort" value="${c.sort || 0}"></label>
      <label class="field"><small>Shown on the website</small><select name="active"><option value="1" ${c.active ? 'selected' : ''}>Yes</option><option value="0" ${c.active ? '' : 'selected'}>No</option></select></label></div>
      ${isAdmin() ? `<button class="btn btn-primary block">${isNew ? 'Create category' : 'Save category'}</button>` : ''}
      ${!isNew && isAdmin() ? '<button type="button" class="btn btn-ghost block" id="cat-close">Close this category</button>' : ''}
    </form>`);
  $('#cat', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    const body = { slug: f.slug.trim().toLowerCase(), title: f.title, icon: f.icon || 'globe', summary: f.summary, description: f.description, sort: Number(f.sort) || 0, active: f.active === '1', requirements: f.requirements.split('\n').map((x) => x.trim()).filter(Boolean) };
    await busy(e.submitter, async () => {
      try {
        if (isNew) { const { category } = await api('/api/admin/partner-categories', { method: 'POST', body }); toast('Category created', 'success'); go(`/admin/partner-categories/${category.id}`, { replace: true }); }
        else { await api(`/api/admin/partner-categories/${c.id}`, { method: 'PUT', body }); toast('Saved', 'success'); }
      } catch (err) { toast(err.message, 'error'); }
    });
  });
  const closeBtn = $('#cat-close', view);
  if (closeBtn) closeBtn.onclick = async () => {
    if (!(await confirmSheet('Close this category? It will no longer be shown on the Partner With Us page. Past applications are kept.', { ok: 'Close category', danger: true }))) return;
    try { await api(`/api/admin/partner-categories/${c.id}`, { method: 'DELETE' }); toast('Category closed', 'success'); go('/admin/partner-categories'); } catch (err) { toast(err.message, 'error'); }
  };
}


// ---------- Tour packages: orders ----------
const PKG_STATUSES = ['visa_payment_pending', 'visa_processing', 'visa_approved', 'pending_payment', 'payment_review', 'paid', 'in_progress', 'confirmed', 'completed', 'cancelled'];
const pkgOpts = (sel) => PKG_STATUSES.map((x) => `<option value="${x}" ${x === sel ? 'selected' : ''}>${esc(statusLabel(x, 'package'))}</option>`).join('');
const pkgDates = (b) => `${date(b.startDate, { day: 'numeric', month: 'short', year: 'numeric' })} – ${date(b.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}`;

async function packageOrders(view, q) {
  view.innerHTML = shell('packages', loading());
  const p = new URLSearchParams(); if (q.get('status')) p.set('status', q.get('status')); if (q.get('q')) p.set('q', q.get('q'));
  const { bookings: rows } = await api(`/api/admin/packages?${p}`);
  view.innerHTML = shell('packages', `<h1 class="page-title">Tour orders</h1>
    <p class="muted small">Paid orders must be confirmed by staff: book the flights and hotel, arrange the tours, process the visa files, then record the references and set the status to Confirmed.</p>
    <form class="filters" id="filters"><input class="input" name="q" placeholder="Search ref, destination, PNR, name, email" value="${esc(q.get('q') || '')}">
    <select class="input" name="status"><option value="">All statuses</option>${pkgOpts(q.get('status'))}</select><button class="btn btn-ghost">Filter</button></form>
    <div class="table-wrap"><table class="table"><thead><tr><th>Ref</th><th>Package</th><th>Travel dates</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead><tbody>
    ${rows.map((b) => `<tr data-href="#/admin/packages/${b.ref}"><td><strong>${esc(b.ref)}</strong>${b.flightPnr ? `<br><small>PNR ${esc(b.flightPnr)}</small>` : ''}</td>
      <td>${esc(b.destination)}<br><small>${esc(b.package.tierLabel)} · ${b.travellers.length} traveller(s)</small></td><td>${pkgDates(b)}<br><small>${b.package.nights} nights</small></td>
      <td>${esc(b.customer?.name || '')}<br><small>${esc(b.customer?.email || '')}</small></td><td>${money(b.total, b.currency)}</td><td>${badge(b.status, 'package')}</td></tr>`).join('')}
    </tbody></table>${rows.length ? '' : empty('No tour orders', 'Nothing matches this filter.', '', 'suitcase')}</div>`);
  bindFilters(view, 'packages');
  $$('tr[data-href]', view).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
}

async function packageOrder(view, ref) {
  view.innerHTML = shell('packages', loading());
  const { booking: b } = await api(`/api/admin/packages/${encodeURIComponent(ref)}`);
  const p = b.package, pr = p.price;
  const seg = (g) => `${esc(g.carrierName || g.carrier)} ${esc(g.flightNumber)} · ${esc(g.origin)} ${esc(String(g.departAt).replace('T', ' '))} → ${esc(g.destination)} ${esc(String(g.arriveAt).slice(11, 16))}`;
  view.innerHTML = shell('packages', `<div class="results-head"><a class="back" href="#/admin/packages">‹</a><div><h2>${esc(b.ref)} · ${esc(b.destination)}</h2><small>${esc(p.tierLabel)} package · ${pkgDates(b)} · ordered ${dateTime(b.createdAt)}</small></div>${badge(b.status, 'package')}</div>
    <div class="grid-2 admin-grid">
      <div>
        <div class="card"><h4>Flights</h4>${p.flight ? p.flight.slices.map((sl, i) => `<p class="small"><strong>${i ? 'Return' : 'Outbound'}:</strong><br>${sl.segments.map(seg).join('<br>')}</p>`).join('')
          + `<div class="kv"><span>Source</span><span>${esc(p.flight.provider || '')}</span></div><div class="kv"><span>Fare (incl. markup)</span><span>${money(p.flight.price)}</span></div>${p.flight.baggage ? `<div class="kv"><span>Baggage</span><span>${esc(p.flight.baggage)}</span></div>` : ''}`
          : `<p>${esc(p.transportNote || 'Road travel')}</p>`}</div>
        <div class="card"><h4>Hotels</h4>${p.stays.map((st) => `<p><strong>${esc(st.hotel.name)}</strong> ${stars(st.hotel.stars)}<br><small>${esc(st.hotel.address || '')} · source ${esc(st.hotel.provider || '')}${st.hotel.code ? ` · code ${esc(st.hotel.code)}` : ''}</small></p>
          <div class="kv"><span>Stay</span><span>${esc(st.checkIn)} to ${esc(st.checkOut)} · ${st.nights} nights</span></div><div class="kv"><span>Rooms</span><span>${st.rooms} × ${esc(st.room)} · ${esc(st.board)}</span></div>
          <div class="kv"><span>Rate (incl. markup)</span><span>${money(st.price)} · ${st.refundable ? 'refundable' : 'non-refundable'}</span></div>`).join('')}</div>
        <div class="card"><h4>Local tours and transfers</h4>${p.tours.map((t) => `<div class="kv"><span>${esc(t.name)}<br><small>${esc(t.duration || '')} · ${t.kind === 'transfer' ? 'transfer' : 'excursion'}</small></span><span>${money(t.price)}</span></div>`).join('') || '<p class="muted small">None</p>'}</div>
        <div class="card"><h4>Visa</h4>${p.visa ? `<p class="small">${esc(p.visa.country)}: ${esc(p.visa.visaType)} · ${money(p.visa.feePerPerson)} per person</p>
          ${b.visaApplications.map((a) => `<div class="kv"><span><a href="#/admin/visa/${a.ref}">${esc(a.ref)}</a> · ${esc(a.applicant)}<br><small>${a.uploaded}/${a.mandatory} mandatory documents · ${a.files} file(s)</small></span><span>${badge(a.status)}</span></div>`).join('')}` : `<p class="small">${esc(p.visaNote || 'No visa required')}</p>`}
          ${p.insurance ? `<h4 class="mt">Travel insurance</h4><p class="small">${esc(p.insurance.name)} · ${money(p.insurance.total)}</p>` : ''}</div>
        <div class="card"><h4>Travellers</h4>${b.travellers.map((t, i) => `<div class="kv"><span>${i + 1}. ${esc(t.title)} ${esc(t.firstName)} ${esc(t.lastName)}<br><small>${t.type} · born ${esc(t.birthDate)} · ${t.gender === 'F' ? 'female' : 'male'}</small></span><span class="small">${t.passportNumber ? `${esc(t.passportNumber)}<br>exp ${esc(t.passportExpiry)}` : esc(t.cnic || '')}</span></div>`).join('')}
          <h4 class="mt">Contact</h4><p class="small">${esc(b.contact.name)} · ${esc(b.contact.phone)} · ${esc(b.contact.email)}<br>Account: ${esc(b.customer?.name || '')} (${esc(b.customer?.email || '')})</p>
          ${b.requests ? `<h4 class="mt">Special requests</h4><p class="small">${esc(b.requests)}</p>` : ''}</div>
        <details class="card"><summary><strong>Day-by-day programme</strong></summary>${p.itinerary.map((d) => `<p class="small"><strong>Day ${d.day} (${esc(d.date)}): ${esc(d.title)}</strong><br>${d.items.map(esc).join('<br>')}</p>`).join('')}</details>
      </div>
      <div>
        <div class="card"><h4>Money</h4>
          ${[['Flights', pr.flights], ['Hotels', pr.hotels], ['Tours and transfers', pr.tours], ['Visa fees', pr.visa], ['Insurance', pr.insurance], ['Service charge', pr.serviceCharge]].filter(([, v]) => v).map(([k, v]) => `<div class="kv"><span>${k}</span><span>${money(v)}</span></div>`).join('')}
          <div class="kv total"><span>Customer pays</span><span>${money(b.total, b.currency)}</span></div>
          ${p.budget ? `<p class="muted small">Customer budget: ${money(b.budgetPerPerson)} per person.</p>` : ''}
          ${b.payments.map((x) => `<div class="kv"><span>${esc(x.method)} · ${esc(x.ref)}</span><span>${payBadge(x.status)}</span></div>`).join('')}</div>
        <form class="card" id="pupd"><h4>Confirmation</h4>
          <label class="field"><small>Status</small><select name="status">${pkgOpts(b.status)}</select></label>
          <label class="field"><small>Flight booking reference (PNR)</small><input name="flightPnr" value="${esc(b.flightPnr || '')}" ${p.flight ? '' : 'placeholder="Not applicable (road travel)"'}></label>
          <label class="field"><small>Hotel confirmation number(s)</small><input name="hotelConfirmation" value="${esc(b.hotelConfirmation || '')}"></label>
          <label class="field"><small>Internal notes (not shown to the customer)</small><textarea name="adminNotes" rows="3">${esc(b.adminNotes || '')}</textarea></label>
          <button class="btn btn-primary block">Save</button></form>
        <div class="card"><h4>Documents for the customer (${b.attachments.length})</h4>${b.attachments.map((a) => `<button class="doc" data-att="${a.id}">${icon('doc', 'sm')} ${esc(a.label)}: ${esc(a.filename)}<small>${Math.round(a.size / 1024)} KB · ${dateTime(a.created_at)}</small></button>`).join('') || '<p class="muted small">E-tickets, hotel vouchers and the final itinerary attached here are visible to the customer.</p>'}
          <div class="row gap mt"><select class="input" id="att-label">${['E-Ticket', 'Hotel Voucher', 'Tour Voucher', 'Final Itinerary', 'Visa', 'Insurance Policy', 'Receipt', 'Other Document'].map((x) => `<option>${x}</option>`).join('')}</select>
          <label class="btn btn-ghost btn-sm upload">Attach file<input type="file" id="p-up" accept="image/*,application/pdf" hidden></label></div></div>
      </div>
    </div>`);
  const reload = () => packageOrder(view, ref);
  $$('[data-att]', view).forEach((x) => { x.onclick = () => openFile(`/api/attachments/${x.dataset.att}`).catch((e) => toast(e.message, 'error')); });
  $('#pupd', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    await busy(e.submitter, async () => { try { await api(`/api/admin/packages/${b.ref}`, { method: 'PATCH', body: formData(e.target) }); toast('Saved', 'success'); reload(); } catch (err) { toast(err.message, 'error'); } });
  });
  $('#p-up', view).addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try { const up = await prepareUpload(file); await api(`/api/admin/packages/${b.ref}/attachments`, { method: 'POST', body: { label: $('#att-label', view).value, ...up } }); toast('Document attached', 'success'); reload(); }
    catch (err) { toast(err.message, 'error'); }
  });
}

// ---------- Tour packages: destinations, local tours and service charge ----------
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
async function packageSetup(view) {
  view.innerHTML = shell('package-setup', loading());
  const d = await api('/api/admin/package-setup');
  const visaLabel = (id) => d.visaProducts.find((v) => v.id === id)?.label || '';
  view.innerHTML = shell('package-setup', `<h1 class="page-title">Package setup</h1>
    <p class="muted">Destinations and local tours used by the Make Your Tour planner. Flights and hotels are priced live from your flight and hotel sources (with their markups); visa fees come from Visa services; tours and transfers are priced here. All sample prices are placeholders.</p>
    <form class="card" id="charge"><h4>Package service charge</h4><p class="muted small">Added to every package on top of the component prices.</p>
      <div class="grid-2"><label class="field"><small>Percentage of the package price (%)</small><input type="number" name="percent" min="0" max="50" step="0.1" value="${d.charge.percent}"></label>
      <label class="field"><small>Fixed amount per traveller (PKR)</small><input type="number" name="fixed" min="0" step="100" value="${d.charge.fixed}"></label></div>
      ${isAdmin() ? '<button class="btn btn-primary">Save service charge</button>' : '<p class="muted small">Only administrators can change these settings.</p>'}</form>
    <div class="section-head"><h2>Destinations</h2>${isAdmin() ? '<a class="btn btn-primary btn-sm" href="#/admin/package-setup/new">Add destination</a>' : ''}</div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Destination</th><th>Travel</th><th>Visa</th><th>Nights</th><th>Season</th><th>Tours</th><th>Status</th></tr></thead><tbody>
    ${d.destinations.map((x) => `<tr data-href="#/admin/package-setup/${x.id}"><td><strong>${esc(x.name)}</strong><br><small>${x.region === 'domestic' ? 'Pakistan' : esc(x.country)} · ${x.stays.map((s) => esc(s.cityName)).join(' + ')}</small></td>
      <td>${esc(x.airport)}${x.roadFrom.length ? `<br><small>road from ${x.roadFrom.join(', ')}</small>` : ''}</td><td><small>${x.visaProductId ? esc(visaLabel(x.visaProductId)) : 'None'}${x.insuranceRequired ? '<br>+ insurance' : ''}</small></td>
      <td>${x.minNights}–${x.maxNights}<br><small>book ${x.leadDays}+ days ahead</small></td><td><small>${x.months.length ? x.months.map((m) => MONTH_SHORT[m - 1]).join(', ') : 'All year'}</small></td>
      <td>${x.tours.filter((t) => t.active).length}</td><td>${x.active ? '<span class="badge badge-ok">Active</span>' : '<span class="badge badge-muted">Off</span>'}</td></tr>`).join('')}
    </tbody></table></div>`);
  $$('tr[data-href]', view).forEach((tr) => { tr.onclick = () => { location.hash = tr.dataset.href; }; });
  $('#charge', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    await busy(e.submitter, async () => { try { await api('/api/admin/package-charge', { method: 'PUT', body: { percent: Number(f.percent), fixed: Number(f.fixed) } }); toast('Service charge saved', 'success'); } catch (err) { toast(err.message, 'error'); } });
  });
}

async function destinationItem(view, id) {
  view.innerHTML = shell('package-setup', loading());
  const d = await api('/api/admin/package-setup');
  const isNew = id === 'new';
  const x = isNew ? { name: '', country: '', countryCode: '', region: 'international', airport: '', roadFrom: [], stays: [{ city: '', share: 1 }], visaProductId: null, visaNote: '', insuranceRequired: false, themes: [], months: [], minNights: 3, maxNights: 10, leadDays: 7, priority: 5, summary: '', notes: [], active: true, sort: 99, tours: [] }
    : d.destinations.find((y) => String(y.id) === String(id));
  if (!x) { view.innerHTML = shell('package-setup', empty('Destination not found', '', '<a class="btn btn-primary" href="#/admin/package-setup">Back</a>', 'pin')); return; }
  const cityOpts = (sel) => `<option value="">—</option>${d.hotelCities.map((c) => `<option value="${c.code}" ${c.code === sel ? 'selected' : ''}>${esc(c.city)} (${esc(c.country)})</option>`).join('')}`;
  const stays = [...x.stays, { city: '', share: '' }, { city: '', share: '' }].slice(0, 3);
  const tierOpts = (sel) => d.tiers.map((t) => `<option value="${t.key}" ${t.key === sel ? 'selected' : ''}>${esc(t.label)} and above</option>`).join('');
  const tourForm = (t) => `<form class="card tour-form" data-tour="${t.id || ''}">
    <div class="grid-2"><label class="field"><small>Name</small><input name="name" value="${esc(t.name || '')}" required></label>
    <label class="field"><small>Type</small><select name="kind"><option value="tour" ${t.kind !== 'transfer' ? 'selected' : ''}>Excursion</option><option value="transfer" ${t.kind === 'transfer' ? 'selected' : ''}>Transfer (in every package)</option></select></label></div>
    <div class="grid-3"><label class="field"><small>Included from</small><select name="minTier">${tierOpts(t.minTier || 'standard')}</select></label>
    <label class="field"><small>Price per adult (PKR)</small><input type="number" name="priceAdult" min="0" step="100" value="${t.priceAdult ?? ''}" required></label>
    <label class="field"><small>Price per child (PKR)</small><input type="number" name="priceChild" min="0" step="100" value="${t.priceChild ?? ''}"></label></div>
    <div class="grid-3"><label class="field"><small>Duration</small><input name="duration" value="${esc(t.duration || '')}" placeholder="e.g. Half day"></label>
    <label class="field"><small>Order</small><input type="number" name="priority" min="0" max="99" value="${t.priority ?? 0}"></label>
    <label class="check"><input type="checkbox" name="active" ${t.active !== false ? 'checked' : ''}> Active</label></div>
    <label class="field"><small>Description</small><input name="description" value="${esc(t.description || '')}"></label>
    ${isAdmin() ? `<div class="row gap"><button class="btn btn-primary btn-sm">${t.id ? 'Save tour' : 'Add tour'}</button>${t.id ? '<button type="button" class="btn btn-ghost btn-sm danger" data-del>Delete</button>' : ''}</div>` : ''}
  </form>`;
  view.innerHTML = shell('package-setup', `<div class="results-head"><a class="back" href="#/admin/package-setup">‹</a><div><h2>${isNew ? 'New destination' : esc(x.name)}</h2><small>${isNew ? 'Make Your Tour planner' : `${x.region === 'domestic' ? 'Pakistan' : esc(x.country)} · ${x.tours.length} tours and transfers`}</small></div></div>
    <form class="card" id="dest"><h4>Destination</h4>
      <div class="grid-3"><label class="field"><small>Name shown to customers</small><input name="name" value="${esc(x.name)}" required></label>
      <label class="field"><small>Country</small><input name="country" value="${esc(x.country)}" required></label>
      <label class="field"><small>Country code (2 letters)</small><input name="countryCode" value="${esc(x.countryCode)}" maxlength="2" required></label></div>
      <div class="grid-3"><label class="field"><small>Region</small><select name="region"><option value="international" ${x.region === 'international' ? 'selected' : ''}>International</option><option value="domestic" ${x.region === 'domestic' ? 'selected' : ''}>Within Pakistan</option></select></label>
      <label class="field"><small>Gateway airport code</small><input name="airport" value="${esc(x.airport)}" maxlength="3" placeholder="e.g. DXB" required></label>
      <label class="field"><small>Visa included</small><select name="visaProductId"><option value="">None (no visa required)</option>${d.visaProducts.map((v) => `<option value="${v.id}" ${v.id === x.visaProductId ? 'selected' : ''}>${esc(v.label)}${v.active ? '' : ' (inactive)'}</option>`).join('')}</select></label></div>
      <fieldset class="sub-fs"><legend>Travel by road (no flight) from</legend><div class="check-row">${d.departures.map((c) => `<label class="check"><input type="checkbox" name="roadFrom" value="${c.code}" ${x.roadFrom.includes(c.code) ? 'checked' : ''}> ${esc(c.city)}</label>`).join('')}</div></fieldset>
      <fieldset class="sub-fs"><legend>Hotel cities and share of nights</legend>${stays.map((s, i) => `<div class="grid-2"><label class="field"><small>City ${i + 1}</small><select name="stayCity">${cityOpts(s.city)}</select></label>
        <label class="field"><small>Share of nights (e.g. 0.6)</small><input type="number" name="stayShare" min="0.1" max="1" step="0.1" value="${s.share}"></label></div>`).join('')}</fieldset>
      <label class="field"><small>Visa note (shown when no visa is included)</small><textarea name="visaNote" rows="2">${esc(x.visaNote || '')}</textarea></label>
      <label class="check"><input type="checkbox" name="insuranceRequired" ${x.insuranceRequired ? 'checked' : ''}> Travel insurance is required (e.g. Schengen); the cheapest suitable plan is added</label>
      <div class="grid-3 mt"><label class="field"><small>Minimum nights</small><input type="number" name="minNights" min="1" max="30" value="${x.minNights}"></label>
      <label class="field"><small>Maximum nights</small><input type="number" name="maxNights" min="1" max="30" value="${x.maxNights}"></label>
      <label class="field"><small>Book at least (days before departure)</small><input type="number" name="leadDays" min="0" max="120" value="${x.leadDays}"></label></div>
      <div class="grid-3"><label class="field"><small>Priority (0–10)</small><input type="number" name="priority" min="0" max="10" value="${x.priority}"></label>
      <label class="field"><small>Display order</small><input type="number" name="sort" min="0" max="999" value="${x.sort}"></label>
      <label class="check"><input type="checkbox" name="active" ${x.active ? 'checked' : ''}> Offered to customers</label></div>
      <fieldset class="sub-fs"><legend>Months offered (none ticked = all year)</legend><div class="check-row">${MONTH_SHORT.map((m, i) => `<label class="check"><input type="checkbox" name="months" value="${i + 1}" ${x.months.includes(i + 1) ? 'checked' : ''}> ${m}</label>`).join('')}</div></fieldset>
      <fieldset class="sub-fs"><legend>Types of trip</legend><div class="check-row">${d.themes.map((t) => `<label class="check"><input type="checkbox" name="themes" value="${t.key}" ${x.themes.includes(t.key) ? 'checked' : ''}> ${esc(t.label)}</label>`).join('')}</div></fieldset>
      <label class="field"><small>Summary shown to customers</small><input name="summary" value="${esc(x.summary || '')}"></label>
      <label class="field"><small>Important notes (one per line)</small><textarea name="notes" rows="3">${esc((x.notes || []).join('\n'))}</textarea></label>
      ${isAdmin() ? `<button class="btn btn-primary">${isNew ? 'Create destination' : 'Save destination'}</button>` : ''}
    </form>
    ${isNew ? '' : `<div class="section-head"><h2>Local tours and transfers</h2></div>
      <p class="muted small">Transfers are included in every package level. An excursion is included in the level selected and every level above it; one excursion is scheduled per full day.</p>
      ${x.tours.map(tourForm).join('')}<h3 class="mt">Add a tour or transfer</h3>${tourForm({ active: true })}`}`);

  const form = $('#dest', view);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const cities = fd.getAll('stayCity'), shares = fd.getAll('stayShare');
    const body = {
      ...Object.fromEntries([...fd].filter(([k]) => !['roadFrom', 'months', 'themes', 'stayCity', 'stayShare'].includes(k))),
      roadFrom: fd.getAll('roadFrom'), months: fd.getAll('months').map(Number), themes: fd.getAll('themes'),
      stays: cities.map((c, i) => ({ city: c, share: Number(shares[i]) || 1 })).filter((s) => s.city),
      insuranceRequired: form.insuranceRequired.checked, active: form.active.checked, notes: form.notes.value,
      visaProductId: form.visaProductId.value ? Number(form.visaProductId.value) : null,
    };
    await busy(e.submitter, async () => {
      try {
        const r = await api(isNew ? '/api/admin/tour-destinations' : `/api/admin/tour-destinations/${x.id}`, { method: isNew ? 'POST' : 'PUT', body });
        toast('Destination saved', 'success');
        if (isNew) go(`/admin/package-setup/${r.destination.id}`, { replace: true }); else destinationItem(view, id);
      } catch (err) { toast(err.message, 'error'); }
    });
  });
  $$('.tour-form', view).forEach((tf) => {
    tf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = formData(tf);
      const body = { ...f, destinationId: x.id, active: tf.active.checked, priceAdult: Number(f.priceAdult), priceChild: f.priceChild === '' ? Number(f.priceAdult) : Number(f.priceChild), priority: Number(f.priority) || 0 };
      await busy(e.submitter, async () => {
        try { await api(tf.dataset.tour ? `/api/admin/local-tours/${tf.dataset.tour}` : '/api/admin/local-tours', { method: tf.dataset.tour ? 'PUT' : 'POST', body }); toast('Tour saved', 'success'); destinationItem(view, id); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
    $('[data-del]', tf)?.addEventListener('click', async () => {
      if (!(await confirmSheet('Delete this tour? Existing package orders are not affected.', { ok: 'Delete', danger: true }))) return;
      try { await api(`/api/admin/local-tours/${tf.dataset.tour}`, { method: 'DELETE' }); toast('Tour deleted'); destinationItem(view, id); } catch (err) { toast(err.message, 'error'); }
    });
  });
}

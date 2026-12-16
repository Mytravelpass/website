import { icon } from '../icons.js';
import { api, state, openFile } from '../api.js';
import { $, $$, esc, money, date, dateTime, todayISO, addDays, toast, sheet, busy, loading, empty, errorBox, badge, payBadge, countryOptions, confirmSheet, crumbs, progress } from '../ui.js';
import { go, needLogin } from '../nav.js';

const KEY = 'tp_isearch';
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;
function defaults() { return { startDate: todayISO(14), endDate: todayISO(28), standard: 1, senior: 0 }; }
function saved() { try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch { return null; } }
const save = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
const travellersText = (s) => { const n = s.standard + s.senior; return `${n} traveller${n > 1 ? 's' : ''}${s.senior ? ` (${s.senior} aged 66+)` : ''}`; };

function planCard(qt, s) {
  const p = qt.plan;
  const q = new URLSearchParams({ plan: p.id, start: s.startDate, end: s.endDate, std: s.standard, sen: s.senior });
  return `<div class="card plan-card">
    <div class="plan-head"><div><h3>${esc(p.name)}</h3><small>${esc(p.region || '')}</small></div>
      <div class="plan-price">${qt.available ? `<strong>${money(qt.total, p.currency)}</strong><small>${daysBetween(s.startDate, s.endDate)} days · ${travellersText(s)}</small>` : '<small class="warn-text">Not available for the selected criteria</small>'}</div></div>
    ${p.coverage ? `<p class="plan-cover">${icon('shield', 'sm')}<span>${esc(p.coverage)}</span></p>` : ''}
    <ul class="checklist compact">${p.benefits.slice(0, 6).map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
    <div class="plan-foot"><small class="muted">${qt.available ? (p.insurer ? `Underwritten by ${esc(p.insurer)}` : '') : esc(qt.reason || '')}</small>
      ${qt.available ? `<a class="btn btn-primary" href="#/insurance/buy?${q}">Select Plan</a>` : ''}</div>
  </div>`;
}

export async function home(view) {
  const s = { ...defaults(), ...(saved() || {}) };
  if (s.startDate < todayISO()) Object.assign(s, { startDate: todayISO(14), endDate: todayISO(28) });
  view.innerHTML = `
  <section class="hero hero-travel">
    <div class="hero-inner">
      <span class="overline">Travel Insurance Service</span>
      <h1>Travel Insurance</h1>
      <p>Obtain cover for emergency medical expenses, repatriation and travel disruption, including cover that meets Schengen visa requirements.</p>
    </div>
  </section>
  <div class="page page-overlap">
    <form class="card search-card" id="isearch" novalidate>
      <div class="search-grid ins-grid">
        <div class="dates">
          <label class="field"><small>Travel Start Date</small><input type="date" name="startDate" value="${s.startDate}" min="${todayISO()}" required></label>
          <label class="field"><small>Travel End Date</small><input type="date" name="endDate" value="${s.endDate}" min="${s.startDate}" required></label>
        </div>
        <button type="button" class="field-btn pax-btn" data-trav><small>Travellers</small><span id="trav-label"></span></button>
        <button class="btn btn-primary btn-lg search-go" type="submit">${icon('search')}<span>View Plans</span></button>
      </div>
      <p class="muted small nights-note" id="days-note"></p>
    </form>
    <section class="section">
      <div class="section-head"><h2>Available Plans</h2><span class="muted small">Premiums are inclusive of applicable taxes and charges.</span></div>
      <div id="plans">${loading('Calculating premiums…')}</div>
    </section>
    <section class="section">
      <div class="card"><h4>Important Information</h4>
        <ul class="checklist compact">
          <li>Cover is subject to the terms, conditions and exclusions set out in the policy wording issued by the insurer.</li>
          <li>Pre-existing medical conditions are generally excluded unless declared to and accepted by the insurer.</li>
          <li>The policy certificate is issued after payment and is available under My Bookings for presentation to the embassy or at immigration.</li>
          <li>To verify whether travel insurance is mandatory for your destination, please refer to <a href="#/requirements">Travel Requirements</a>.</li>
        </ul></div>
    </section>
  </div>`;
  const form = $('#isearch', view);
  const label = () => {
    $('#trav-label', view).textContent = travellersText(s);
    $('#days-note', view).textContent = s.endDate >= s.startDate ? `Period of cover: ${daysBetween(s.startDate, s.endDate)} days` : '';
  };
  const quote = async () => {
    const el = $('#plans', view);
    el.innerHTML = loading('Calculating premiums…');
    try {
      const d = await api('/api/insurance/quote', { method: 'POST', body: { startDate: s.startDate, endDate: s.endDate, standard: s.standard, senior: s.senior } });
      el.innerHTML = d.quotes.length ? `<div class="plan-grid">${d.quotes.map((qt) => planCard(qt, s)).join('')}</div>` : empty('No Plans Available', 'Travel insurance plans are not available at the moment. Please try again later.', '', 'shield');
    } catch (e) { el.innerHTML = errorBox(e.message); }
  };
  label(); quote();
  form.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'startDate') { s.startDate = t.value; form.endDate.min = s.startDate; if (s.endDate < s.startDate) { s.endDate = addDays(s.startDate, 7); form.endDate.value = s.endDate; } }
    if (t.name === 'endDate') s.endDate = t.value;
    save(s); label();
  });
  $('[data-trav]', view).onclick = () => travellerSheet(s, () => { save(s); label(); quote(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!s.startDate || !s.endDate || s.endDate < s.startDate) return toast('The travel end date cannot be before the start date.', 'error');
    save(s); quote();
  });
}

function travellerSheet(s, onDone) {
  const row = (k, label, hint) => `<div class="stepper-row"><div><strong>${label}</strong><small>${hint}</small></div><div class="stepper"><button type="button" data-dec="${k}" aria-label="Fewer ${label}">−</button><span data-val="${k}">${s[k]}</span><button type="button" data-inc="${k}" aria-label="More ${label}">+</button></div></div>`;
  const sh = sheet(`<h3>Travellers</h3>${row('standard', 'Travellers aged up to 65', 'Including children')}${row('senior', 'Travellers aged 66 to 80', 'Senior premium applies')}
    <button class="btn btn-primary block mt" data-done>Confirm</button>`, { onClose: onDone });
  sh.el.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const k = t.dataset.inc || t.dataset.dec;
    if (k) {
      const next = s[k] + (t.dataset.inc ? 1 : -1);
      if (next < 0 || (t.dataset.inc && s.standard + s.senior >= 9)) return t.dataset.inc ? toast('A maximum of nine (9) travellers may be covered per policy.') : null;
      if (!t.dataset.inc && s.standard + s.senior <= 1) return;
      s[k] = next;
      $$('[data-val]', sh.el).forEach((v) => { v.textContent = s[v.dataset.val]; });
    }
    if (t.dataset.done !== undefined) sh.close();
  });
}

// ---------------- Purchase ----------------
const DRAFT = (k) => `tp_ins_${k}`;
export async function buy(view, _p, params) {
  const s = { startDate: params.get('start'), endDate: params.get('end'), standard: Number(params.get('std') || 1), senior: Number(params.get('sen') || 0) };
  const planId = Number(params.get('plan'));
  if (!planId || !s.startDate || !s.endDate) return go('/insurance', { replace: true }); // opened without choosing a plan
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  let d;
  try { d = await api('/api/insurance/quote', { method: 'POST', body: s }); }
  catch (e) { view.innerHTML = `<div class="page">${empty('Quotation Unavailable', e.message, '<a class="btn btn-primary" href="#/insurance">Return to Travel Insurance</a>', 'shield')}</div>`; return; }
  const qt = d.quotes.find((x) => x.plan.id === planId);
  if (!qt || !qt.available) { view.innerHTML = `<div class="page">${empty('Plan Not Available', qt?.reason || 'The selected plan is not available. Please select another plan.', '<a class="btn btn-primary" href="#/insurance">View Plans</a>', 'shield')}</div>`; return; }
  const p = qt.plan;
  const n = s.standard + s.senior;
  const draftKey = DRAFT(params.toString());
  let dr = {};
  try { dr = JSON.parse(sessionStorage.getItem(draftKey)) || {}; } catch {}
  const u = state.user;
  const c = dr.contact || {};
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['Travel Insurance', '#/insurance'], ['Application']])}
    <div class="results-head"><a href="#/insurance" class="back" aria-label="Back">‹</a><div><h2>Travel Insurance Application</h2><small>${esc(p.name)}</small></div></div>
    ${progress('insurance', 2)}
    <div class="card"><h4>${esc(p.name)}</h4>
      ${p.coverage ? `<p class="plan-cover">${icon('shield', 'sm')}<span>${esc(p.coverage)}</span></p>` : ''}
      <div class="kv"><span>Area of Cover</span><span>${esc(p.region || '—')}</span></div>
      <div class="kv"><span>Period of Cover</span><span>${date(s.startDate, { day: 'numeric', month: 'short', year: 'numeric' })} – ${date(s.endDate, { day: 'numeric', month: 'short', year: 'numeric' })} (${d.trip.days} days)</span></div>
      <div class="kv"><span>Travellers</span><span>${travellersText(s)}</span></div>
      ${p.insurer ? `<div class="kv"><span>Insurer</span><span>${esc(p.insurer)}</span></div>` : ''}
      <ul class="checklist compact mt">${p.benefits.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
    </div>
    <form id="ins-form" novalidate>
      <fieldset class="card"><legend>Travel Information</legend>
        <label class="field"><small>Destination Country (or Countries)</small><input name="destination" value="${esc(dr.destination || '')}" placeholder="e.g. France, Germany" required></label>
      </fieldset>
      ${Array.from({ length: n }, (_, i) => { const t = dr.travellers?.[i] || {}; return `<fieldset class="card trav" data-i="${i}"><legend>Traveller ${i + 1}${i >= s.standard ? ' · Aged 66 to 80' : ''}</legend>
        <p class="hint">Details must be entered exactly as they appear in the passport.</p>
        <div class="grid-3"><label class="field"><small>Title</small><select name="title">${['MR', 'MRS', 'MS', 'MISS', 'MSTR'].map((x) => `<option ${t.title === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="field"><small>Given Name(s)</small><input name="firstName" value="${esc(t.firstName)}" required></label>
        <label class="field"><small>Surname</small><input name="lastName" value="${esc(t.lastName)}" required></label></div>
        <div class="grid-2"><label class="field"><small>Date of Birth</small><input type="date" name="birthDate" value="${esc(t.birthDate)}" max="${todayISO()}" required></label>
        <label class="field"><small>Nationality</small><select name="nationality">${countryOptions(t.nationality || 'PK')}</select></label>
        <label class="field"><small>Passport Number</small><input name="passportNumber" value="${esc(t.passportNumber)}" autocapitalize="characters" required></label>
        <label class="field"><small>CNIC Number (optional)</small><input name="cnic" value="${esc(t.cnic)}" inputmode="numeric" placeholder="42101-1234567-1"></label></div>
      </fieldset>`; }).join('')}
      <fieldset class="card"><legend>Contact Information</legend><p class="hint">The policy certificate will be sent to these details.</p>
        <label class="field"><small>Full Name</small><input name="c_name" value="${esc(c.name || u?.name || '')}" autocomplete="name" required></label>
        <div class="grid-2"><label class="field"><small>Email Address</small><input type="email" name="c_email" value="${esc(c.email || u?.email || '')}" autocomplete="email" required></label>
        <label class="field"><small>Mobile Number</small><input type="tel" name="c_phone" value="${esc(c.phone || u?.phone || '')}" autocomplete="tel" placeholder="With country code" required></label></div>
      </fieldset>
      <div class="card"><label class="declare"><input type="checkbox" name="declaration" ${dr.declaration ? 'checked' : ''}><span>I declare that the information provided is true and complete, that the travellers are in good health and are not travelling against medical advice, and that I accept the terms, conditions and exclusions of the policy.</span></label></div>
      <div class="paybar"><div><small>Total Premium</small><strong>${money(qt.total, p.currency)}</strong></div>
        <button class="btn btn-primary btn-lg" type="submit">${state.user ? 'Proceed to Payment' : 'Log In to Continue'}</button></div>
      <p class="muted small center">The final premium is calculated on the basis of each traveller's date of birth.</p>
    </form></div>`;

  const form = $('#ins-form', view);
  const collect = () => ({
    destination: form.destination.value.trim(),
    travellers: $$('.trav', form).map((fs) => Object.fromEntries($$('input,select', fs).map((el) => [el.name, el.value.trim()]))),
    contact: { name: form.c_name.value.trim(), email: form.c_email.value.trim(), phone: form.c_phone.value.trim() },
    declaration: form.declaration.checked,
  });
  form.addEventListener('input', () => sessionStorage.setItem(draftKey, JSON.stringify(collect())));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = collect();
    sessionStorage.setItem(draftKey, JSON.stringify(data));
    if (!state.user) return needLogin();
    const missing = [...form.querySelectorAll('[required]')].find((el) => !el.value.trim());
    if (missing) { missing.focus(); return toast('Please complete all mandatory fields.', 'error'); }
    if (!data.declaration) return toast('Please confirm the declaration before proceeding.', 'error');
    await busy(e.submitter, async () => {
      try {
        const { policy } = await api('/api/insurance/policies', { method: 'POST', body: { planId, startDate: s.startDate, endDate: s.endDate, ...data } });
        sessionStorage.removeItem(draftKey);
        toast('Application received. Payment is required for the policy to be issued.', 'success');
        go(`/pay/insurance/${policy.ref}`, { replace: true });
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

// ---------------- Policy detail (customer) ----------------
export async function policy(view, { ref }) {
  if (!state.user) return needLogin();
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  const { policy: t } = await api(`/api/insurance/policies/${encodeURIComponent(ref)}`);
  const longDate = (x) => date(x, { day: 'numeric', month: 'short', year: 'numeric' });
  const alerts = {
    pending_payment: 'Payment is required for the policy to be issued.',
    payment_review: 'Your bank transfer is being verified.',
    paid: 'Payment received. The policy is being issued by the insurer. The policy certificate will be available shortly.',
    issued: 'Your policy has been issued. Please carry a copy of the policy certificate during travel.',
  };
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['My Bookings', '#/trips'], [`Travel Insurance ${t.ref}`]])}
    <div class="results-head"><a href="#/trips" class="back" aria-label="Back">‹</a><div><h2>Travel Insurance ${esc(t.ref)}</h2><small>Submitted on ${dateTime(t.createdAt)}</small></div>${badge(t.status, 'insurance')}</div>
    <div class="card pnr-card"><div><small>Policy Number</small><strong class="pnr${t.policyNumber ? '' : ' pnr-pending'}">${esc(t.policyNumber || 'Issued after payment')}</strong></div></div>
    ${alerts[t.status] ? `<div class="alert ${t.status === 'pending_payment' ? 'alert-warn' : 'alert-info'}">${esc(alerts[t.status])}</div>` : ''}
    <div class="card"><h4>${esc(t.plan.name)}</h4>
      ${t.plan.coverage ? `<p class="plan-cover">${icon('shield', 'sm')}<span>${esc(t.plan.coverage)}</span></p>` : ''}
      <div class="kv"><span>Destination</span><span>${esc(t.trip.destination)}</span></div>
      <div class="kv"><span>Period of Cover</span><span>${longDate(t.trip.startDate)} – ${longDate(t.trip.endDate)} (${t.trip.days} days)</span></div>
      ${t.plan.insurer ? `<div class="kv"><span>Insurer</span><span>${esc(t.plan.insurer)}</span></div>` : ''}
    </div>
    <div class="card"><h4>Insured Travellers</h4>${t.travellers.map((x) => `<div class="kv"><span>${esc(x.title)} ${esc(x.firstName)} ${esc(x.lastName)}<br><small class="muted">Passport ${esc(x.passportNumber)} · Date of birth ${longDate(x.birthDate)}</small></span><span>${money(x.premium, t.currency)}</span></div>`).join('')}</div>
    ${t.attachments.length ? `<div class="card"><h4>Documents</h4>${t.attachments.map((a) => `<button class="doc" data-att="${a.id}">${icon('doc', 'sm')} ${esc(a.label)}<small>${esc(a.filename)} · ${dateTime(a.created_at)}</small></button>`).join('')}</div>` : ''}
    <div class="card"><h4>Payment Details</h4><div class="kv total"><span>Total Premium</span><span>${money(t.amount, t.currency)}</span></div>
      ${t.payments.map((p) => `<div class="kv"><span>${esc(p.method.replace('_', ' '))} · ${esc(p.ref)}</span><span>${payBadge(p.status)}</span></div>`).join('')}</div>
    ${t.status === 'pending_payment' ? '<button class="link danger block-center" id="cancel-i">Withdraw Application</button>' : ''}
    ${t.status === 'pending_payment' ? `<div class="paybar"><div><small>Amount Payable</small><strong>${money(t.amount, t.currency)}</strong></div><a class="btn btn-primary btn-lg" href="#/pay/insurance/${t.ref}">Make Payment</a></div>` : ''}
  </div>`;
  $$('[data-att]', view).forEach((x) => { x.onclick = () => openFile(`/api/attachments/${x.dataset.att}`).catch((e) => toast(e.message, 'error')); });
  $('#cancel-i', view)?.addEventListener('click', async (e) => {
    if (!(await confirmSheet('Are you sure you wish to withdraw this travel insurance application?', { ok: 'Withdraw Application', danger: true }))) return;
    await busy(e.target, async () => {
      try { await api(`/api/insurance/policies/${t.ref}/cancel`, { method: 'POST' }); toast('The application has been withdrawn.'); policy(view, { ref }); }
      catch (err) { toast(err.message, 'error'); }
    });
  });
}

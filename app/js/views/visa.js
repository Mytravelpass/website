import { icon } from '../icons.js';
import { countryPicture } from '../art.js';
import { api, state, openFile } from '../api.js';
import { $, $$, esc, money, date, dateTime, todayISO, toast, busy, loading, empty, errorBox, formData, prepareUpload, badge, countryOptions, confirmSheet, crumbs, progress } from '../ui.js';
import { go, needLogin } from '../nav.js';

let productsCache = null;
async function products() {
  if (!productsCache || Date.now() - productsCache.at > 5 * 60000) productsCache = { at: Date.now(), list: (await api('/api/visa/products')).products };
  return productsCache.list;
}

// Student visas are a sub-section of Visa: listings that carry a university shortlist (every student listing
// has one, and no visit/immigration listing does) - more reliable than matching words in visaType, which
// misses a real listing whenever its own government calls the document something else ("Long Stay (D) Study
// Visa", "Study Visa (D3)") that doesn't contain "student" or "study permit".
const isStudent = (p) => !!(p.universities && p.universities.length);

// Within Student Visas, listings are grouped into their own sub-section by study level. Only Undergraduate
// exists today (every listing is a direct-entry bachelor's degree on Intermediate/FSc/FA/ICS, no foundation
// year); a Postgraduate (or other) sub-section appears on its own once a listing carries that level.
const LEVEL_LABEL = { undergraduate: 'Undergraduate Programs' };
const LEVEL_DESC = { undergraduate: 'Direct entry to a bachelor’s degree on Intermediate/FSc/FA/ICS (12 years of schooling) - every university below accepts this qualification directly, with no foundation year.' };

// A real university crest isn't ours to scrape and host (same rule this site applies to airline logos),
// so each eligible university gets a neutral initials badge instead, coloured deterministically by name.
const uniHash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const uniInitials = (name) => (String(name || '').match(/\b[A-Z]/g) || []).join('').slice(0, 3) || String(name || '').slice(0, 2).toUpperCase();
const uniMark = (name) => `<span class="air-mark" style="--air:hsl(${uniHash(name) % 360} 45% 30%)"><b>${esc(uniInitials(name))}</b></span>`;

export async function list(view, _p, q) {
  const tab = ['mine', 'immigration', 'student'].includes(q?.get('tab')) ? q.get('tab') : 'browse';
  const hero = tab === 'immigration'
    ? { overline: 'Immigration', h1: 'Immigration', p: 'Tell us where you want to live. We set out each route to work or settle there and what it asks of you, country by country.' }
    : tab === 'student'
      ? { overline: 'Student Visas', h1: 'Student Visas', p: 'Study abroad: bring your documents. We show what each country asks for and what every document in your file must show.' }
      : { overline: 'Visa Facilitation', h1: 'Visa', p: 'Bring your documents. We show exactly what your country asks for, check each one and prepare your application.' };
  view.innerHTML = `<section class="hero hero-sm hero-travel"><div class="hero-inner"><span class="overline">${esc(hero.overline)}</span><h1>${esc(hero.h1)}</h1><p>${esc(hero.p)}</p>
    <div class="seg seg-hero"><a class="${tab === 'browse' ? 'on' : ''}" href="#/visa">Visit Visas</a><a class="${tab === 'student' ? 'on' : ''}" href="#/visa?tab=student">Student Visas</a><a class="${tab === 'mine' ? 'on' : ''}" href="#/visa?tab=mine">Application Status</a><a class="${tab === 'immigration' ? 'on' : ''}" href="#/visa?tab=immigration">Immigration</a></div></div></section>
    <div class="${tab === 'immigration' ? 'page' : 'page page-overlap'}" id="vbody">${loading()}</div>`;
  const body = $('#vbody', view);
  if (tab === 'immigration') { await immigration(body, q); return; }
  if (tab === 'mine') {
    if (!state.user) { body.innerHTML = empty('Application Status', 'Please log in to view the status of your visa applications.', '<a class="btn btn-primary" href="#/login?next=%2Fvisa%3Ftab%3Dmine">Log In</a>'); return; }
    const { applications } = await api('/api/visa/applications');
    body.innerHTML = applications.length ? applications.map((a) => `<a class="card trip" href="#/visa-app/${a.ref}"><div class="trip-top"><strong><span class="cc">${esc(a.product?.countryCode || '')}</span>${esc(a.product?.country || '')}</strong>${badge(a.status)}</div>
        <small>${esc(a.product?.visaType || '')} · ${esc(a.applicant.fullName)}</small>
        <div class="trip-bottom"><small class="muted">${esc(a.ref)} · ${dateTime(a.createdAt)}</small><strong>${money(a.amount, a.currency)}</strong></div></a>`).join('')
      : empty('No Applications on Record', 'No visa applications have been submitted from this account.', '<a class="btn btn-primary" href="#/visa">View Visa Options</a>');
    return;
  }
  body.innerHTML = `<div class="card search-card"><label class="field"><small>Destination Country</small><input type="search" id="vq" placeholder="Search a country, e.g. Turkey" aria-label="Search visa by country"></label></div><div id="vlist">${loading()}</div>
    <p class="inset-note">${esc(state.config?.appName || 'My Travel Pass')} provides visa facilitation services only. Visa decisions, government fees and processing times are determined solely by the embassy or issuing authority concerned.</p>`;
  let all;
  try { all = await products(); } catch (e) { $('#vlist', view).innerHTML = errorBox(e.message); return; }
  const countryCards = (ps2) => Object.entries(ps2.reduce((g, p) => { (g[p.country] = g[p.country] || []).push(p); return g; }, {}))
    .map(([country, ps]) => `
      <div class="card visa-group">${countryPicture(ps[0].countryCode, country, { cls: 'visa-img' })}<div class="visa-body"><h3><span class="cc">${esc(ps[0].countryCode)}</span>${esc(country)}</h3>
      ${ps.map((p) => `<a class="visa-row" href="#/visa/${p.id}"><div><strong>${esc(p.visaType)}</strong><small>${esc(p.processingDays || '')}${p.stay ? ' · ' + esc(p.stay) : ''}</small></div><div class="price">${money(p.fee, p.currency)}<span class="chev">›</span></div></a>`).join('')}</div></div>`).join('');
  const draw = (term = '') => {
    const s = term.toLowerCase();
    const items = all.filter((p) => isStudent(p) === (tab === 'student')).filter((p) => !s || p.country.toLowerCase().includes(s) || p.countryCode.toLowerCase() === s || p.visaType.toLowerCase().includes(s) || (s === 'dubai' && p.countryCode === 'AE'));
    if (!items.length) { $('#vlist', view).innerHTML = empty('No Matching Visa', 'Visa applications for more destinations are being added. Check the entry requirements for your passport under Travel Requirements.', '<a class="btn btn-ghost" href="#/requirements">Travel Requirements</a>'); return; }
    if (tab === 'student') {
      // Student Visas is split into sub-sections by study level (only Undergraduate exists today; a
      // Postgraduate sub-section appears automatically the day a listing with level: 'postgraduate' is added).
      const byLevel = {};
      items.forEach((p) => { const lv = p.level || 'undergraduate'; (byLevel[lv] = byLevel[lv] || []).push(p); });
      $('#vlist', view).innerHTML = Object.entries(byLevel).map(([lv, ps]) => `
        <div class="subsection-head"><h3>${esc(LEVEL_LABEL[lv] || 'Programs')}</h3><p class="muted small">${esc(LEVEL_DESC[lv] || '')}</p></div>
        ${countryCards(ps)}`).join('');
      return;
    }
    $('#vlist', view).innerHTML = countryCards(items);
  };
  const pre = q?.get('country') || '';
  if (pre) $('#vq', view).value = pre;
  draw(pre);
  $('#vq', view).addEventListener('input', (e) => draw(e.target.value.trim()));
}

// Country names for the Immigration subsection's catalogue, which is keyed by ISO code only
// (world.js has the full list server-side; this is the small subset of destinations we currently cover).
const IMMI_COUNTRY = { PT: 'Portugal', GR: 'Greece', ES: 'Spain', AE: 'United Arab Emirates', TR: 'Turkey', MT: 'Malta', DM: 'Dominica', AG: 'Antigua and Barbuda', GD: 'Grenada', LC: 'Saint Lucia', KN: 'St Kitts and Nevis', US: 'United States', CA: 'Canada', GB: 'United Kingdom', DE: 'Germany', AU: 'Australia', NZ: 'New Zealand', SA: 'Saudi Arabia', QA: 'Qatar', BH: 'Bahrain', IT: 'Italy', CY: 'Cyprus', HU: 'Hungary', TH: 'Thailand', MY: 'Malaysia', PH: 'Philippines', ID: 'Indonesia' };

let immiCache = null;
async function immigrationData() {
  if (!immiCache) immiCache = await api('/api/visa/immigration');
  return immiCache;
}

async function immigration(body, q) {
  body.innerHTML = loading('Loading immigration options…');
  let data;
  try { data = await immigrationData(); } catch (e) { body.innerHTML = errorBox(e.message); return; }
  const activeType = data.types.some(([k]) => k === q?.get('type')) ? q.get('type') : '';
  const typeLabel = (k) => data.types.find(([t]) => t === k)?.[1] || k;
  // one card per country, its programmes listed inside (sorted by country name)
  const groups = Object.entries(data.programs)
    .map(([code, programs]) => ({ code, country: IMMI_COUNTRY[code] || code, programs: programs.filter((p) => !activeType || p.type === activeType) }))
    .filter((g) => g.programs.length)
    .sort((x, y) => x.country.localeCompare(y.country));
  const fact = (label, value) => (value && value !== '—' ? `<div class="ifact"><dt>${label}</dt><dd>${esc(value)}</dd></div>` : '');
  body.innerHTML = `
    <div class="chips immi-filter" id="itype"><button type="button" data-type="" class="chip ${activeType ? '' : 'active'}">All Types</button>${data.types.map(([k, label]) => `<button type="button" data-type="${esc(k)}" class="chip ${activeType === k ? 'active' : ''}">${esc(label)}</button>`).join('')}</div>
    <p class="immi-count">${groups.length} ${groups.length === 1 ? 'country' : 'countries'} · ${groups.reduce((n, g) => n + g.programs.length, 0)} programmes</p>
    <div id="iprograms">${groups.length ? groups.map((g) => `
      <article class="card immi-card">
        <h3 class="immi-country"><span class="cc">${esc(g.code)}</span>${esc(g.country)}</h3>
        ${g.programs.map((p) => `
        <section class="immi-prog">
          <div class="immi-prog-head"><h4>${esc(p.name)}</h4><span class="immi-type">${esc(typeLabel(p.type))}</span></div>
          <p class="immi-summary">${esc(p.summary)}</p>
          <dl class="ifacts">${fact('Minimum investment', p.minInvestment)}${fact('Processing time', p.processingTime)}${fact('Residency', p.pathToResidency)}${fact('Citizenship', p.pathToCitizenship)}</dl>
          ${p.note ? `<p class="immi-note">${esc(p.note)}</p>` : ''}
        </section>`).join('')}
      </article>`).join('') : empty('No Programmes Listed', 'No immigration programmes match this filter yet. More destinations are being added.', '', 'passport')}</div>
    <p class="inset-note">Programme rules and figures are set by each country’s government and change often. Confirm the current requirements before committing funds. Looking for a destination that is not listed? Our <a href="#/partners/visa-immigration-consultants">Visa &amp; Immigration Consultant partners</a> cover more countries.</p>`;
  $$('#itype .chip', body).forEach((a) => { a.onclick = () => go(`/visa?tab=immigration${a.dataset.type ? '&type=' + a.dataset.type : ''}`); });
}

function docItem(r, n) {
  return `<li class="doc-item">
    <div class="doc-title"><span class="doc-num">${n}</span><strong>${esc(r.label)}</strong><span class="req-tag ${r.required ? 'req-tag-must' : ''}">${r.required ? 'Mandatory' : 'If applicable'}</span></div>
    ${r.details?.length ? `<ul class="doc-details">${r.details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
  </li>`;
}

export async function detail(view, { id }) {
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  const { product: p, generalNotes = [] } = await api(`/api/visa/products/${encodeURIComponent(id)}`);
  const must = p.requirements.filter((r) => r.required);
  const extra = p.requirements.filter((r) => !r.required);
  view.innerHTML = `<div class="page narrow visa-detail">
    ${crumbs([['Visa', '#/visa'], [`${p.country} · ${p.visaType}`]])}
    <div class="results-head"><a href="#/visa" class="back" aria-label="Back">‹</a><div><h1>${esc(p.country)}</h1><small>${esc(p.visaType)}</small></div></div>
    ${countryPicture(p.countryCode, p.country, { cls: 'visa-banner' })}
    ${progress('visa', 1)}
    <div class="card"><div class="facts">
      ${p.universities?.length ? `<div><small>Our One-Time Processing Fee</small><strong>${money(p.fee, p.currency)}</strong></div>` : `
      <div><small>Processing Time</small><strong>${esc(p.processingDays || '—')}</strong></div>
      <div><small>Permitted Stay</small><strong>${esc(p.stay || '—')}</strong></div>
      <div><small>Validity</small><strong>${esc(p.validity || '—')}</strong></div>
      <div><small>Service Fee</small><strong>${money(p.fee, p.currency)}</strong></div>`}
    </div>${p.description ? `<p class="visa-desc">${esc(p.description)}</p>` : ''}</div>

    ${p.universities?.length ? `<div class="card docs-card">
      <div class="docs-head"><div><h3>Eligible Universities</h3><p class="muted small">A shortlist of institutions we have researched where this qualification is accepted. Select one to see its estimated costs and document checklist, then apply. Tuition is this school's own estimate, paid by you directly - it is never collected by us.</p></div></div>
      <div class="uni-grid">${[...p.universities].sort((a, b) => a.tuition - b.tuition).map((u) => `<a class="uni-card" href="#/visa/${p.id}/university/${encodeURIComponent(u.name)}">${uniMark(u.name)}<strong>${esc(u.name)}</strong><small>${esc(u.program)}</small><div class="uni-cost"><small>Tuition (est.)</small><strong>${money(u.tuition, p.currency)}</strong></div>${u.scholarships?.length ? `<small class="muted">${u.scholarships.length > 1 ? `${u.scholarships.length} scholarships available` : 'Scholarship available'}</small>` : ''}</a>`).join('')}</div>
    </div>` : ''}

    <div class="card docs-card">
      <div class="docs-head"><div><h3>Required Documents</h3><p class="muted small">Please arrange the following documents before beginning your application. Each item lists exactly what is required.</p></div>
        <button class="btn btn-ghost btn-sm no-print" id="print-list" type="button">${icon('doc', 'sm')} Print Checklist</button></div>
      <h4 class="doc-group">Mandatory Documents <small>(${must.length})</small></h4>
      <ol class="doc-list">${must.map((r, i) => docItem(r, i + 1)).join('')}</ol>
      ${extra.length ? `<h4 class="doc-group">Additional Documents, If Applicable <small>(${extra.length})</small></h4>
      <p class="muted small">Required only in the circumstances described, or recommended to strengthen the application.</p>
      <ol class="doc-list">${extra.map((r, i) => docItem(r, must.length + i + 1)).join('')}</ol>` : ''}
    </div>

    ${p.notes?.length ? `<div class="card"><h4>Important Information</h4><ul class="checklist compact">${p.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${generalNotes.length ? `<div class="card"><h4>General Requirements for All Visas</h4><ul class="checklist compact">${generalNotes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="muted small">To verify passport, visa and health requirements for your journey, please also refer to <a href="#/requirements">Travel Requirements</a>.</p></div>` : ''}

    <div class="paybar"><div><small>${p.universities?.length ? 'Our One-Time Processing Fee' : 'Service Fee'}</small><strong>${money(p.fee, p.currency)}</strong></div><a class="btn btn-primary btn-lg" href="#/visa/${p.id}/apply">Begin Application</a></div>
  </div>`;
  $('#print-list', view).onclick = () => window.print();
}

export async function universityDetail(view, { id, u }) {
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  const { product: p, generalNotes = [] } = await api(`/api/visa/products/${encodeURIComponent(id)}`);
  const uni = p.universities?.find((x) => x.name === u);
  if (!uni) { view.innerHTML = `<div class="page">${errorBox('That university is no longer listed for this country.')}<a class="btn btn-ghost" href="#/visa/${p.id}">Back to ${esc(p.country)}</a></div>`; return; }
  const must = p.requirements.filter((r) => r.required);
  const extra = p.requirements.filter((r) => !r.required);
  view.innerHTML = `<div class="page narrow visa-detail">
    ${crumbs([['Visa', '#/visa'], [`${p.country} · ${p.visaType}`, `#/visa/${p.id}`], [uni.name]])}
    <div class="results-head"><a href="#/visa/${p.id}" class="back" aria-label="Back">‹</a><div><h2>${esc(uni.name)}</h2><small>${esc(uni.program)} · ${esc(p.country)}</small></div></div>
    ${progress('visa', 1)}
    <div class="card"><div class="uni-card-head">${uniMark(uni.name)}<div><strong>${esc(uni.name)}</strong><small>${esc(uni.program)}</small></div></div></div>

    ${(() => {
      const items = [{ label: `Tuition (${uni.program})`, amount: uni.tuition }, ...(p.externalCosts || [])];
      const sum = items.reduce((s, x) => s + x.amount, 0);
      return `<div class="card">
        <h4>Estimated Costs You Pay Directly <small class="muted">(not collected by us)</small></h4>
        <div class="kv-list">${items.map((x) => `<div class="kv"><span>${esc(x.label)}</span><span>${money(x.amount, p.currency)}</span></div>`).join('')}</div>
        <div class="kv total"><span>Total Estimated Cost (paid by you)</span><span>${money(sum, p.currency)}</span></div>
        <p class="muted small">These are estimates for budgeting only, paid directly by you to the institution, government and airline as each becomes due - never to us. When you're ready to book, you can <a href="#/">search flights to ${esc(p.country)}</a> with us too.</p>
      </div>`;
    })()}

    ${uni.scholarships?.length ? `<div class="card"><h4>Scholarships You Can Apply For <small class="muted">(not guaranteed, and not collected or paid by us - you apply directly to the university)</small></h4><ul class="checklist compact">${uni.scholarships.map((s) => `<li><strong>${esc(s.name)}</strong> - ${esc(s.benefit)}. ${esc(s.eligibility)}</li>`).join('')}</ul></div>` : ''}

    <div class="card docs-card">
      <div class="docs-head"><div><h3>Required Documents</h3><p class="muted small">Please arrange the following documents before beginning your application to ${esc(uni.name)}. Each item lists exactly what is required.</p></div>
        <button class="btn btn-ghost btn-sm no-print" id="print-list" type="button">${icon('doc', 'sm')} Print Checklist</button></div>
      <h4 class="doc-group">Mandatory Documents <small>(${must.length})</small></h4>
      <ol class="doc-list">${must.map((r, i) => docItem(r, i + 1)).join('')}</ol>
      ${extra.length ? `<h4 class="doc-group">Additional Documents, If Applicable <small>(${extra.length})</small></h4>
      <p class="muted small">Required only in the circumstances described, or recommended to strengthen the application.</p>
      <ol class="doc-list">${extra.map((r, i) => docItem(r, must.length + i + 1)).join('')}</ol>` : ''}
    </div>

    ${p.notes?.length ? `<div class="card"><h4>Important Information</h4><ul class="checklist compact">${p.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${generalNotes.length ? `<div class="card"><h4>General Requirements for All Visas</h4><ul class="checklist compact">${generalNotes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="muted small">To verify passport, visa and health requirements for your journey, please also refer to <a href="#/requirements">Travel Requirements</a>.</p></div>` : ''}

    <div class="paybar"><div><small>Our One-Time Processing Fee</small><strong>${money(p.fee, p.currency)}</strong></div><a class="btn btn-primary btn-lg" href="#/visa/${p.id}/apply?u=${encodeURIComponent(uni.name)}">Apply to ${esc(uni.name)}</a></div>
  </div>`;
  $('#print-list', view).onclick = () => window.print();
}

export async function apply(view, { id }, q) {
  if (!state.user) return needLogin();
  const { product: p } = await api(`/api/visa/products/${encodeURIComponent(id)}`);
  const u = state.user;
  const uniName = q?.get('u') || '';
  const chosenUni = uniName ? p.universities?.find((x) => x.name === uniName) : null;
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['Visa', '#/visa'], [`${p.country} · ${p.visaType}`, `#/visa/${p.id}`], ['Application Form']])}
    <div class="results-head"><a href="#/visa/${p.id}" class="back" aria-label="Back">‹</a><div><h2>Visa Application · ${esc(p.country)}</h2><small>${esc(p.visaType)}</small></div></div>
    ${progress('visa', 2)}
    ${chosenUni ? `<div class="card uni-chosen">${uniMark(chosenUni.name)}<div><small>Applying to</small><strong>${esc(chosenUni.name)}</strong><small>${esc(chosenUni.program)} · Tuition (est.) ${money(chosenUni.tuition, p.currency)}</small></div></div>` : ''}
    <form id="vform" novalidate>
      ${state.config?.passportScan ? `<div class="card"><h4>Scan Your Passport</h4><p class="muted small">Upload a photo of your passport's photo page and we'll fill in the fields below for you to check.</p><label class="btn btn-ghost btn-sm upload">Scan to Auto-fill<input type="file" id="scan-passport" accept="image/*" hidden></label></div>` : ''}
      <fieldset class="card"><legend>Applicant Details (as per passport)</legend>
        <label class="field"><small>Full Name</small><input name="fullName" value="${esc(u.name)}" required></label>
        <div class="grid-2">
          <label class="field"><small>Gender</small><select name="gender"><option value="M">Male</option><option value="F">Female</option></select></label>
          <label class="field"><small>Date of Birth</small><input type="date" name="birthDate" max="${todayISO()}" required></label>
          <label class="field"><small>Nationality</small><select name="nationality" required>${p.countryCode === 'PK' ? '<option value="">Select your nationality</option>' + countryOptions('') : countryOptions('PK')}</select></label>
          <label class="field"><small>Occupation</small><input name="occupation"></label>
          <label class="field"><small>Passport Number</small><input name="passportNumber" autocapitalize="characters" required></label>
          <label class="field"><small>Passport Expiry Date</small><input type="date" name="passportExpiry" min="${todayISO()}" required></label>
        </div>
      </fieldset>
      <fieldset class="card"><legend>Contact Information</legend>
        <div class="grid-2"><label class="field"><small>Email Address</small><input type="email" name="email" value="${esc(u.email)}" required></label>
        <label class="field"><small>Mobile Number</small><input type="tel" name="phone" value="${esc(u.phone || '')}" required></label></div>
        <label class="field"><small>City</small><input name="city"></label>
      </fieldset>
      <fieldset class="card"><legend>Travel Information</legend>
        <div class="grid-2"><label class="field"><small>Intended Date of Travel</small><input type="date" name="travelDate" min="${todayISO()}" required></label>
        <label class="field"><small>Purpose of Visit</small><select name="purpose">${isStudent(p) ? '<option>Study</option>' : ''}<option>Tourism</option><option>Family / Friends Visit</option><option>Business</option><option>Transit</option><option>Other</option></select></label></div>
        <label class="field"><small>Additional Remarks (optional)</small><textarea name="notes" rows="3"></textarea></label>
      </fieldset>
      <p class="muted small">In the next step, the supporting documents are to be uploaded and payment completed to submit the application. All visa decisions rest solely with the relevant embassy or immigration authority.</p>
      <button class="btn btn-primary btn-lg block" type="submit">Proceed</button>
    </form></div>`;
  let passportScanId = null; // set once a passport photo has been scanned on this form (see below)
  $('#vform', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    const missing = [...e.target.querySelectorAll('[required]')].find((el) => !el.value.trim());
    if (missing) { missing.focus(); return toast('Please fill in all required fields', 'error'); }
    await busy(e.submitter, async () => {
      try {
        const { application } = await api('/api/visa/applications', { method: 'POST', body: {
          productId: p.id,
          applicant: { fullName: f.fullName, gender: f.gender, birthDate: f.birthDate, nationality: f.nationality, occupation: f.occupation, passportNumber: f.passportNumber, passportExpiry: f.passportExpiry, email: f.email, phone: f.phone, city: f.city },
          travel: { travelDate: f.travelDate, purpose: f.purpose, notes: f.notes },
          university: chosenUni?.name,
          passportScanId,
        } });
        toast('Application created. Please upload the required documents.', 'success');
        go(`/visa-app/${application.ref}`, { replace: true });
      } catch (err) { toast(err.message, 'error'); }
    });
  });
  const scanInput = $('#scan-passport', view);
  if (scanInput) scanInput.addEventListener('change', async () => {
    const file = scanInput.files[0]; if (!file) return;
    const label = scanInput.closest('label');
    await busy(label, async () => {
      try {
        const up = await prepareUpload(file);
        const { scanId, passport: pd } = await api('/api/visa/scan-passport', { method: 'POST', body: up });
        passportScanId = scanId;
        const form = $('#vform', view);
        if (pd.fullName) form.fullName.value = pd.fullName;
        if (pd.gender) form.gender.value = pd.gender;
        if (pd.birthDate) form.birthDate.value = pd.birthDate;
        if (pd.nationality && [...form.nationality.options].some((o) => o.value === pd.nationality)) form.nationality.value = pd.nationality;
        if (pd.passportNumber) form.passportNumber.value = pd.passportNumber;
        if (pd.passportExpiry) form.passportExpiry.value = pd.passportExpiry;
        toast('Passport read. Please check every field below before continuing.', 'success');
      } catch (e) { toast(e.message, 'error'); }
    });
    scanInput.value = '';
  });
}

const STEPS = [['submitted', 'Submitted'], ['in_review', 'Under Review'], ['processing', 'In Process'], ['approved', 'Decision']];

export function timeline(status) {
  const order = ['awaiting_payment', 'payment_review', 'submitted', 'in_review', 'documents_required', 'processing', 'approved', 'rejected'];
  const idx = order.indexOf(status);
  const pos = { submitted: 2, in_review: 3, documents_required: 3, processing: 5, approved: 6, rejected: 6 };
  return `<ol class="timeline">${STEPS.map(([k, label]) => {
    const done = idx >= (pos[k] ?? 99);
    const label2 = k === 'approved' && status === 'rejected' ? 'Rejected' : k === 'approved' && status === 'approved' ? 'Approved' : label;
    return `<li class="${done ? 'done' : ''} ${k === 'approved' && status === 'rejected' ? 'bad' : ''}"><span></span>${label2}</li>`;
  }).join('')}</ol>`;
}

export async function application(view, { ref }) {
  if (!state.user) return needLogin();
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  const draw = (a) => {
    const p = a.product || {};
    const reqs = p.requirements || [];
    const docsByType = {};
    a.documents.forEach((d) => { (docsByType[d.doc_type] = docsByType[d.doc_type] || []).push(d); });
    const customerDocs = a.documents.filter((d) => d.uploaded_by === 'customer');
    const staffDocs = a.documents.filter((d) => d.uploaded_by === 'staff');
    const missingRequired = reqs.filter((r) => r.required && !docsByType[r.key]).length;
    const open = !['approved', 'rejected', 'cancelled'].includes(a.status);
    const canRemove = ['awaiting_payment', 'payment_review', 'documents_required'].includes(a.status);
    view.innerHTML = `<div class="page narrow">
      ${crumbs([['Visa', '#/visa'], ['Application Status', '#/visa?tab=mine'], [`Application ${a.ref}`]])}
      <div class="results-head"><a href="#/visa?tab=mine" class="back" aria-label="Back">‹</a><div><h2>${esc(p.country || 'Visa')}</h2><small>${esc(p.visaType || '')} · ${esc(a.ref)}</small></div>${badge(a.status)}</div>
      ${a.status === 'awaiting_payment' ? progress('visa', 3) : ''}
      ${a.phasePlan ? `<div class="card"><h4>Payment Progress</h4><ol class="phase-steps">${a.phasePlan.map((ph, i) => `<li class="${i + 1 < a.phase ? 'done' : i + 1 === a.phase ? 'current' : ''}"><span class="phase-num">${i + 1 < a.phase ? '✓' : i + 1}</span><div><strong>${esc(ph.label)}</strong><small>${money(ph.amount, a.currency)}</small></div></li>`).join('')}</ol>
        <p class="muted small">Paid in stages as your file moves forward - application, processing, then final submission.</p></div>` : ''}
      ${a.packageRef ? `<div class="alert alert-info">This visa application forms part of tour <a href="#/package-booking/${esc(a.packageRef)}">${esc(a.packageRef)}</a>. The visa fee is included in the package price.${a.status === 'package_pending' ? ' The application is submitted to the Visa Desk once the package payment has been received.' : ''}</div>` : ''}
      ${a.status === 'awaiting_payment' ? `<div class="alert alert-warn">${a.phasePlan ? `To move this application forward, please pay the ${esc(a.phasePlan[a.phase - 1].label.toLowerCase())} of ${money(a.amount, a.currency)}.` : `To submit this application, please upload the required documents and pay the service fee of ${money(a.amount, a.currency)}.`}</div>` : ''}
      ${a.status === 'documents_required' ? '<div class="alert alert-warn">Additional documents have been requested. Please refer to the correspondence below.</div>' : ''}
      ${a.status === 'approved' ? '<div class="alert alert-ok">Your visa application has been approved. The visa document is available below.</div>' : ''}
      ${!['awaiting_payment', 'payment_review', 'cancelled'].includes(a.status) ? `<div class="card">${timeline(a.status)}</div>` : ''}
      ${staffDocs.length ? `<div class="card"><h4>Issued Documents</h4>${staffDocs.map((d) => `<button class="doc" data-open="${d.id}">${icon('doc', 'sm')} ${esc(d.filename)}<small>${dateTime(d.created_at)}</small></button>`).join('')}</div>` : ''}
      <div class="card"><h4>Supporting Documents ${missingRequired ? `<small class="warn-text">· ${missingRequired} outstanding</small>` : '<small class="ok-text">· all mandatory documents received</small>'}</h4>
        ${reqs.map((r) => `<div class="req"><div class="req-head"><span class="${docsByType[r.key] ? 'ok-text' : ''}">${docsByType[r.key] ? '✓' : '○'}</span><strong>${esc(r.label)}</strong>${r.required ? '' : '<small class="muted">if applicable</small>'}
          ${open ? `<label class="btn btn-ghost btn-sm upload">Upload<input type="file" accept="image/*,application/pdf" data-doc="${esc(r.key)}" hidden></label>` : ''}</div>
          ${r.details?.length ? `<details class="req-more"><summary>View document requirements</summary><ul class="doc-details">${r.details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></details>` : ''}
          ${(docsByType[r.key] || []).map((d) => `<div class="doc-line"><button class="doc" data-open="${d.id}">${esc(d.filename)}</button>${canRemove && d.uploaded_by === 'customer' ? `<button class="link danger" data-remove="${d.id}">Remove</button>` : ''}</div>`).join('')}
        </div>`).join('')}
        ${open ? `<div class="req"><div class="req-head"><span>+</span><strong>Other Supporting Document</strong><label class="btn btn-ghost btn-sm upload">Upload<input type="file" accept="image/*,application/pdf" data-doc="other" hidden></label></div>
          ${(docsByType.other || []).map((d) => `<div class="doc-line"><button class="doc" data-open="${d.id}">${esc(d.filename)}</button></div>`).join('')}</div>` : ''}
        <p class="muted small">Accepted formats: PDF, JPG, PNG (maximum 8 MB). Files uploaded: ${customerDocs.length}.</p>
      </div>
      <div class="card"><h4>Applicant Details</h4>
        ${a.university ? `<div class="kv"><span>University</span><span>${esc(a.university.name)} · ${esc(a.university.program)}</span></div>` : ''}
        <div class="kv"><span>Name</span><span>${esc(a.applicant.fullName)}</span></div>
        <div class="kv"><span>Passport</span><span>${esc(a.applicant.passportNumber)} · exp ${date(a.applicant.passportExpiry, { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
        <div class="kv"><span>Date of Travel</span><span>${date(a.travel.travelDate)}</span></div>
        <div class="kv"><span>${a.phasePlan ? esc(a.phasePlan[a.phase - 1].label) : 'Service Fee'}</span><span>${money(a.amount, a.currency)}</span></div>
      </div>
      ${a.status === 'awaiting_payment' ? `<div class="paybar"><div><small>${a.phasePlan ? esc(a.phasePlan[a.phase - 1].label) : 'Amount Payable'}</small><strong>${money(a.amount, a.currency)}</strong></div><a class="btn btn-primary btn-lg ${missingRequired ? 'btn-soft' : ''}" href="#/pay/visa/${a.ref}">${a.phasePlan && a.phase < a.phasePlan.length ? 'Pay This Step' : 'Pay and Submit'}</a></div>
        <button class="link danger block-center" id="cancel-app">Withdraw Application</button>` : ''}
    </div>`;

    $$('input[type=file][data-doc]', view).forEach((inp) => inp.addEventListener('change', async () => {
      const file = inp.files[0]; if (!file) return;
      const label = inp.closest('label');
      await busy(label, async () => {
        try {
          const up = await prepareUpload(file);
          const { application: next } = await api(`/api/visa/applications/${a.ref}/documents`, { method: 'POST', body: { docType: inp.dataset.doc, ...up } });
          toast('Document uploaded successfully.', 'success'); draw(next);
        } catch (e) { toast(e.message, 'error'); }
      });
    }));
    $$('[data-open]', view).forEach((b) => { b.onclick = () => openFile(`/api/visa/documents/${b.dataset.open}`).catch((e) => toast(e.message, 'error')); });
    $$('[data-remove]', view).forEach((b) => { b.onclick = async () => {
      try { const { application: next } = await api(`/api/visa/applications/${a.ref}/documents/${b.dataset.remove}`, { method: 'DELETE' }); draw(next); } catch (e) { toast(e.message, 'error'); }
    }; });
    $('#msg', view)?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = e.target.body.value.trim(); if (!body) return;
      await busy(e.submitter, async () => {
        try { const { application: next } = await api(`/api/visa/applications/${a.ref}/messages`, { method: 'POST', body: { body } }); draw(next); } catch (err) { toast(err.message, 'error'); }
      });
    });
    $('#cancel-app', view)?.addEventListener('click', async () => {
      if (!(await confirmSheet('Are you sure you wish to withdraw this visa application?', { ok: 'Withdraw Application', danger: true }))) return;
      try { const { application: next } = await api(`/api/visa/applications/${a.ref}/cancel`, { method: 'POST' }); draw(next); } catch (e) { toast(e.message, 'error'); }
    });
  };
  const { application: a } = await api(`/api/visa/applications/${encodeURIComponent(ref)}`);
  draw(a);
}

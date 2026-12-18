import * as botcheck from '../botcheck.js';
import { icon } from '../icons.js';
import { api, state } from '../api.js';
import { $, $$, esc, toast, busy, loading, empty, errorBox, prepareUpload, crumbs } from '../ui.js';
import { go } from '../nav.js';

const TYPE_LABEL = { full_time: 'Full-Time', part_time: 'Part-Time', contract: 'Contract', internship: 'Internship' };

function postingCard(p) {
  return `<a class="card trip" href="#/careers/${p.id}"><div class="trip-top"><span><span class="kind-tag">${icon('bag', 'sm')}${esc(p.department || '')}</span><strong>${esc(p.title)}</strong></span></div>
    <small>${esc(p.location)} · ${esc(TYPE_LABEL[p.employmentType] || p.employmentType)}</small>
    ${p.summary ? `<p class="muted small">${esc(p.summary)}</p>` : ''}
    <div class="trip-bottom"><span class="btn btn-ghost btn-sm">View &amp; Apply</span></div></a>`;
}

export async function list(view) {
  view.innerHTML = `
  <section class="hero hero-sm hero-travel">
    <div class="hero-inner">
      <span class="overline">Careers</span>
      <h1>Careers at My Travel Pass</h1>
      <p>Join the team that helps travellers see the world, well prepared and with confidence.</p>
    </div>
  </section>
  <div class="page">
    <div id="jobs">${loading('Loading open roles…')}</div>
  </div>`;
  const el = $('#jobs', view);
  try {
    const { postings } = await api('/api/careers/postings');
    el.innerHTML = postings.length ? `<div class="plan-grid">${postings.map(postingCard).join('')}</div>`
      : empty('No Open Roles Right Now', 'There are no open positions at the moment. Please check back later.', '', 'bag');
  } catch (e) { el.innerHTML = errorBox(e.message); }
}

const DRAFT = (id) => `tp_career_${id}`;
export async function detail(view, { id }) {
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  let p;
  try { ({ posting: p } = await api(`/api/careers/postings/${id}`)); }
  catch (e) { view.innerHTML = `<div class="page">${empty('Role Not Available', e.message, '<a class="btn btn-primary" href="#/careers">Return to Careers</a>', 'bag')}</div>`; return; }
  const draftKey = DRAFT(id);
  let dr = {};
  try { dr = JSON.parse(sessionStorage.getItem(draftKey)) || {}; } catch {}
  const u = state.user;
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['Careers', '#/careers'], [p.title]])}
    <div class="results-head"><a href="#/careers" class="back" aria-label="Back">‹</a><div><h2>${esc(p.title)}</h2><small>${esc(p.location)} · ${esc(TYPE_LABEL[p.employmentType] || p.employmentType)}${p.department ? ` · ${esc(p.department)}` : ''}</small></div></div>
    <div class="card">
      ${p.description ? `<p>${esc(p.description)}</p>` : ''}
      ${p.requirements.length ? `<h4>What We’re Looking For</h4><ul class="checklist compact">${p.requirements.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
    </div>
    <form id="apply-form" class="card">
      <h3>Apply for This Role</h3>
      <label class="field"><small>Full Name</small><input name="name" value="${esc(dr.name || u?.name || '')}" autocomplete="name" required></label>
      <div class="grid-2"><label class="field"><small>Email Address</small><input type="email" name="email" value="${esc(dr.email || u?.email || '')}" autocomplete="email" required></label>
      <label class="field"><small>Mobile Number</small><input type="tel" name="phone" value="${esc(dr.phone || u?.phone || '')}" autocomplete="tel" placeholder="With country code" required></label></div>
      <label class="field"><small>Cover Note (optional)</small><textarea name="coverNote" rows="4" placeholder="Tell us why you'd be a good fit.">${esc(dr.coverNote || '')}</textarea></label>
      <label class="field"><small>Resume (PDF, JPG or PNG, optional)</small><input type="file" name="resume" accept="application/pdf,image/*"></label>
      <button class="btn btn-primary btn-lg block mt" type="submit">Submit Application</button>
      <p class="muted small center">Our team will review applications and reach out if you are shortlisted.</p>
    </form>
  </div>`;

  const form = $('#apply-form', view);
  const collect = () => ({ name: form.name.value.trim(), email: form.email.value.trim(), phone: form.phone.value.trim(), coverNote: form.coverNote.value.trim() });
  form.addEventListener('input', (e) => { if (e.target.name !== 'resume') sessionStorage.setItem(draftKey, JSON.stringify(collect())); });
  botcheck.mount(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = collect();
    sessionStorage.setItem(draftKey, JSON.stringify(data));
    const missing = [...form.querySelectorAll('[required]')].find((el) => !el.value.trim());
    if (missing) { missing.focus(); return toast('Please complete all mandatory fields.', 'error'); }
    await busy(e.submitter, async () => {
      try {
        const body = { postingId: p.id, ...data, botToken: botcheck.token(form) };
        if (form.resume.files[0]) body.resume = await prepareUpload(form.resume.files[0]);
        await api('/api/careers/applications', { method: 'POST', body });
        sessionStorage.removeItem(draftKey);
        toast('Application received. Thank you for applying.', 'success');
        go('/careers');
      } catch (err) { botcheck.reset(form); toast(err.message, 'error'); }
    });
  });
}

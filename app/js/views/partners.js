import * as botcheck from '../botcheck.js';
import { icon } from '../icons.js';
import { api, state } from '../api.js';
import { $, $$, esc, toast, busy, loading, empty, errorBox, prepareUpload, crumbs } from '../ui.js';
import { go } from '../nav.js';

// Individual travel agent partner programme: shown on the home page and at the top of Partner With Us.
// Cashback levels are written as a percentage of ticket sales; add a row to CASHBACK for each further level.
const AGENT_DISCOUNT = '2.5%';
const CASHBACK = [{ sales: 'Rs 3 million', percent: '1%' }];
export const agentBand = (id = 'agent-head') => `<section class="ap-band ap-agent" aria-labelledby="${id}"><div class="ap-in"><div class="ap-copy">
  <h2 id="${id}">Agent partners.<br>Save on every ticket.</h2>
  <p>We work with individual travel agents, not agencies. Agents get a flat ${AGENT_DISCOUNT} off when they issue a ticket on any airline, and cashback as their sales grow.</p></div>
  <dl class="agent-facts"><div><dt>${AGENT_DISCOUNT} off</dt><dd>every ticket, on any airline</dd></div>
    ${CASHBACK.map((c) => `<div><dt>${c.percent} cashback</dt><dd>once your ticket sales reach ${c.sales}</dd></div>`).join('')}</dl>
  <div class="ap-cta"><a class="pill pill-main" href="#/partners">Become an agent partner</a></div></div></section>`;

function categoryCard(c) {
  return `<a class="card trip" href="#/partners/${esc(c.slug)}"><div class="trip-top partner-top"><span class="pc-ic">${icon(c.icon || 'globe')}</span><strong>${esc(c.title)}</strong></div>
    ${c.summary ? `<p class="muted small">${esc(c.summary)}</p>` : ''}
    <div class="trip-bottom"><span class="btn btn-ghost btn-sm">View &amp; Apply</span></div></a>`;
}

export async function list(view) {
  view.innerHTML = `
  <section class="hero hero-sm hero-travel">
    <div class="hero-inner">
      <span class="overline">Partner With Us</span>
      <h1>Partner With My Travel Pass</h1>
      <p>We work with individual travel agents, visa and immigration consultants, drivers and transport operators, tour guides, hotels and affiliates anywhere in the world. Choose the category that fits you below.</p>
    </div>
  </section>
  ${agentBand('agent-head-partners')}
  <div class="page">
    <div id="categories">${loading('Loading partner categories…')}</div>
  </div>`;
  const el = $('#categories', view);
  try {
    const { categories } = await api('/api/partners/categories');
    el.innerHTML = categories.length ? `<div class="plan-grid">${categories.map(categoryCard).join('')}</div>`
      : empty('No Categories Open Right Now', 'There are no partner categories open at the moment. Please check back later.', '', 'globe');
  } catch (e) { el.innerHTML = errorBox(e.message); }
}

const DRAFT = (slug) => `tp_partner_${slug}`;
export async function detail(view, { id: slug }) {
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  let c;
  try { ({ category: c } = await api(`/api/partners/categories/${slug}`)); }
  catch (e) { view.innerHTML = `<div class="page">${empty('Category Not Available', e.message, '<a class="btn btn-primary" href="#/partners">Return to Partner With Us</a>', 'globe')}</div>`; return; }
  const draftKey = DRAFT(slug);
  let dr = {};
  try { dr = JSON.parse(sessionStorage.getItem(draftKey)) || {}; } catch {}
  const u = state.user;
  view.innerHTML = `<div class="page narrow">
    ${crumbs([['Partner With Us', '#/partners'], [c.title]])}
    <div class="results-head"><a href="#/partners" class="back" aria-label="Back">‹</a><div><h2>${esc(c.title)}</h2></div></div>
    <div class="card">
      ${c.description ? `<p>${esc(c.description)}</p>` : ''}
      ${c.requirements.length ? `<h4>What We’re Looking For</h4><ul class="checklist compact">${c.requirements.map((req) => `<li>${esc(req)}</li>`).join('')}</ul>` : ''}
    </div>
    <form id="apply-form" class="card">
      <h3>Apply to Partner With Us</h3>
      <p class="muted small">Your information is kept confidential and is used only to review your application.</p>
      <label class="field"><small>Contact Name</small><input name="name" value="${esc(dr.name || u?.name || '')}" autocomplete="name" required></label>
      <label class="field"><small>Business / Agency Name (if any)</small><input name="businessName" value="${esc(dr.businessName || '')}"></label>
      <div class="grid-2"><label class="field"><small>Country</small><input name="country" value="${esc(dr.country || '')}" required></label>
      <label class="field"><small>City (optional)</small><input name="city" value="${esc(dr.city || '')}"></label></div>
      <div class="grid-2"><label class="field"><small>Email Address</small><input type="email" name="email" value="${esc(dr.email || u?.email || '')}" autocomplete="email" required></label>
      <label class="field"><small>Phone Number</small><input type="tel" name="phone" value="${esc(dr.phone || u?.phone || '')}" autocomplete="tel" placeholder="With country code" required></label></div>
      <div class="grid-2"><label class="field"><small>Website (optional)</small><input name="website" value="${esc(dr.website || '')}" placeholder="https://"></label>
      <label class="field"><small>Years of Experience (optional)</small><input name="yearsExperience" value="${esc(dr.yearsExperience || '')}"></label></div>
      <label class="field"><small>Tell Us About What You Offer</small><textarea name="message" rows="4" placeholder="Coverage area, fleet, licences, past experience, anything relevant.">${esc(dr.message || '')}</textarea></label>
      <label class="field"><small>Licence / Registration Document (PDF, JPG or PNG, optional)</small><input type="file" name="document" accept="application/pdf,image/*"></label>
      <button class="btn btn-primary btn-lg block mt" type="submit">Submit Application</button>
      <p class="muted small center">Our team will review applications and get in touch if there is a fit.</p>
    </form>
  </div>`;

  const form = $('#apply-form', view);
  const collect = () => ({ name: form.name.value.trim(), businessName: form.businessName.value.trim(), country: form.country.value.trim(), city: form.city.value.trim(), email: form.email.value.trim(), phone: form.phone.value.trim(), website: form.website.value.trim(), yearsExperience: form.yearsExperience.value.trim(), message: form.message.value.trim() });
  form.addEventListener('input', (e) => { if (e.target.name !== 'document') sessionStorage.setItem(draftKey, JSON.stringify(collect())); });
  botcheck.mount(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = collect();
    sessionStorage.setItem(draftKey, JSON.stringify(data));
    const missing = [...form.querySelectorAll('[required]')].find((el) => !el.value.trim());
    if (missing) { missing.focus(); return toast('Please complete all mandatory fields.', 'error'); }
    await busy(e.submitter, async () => {
      try {
        const body = { categorySlug: c.slug, ...data, botToken: botcheck.token(form) };
        if (form.document.files[0]) body.document = await prepareUpload(form.document.files[0]);
        await api('/api/partners/applications', { method: 'POST', body });
        sessionStorage.removeItem(draftKey);
        toast('Application received. Thank you for your interest.', 'success');
        go('/partners');
      } catch (err) { botcheck.reset(form); toast(err.message, 'error'); }
    });
  });
}

import { icon } from '../icons.js';
import { api, state } from '../api.js';
import { routeText, $, $$, esc, money, toast, sheet, busy, loading, errorBox, prepareUpload, crumbs, progress } from '../ui.js';
import { go, needLogin } from '../nav.js';

const backTo = (type, ref) => ({ booking: `/booking/${ref}`, visa: `/visa-app/${ref}`, hotel: `/hotel-booking/${ref}`, insurance: `/policy/${ref}`, package: `/package-booking/${ref}` }[type] || '/trips');

export async function checkout(view, { type, ref }, _q, alive) {
  if (!state.user) return needLogin();
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  let amount, currency, title, sub;
  if (type === 'booking') {
    const { booking: b } = await api(`/api/bookings/${encodeURIComponent(ref)}`);
    if (b.status !== 'pending_payment') return go(backTo(type, ref), { replace: true });
    ({ total: amount, currency } = b);
    title = routeText(b.offer.slices);
    sub = `Booking ${b.ref}${b.pnr ? ` · PNR ${b.pnr}` : ''}`;
  } else if (type === 'hotel') {
    const { booking: h } = await api(`/api/hotels/bookings/${encodeURIComponent(ref)}`);
    if (h.status !== 'pending_payment') return go(backTo(type, ref), { replace: true });
    ({ total: amount, currency } = h);
    title = h.hotel.name;
    sub = `Hotel booking ${h.ref} · ${h.stay.city} · ${h.stay.nights} night${h.stay.nights > 1 ? 's' : ''}`;
  } else if (type === 'package') {
    const { booking: k } = await api(`/api/packages/bookings/${encodeURIComponent(ref)}`);
    if (k.status !== 'pending_payment') return go(backTo(type, ref), { replace: true });
    ({ total: amount, currency } = k);
    title = `${k.package.destination.name} · ${k.package.tierLabel} Package`;
    sub = `Tour ${k.ref} · ${k.package.nights} nights · ${k.travellers.length} traveller${k.travellers.length > 1 ? 's' : ''}`;
  } else if (type === 'insurance') {
    const { policy: t } = await api(`/api/insurance/policies/${encodeURIComponent(ref)}`);
    if (t.status !== 'pending_payment') return go(backTo(type, ref), { replace: true });
    ({ amount, currency } = t);
    title = t.plan.name;
    sub = `Travel insurance ${t.ref} · ${t.travellers.length} traveller${t.travellers.length > 1 ? 's' : ''}`;
  } else {
    const { application: a } = await api(`/api/visa/applications/${encodeURIComponent(ref)}`);
    if (a.status !== 'awaiting_payment') return go(backTo(type, ref), { replace: true });
    ({ amount, currency } = a);
    title = `${a.product?.country} visa`;
    sub = `${a.product?.visaType} · ${a.ref}`;
  }
  if (!alive()) return;
  const { methods } = await api('/api/payments/methods');
  view.innerHTML = `<div class="page narrow">
    ${crumbs(type === 'visa' ? [['Visa', '#/visa'], ['Application Status', '#/visa?tab=mine'], ['Payment']] : [['My Bookings', '#/trips'], [{ booking: 'Flight Booking', hotel: 'Hotel Booking', insurance: 'Travel Insurance', package: 'Tour Package' }[type] || 'Booking', `#${backTo(type, ref)}`], ['Payment']])}
    <div class="results-head"><a href="#${backTo(type, ref)}" class="back" aria-label="Back">‹</a><div><h2>Payment</h2><small>${esc(sub)}</small></div></div>
    ${progress(type === 'booking' ? 'flight' : type, { booking: 3, hotel: 4, insurance: 3, visa: 4, package: 3 }[type])}
    <div class="card pay-summary"><div><strong>${esc(title)}</strong><small>${esc(sub)}</small></div><div class="price">${money(amount, currency, { exact: true })}</div></div>
    <h3 class="mt">Select Payment Method</h3>
    <form id="pm">${methods.map((m, i) => `<label class="card method"><input type="radio" name="method" value="${m.id}" ${i === 0 ? 'checked' : ''}><div><strong>${esc(m.label)}</strong><small>${esc(m.description)}</small></div></label>`).join('') || errorBox('No payment methods are available at the moment. Please try again later.')}
    ${methods.length ? `<button class="btn btn-primary btn-lg block mt" type="submit">Proceed to Pay ${money(amount, currency, { exact: true })}</button>` : ''}</form>
    <p class="muted small center">${icon('lock', 'sm')} Card details are entered on the payment provider's secure page and are not accessible to My Travel Pass.</p>
  </div>`;

  $('#pm', view)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const method = new FormData(e.target).get('method');
    await busy(e.submitter, async () => {
      try {
        const { payment, action } = await api('/api/payments', { method: 'POST', body: { itemType: type, itemRef: ref, method } });
        if (action.action === 'test') testSheet(payment, type, ref);
        else if (action.action === 'redirect') redirect(view, action.url, payment, type, ref);
        else if (action.action === 'manual') bankSheet(action.instructions, payment, type, ref);
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

function testSheet(payment, type, ref) {
  const s = sheet(`<h3>Test Payment</h3><p class="muted">This is a test transaction. No funds will be charged. This option must be disabled before the service goes live.</p>
    <div class="testcard"><span>4242 4242 4242 4242</span><small>TEST CARD · 12/34 · 123</small></div>
    <button class="btn btn-primary block" data-ok>Pay ${money(payment.amount, payment.currency, { exact: true })}</button><button class="btn btn-ghost block mt" data-fail>Simulate Unsuccessful Payment</button>`);
  const finish = async (outcome, btn) => busy(btn, async () => {
    try {
      const { payment: p } = await api(`/api/payments/${payment.ref}/test`, { method: 'POST', body: { outcome } });
      s.close();
      if (p.status === 'paid') { toast('Payment received successfully.', 'success'); go(backTo(type, ref), { replace: true }); }
      else toast('The payment was unsuccessful. Please try again.', 'error');
    } catch (e) { toast(e.message, 'error'); }
  });
  $('[data-ok]', s.el).onclick = (e) => finish('success', e.currentTarget);
  $('[data-fail]', s.el).onclick = (e) => finish('fail', e.currentTarget);
}

async function redirect(view, url, payment, type, ref) {
  const Browser = window.Capacitor?.Plugins?.Browser;
  if (Browser) await Browser.open({ url }); else window.open(url, '_blank') || (location.href = url);
  view.innerHTML = `<div class="page narrow center"><div class="card">${loading('Awaiting payment confirmation…')}<p class="muted small">Please complete the payment in the newly opened window. This page will update automatically.</p>
    <button class="btn btn-ghost" id="reopen">Reopen Payment Page</button></div></div>`;
  $('#reopen', view).onclick = () => (Browser ? Browser.open({ url }) : window.open(url, '_blank'));
  const started = Date.now();
  const myRoute = view.dataset.route;
  const poll = async () => {
    if (view.dataset.route !== myRoute) return;
    try {
      const { payment: p } = await api(`/api/payments/${payment.ref}`);
      if (p.status === 'paid') { Browser?.close?.().catch?.(() => {}); toast('Payment received successfully.', 'success'); return go(backTo(type, ref), { replace: true }); }
      if (p.status === 'failed') { toast('The payment was not completed.', 'error'); return go(`/pay/${type}/${ref}`, { replace: true }); }
    } catch {}
    if (Date.now() - started < 15 * 60000) setTimeout(poll, 3000);
  };
  setTimeout(poll, 3000);
}

function bankSheet(ins, payment, type, ref) {
  const s = sheet(`<h3>Bank Transfer</h3>
    <div class="bank">
      <div class="kv"><span>Account Title</span><strong>${esc(ins.accountTitle)}</strong></div>
      <div class="kv"><span>Bank</span><strong>${esc(ins.bankName)}</strong></div>
      <div class="kv"><span>Account Number</span><strong class="copyable" data-copy="${esc(ins.accountNumber)}">${esc(ins.accountNumber)} ⧉</strong></div>
      <div class="kv"><span>IBAN</span><strong class="copyable" data-copy="${esc(ins.iban)}">${esc(ins.iban)} ⧉</strong></div>
      <div class="kv"><span>Amount</span><strong>${money(ins.amount, ins.currency, { exact: true })}</strong></div>
      <div class="kv"><span>Reference</span><strong class="copyable" data-copy="${esc(ins.reference)}">${esc(ins.reference)} ⧉</strong></div>
    </div>
    <p class="muted small">${esc(ins.note)}</p>
    <form id="bankref"><label class="field"><small>Transaction ID (TID)</small><input name="transactionId" required></label>
    <label class="field"><small>Remitting Bank / Wallet</small><input name="paidFrom"></label>
    <label class="field"><small>Payment Receipt (optional)</small><input type="file" name="slip" accept="image/*,application/pdf"></label>
    <button class="btn btn-primary block" type="submit">Submit Payment Details</button></form>`);
  $$('[data-copy]', s.el).forEach((el) => { el.onclick = () => navigator.clipboard?.writeText(el.dataset.copy).then(() => toast('Copied to clipboard.')); });
  $('#bankref', s.el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    if (!f.transactionId.value.trim()) return toast('Please enter the transaction ID.', 'error');
    await busy(e.submitter, async () => {
      try {
        const body = { transactionId: f.transactionId.value.trim(), paidFrom: f.paidFrom.value.trim() };
        if (f.slip.files[0]) body.slip = await prepareUpload(f.slip.files[0]);
        await api(`/api/payments/${payment.ref}/bank-reference`, { method: 'POST', body });
        s.close();
        toast('Payment details submitted. The booking will be confirmed upon verification.', 'success');
        go(backTo(type, ref), { replace: true });
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}


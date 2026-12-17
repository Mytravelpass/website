// Vendor portal: a supplier signs in with a vendor login, sees only their own invoices and uploads scanned invoices.
// The accountants review them in Admin > Vendor invoices. Removed from the public website build with Admin.
import { api, state, openFile } from '../api.js';
import { $, $$, esc, money, dateTime, toast, busy, loading, empty, prepareUpload } from '../ui.js';
import { go } from '../nav.js';

export const VENDOR_STATUS = { submitted: ['Waiting for review', 'warn'], approved: ['Approved', 'info'], rejected: ['Rejected', 'bad'], paid: ['Paid', 'ok'] };
export const statusPill = (s) => `<span class="badge badge-${VENDOR_STATUS[s]?.[1] || 'info'}">${esc(VENDOR_STATUS[s]?.[0] || s)}</span>`;

export async function page(view) {
  if (!state.user) return go('/login?next=/vendor', { replace: true });
  if (state.user.role !== 'vendor') throw new Error('This page is for vendor accounts.');
  view.innerHTML = `<div class="page narrow">${loading()}</div>`;
  const { vendorId, invoices } = await api('/api/vendor/invoices');
  view.innerHTML = `<div class="page narrow">
    <h1 class="page-title">Vendor invoices</h1>
    <p class="muted small">Vendor ID <strong>${esc(vendorId)}</strong> · ${esc(state.user.name)}. Upload a scanned copy of each invoice. Our accounts team reviews it here and you see the result on this page.</p>
    <form class="card vendor-form" id="vf">
      <h2>Upload an invoice</h2>
      <div class="vendor-grid">
        <label class="field"><small>Invoice number</small><input name="invoiceNo" required maxlength="60"></label>
        <label class="field"><small>Amount</small><input name="amount" type="number" min="0.01" step="0.01" required inputmode="decimal"></label>
        <label class="field"><small>Currency</small><select name="currency">${['PKR', 'USD', 'GBP', 'EUR', 'AED', 'SAR'].map((c) => `<option>${c}</option>`).join('')}</select></label>
      </div>
      <label class="field"><small>Note (optional)</small><input name="note" maxlength="300"></label>
      <label class="field"><small>Scanned invoice (PDF, JPG, PNG or WEBP, up to 8 MB)</small><input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required></label>
      <button class="btn btn-primary">Upload invoice</button>
    </form>
    <h2>Your invoices</h2>
    ${invoices.length ? `<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Invoice</th><th>Amount</th><th>Uploaded</th><th>Status</th><th></th></tr></thead><tbody>
      ${invoices.map((i) => `<tr><td>${esc(i.invoiceNo)}</td><td>${money(i.amount, i.currency, { exact: true })}</td><td><small>${dateTime(i.createdAt)}</small></td>
        <td>${statusPill(i.status)}${i.reviewNote ? `<br><small class="muted">${esc(i.reviewNote)}</small>` : ''}</td>
        <td><button class="btn btn-ghost btn-sm" data-open="${i.id}">View</button></td></tr>`).join('')}</tbody></table></div></div>`
      : empty('No invoices yet', 'Upload your first invoice above.')}
  </div>`;
  $$('[data-open]', view).forEach((b) => { b.onclick = () => openFile(`/api/vendor/invoices/${b.dataset.open}/file`).catch((e) => toast(e.message, 'error')); });
  $('#vf', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; const file = f.file.files[0];
    if (!file) return toast('Choose the scanned invoice', 'error');
    await busy(e.submitter, async () => {
      try {
        const up = await prepareUpload(file);
        await api('/api/vendor/invoices', { method: 'POST', body: { invoiceNo: f.invoiceNo.value.trim(), amount: f.amount.value, currency: f.currency.value, note: f.note.value.trim(), file: up } });
        toast('Invoice uploaded', 'success'); page(view);
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

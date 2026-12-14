// Pay with Crypto: My Travel Pass receiving addresses for BTC, ETH, SOL and XRP, each with its QR code (app/img/pay/).
// Each address only works on the network shown beside it; XRP also needs the memo (destination tag).
import { $, $$, esc, toast } from '../ui.js';

const COINS = [
  { id: 'btc', name: 'Bitcoin', code: 'BTC', net: 'Bitcoin', address: '14FxGNoooJrCKXKV5dyJwMh9RDkjkh3PKb',
    warn: 'Send BTC on the Bitcoin network only. BTC sent on BSC, Lightning or any other network will not arrive.' },
  { id: 'eth', name: 'Ethereum', code: 'ETH', net: 'Ethereum (ERC20)', address: '0x3e783d71afb9552497b095cb8b18e9626e338306',
    warn: 'Send ETH on Ethereum (ERC20) only. Do not use Base, Arbitrum, BSC or any other network.' },
  { id: 'sol', name: 'Solana', code: 'SOL', net: 'Solana', address: '5ALFRSiUoK9zy4Vs2zUK5NSpEsdFq77LenHa2BsHmXAM',
    warn: 'Send SOL on the Solana network only. Solana addresses are case-sensitive: copy the address rather than typing it.' },
  { id: 'xrp', name: 'XRP', code: 'XRP', net: 'XRP Ledger', address: 'rNxp4h8apvRis6mJf9Sh8C6iRxfrDWN7AV', memo: '504834965',
    warn: 'Enter both the address and the memo (destination tag) 504834965. A payment without the correct memo may be lost.' },
];

export function page(view, params, query) {
  let cur = COINS.find((c) => c.id === query.get('coin')) || COINS[0];
  view.innerHTML = `<section class="hero hero-sm hero-travel"><div class="hero-inner"><h1>Pay with Crypto</h1>
    <p>My Travel Pass accounts for Bitcoin, Ethereum, Solana and XRP. Choose a coin, then scan the code or copy the address.</p></div></section>
  <div class="page page-overlap crypto-page">
    <div class="card crypto-card">
      <div class="seg seg-tabs" role="tablist" aria-label="Coin">${COINS.map((c) => `<button type="button" role="tab" data-coin="${c.id}">${esc(c.code)}</button>`).join('')}</div>
      <div id="crypto-body"></div>
    </div>
    <section class="help-topic crypto-steps"><h2>How to pay</h2>
      <ol>
        <li>Choose the coin you are paying with.</li>
        <li>Check that your wallet or exchange is sending on the network shown. Payments on any other network may be lost.</li>
        <li>Scan the code or copy the address. For XRP, add the memo as well.</li>
        <li>Send the exact amount for your booking and keep the transaction ID (hash) as your receipt.</li>
      </ol>
      <p class="muted small">Network fees are paid by the sender. Crypto payments cannot be reversed once sent.</p>
    </section>
  </div>`;
  const body = $('#crypto-body', view);
  const row = (label, value, key) => `<div class="kv crypto-kv"><span>${esc(label)}</span><strong><code>${esc(value)}</code></strong></div>
    <button type="button" class="btn btn-ghost btn-sm crypto-copy" data-copy="${esc(value)}" data-what="${esc(key)}">Copy ${esc(key)}</button>`;
  const draw = () => {
    $$('[data-coin]', view).forEach((b) => { const on = b.dataset.coin === cur.id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    body.innerHTML = `<div class="crypto-pay">
      <div class="crypto-qr"><img src="img/pay/${cur.id}.svg" width="200" height="200" alt="QR code for the My Travel Pass ${esc(cur.name)} address"><span class="crypto-cap">Address</span></div>
      ${cur.memo ? `<div class="crypto-qr"><img src="img/pay/${cur.id}-memo.svg" width="200" height="200" alt="QR code for the XRP memo"><span class="crypto-cap">Memo</span></div>` : ''}
      <div class="crypto-info">
        <h2>${esc(cur.name)} <span class="muted">(${esc(cur.code)})</span></h2>
        <div class="kv"><span>Account</span><strong>My Travel Pass</strong></div>
        <div class="kv"><span>Network</span><strong>${esc(cur.net)}</strong></div>
        ${row('Address', cur.address, 'address')}
        ${cur.memo ? row('Memo / destination tag (required)', cur.memo, 'memo') : ''}
      </div>
    </div>
    <div class="alert alert-warn">${esc(cur.warn)}</div>`;
    $$('[data-copy]', body).forEach((b) => {
      b.onclick = async () => {
        try { await navigator.clipboard.writeText(b.dataset.copy); toast(`${cur.name} ${b.dataset.what} copied.`, 'success'); } catch { toast('Copying is not available here. Select the text and copy it.', 'error'); }
      };
    });
  };
  $$('[data-coin]', view).forEach((b) => { b.onclick = () => { cur = COINS.find((c) => c.id === b.dataset.coin); draw(); }; });
  draw();
}

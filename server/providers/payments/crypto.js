'use strict';
// Crypto: the customer sends BTC, ETH, SOL or XRP to the My Travel Pass account and submits the transaction hash;
// staff confirm it under Admin › Payments (same review as bank transfer). A 2% crypto fee is added to the amount due.
// Offered only at the payment step: crypto is not advertised anywhere else on the website or in the app.
//
// ADDRESSES: copied from the My Travel Pass Binance deposit pages. Each works ONLY on the network beside it.
// If one changes: update it here AND in demo/demo-server.js (CRYPTO_COINS), regenerate its QR code in
// app/img/pay/, and run `npm test` (tests/crypto.test.js checks the checksums, the QR files and that both copies match).
const SURCHARGE = 0.02;

const COINS = [
  { id: 'btc', name: 'Bitcoin', code: 'BTC', network: 'Bitcoin', address: '14FxGNoooJrCKXKV5dyJwMh9RDkjkh3PKb',
    warning: 'Send BTC on the Bitcoin network only. BTC sent on BSC, Lightning or any other network will not arrive.' },
  { id: 'eth', name: 'Ethereum', code: 'ETH', network: 'Ethereum (ERC20)', address: '0x3e783d71afb9552497b095cb8b18e9626e338306',
    warning: 'Send ETH on Ethereum (ERC20) only. Do not use Base, Arbitrum, BSC or any other network.' },
  { id: 'sol', name: 'Solana', code: 'SOL', network: 'Solana', address: '5ALFRSiUoK9zy4Vs2zUK5NSpEsdFq77LenHa2BsHmXAM',
    warning: 'Send SOL on the Solana network only. Solana addresses are case-sensitive: copy the address rather than typing it.' },
  { id: 'xrp', name: 'XRP', code: 'XRP', network: 'XRP Ledger', address: 'rNxp4h8apvRis6mJf9Sh8C6iRxfrDWN7AV', memo: '504834965',
    warning: 'Enter both the address and the memo (destination tag) 504834965. A payment without the correct memo may be lost.' },
];

// 2% of the amount due, to the paisa
const feeOf = (amount) => Math.round(Number(amount) * SURCHARGE * 100) / 100;

module.exports = {
  id: 'crypto',
  surcharge: SURCHARGE,
  feeOf,
  COINS,
  isConfigured: () => true,
  info: () => ({ id: 'crypto', label: 'Crypto (BTC, ETH, SOL, XRP)', description: 'Send Bitcoin, Ethereum, Solana or XRP and submit the transaction hash for verification. A 2% crypto fee is added.', kind: 'manual', surcharge: SURCHARGE }),
  async start({ payment, base, fee }) {
    return {
      action: 'crypto',
      instructions: {
        coins: COINS, base, fee, feePercent: SURCHARGE * 100, amount: payment.amount, currency: payment.currency, reference: payment.ref,
        note: `Send the equivalent of ${payment.currency} ${payment.amount} (including the 2% crypto fee) at the time of payment. The booking is confirmed once the payment is verified.`,
      },
    };
  },
  async check(payment) { return payment.status; },
};

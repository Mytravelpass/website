'use strict';
// Customer transfers to your account and submits the transaction id; staff confirm it in the admin panel.
const I = require('../../lib/integrations');

module.exports = {
  id: 'bank_transfer',
  isConfigured: () => true,
  info: () => ({ id: 'bank_transfer', label: 'Bank Transfer', description: 'Remit the amount to the designated bank account and submit the transaction ID for verification.', kind: 'manual' }),
  async start({ payment }) {
    const b = I.get('bank');
    return {
      action: 'manual',
      instructions: {
        accountTitle: b.accountTitle, bankName: b.bankName, accountNumber: b.accountNumber, iban: b.iban,
        amount: payment.amount, currency: payment.currency, reference: payment.ref,
        note: `Please quote ${payment.ref} as the payment reference. The booking will be confirmed upon verification of payment.`,
      },
    };
  },
  async check(payment) { return payment.status; },
};

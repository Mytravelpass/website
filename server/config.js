'use strict';
// Loads settings from .env (no external packages needed).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');

function loadEnv() {
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, ''); // allow "KEY=value   # comment"
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}
loadEnv();

const env = (k, d = '') => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);
const dataDir = path.resolve(root, env('DATA_DIR', 'data'));
fs.mkdirSync(dataDir, { recursive: true });

// Session secret: use the .env value, otherwise create one and keep it in data/.
function sessionSecret() {
  if (env('SESSION_SECRET')) return env('SESSION_SECRET');
  const f = path.join(dataDir, '.session-secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
}

module.exports = {
  root,
  dataDir,
  uploadDir: path.join(dataDir, 'uploads'),
  dbFile: path.join(dataDir, 'travelpass.db'),
  port: Number(env('PORT', 3000)),
  appName: env('APP_NAME', 'My Travel Pass'),
  appUrl: env('APP_URL', 'http://localhost:3000'),
  // Extra origins allowed to call the API (the phone apps use capacitor://localhost and https://localhost)
  corsOrigins: env('CORS_ORIGINS', 'capacitor://localhost,https://localhost,http://localhost').split(',').map((s) => s.trim()).filter(Boolean),
  currency: env('CURRENCY', 'PKR'),
  sessionSecret: sessionSecret(),
  sessionDays: Number(env('SESSION_DAYS', 30)),
  admin: { email: env('ADMIN_EMAIL', 'admin@travelpass.local'), password: env('ADMIN_PASSWORD', 'ChangeMe123!'), name: env('ADMIN_NAME', 'Admin') },
  support: { phone: env('SUPPORT_PHONE', ''), whatsapp: env('SUPPORT_WHATSAPP', ''), email: env('SUPPORT_EMAIL', '') },
  // Registered business details, printed in the footer of every page (lines left empty are not shown)
  agency: { name: env('COMPANY_NAME', ''), address: env('COMPANY_ADDRESS', ''), hours: env('OFFICE_HOURS', ''), licence: env('LICENCE_INFO', ''), duns: env('DUNS_NUMBER', '') },

  flights: {
    provider: env('FLIGHT_PROVIDER', 'mock'), // mock | travelport_json | travelport_uapi
    travelportJson: {
      environment: env('TP_JSON_ENV', 'preprod'), // preprod | production
      authUrl: env('TP_JSON_AUTH_URL', ''),
      baseUrl: env('TP_JSON_BASE_URL', ''),
      username: env('TP_JSON_USERNAME'),
      password: env('TP_JSON_PASSWORD'),
      clientId: env('TP_JSON_CLIENT_ID'),
      clientSecret: env('TP_JSON_CLIENT_SECRET'),
      accessGroup: env('TP_JSON_ACCESS_GROUP'),
      pcc: env('TP_JSON_PCC'),
      contentSources: env('TP_JSON_CONTENT_SOURCES', 'GDS').split(',').map((s) => s.trim()),
    },
    uapi: {
      endpoint: env('TP_UAPI_ENDPOINT', 'https://apac.universal-api.pp.travelport.com/B2BGateway/connect/uAPI'),
      username: env('TP_UAPI_USERNAME'),
      password: env('TP_UAPI_PASSWORD'),
      targetBranch: env('TP_UAPI_TARGET_BRANCH'),
      provider: env('TP_UAPI_PROVIDER', '1G'), // 1G Galileo, 1V Apollo, 1P Worldspan
      schemaVersion: env('TP_UAPI_SCHEMA', 'v52_0'),
    },
  },

  payments: {
    // Comma-separated list of payment methods offered to customers
    methods: env('PAYMENT_METHODS', 'mock,bank_transfer').split(',').map((s) => s.trim()).filter(Boolean),
    stripe: { secretKey: env('STRIPE_SECRET_KEY'), webhookSecret: env('STRIPE_WEBHOOK_SECRET') },
    bank: {
      accountTitle: env('BANK_ACCOUNT_TITLE', 'Travel Pass (Pvt) Ltd'),
      bankName: env('BANK_NAME', 'Your Bank'),
      accountNumber: env('BANK_ACCOUNT_NUMBER', '0000-0000000000'),
      iban: env('BANK_IBAN', 'PK00XXXX0000000000000000'),
    },
  },
};

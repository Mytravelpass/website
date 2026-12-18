# Security, legal and launch: what is built and what is still pending

Last updated 17 December 2026.

## Built (in code, covered by `tests/security.test.js` and `tests/legal.test.js`)

| Item | What exists |
|---|---|
| Passport and CNIC encryption | Traveller and contact details in every booking, visa, hotel, insurance, tour and transport record are sealed (AES-256-GCM, `server/lib/vault.js`). Records saved earlier are sealed automatically at start-up. |
| Secure document storage | Uploaded documents are encrypted on disk and opened only when served (`server/lib/files.js`). |
| Multi-factor authentication | Authenticator-app codes (TOTP) plus one-time recovery codes. Required for staff and admin in production (`REQUIRE_STAFF_MFA`). Codes cannot be replayed. |
| Role-based staff permissions | `perms` list per staff account (`AREAS` in `server/lib/auth.js`); `requirePerm(ctx, area)` is available. Admin-screen editing of the list is **not built yet**. |
| Admin access audit | Every staff change and every document view is written to `audit_log`; admins read it at `GET /api/admin/audit`. |
| Security monitoring and audit logs | Logins, failed logins, failed codes and recovery-code use are logged. No alerting or dashboard yet. |
| Secret management | Integration secrets already encrypted; `ENCRYPTION_KEY` is required in production; `scripts/rotate-key.js` re-seals everything after a key change (`ENCRYPTION_KEY_PREVIOUS`). |
| Database backup system | Daily encrypted backup into `data/backups`, 14 daily and 8 weekly kept (`server/lib/maintenance.js`). **Copies must still be taken off the server** (see pending). |
| Backup restoration testing | Weekly automatic restore test of the newest backup; result stored in settings (`backup.lastRestoreTest`). `scripts/restore-backup.js` restores. |
| Data retention and deletion | Visa documents deleted 12 months after closure; booking and payment records kept 6 years and then personal details erased; audit log 2 years. Matches the Privacy Policy page (a test checks this). |
| Bot protection | Cloudflare Turnstile check on sign-up, sign-in and the partner and job application forms (`server/lib/botcheck.js`, `app/js/botcheck.js`). Off until the site key and secret are entered in Admin › Integrations › Security. |
| Off-server backup copies | Each daily encrypted backup is copied to S3-compatible storage (`server/lib/offsite.js`); the result is stored in settings (`backup.lastOffsite`). Off until storage keys are entered in Admin › Integrations › Security. |
| Error reporting | Server errors, failed backups and failed off-server copies are sent to a Sentry-format service (`server/lib/monitor.js`): the error and route only, never customer details. Off until a DSN is entered. `/api/health` is there for an uptime monitor. |
| 11 customer-facing legal pages | `app/js/views/legal.js`, footer links, one SEO page each. |

## Pending: needs a decision, a document or an outside party

- **Data breach response procedure**: a written procedure with named people and notification steps.
- **Payment security compliance assessment**: PCI DSS self-assessment questionnaire with the payment provider; cards are entered on the bank's page, so it is the lightest type, but it still has to be completed and kept.
- **Vulnerability and penetration testing**: needs an outside tester before launch.
- **Off-server backup copies**: the code is built; a storage bucket still has to be created and its keys entered in Admin › Integrations › Security. The `ENCRYPTION_KEY` must be kept somewhere safe and separate. Without the key, backups and data cannot be read.
- **Bot protection and error reporting accounts**: a Cloudflare Turnstile site and an error-tracking project have to be created and their keys entered; an uptime monitor has to be pointed at `/api/health`.
- **Admin screens** for the audit log, staff permissions, backup status and restore-test result.
- **Complaints channel**: the Customer Complaints Policy describes handling by booking reference. A complaint form and status page inside the account are not built; the project rule forbids email, phone, WhatsApp and message threads.
- **Supplier agreements, staff confidentiality agreements, IP ownership agreements**: contracts, not website pages.
- **Legal review** of the 11 pages by a Pakistani lawyer. Decisions in them to confirm: visa service work not charged before submission; government fee returned if withdrawn before submission; refunds returned by the original method; 6-year and 12-month retention; governing law of Pakistan.
- **Support hours and response targets, emergency assistance, customer feedback and reviews**: service-hour and target figures are the owner's to set.
- **Internal operations documents**: employment and contractor agreements, authorization matrix, operating procedures, expense policy, onboarding and offboarding, asset register, statutory register, compliance calendar.
- **Marketing and acquisition list**: strategy, budget, social accounts, Google Business Profile, analytics, Search Console, referral programme, brand guidelines. Analytics would need a cookie notice and a Cookie Policy update first.
- **International compliance list**: tax, consumer protection and privacy law by country, payment and supplier availability by country, travel restrictions, localisation.
- **Launch readiness**: production deployment, Apple and Google developer accounts, D-U-N-S number, end-to-end payment, booking and refund tests, email deliverability, monitoring, disaster recovery plan, support readiness.

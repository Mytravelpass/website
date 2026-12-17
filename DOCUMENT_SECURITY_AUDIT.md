# Document Upload/Download Security Audit — 2026-12-17

Scope: every endpoint that accepts or serves an uploaded file (passport scans, CNICs,
bank slips, resumes, partner documents, staff-issued vouchers/certificates). Findings
below are from reading the code and then verifying live against a running local server
with two real test customer accounts — not code review alone.

## 1. Every upload/download endpoint, mapped

| Route | Direction | Auth required | Ownership check |
|---|---|---|---|
| `POST /api/visa/applications/:ref/documents` | upload | customer (`requireUser`) | via `mine()` — application must belong to `ctx.user.id` |
| `GET /api/visa/documents/:id` | download | customer or staff | document's application owner, or staff/admin role |
| `DELETE /api/visa/applications/:ref/documents/:id` | delete | customer | via `mine()`, plus restricted to `uploaded_by = 'customer'` rows |
| `POST /api/admin/visa/:ref/documents` | upload | staff (`requireStaff`) | n/a (staff-only) |
| `GET /api/admin/payments/:ref/slip` | download | staff | n/a (staff-only) |
| `POST /api/payments/:ref/bank-reference` (slip) | upload | customer | payment row scoped to `ref` + `user_id` + method |
| `GET /api/attachments/:id` | download | customer or staff | resolves owning booking/policy/package dynamically, checks `user_id` match or staff/admin role |
| `POST /api/admin/hotels/:ref/attachments` | upload | staff | n/a (staff-only) |
| `POST /api/admin/insurance/:ref/attachments` | upload | staff | n/a (staff-only) |
| `POST /api/admin/packages/:ref/attachments` | upload | staff | n/a (staff-only) |
| `POST /api/careers/applications` (resume) | upload | none (public job application — correct, no account system for candidates) | n/a |
| `GET /api/careers/applications/:ref/resume` | download | staff | n/a (staff-only) |
| `POST /api/partners/applications` (document) | upload | none (public partner enquiry — correct) | n/a |
| `GET /api/partners/applications/:ref/document` | download | staff | n/a (staff-only) |
| `GET /api/doc/:kind/:id` (doclinks.js) | download | **none — by design** | HMAC-signed capability URL, see §4 |

## 2. Storage

All uploads go through one function, `saveUpload()` in `server/lib/files.js`:
encrypted at rest (AES-256-GCM via `server/lib/vault.js`, random IV per file,
authenticated — tampering with the ciphertext is detected, not silently accepted),
written under a random `crypto.randomUUID()` filename (the original filename is never
used as a path component, so there's no path-traversal surface via a crafted filename),
file permission `0o600`. `ENCRYPTION_KEY` is enforced at production boot (the server
refuses to start without it — confirmed in `server/index.js`).

## 3. File-type and content validation

Whitelist of exactly four types (PDF, JPEG, PNG, WEBP), each checked by **magic bytes**,
not by the client-supplied MIME string or file extension — so a renamed `.exe` claiming
to be a JPEG is rejected. 8 MB size cap. Empty-file and non-string-data cases are
rejected with clear errors. This is a solid, standard pattern.

## 4. The one deliberately public route — `GET /api/doc/:kind/:id`

By design, no login: it exists so an outbound WhatsApp/email delivery service can fetch
the file itself (can't attach session cookies). Reviewed as a capability-URL pattern:
- The signature (`HMAC-SHA256`, timing-safe compared) is computed over `kind:id:exp`
  together, so a valid signature for one document's id cannot be replayed against a
  different id.
- Forging a signature for an arbitrary id requires the server's `sessionSecret` — a
  256-bit HMAC is not brute-forceable.
- The route itself doesn't filter by document type or uploader — but that's fine,
  because the *only* way a valid signature exists for a given id is if the server itself
  called `publicDocUrl()` for that exact id, which only happens right after staff
  issues a document (vouchers, certificates, the final visa). A customer's own earlier
  passport-scan upload is never the target of a `publicDocUrl()` call, so no valid public
  link for it can ever be generated in the first place.
- Live-tested: a tampered signature returns 404 (not distinguishable from "doesn't
  exist"); an expired `exp` returns 410. Neither leaks whether the id exists.

Verdict: sound design, not a vulnerability, though it is a genuine policy question
whether this WhatsApp-delivery mechanism being wired into the codebase at all sits
comfortably with the project's "no WhatsApp... anywhere in the app or on the website"
rule — that rule reads as being about customer-facing UI (no displayed contact
channels), and this is backend plumbing with nothing shown to any user in the app, so it
doesn't appear to violate it as written. Flagging for a human decision, not treating it
as a bug.

## 5. Live tests actually run (not just read)

Using two freshly-registered customer accounts (A and B) against a locally-booted server
with a scratch database:

| Test | Result |
|---|---|
| Customer A creates a visa application, uploads a document to it | Succeeded (see BUGS_AND_FIXES.md #0 — this is what surfaced the `sjson` import bug in the first place) |
| Customer A downloads their own document | 200 OK |
| **Customer B requests Customer A's document id directly** | **404** — correctly isolated |
| Unauthenticated request for the same document id | 401 |
| Customer B requests Customer A's application by its reference | 404 — correctly isolated |
| Customer B requests a nonexistent `/api/attachments/:id` | 404, no crash, no stack trace leaked |
| Signed doc-link with a tampered signature | 404 |
| Signed doc-link with an expired timestamp | 410 |
| A regular customer calls the staff-only admin document-upload route | 403 |
| A regular customer calls a staff-only admin listing route | 403 |
| Unauthenticated request to a staff-only admin route | 401 |

Every one of these behaved correctly. No cross-customer document access was achievable
in any path tested.

## 6. Not tested this pass

- Concurrent/race-condition upload (two requests racing to write/delete the same
  document id).
- Whether a staff account can be scoped to only certain bookings (currently staff/admin
  roles are all-or-nothing — any staff member can see any customer's documents; whether
  that's acceptable is a business/process decision, not a code defect).
- Zip-bomb / decompression-style attacks (moot here — only PDF/JPEG/PNG/WEBP are
  accepted, none of which are typically used for that, but a malformed PDF/image
  decompression-bomb against whatever downstream tool might later process these files
  wasn't tested).
- Actual malware/antivirus scanning of uploaded content (there is none — only magic-byte
  type validation, not content safety scanning). Worth a decision on whether a scan step
  is needed before these files are ever opened by staff.

## Bottom line

The upload/download code is well-built: consistent ownership checks everywhere a
customer can retrieve a document, encryption at rest, magic-byte type validation, a
cryptographically sound public-link mechanism for the one deliberately-unauthenticated
path. The one real defect found in this area (the missing `sjson` import, breaking
booking creation outright) has been fixed — see BUGS_AND_FIXES.md.

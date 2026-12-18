'use strict';
// Careers: open roles (public) and candidate applications (public to submit, staff only to read).
// No contact channel is ever shown to a candidate - applications are simply recorded for staff review,
// consistent with the rest of the site carrying no email/WhatsApp/phone contact information.
const { one, all, run, parse } = require('../db');
const { fail } = require('../lib/http');
const { requireStaff, requirePerm } = require('../lib/auth');
const { makeRef, isEmail, str } = require('../lib/util');
const { saveUpload } = require('../lib/files');

function postingView(p) {
  return {
    id: p.id, title: p.title, department: p.department, location: p.location, employmentType: p.employment_type,
    summary: p.summary, description: p.description, requirements: parse(p.requirements, []), active: !!p.active,
  };
}

function applicationView(a) {
  return {
    ref: a.ref, postingTitle: a.posting_title, name: a.name, email: a.email, phone: a.phone, coverNote: a.cover_note,
    resume: a.resume_filename ? { filename: a.resume_filename, mime: a.resume_mime, size: a.resume_size } : null,
    status: a.status, createdAt: a.created_at,
  };
}

module.exports = (r) => {
  r.get('/api/careers/postings', () => ({ postings: all('SELECT * FROM job_postings WHERE active = 1 ORDER BY sort, id').map(postingView) }));

  r.get('/api/careers/postings/:id', (ctx) => {
    const p = one('SELECT * FROM job_postings WHERE id = ? AND active = 1', Number(ctx.params.id));
    if (!p) fail(404, 'This role is no longer open.');
    return { posting: postingView(p) };
  });

  // Public: no login required to apply for a job
  r.post('/api/careers/applications', async (ctx) => {
    await require('../lib/botcheck').check(ctx);
    const b = ctx.body;
    const posting = one('SELECT * FROM job_postings WHERE id = ? AND active = 1', Number(b.postingId));
    if (!posting) fail(404, 'This role is no longer open.');
    const name = str(b.name, 'Full name', { max: 80 });
    const email = String(b.email || '').trim().toLowerCase();
    if (!isEmail(email)) fail(400, 'Please enter a valid email address.');
    const phone = str(b.phone, 'Mobile number', { min: 7, max: 20 });
    const coverNote = str(b.coverNote, 'Cover note', { required: false, max: 2000 });
    let resume = null;
    if (b.resume) resume = saveUpload(b.resume);
    const ref = makeRef('TPC');
    run(`INSERT INTO job_applications(ref, posting_id, posting_title, name, email, phone, cover_note, resume_filename, resume_stored_name, resume_mime, resume_size, status)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
      ref, posting.id, posting.title, name, email, phone, coverNote || null,
      resume?.filename || null, resume?.stored || null, resume?.mime || null, resume?.size || null, 'new');
    return { application: applicationView(one('SELECT * FROM job_applications WHERE ref = ?', ref)) };
  });

  // Staff only: listing applications for review. No screen is built for this yet (see Admin › Careers,
  // planned); the data is recorded and reachable here so nothing submitted by a candidate is lost.
  r.get('/api/careers/applications', (ctx) => {
    requirePerm(ctx, 'content');
    const postingId = ctx.query.get('postingId');
    const rows = postingId ? all('SELECT * FROM job_applications WHERE posting_id = ? ORDER BY id DESC', Number(postingId)) : all('SELECT * FROM job_applications ORDER BY id DESC LIMIT 300');
    return { applications: rows.map(applicationView) };
  });

  r.get('/api/careers/applications/:ref/resume', (ctx) => {
    requirePerm(ctx, 'content');
    const a = one('SELECT * FROM job_applications WHERE ref = ?', ctx.params.ref);
    if (!a || !a.resume_stored_name) fail(404, 'No resume was found for this application.');
    require('../lib/files').sendUpload(ctx.res, { stored_name: a.resume_stored_name, filename: a.resume_filename, mime: a.resume_mime });
    return ctx.HANDLED;
  });
};

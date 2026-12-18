'use strict';
// Partner With Us: categories of outside people and companies we want to recruit (travel agents, visa
// and immigration consultants, drivers and transport operators, tour guides, hotels/property owners,
// affiliates), and the applications they submit. Same policy as Careers: no contact channel (email,
// WhatsApp, phone) is ever shown to an applicant - applications are simply recorded for staff review.
const { one, all, run, parse } = require('../db');
const { fail } = require('../lib/http');
const { requireStaff, requireAdmin, rateLimit, requirePerm } = require('../lib/auth');
const { makeRef, isEmail, str } = require('../lib/util');
const { saveUpload, sendUpload } = require('../lib/files');

function categoryView(c) {
  return {
    id: c.id, slug: c.slug, title: c.title, icon: c.icon, summary: c.summary, description: c.description,
    requirements: parse(c.requirements, []), active: !!c.active, sort: c.sort,
  };
}

function applicationView(a) {
  return {
    ref: a.ref, categoryTitle: a.category_title, name: a.name, businessName: a.business_name,
    country: a.country, city: a.city, email: a.email, phone: a.phone, website: a.website,
    yearsExperience: a.years_experience, message: a.message,
    document: a.document_filename ? { filename: a.document_filename, mime: a.document_mime, size: a.document_size } : null,
    status: a.status, staffNotes: a.staff_notes, createdAt: a.created_at,
  };
}

const APP_STATUSES = ['new', 'reviewing', 'approved', 'rejected'];

function categoryInput(b) {
  if (!/^[a-z0-9-]{2,60}$/.test(String(b.slug || ''))) fail(400, 'Slug must be lowercase letters, numbers and hyphens only.');
  return [
    b.slug, str(b.title, 'Title', { max: 100 }), str(b.icon, 'Icon', { required: false, max: 30 }) || 'globe',
    str(b.summary, 'Summary', { required: false, max: 200 }), str(b.description, 'Description', { required: false, max: 2000 }),
    JSON.stringify((Array.isArray(b.requirements) ? b.requirements : []).map((x) => String(x).trim().slice(0, 200)).filter(Boolean).slice(0, 20)),
    b.active === false ? 0 : 1, Number(b.sort) || 0,
  ];
}

module.exports = (r) => {
  r.get('/api/partners/categories', () => ({ categories: all('SELECT * FROM partner_categories WHERE active = 1 ORDER BY sort, id').map(categoryView) }));

  r.get('/api/partners/categories/:slug', (ctx) => {
    const c = one('SELECT * FROM partner_categories WHERE slug = ? AND active = 1', ctx.params.slug);
    if (!c) fail(404, 'This partner category is no longer open.');
    return { category: categoryView(c) };
  });

  // Public: no login required to apply
  r.post('/api/partners/applications', async (ctx) => {
    rateLimit(`partner-apply:${ctx.ip}`, 10, 60 * 60000); // at most 10 submissions/hour per IP - each one costs staff review time
    await require('../lib/botcheck').check(ctx);
    const b = ctx.body;
    const category = one('SELECT * FROM partner_categories WHERE slug = ? AND active = 1', b.categorySlug);
    if (!category) fail(404, 'This partner category is no longer open.');
    const name = str(b.name, 'Contact name', { max: 80 });
    const businessName = str(b.businessName, 'Business name', { required: false, max: 120 });
    const country = str(b.country, 'Country', { max: 80 });
    const city = str(b.city, 'City', { required: false, max: 80 });
    const email = String(b.email || '').trim().toLowerCase();
    if (!isEmail(email)) fail(400, 'Please enter a valid email address.');
    const phone = str(b.phone, 'Phone number', { min: 7, max: 20 });
    const website = str(b.website, 'Website', { required: false, max: 200 });
    const yearsExperience = str(b.yearsExperience, 'Years of experience', { required: false, max: 20 });
    const message = str(b.message, 'Message', { required: false, max: 2000 });
    let doc = null;
    if (b.document) doc = saveUpload(b.document);
    const ref = makeRef('TPP');
    run(`INSERT INTO partner_applications(ref, category_id, category_title, name, business_name, country, city, email, phone, website, years_experience, message, document_filename, document_stored_name, document_mime, document_size, status)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ref, category.id, category.title, name, businessName || null, country, city || null, email, phone, website || null, yearsExperience || null, message || null,
      doc?.filename || null, doc?.stored || null, doc?.mime || null, doc?.size || null, 'new');
    return { application: applicationView(one('SELECT * FROM partner_applications WHERE ref = ?', ref)) };
  });

  // Staff: review applications
  r.get('/api/partners/applications', (ctx) => {
    requirePerm(ctx, 'content');
    const categoryId = ctx.query.get('categoryId'), status = ctx.query.get('status');
    const rows = all(`SELECT * FROM partner_applications
      WHERE (? IS NULL OR category_id = ?) AND (? IS NULL OR status = ?)
      ORDER BY id DESC LIMIT 300`, categoryId || null, categoryId ? Number(categoryId) : null, status || null, status || null);
    return { applications: rows.map(applicationView) };
  });

  r.put('/api/partners/applications/:ref', (ctx) => {
    requirePerm(ctx, 'content');
    const a = one('SELECT * FROM partner_applications WHERE ref = ?', ctx.params.ref);
    if (!a) fail(404, 'No application was found with this reference.');
    const status = ctx.body.status ?? a.status;
    if (!APP_STATUSES.includes(status)) fail(400, 'Invalid status');
    const notes = str(ctx.body.staffNotes, 'Notes', { required: false, max: 2000 });
    run(`UPDATE partner_applications SET status = ?, staff_notes = ?, updated_at = datetime('now') WHERE ref = ?`, status, notes || null, a.ref);
    return { application: applicationView(one('SELECT * FROM partner_applications WHERE ref = ?', a.ref)) };
  });

  r.get('/api/partners/applications/:ref/document', (ctx) => {
    requirePerm(ctx, 'content');
    const a = one('SELECT * FROM partner_applications WHERE ref = ?', ctx.params.ref);
    if (!a || !a.document_stored_name) fail(404, 'No document was found for this application.');
    sendUpload(ctx.res, { stored_name: a.document_stored_name, filename: a.document_filename, mime: a.document_mime });
    return ctx.HANDLED;
  });

  // Admin: manage categories (add, edit, reorder, close). Soft-delete only, so past applications keep
  // a meaningful category_title even after a category is retired.
  r.get('/api/admin/partner-categories', (ctx) => { requireStaff(ctx); requireAdmin(ctx); return { categories: all('SELECT * FROM partner_categories ORDER BY sort, id').map(categoryView) }; });
  r.post('/api/admin/partner-categories', (ctx) => {
    requireAdmin(ctx);
    if (one('SELECT id FROM partner_categories WHERE slug = ?', ctx.body.slug)) fail(400, 'A category with this slug already exists.');
    const { lastInsertRowid } = run('INSERT INTO partner_categories(slug, title, icon, summary, description, requirements, active, sort) VALUES(?,?,?,?,?,?,?,?)', ...categoryInput(ctx.body));
    return { category: categoryView(one('SELECT * FROM partner_categories WHERE id = ?', lastInsertRowid)) };
  });
  r.put('/api/admin/partner-categories/:id', (ctx) => {
    requireAdmin(ctx);
    const id = Number(ctx.params.id);
    const existing = one('SELECT id FROM partner_categories WHERE id = ?', id);
    if (!existing) fail(404, 'Not found');
    const dup = one('SELECT id FROM partner_categories WHERE slug = ? AND id != ?', ctx.body.slug, id);
    if (dup) fail(400, 'A category with this slug already exists.');
    run('UPDATE partner_categories SET slug=?, title=?, icon=?, summary=?, description=?, requirements=?, active=?, sort=? WHERE id = ?', ...categoryInput(ctx.body), id);
    return { category: categoryView(one('SELECT * FROM partner_categories WHERE id = ?', id)) };
  });
  r.delete('/api/admin/partner-categories/:id', (ctx) => {
    requireAdmin(ctx);
    run('UPDATE partner_categories SET active = 0 WHERE id = ?', Number(ctx.params.id));
    return { ok: true };
  });
};

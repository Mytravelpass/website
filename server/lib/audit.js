'use strict';
// Audit and security log: who did what, from where, and when. Append-only from the application's side.
const { run, all } = require('../db');

function audit(ctx, action, target = null, detail = null, who = null) {
  try {
    const u = who || ctx?.user || {};
    run('INSERT INTO audit_log(user_id, actor, role, ip, action, target, detail) VALUES(?,?,?,?,?,?,?)',
      u.id || null, u.email || u.actor || null, u.role || null, ctx?.ip || null, action, target ? String(target).slice(0, 200) : null,
      detail ? (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1000) : null);
  } catch (e) { console.error('[audit]', e.message); } // logging must never break the request
}

function recent({ limit = 200, action = null, before = null } = {}) {
  return all(`SELECT * FROM audit_log WHERE (? IS NULL OR action LIKE ?) AND (? IS NULL OR id < ?) ORDER BY id DESC LIMIT ?`,
    action, action ? `${action}%` : null, before, before, Math.min(Number(limit) || 200, 1000));
}

module.exports = { audit, recent };

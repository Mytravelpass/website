'use strict';
// Small XML parser for Travelport uAPI SOAP responses (no external packages).
// Produces nodes: { name (without namespace prefix), qname, attrs, children, text, raw }

function decode(s) {
  return s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e) => {
    const map = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
    if (map[e]) return map[e];
    if (e[1] === 'x' || e[1] === 'X') return String.fromCodePoint(parseInt(e.slice(2), 16));
    return String.fromCodePoint(parseInt(e.slice(1), 10));
  });
}

function escape(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function parse(src) {
  const root = { name: '#root', qname: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const tagRe = /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!--[\s\S]*?-->/g;
  let last = 0, m;
  while ((m = tagRe.exec(src))) {
    const top = stack[stack.length - 1];
    const between = src.slice(last, m.index);
    if (between.trim()) top.text += decode(between);
    last = tagRe.lastIndex;
    if (m[5] !== undefined) { top.text += m[5]; continue; }
    if (!m[2]) continue; // declaration or comment
    const [, closing, qname, attrStr, selfClose] = m;
    if (closing) {
      const node = stack.pop();
      node.raw = src.slice(node._start, tagRe.lastIndex);
      delete node._start;
      continue;
    }
    const attrs = {};
    attrStr.replace(/([\w.:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g, (_, k, __, v1, v2) => { attrs[k] = decode(v1 ?? v2); });
    const node = { name: qname.includes(':') ? qname.split(':')[1] : qname, qname, attrs, children: [], text: '', _start: m.index };
    top.children.push(node);
    if (selfClose) { node.raw = src.slice(m.index, tagRe.lastIndex); delete node._start; } else stack.push(node);
  }
  return root;
}

// Find helpers (by local name, ignoring namespace prefix)
function findAll(node, name, out = []) {
  for (const c of node.children || []) { if (c.name === name) out.push(c); findAll(c, name, out); }
  return out;
}
const find = (node, name) => findAll(node, name)[0] || null;
const kids = (node, name) => (node ? node.children.filter((c) => c.name === name) : []);

module.exports = { parse, escape, find, findAll, kids };

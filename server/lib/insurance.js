'use strict';
// Travel insurance premiums. Each plan has duration bands set in Admin › Insurance plans:
//   bands: [[maxDays, premium], ...]  e.g. [[7, 2500], [15, 3800], [31, 5500]]
//   seniorAge / seniorPercent: loading for older travellers, e.g. 66 and 50 (= +50%)
//   maxAge: oldest age that can be covered
// Kept free of require() so the same code also runs in the browser demo.

function insDays(startDate, endDate) {
  return Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86400000) + 1;
}

function insAge(birthDate, onDate) {
  const b = new Date(birthDate), d = new Date(onDate);
  let a = d.getUTCFullYear() - b.getUTCFullYear();
  const m = d.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && d.getUTCDate() < b.getUTCDate())) a -= 1;
  return a;
}

// Premium for one traveller: { ok: true, amount } or { ok: false, reason }
function insPremium(pricing, days, age) {
  const bands = (pricing.bands || []).slice().sort((a, b) => a[0] - b[0]);
  if (!bands.length) return { ok: false, reason: 'Premiums have not been configured for this plan.' };
  if (pricing.maxAge && age > pricing.maxAge) return { ok: false, reason: `Cover under this plan is available up to ${pricing.maxAge} years of age.` };
  const band = bands.find(([d]) => days <= d);
  if (!band) return { ok: false, reason: `The maximum period of cover under this plan is ${bands[bands.length - 1][0]} days.` };
  let amount = Number(band[1]);
  if (pricing.seniorAge && age >= pricing.seniorAge) amount = amount * (1 + (Number(pricing.seniorPercent) || 0) / 100);
  return { ok: true, amount: Math.round(amount) };
}

// Quick quote by age group (before dates of birth are known)
function insQuote(pricing, days, standard, senior) {
  const s = insPremium(pricing, days, 30);
  const o = senior ? insPremium(pricing, days, pricing.seniorAge || 66) : { ok: true, amount: 0 };
  if (!s.ok) return s;
  if (!o.ok) return o;
  return { ok: true, perStandard: s.amount, perSenior: senior ? o.amount : null, total: s.amount * standard + o.amount * senior };
}

module.exports = { insDays, insAge, insPremium, insQuote };

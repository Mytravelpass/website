'use strict';
// Approximate exchange rates for showing prices in other currencies. Customers are always charged in PKR.
// Override with the FX_RATES environment variable as JSON, e.g. {"date":"2026-12-11","rates":{"USD":276.4}}.
const DEFAULT = {"date": "2026-12-11", "source": "State Bank of Pakistan (weighted average customer selling rate)", "rates": {"USD": 276.4, "GBP": 356.85, "EUR": 297.9, "AED": 75.25, "SAR": 73.63}};
module.exports = () => { try { return process.env.FX_RATES ? { ...DEFAULT, ...JSON.parse(process.env.FX_RATES) } : DEFAULT; } catch { return DEFAULT; } };

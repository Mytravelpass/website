'use strict';
// Outgoing HTTP calls with a hard time limit, so a slow Travelport or payment
// gateway can never leave a customer's request hanging.
class UpstreamError extends Error {
  constructor(message, status = 504) { super(message); this.status = status; }
}

async function fetchWithTimeout(url, options = {}, ms = 30000, label = 'The service') {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(ms) });
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      throw new UpstreamError(`${label} is taking too long to respond. Please try again in a moment.`, 504);
    }
    throw new UpstreamError(`${label} could not be reached. Please try again in a moment.`, 502);
  }
}

module.exports = { fetchWithTimeout, UpstreamError };

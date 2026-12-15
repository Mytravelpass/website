'use strict';
// Travel News: a small set of public RSS feeds (Google News search, no API key or account needed),
// refreshed in the background and cached in memory. If a feed cannot be reached (for example, no
// outbound internet in a sandboxed environment), the list simply stays empty or stale rather than
// failing any request that touches it - this is a nice-to-have, never something a booking depends on.
const { fetchWithTimeout } = require('./net');
const xml = require('./xml');

const FEEDS = [
  { id: 'advisories', label: 'Travel Advisories', url: 'https://news.google.com/rss/search?q=Pakistan%20travel%20advisory%20OR%20visa%20policy%20when:14d&hl=en-PK&gl=PK&ceid=PK:en' },
  { id: 'world', label: 'World Travel News', url: 'https://news.google.com/rss/search?q=international%20travel%20news%20when:7d&hl=en-PK&gl=PK&ceid=PK:en' },
  { id: 'airlines', label: 'Airlines and Airports', url: 'https://news.google.com/rss/search?q=airline%20OR%20airport%20Pakistan%20when:14d&hl=en-PK&gl=PK&ceid=PK:en' },
];

let cache = { items: [], updatedAt: null };

function textOf(node, name) { const n = xml.find(node, name); return n ? n.text.trim() : ''; }

async function fetchFeed(feed) {
  const res = await fetchWithTimeout(feed.url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MyTravelPassBot/1.0; +https://mytravelpasss.com)' } }, 10000, 'The news service');
  if (!res.ok) throw new Error(`${feed.label} feed returned HTTP ${res.status}`);
  const body = await res.text();
  const root = xml.parse(body);
  const channel = xml.find(root, 'channel') || root;
  return xml.kids(channel, 'item').slice(0, 10).map((item) => {
    const title = textOf(item, 'title');
    const sourceNode = xml.find(item, 'source');
    return {
      title,
      link: textOf(item, 'link'),
      publishedAt: textOf(item, 'pubDate'),
      source: sourceNode ? sourceNode.text.trim() : (title.includes(' - ') ? title.split(' - ').pop().trim() : ''),
      category: feed.label,
    };
  });
}

async function refresh() {
  const results = [];
  for (const feed of FEEDS) {
    try { results.push(...(await fetchFeed(feed))); }
    catch (e) { console.warn('[news]', feed.id, e.message); }
  }
  if (results.length) {
    results.sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
    cache = { items: results.slice(0, 30), updatedAt: new Date().toISOString() };
  }
}

function getNews() { return cache; }

function start() {
  setTimeout(refresh, 15000).unref();       // first fetch shortly after boot, so it never delays startup
  setInterval(refresh, 60 * 60000).unref(); // refreshed hourly
}

module.exports = { start, refresh, getNews };

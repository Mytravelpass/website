'use strict';
const { getNews, refresh } = require('../lib/news');

module.exports = (r) => {
  r.get('/api/news', () => getNews());

  // Staff only: pull the feeds again right now instead of waiting for the hourly refresh
  r.post('/api/news/refresh', async (ctx) => {
    require('../lib/auth').requirePerm(ctx, 'content');
    await refresh();
    return getNews();
  });
};

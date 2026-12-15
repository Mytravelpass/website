#!/usr/bin/env node
'use strict';
// Collects the latest travel headlines for the public website, which has no server of its own:
// the build (scripts/build-demo.js) bakes demo/news.json into the site. Run by the publish workflow
// before each build, and on its schedule so the headlines stay fresh. Never fails the build: if the
// feeds can't be reached, the previous file (or none) is kept and the page says news is on its way.
const fs = require('fs');
const path = require('path');
const { refresh, getNews } = require('../server/lib/news');

const OUT = path.join(__dirname, '..', 'demo', 'news.json');

(async () => {
  try {
    await refresh();
    const news = getNews();
    if (news.items.length) {
      fs.writeFileSync(OUT, JSON.stringify(news));
      console.log(`Travel news: ${news.items.length} headlines saved`);
    } else console.log('Travel news: no headlines received; keeping the previous file');
  } catch (e) { console.log('Travel news: skipped (' + e.message + ')'); }
})();

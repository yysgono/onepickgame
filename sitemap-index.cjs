'use strict';
const { DEFAULT_LANGUAGE, LANGUAGES } = require('./src/seo/sitePaths.js');

// 1,000 results × 20 locales. Keep both the XML and the public DB read bounded.
const RESULTS_PER_FILE = 1000;
const RESULT_MAPS = {
  tier: { table: 'tier_lists', stem: 'sitemap-tier-lists' },
  nine: { table: 'top_nine_public_boards', stem: 'sitemap-top-nine' }
};
const INDEX_LIMIT = 50000;

async function resultCount(client, kind) {
  // Only the public client/view used for discovery. Do not download any boards.
  const table = RESULT_MAPS[kind].table;
  let query = client.from(table).select('id', { head: true, count: 'exact' });
  if (kind === 'tier') query = query.is('deleted_at', null);
  const { error, count } = await query.abortSignal(AbortSignal.timeout(5000));
  if (error) throw error;
  if (!Number.isSafeInteger(count) || count < 0) throw Error('Invalid public result count');
  return count;
}

function resultFiles(kind, count) {
  const pages = Math.ceil(count / RESULTS_PER_FILE);
  if (!Number.isSafeInteger(pages) || pages < 0 || pages > INDEX_LIMIT) throw Error('Invalid result sitemap size');
  return Array.from({length: pages}, (_, n) => RESULT_MAPS[kind].stem + '-' + (n + 1) + '.xml');
}

// The two site-wide indexes must list leaf files directly, never another index.
function render(origin, counts, only) {
  const files = only ? resultFiles(only, counts[only]) : [
    ...[DEFAULT_LANGUAGE, ...LANGUAGES.filter(lang => lang !== DEFAULT_LANGUAGE)]
      .map(lang => 'sitemaps/sitemap-' + lang + '-v2.xml'),
    'sitemap-quizzes.xml',
    'sitemap-worldcups.xml',
    'sitemap-tier-templates.xml',
    ...resultFiles('tier', counts.tier),
    ...resultFiles('nine', counts.nine),
    'sitemap-top-nine-templates.xml',
    'sitemaps/sitemap-blog.xml'
  ];
  if (files.length > INDEX_LIMIT) throw Error('Too many sitemap files');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    files.map(file => '\n  <sitemap>\n    <loc>' + origin + '/' + file + '</loc>\n  </sitemap>').join('') +
    '\n</sitemapindex>\n';
}

module.exports = { RESULT_MAPS, RESULTS_PER_FILE, INDEX_LIMIT, resultCount, render };

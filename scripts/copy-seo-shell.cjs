const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
// Publish only on production. Set OPG_PAGES_ORIGIN to an empty string
// at build time to keep the release manifest but disable the mirror.
if (process.env.VERCEL_ENV === 'production') {
  const origin = process.env.OPG_PAGES_ORIGIN ?? 'https://onepickgame-assets.pages.dev';
  require('./pages/prepare.cjs')(path.join(root, 'build'), process.env.VERCEL_GIT_COMMIT_SHA, origin);
}
fs.copyFileSync(path.join(root, 'build/index.html'), path.join(root, 'build/seo-shell.html'));

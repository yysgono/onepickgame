const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
// The manifest alone does not route traffic. Opt in only after the
// matching Pages project and production files have been verified.
if (process.env.VERCEL_ENV === 'production') {
  require('./pages/prepare.cjs')(path.join(root, 'build'),
    process.env.VERCEL_GIT_COMMIT_SHA, process.env.OPG_PAGES_ORIGIN);
}
fs.copyFileSync(path.join(root, 'build/index.html'), path.join(root, 'build/seo-shell.html'));

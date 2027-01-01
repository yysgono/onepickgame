const assert = require('node:assert/strict');
const fs = require('node:fs');
const babel = require('@babel/core');
const { JSDOM } = require('jsdom');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function load(file, mocks = {}) {
  const module = { exports: {} };
  const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), {
    presets: [['@babel/preset-env', { targets: { node: 'current' } }], '@babel/preset-react'],
    configFile: false, babelrc: false,
  });
  new Function('require', 'module', 'exports', code)(name => {
    assert(name in mocks, 'Missing mock ' + name);
    return mocks[name];
  }, module, module.exports);
  return module.exports;
}

const links = load('src/components/sharing/shareLinks.js');
const copy = require('../src/components/sharing/copy.json');
const Social = load('src/components/sharing/SocialShareButtons.js', {
  '../../utils/gameMetrics': { countAction: () => {} },
  react: React, './shareLinks': links, './copy.json': copy, './socialShare.css': {},
}).default;
for (const title of ['한국 최애 예능 프로그램 구절판 - admin', 'C++ & A+B / 🎵', 'Mon Top 9 préféré']) {
  const url = 'https://www.onepickgame.com/fr/mytop9/test?value=a+b&x=1#part';
  const shared = links.shareLinks(title, url);
  assert.equal(decodeURIComponent(shared.threads.split('?text=')[1]), title + '\n' + url);
  assert(!shared.threads.includes('+'));
}

const ast = babel.parseSync(fs.readFileSync('src/components/TopNinePage.js', 'utf8'), {
  sourceType: 'module', parserOpts: { plugins: ['jsx'] }, configFile: false, babelrc: false,
});
let templateSharing;
require('@babel/traverse').default(ast, {
  JSXElement(path) {
    if (path.node.openingElement.name.name !== 'SocialShareButtons') return;
    const expression = require('@babel/generator').default(path.parentPath.node).code;
    if (expression.includes('templateSource') && expression.includes('mytop9/templates/')) {
      templateSharing = expression;
    }
  },
});
assert(templateSharing, 'Template sharing must render with the template route');
const { code } = babel.transformSync('const view = (' + templateSharing + ');', {
  presets: ['@babel/preset-react'], configFile: false, babelrc: false,
});
const render = new Function('React', 'SocialShareButtons', 'templateSource', 'publicId',
  'lang', 'templatePageTitle', 'window', code + '\nreturn view;');
const id = '515fa1a4-9fce-4b8e-af42-7fde137c3607';
for (const lang of Object.keys(copy)) {
  const title = 'Template title ' + lang;
  const view = render(React, Social, { id }, '', lang, () => title,
    { location: { origin: 'https://www.onepickgame.com' } });
  const document = new JSDOM(renderToStaticMarkup(view)).window.document;
  const thread = document.querySelector('a[href*="threads.com"]');
  assert.equal(new URL(thread.href).searchParams.get('text'),
    title + '\nhttps://www.onepickgame.com/' + lang + '/mytop9/templates/' + id);
  assert(document.querySelector('button'));
}
assert.equal(render(React, Social, null, '', 'en', () => '', {}), null);
assert.equal(render(React, Social, { id }, 'result-id', 'en', () => '', {}), false);
console.log('PASS Threads spaces, literal plus signs, Unicode and template sharing in all 20 languages.');

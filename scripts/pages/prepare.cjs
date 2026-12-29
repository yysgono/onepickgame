'use strict';
const path = require('node:path');
const fs = require('node:fs');
const {inventory, marker, asset, graphics, sri} = require('./assets.cjs');
const serveStatic = require('./serve.cjs');
const serveMedia = require('./serve-media.cjs');
const {mediaPath} = require('./media.cjs');

// Start early for lazy chunks. The app uses the same implementation as a fallback.
const loadEntry = require('./entry.cjs');
const startWorker = require('../../src/utils/startCandidateWorker');
function prepare(root, commit, origin) {
  if (!commit || !/^[0-9a-f]{40}$/.test(commit)) return;
  const record = inventory(root,commit);
  fs.writeFileSync(path.join(root,marker),JSON.stringify(record));
  if (!origin) return;
  if (!/^https:\/\/[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.pages\.dev$/.test(origin))
    throw new Error('Expected the verified Pages project origin');
  const files = Object.fromEntries(Object.entries(record.files).filter(([name])=>asset.test(name) || graphics.includes(name)));
  const worker = path.join(root,'candidate-cache.js');
  const source = fs.readFileSync(worker,'utf8');
  let channel = '\n;(' + serveStatic.toString() + ')(self,' + JSON.stringify(origin) + ',' + JSON.stringify(files) + ');\n';
  if (record.media) {
    channel += ';(' + serveMedia.toString() + ')(self,' + JSON.stringify(origin) + ',' +
      JSON.stringify(record.media.directories) + ',' + mediaPath.toString() + ');\n';
  }
  fs.writeFileSync(worker, source + channel);
  const index = path.join(root,'index.html');
  const html = fs.readFileSync(index,'utf8');
  const revision = sri(source + channel).slice(7, 27);
  // Pin the exact manifest also published by Pages. Never trust a newer or
  // older deployment to choose code for this document.
  const workerArgs = [revision, origin, sri(JSON.stringify(record))];
  const boot = '<script>(' + startWorker.toString() + ')(' + workerArgs.map(arg => JSON.stringify(arg)).join(',') + ');</script>';
  const charset = /<meta\s+charset=[^>]+>/i;
  let page = html.replace(charset.test(html) ? charset : /<head>/i, tag => tag + boot);
  const js = /<script defer="defer" src="(\/static\/js\/main\.[a-f0-9]{8,64}\.js)"><\/script>/.exec(page);
  const css = /<link href="(\/static\/css\/main\.[a-f0-9]{8,64}\.css)" rel="stylesheet">/.exec(page);
  // Leave a changed CRA template intact rather than shipping a partial loader.
  if (js && css && files[js[1]] && files[css[1]]) {
    const args = [origin, [js[1], files[js[1]]], [css[1], files[css[1]]]];
    const entry = '<script id="opg-pages-entry">(' + loadEntry.toString() + ')(' +
      args.map(arg => JSON.stringify(arg)).join(',') + ');</script>';
    page = page.replace(js[0], () => entry).replace(css[0], () => '<noscript>' + css[0] + '</noscript>');
  }
  fs.writeFileSync(index, page);
}
module.exports = prepare;

'use strict';
const path = require('node:path');
const fs = require('node:fs');
const {inventory, marker, asset} = require('./assets.cjs');
const serveStatic = require('./serve.cjs');

// Start early so a first visit can also use the mirror for lazy chunks.
// Retain the application's normal registration if this step is unavailable.
function startWorker() {
  if (location.hostname !== 'www.onepickgame.com' || !('serviceWorker' in navigator)) return;
  const client = navigator.serviceWorker;
  const url = location.origin + '/candidate-cache.js';
  window.__opgWorkerStarting = client.getRegistration('/').then(registration => {
    const previous = registration?.active || registration?.waiting || registration?.installing;
    if (!previous || previous.scriptURL === url) return client.register(url, {updateViaCache:'none'});
  }).catch(() => { window.__opgWorkerStarting = null; });
}
function prepare(root, commit, origin) {
  if (!commit || !/^[0-9a-f]{40}$/.test(commit)) return;
  const record = inventory(root,commit);
  fs.writeFileSync(path.join(root,marker),JSON.stringify(record));
  if (!origin) return;
  if (!/^https:\/\/[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.pages\.dev$/.test(origin))
    throw new Error('Expected the verified Pages project origin');
  const files = Object.fromEntries(Object.entries(record.files).filter(([name])=>asset.test(name)));
  const worker = path.join(root,'candidate-cache.js');
  const source = fs.readFileSync(worker,'utf8');
  const channel = '\n;(' + serveStatic.toString() + ')(self,' + JSON.stringify(origin) + ',' + JSON.stringify(files) + ');\n';
  fs.writeFileSync(worker, source + channel);
  const index = path.join(root,'index.html');
  const html = fs.readFileSync(index,'utf8');
  const boot = '<script>(' + startWorker.toString() + ')();</script>';
  fs.writeFileSync(index,html.replace(/<head>/i,head=>head+boot));
}
module.exports = prepare;

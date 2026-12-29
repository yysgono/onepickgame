'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');

const sri = data => 'sha384-' + createHash('sha384').update(data).digest('base64');
// Only repository-owned public files. No storage listing, API calls or uploads.
const roots = ['images', 'quiz-banners', 'quiz-covers', 'quiz-media', 'quiz-sounds'];
const banners = new Map([
  ['/quiz-banners/jp-anime-v1.svg', 'sha384-XBIfu/K7C20RPfXiPVuwxvcd1gUDt1hh6aC6V8qVVl3/mHsKDJvP9XAIy851fqqo'],
  ['/quiz-banners/jp-rpg-v1.svg', 'sha384-/ddKnALnnjNubhovpaDct8atoyoEvTFRFntMpOd3cqpk+MCvHn51dEcQnB62JHe3']
]);

// Shared by the publisher and the first-party worker. The mirror never needs
// to receive the original filename, account, referring page or query string.
function mediaPath(hash, extension) {
  return '/opg-media/' + hash.slice(7).replace(/\+/g, '-').replace(/\//g, '_') + '.' + extension;
}

function mediaInventory(root, output, budget = Infinity) {
  const directories = {};
  const emitted = new Set();
  let images = 0, audio = 0, skipped = 0;
  function emit(bytes, hash, extension) {
    const name = mediaPath(hash, extension);
    if (emitted.has(name)) return;
    emitted.add(name);
    if (output) {
      const file = path.join(output, name);
      fs.mkdirSync(path.dirname(file), {recursive:true});
      fs.writeFileSync(file, bytes, {flag:'wx'});
    }
  }
  const queue = roots.map(dir => '/' + dir + '/');
  let aiDir;
  function visit(directory) {
    const local = path.join(root, directory);
    if (!fs.existsSync(local) || !fs.lstatSync(local).isDirectory()) return;
    const index = {};
    for (const name of fs.readdirSync(local).sort()) {
      if (!/^[a-z0-9_-][a-z0-9_.-]*$/.test(name)) continue;
      const file = path.join(local, name);
      const info = fs.lstatSync(file);
      if (info.isDirectory() && !name.includes('.')) {
        if (directory === '/images/' && name === 'ai') aiDir = '/images/ai/';
        else queue.push(directory + name + '/');
      }
      if (!info.isFile() || !/\.(webp|png|jpe?g|svg|mp3)$/.test(name) ||
          !info.size || info.size > 150000) continue;
      const ext = name.split('.').pop();
      if (ext === 'mp3' && !/^\/quiz-(media|sounds)\//.test(directory)) continue;
      const bytes = fs.readFileSync(file);
      const hash = sri(bytes);
      if (ext === 'svg' && banners.get(directory + name) !== hash) continue;
      // Always leave room for this directory's index. Overflow keeps its
      // original URL on Vercel without disabling the existing free mirror.
      const added = emitted.has(mediaPath(hash, ext)) ? 0 : 1;
      if (emitted.size + added + 1 > budget) { skipped++; continue; }
      if (ext === 'mp3') audio++;
      else images++;
      index[name] = hash;
      emit(bytes, hash, ext);
    }
    // Pin just one hash per directory in the worker. Only a directory that
    // the visitor actually uses needs to be downloaded from Pages.
    if (Object.keys(index).length) {
      const data = Buffer.from(JSON.stringify(index));
      directories[directory] = sri(data);
      emit(data, directories[directory], 'json');
    }
  }
  // Visit existing collections before the new AI upload area.
  for (const dir of queue) visit(dir);
  if (aiDir) {
    queue.length = 0;
    queue.push(aiDir);
    for (const dir of queue) visit(dir);
  }
  return {images, audio, outputs:emitted.size, skipped, directories};
}
module.exports = {mediaInventory, mediaPath, sri};

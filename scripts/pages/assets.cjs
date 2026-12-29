'use strict';
// Cloudflare Pages is a static mirror only. Ship exact production bytes, not a
// second Webpack compilation (chunk hashes depend on build-time settings).
const fs = require('node:fs');
const path = require('node:path');
const {mediaInventory, sri} = require('./media.cjs');
const origin = 'https://www.onepickgame.com';
const marker = 'pages-assets-v1.json';
const asset = /^\/static\/(?:(js|css)\/(?:main\.[0-9a-f]{8,64}|\d+\.[0-9a-f]{8,64}\.chunk)\.\1|initial-translations\/[a-z]{2}\.[0-9a-f]{20}\.js)$/;
// Exact, versioned application graphics only. Never enumerate user media.
const graphics = ['/ui/onepick-logo-v78.webp', '/ui/vs-badge-v78.webp'];
const license = /^\/static\/js\/(?:main\.[0-9a-f]{8,64}|\d+\.[0-9a-f]{8,64}\.chunk)\.js\.LICENSE\.txt$/;
const limit = 8 * 1024 * 1024;
// Reserve space for the release marker, 404 page and header rules.
const mediaBudget = files => 20000 - Object.keys(files).length - 3;
function validate(record) {
  if (!record || !/^[0-9a-f]{40}$/.test(record.commit) ||
      !record.files || Array.isArray(record.files)) throw new Error('Invalid production release');
  const names = Object.keys(record.files);
  if (names.length > 450 || !names.some(n=>n.startsWith('/static/js/main.') && n.endsWith('.js')) ||
      !names.some(n=>n.startsWith('/static/css/main.'))) throw new Error('Missing or invalid asset list');
  for (const name of names) {
    if ((!asset.test(name) && !license.test(name) && !graphics.includes(name)) ||
        !/^sha384-[A-Za-z0-9+/]{64}$/.test(record.files[name])) throw new Error('Unexpected asset');
  }
  return record;
}
function inventory(root, commit) {
  const files = {};
  for (const dir of ['js','css','initial-translations']) {
    for (const file of fs.readdirSync(path.join(root,'static',dir), {withFileTypes:true})) {
      const name = '/static/' + dir + '/' + file.name;
      if (!file.isFile() || !(asset.test(name) || license.test(name))) continue;
      const bytes = fs.readFileSync(path.join(root,name));
      if (!bytes.length || bytes.length > limit) throw new Error('Unexpected file size: ' + name);
      files[name] = sri(bytes);
    }
  }
  for (const name of graphics) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    if (!fs.lstatSync(file).isFile()) throw new Error('Invalid UI asset');
    const data = fs.readFileSync(file);
    if (!data.length || data.length > 150000) throw new Error('Unexpected UI size');
    files[name] = sri(data);
  }
  const media = mediaInventory(root, null, mediaBudget(files));
  if (media.skipped) console.warn('Pages file limit reached. Kept on origin:', media.skipped);
  if (media.outputs) return validate({commit,files,media});
  return validate({commit,files});
}
const headers = `/*
  X-Robots-Tag: noindex
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Access-Control-Allow-Origin: *
  Cross-Origin-Resource-Policy: cross-origin
/static/*
  Cache-Control: public, max-age=31536000, immutable
/ui/*
  Cache-Control: public, max-age=31536000, immutable
/opg-media/*
  Cache-Control: public, max-age=31536000, immutable
/pages-assets-v1.json
  Cache-Control: no-store
/404.html
  Cache-Control: no-store
`;
async function publish(record, root, read, mediaRoot = path.resolve(__dirname,'../../public')) {
  validate(record);
  if (fs.existsSync(root)) throw new Error('Output must be a new directory');
  const temp = fs.mkdtempSync(root + '-stage-');
  try {
    if (record.media) {
      // Use the matching Git checkout, never thousands of requests to Vercel.
      // Recompute every file and directory hash before promoting the release.
      const local = mediaInventory(mediaRoot, temp, mediaBudget(record.files));
      if (JSON.stringify(local) !== JSON.stringify(record.media))
        throw new Error('Mismatched public media inventory');
    }
    const todo = Object.entries(record.files);
    let failed = false;
    const jobs = Array.from({length:4}, async () => {
      while (todo.length && !failed) {
        const [name,expected] = todo.shift();
        try {
          const data = await read(name);
          if (!data.length || data.length > limit || sri(data) !== expected)
            throw new Error('Mismatched asset: ' + name);
          const output = path.join(temp,name);
          fs.mkdirSync(path.dirname(output), {recursive:true});
          fs.writeFileSync(output,data);
        } catch (error) { failed=true; throw error; }
      }
    });
    const error = (await Promise.allSettled(jobs)).find(job=>job.status==='rejected');
    if (error) throw error.reason;
    fs.writeFileSync(path.join(temp,'_headers'),headers);
    // Prevent Pages' SPA fallback on removed assets. No HTML application here.
    fs.writeFileSync(path.join(temp,'404.html'),'<!doctype html><meta name="robots" content="noindex"><title>Not found</title>');
    fs.writeFileSync(path.join(temp,marker),JSON.stringify(record));
    fs.renameSync(temp,root);
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
}
async function get(url, request = fetch) {
  const response = await request(origin + url, {redirect:'error', credentials:'omit',signal:AbortSignal.timeout(15000)});
  if (response.status !== 200 || Number(response.headers.get('content-length'))>limit) {
    await response.body?.cancel();
    const error = new Error('Asset unavailable: ' + response.status);
    error.transient = [408, 500, 502, 503, 504].includes(response.status) && !response.headers.has('retry-after');
    error.missing = response.status === 404 && !response.headers.has('retry-after');
    throw error;
  }
  return response;
}
// Build only. Retry a single interrupted transfer, never a hash mismatch.
async function readReleaseAsset(name, release, request = fetch, wait = ms => new Promise(resolve => setTimeout(resolve,ms))) {
  let url = name;
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await get(url, request);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      const code = error.cause?.code || error.code;
      const transient = error.transient || error.name === 'TimeoutError' ||
        ['ECONNRESET','ETIMEDOUT','EAI_AGAIN','UND_ERR_SOCKET','UND_ERR_CONNECT_TIMEOUT',
         'UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT'].includes(code);
      // A freshly promoted manifest can be visible before its files. Recheck
      // just that listed path once. publish() still verifies the exact bytes.
      const recheck = error.missing && Object.hasOwn(release.files,name);
      if (attempt || !(transient || recheck)) throw new Error('Could not fetch ' + name + ': ' + error.message);
      if (recheck) url = name + '?rev=' + release.commit;
      await wait(recheck ? 5000 : 2000);
    }
  }
}
async function deploy() {
  const commit = process.env.CF_PAGES_COMMIT_SHA;
  if (process.env.CF_PAGES_BRANCH !== 'main' || !/^[0-9a-f]{40}$/.test(commit))
    throw new Error('Only production main can publish the mirror');
  // Git-triggered builds may start before Vercel has promoted the same commit.
  const deadline = Date.now() + 12*60000;
  while (Date.now()<deadline) {
    let release;
    try { release = await (await get('/'+marker+'?rev='+commit)).json(); } catch {}
    if (release?.commit===commit) {
      await publish(release,path.resolve('pages-assets'),name => readReleaseAsset(name,release));
      console.log('Published validated static assets:',Object.keys(release.files).length,
        'images:',release.media?.images || 0,'quiz audio:',release.media?.audio || 0);
      return;
    }
    await new Promise(resolve=>setTimeout(resolve,20000));
  }
  throw new Error('Production revision not ready. Keep the previous Pages deployment.');
}
if (require.main === module) deploy().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports = {inventory,validate,publish,sri,asset,marker,graphics,readReleaseAsset};

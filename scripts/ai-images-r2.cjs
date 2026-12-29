'use strict';

// Operator-only tool. Never import in the browser or in a deployment build.
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const LIMIT = 150000;
const BUCKET = 'onepickgame-ai-images';
const PUBLIC = 'https://images.onepickgame.com/';
const SITE = 'https://www.onepickgame.com';
const options = { failOn: 'warning', limitInputPixels: 40000000 };
const nameOf = bytes => 'ai-' + createHash('sha256').update(bytes).digest('hex') + '.webp';

function check(ok, message) {
  if (!ok) throw new Error(message);
}

// Some PNG decoders expose only the first frame of an APNG.
function animatedPng(bytes) {
  for (let i = 8; i + 12 <= bytes.length; i += 12 + bytes.readUInt32BE(i)) {
    const tag = bytes.toString('ascii', i+4, i+8);
    if (tag === 'acTL') return true;
    if (tag === 'IDAT') return false;
  }
  return false;
}

async function inspect(bytes) {
  check(bytes.length > 0 && bytes.length <= LIMIT, 'Invalid size (limit 150000 bytes)');
  check(bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' &&
    bytes.readUInt32LE(4) + 8 === bytes.length, 'Invalid WebP container');
  for (let i = 12; i < bytes.length;) {
    const tag = bytes.toString('ascii', i, i+4);
    check(['VP8 ', 'VP8L', 'VP8X', 'ALPH'].includes(tag), 'Unexpected WebP metadata or animation');
    const size = bytes.readUInt32LE(i+4);
    i += 8 + size + (size % 2);
    check(i <= bytes.length, 'Truncated WebP');
  }
  const image = sharp(bytes, options);
  const meta = await image.metadata();
  check(meta.format === 'webp' && !(meta.pages > 1) && !meta.delay &&
    !meta.exif && !meta.xmp && !meta.icc && !meta.iptc, 'Expected clean, still WebP');
  await image.stats(); // Decode the entire image, not only the dimensions.
  return {key: nameOf(bytes), bytes: bytes.length, width: meta.width, height: meta.height};
}

async function encode(source) {
  const meta = await sharp(source, options).metadata();
  check(['jpeg', 'png', 'webp', 'avif', 'heif'].includes(meta.format) &&
    !(meta.pages > 1) && !meta.delay && !(meta.format === 'png' && animatedPng(source)),
    'Only still photos are supported');
  if (meta.format === 'webp' && source.length <= LIMIT &&
      !meta.exif && !meta.xmp && !meta.icc && !meta.iptc) {
    await inspect(source);
    return source;
  }
  const longest = Math.max(meta.width, meta.height);
  for (let side = Math.min(longest, 4096); side >= 1; side = Math.floor(side * 0.8)) {
    for (const quality of [92, 84, 76, 70]) {
      const result = await sharp(source, options).rotate()
        .resize(side, side, {fit:'inside', withoutEnlargement:true})
        .webp({quality, effort:4}).toBuffer();
      if (result.length <= LIMIT) {
        await inspect(result);
        return result;
      }
    }
    if (side <= 320) break;
  }
  throw new Error('Cannot meet budget without excessive resizing');
}

async function prepare(out, files) {
  await fs.mkdir(out, {recursive:true});
  const folder = await fs.realpath(out);
  const relative = path.relative(path.resolve(__dirname, '..'), folder);
  check(relative.startsWith('..' + path.sep) || path.isAbsolute(relative), 'Use an output folder outside the source tree');
  const result = [];
  for (const file of files) {
    const bytes = await encode(await fs.readFile(file));
    const key = nameOf(bytes);
    const dest = path.join(folder, key);
    try {
      await fs.writeFile(dest, bytes, {flag:'wx', mode:0o600});
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      check((await fs.readFile(dest)).equals(bytes), 'Existing output mismatch');
    }
    result.push({input: path.basename(file), key, bytes: bytes.length});
  }
  return result;
}

function makeWriter(env = process.env, sdk) {
  const {R2_ACCOUNT_ID: account, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey} = env;
  check(/^[a-f0-9]{32}$/i.test(account || '') && accessKeyId && secretAccessKey, 'Missing R2 credentials or invalid account ID');
  const {S3Client, PutObjectCommand} = sdk || require('@aws-sdk/client-s3');
  const client = new S3Client({
    region:'auto', endpoint:'https://' + account + '.r2.cloudflarestorage.com',
    credentials:{accessKeyId, secretAccessKey}, forcePathStyle:true,
    requestChecksumCalculation:'WHEN_REQUIRED', maxAttempts:2
  });
  return async (key, body) => {
    try {
      await client.send(new PutObjectCommand({
        Bucket:BUCKET, Key:key, Body:body, ContentType:'image/webp',
        CacheControl:'public, max-age=31536000, immutable', IfNoneMatch:'*'
      }), {abortSignal: AbortSignal.timeout(30000)});
    } catch (err) {
      // Existing keys still require the same public read-back as new writes.
      if (err.$metadata?.httpStatusCode !== 412) throw new Error('R2 upload failed: ' + (err.$metadata?.httpStatusCode || 'connection error'));
    }
  };
}

async function verifyPublic(item, request = fetch) {
  const url = PUBLIC + item.key;
  const response = await request(url, {
    headers:{Origin:SITE}, redirect:'error', signal:AbortSignal.timeout(15000)
  });
  const h = response.headers;
  check(response.status === 200 && response.body, 'Public GET failed: ' + response.status);
  check(/^image\/webp(?:;|$)/i.test(h.get('content-type') || ''), 'Wrong public MIME');
  check([SITE, '*'].includes(h.get('access-control-allow-origin')), 'Missing image CORS for www');
  check(!/\b(?:none|noindex|noimageindex)\b/i.test(h.get('x-robots-tag') || ''), 'Indexing restricted');
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    check(size <= item.bytes, 'Oversized public response');
    chunks.push(chunk);
  }
  check(size === item.bytes && nameOf(Buffer.concat(chunks)) === item.key, 'Public image mismatch');
  return {...item, url};
}

async function publish(files, write, request) {
  const unique = new Map();
  // Validate the whole batch before the first write. Keep only descriptors in memory.
  for (const file of files) {
    const item = await inspect(await fs.readFile(file));
    check(path.basename(file) === item.key, 'Use the exact prepared filename');
    if (!unique.has(item.key)) unique.set(item.key, {file,item});
  }
  const results = [];
  for (const {file,item} of unique.values()) {
    if (write) {
      const bytes = await fs.readFile(file);
      check(nameOf(bytes) === item.key, 'File changed since validation');
      await write(item.key, bytes);
    }
    results.push(await verifyPublic(item, request));
  }
  return results;
}

async function run([mode,...args]) {
  if (mode === 'prepare' && args.length >= 2) return prepare(args[0], args.slice(1));
  if (mode === 'verify' && args.length) return publish(args, null);
  if (mode === 'upload' && args.length) return publish(args, makeWriter());
  throw new Error('Usage: prepare OUT FILE... | verify PREPARED... | upload PREPARED...');
}

if (require.main === module) {
  run(process.argv.slice(2)).then(rows => console.log(JSON.stringify(rows,null,2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = {prepare, encode, inspect, makeWriter, publish, verifyPublic, nameOf};

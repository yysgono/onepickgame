const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { File } = require('node:buffer');
const copy = require('../src/locales/candidateUpload.json');
const languages = require('../src/utils/siteLanguages.json');

function load(name, bindings, exports) {
  const source = fs.readFileSync('src/utils/' + name + '.js', 'utf8')
    .replace(/^import .*$/gm, '').replace(/^export /gm, '');
  return vm.runInNewContext(source + '\n({' + exports + '})', { ...bindings, File, Blob });
}
function media(imageCompression) {
  const gif = load('gifUpload', {}, 'isGifFile, prepareGifFile, GIF_MAX_BYTES, GIF_MAX_INPUT_BYTES');
  const mp4 = load('mp4Upload', {}, 'isMp4File, prepareMp4File, MP4_MAX_BYTES');
  return load('candidateMedia', { ...gif, ...mp4, copy, imageCompression },
    'candidateSizeError, candidateUploadText, prepareCandidateMedia, PHOTO_BYTES, PHOTO_INPUT_BYTES');
}

// Lightweight WebP header fixtures. Browser tests exercise real codecs separately.
function webp(size, animated = false) {
  const bytes = Buffer.alloc(size);
  bytes.write('RIFF');
  bytes.writeUInt32LE(size - 8, 4);
  bytes.write('WEBPVP8X', 8);
  bytes.writeUInt32LE(10, 16);
  if (animated) bytes[20] = 2;
  return new File([bytes], 'sample.webp', {type: 'image/webp'});
}

test('all supported locales describe separate input and saved sizes for members and guests', () => {
  const {candidateUploadText} = media();
  assert.equal(languages.length, 20);
  assert.deepEqual(Object.keys(copy).sort(), languages.map(([code]) => code).sort());
  for (const [code] of languages) {
    const member = candidateUploadText(code + '-XX');
    const guest = candidateUploadText(code, true);
    assert.ok(copy[code].length === 5 && copy[code].every(text => text.trim()));
    assert.match(member.photos, /6.*300/);
    assert.match(guest.photos, /6.*150/);
    assert.doesNotMatch(member.photos + guest.photos, /[{}]/);
    assert.doesNotMatch(guest.media, /GIF|MP4/);
    assert.match(member.media, /1.*GIF.*20.*8.*MP4.*8/);
    assert.equal(member.failed, copy[code][3]);
  }
});

test('6 MiB originals are allowed, zero or oversized inputs are rejected before encoding', async () => {
  const {candidateSizeError, prepareCandidateMedia, PHOTO_INPUT_BYTES} = media();
  assert.equal(PHOTO_INPUT_BYTES, 6 * 1024 * 1024);
  assert.equal(candidateSizeError({size: PHOTO_INPUT_BYTES}, 'ko'), '');
  await assert.rejects(prepareCandidateMedia({size: PHOTO_INPUT_BYTES + 1}, 'ko'), /6.*300/);
  await assert.rejects(prepareCandidateMedia({size: 0}, 'ko'), /처리/);
  assert.match(candidateSizeError({size: 21*1024*1024, type: 'image/gif'}, 'en'), /GIF.*20.*8/);
  assert.match(candidateSizeError({size: 9*1024*1024, type: 'video/mp4'}, 'ja'), /MP4.*8/);
});

test('large still WebP uses the compressor, small files and finished results are reused', async () => {
  const calls = [];
  const {prepareCandidateMedia, PHOTO_BYTES} = media(async (file,options) => {
    calls.push(options);
    return webp(200000);
  });
  assert.equal(PHOTO_BYTES, 300000);
  const small = webp(300000);
  assert.equal(await prepareCandidateMedia(small, 'ko'), small);
  const out = await prepareCandidateMedia(webp(300001), 'en');
  assert.equal(out.size, 200000);
  assert.equal(await prepareCandidateMedia(out, 'en'), out);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].maxSizeMB * 1024**2, PHOTO_BYTES);
  assert.equal(calls[0].maxWidthOrHeight, 1200);
});

test('worker fallback and bounded retry use the same source, never save an oversized result', async () => {
  const original = webp(720000);
  const calls = [];
  const {prepareCandidateMedia} = media(async (file,opts) => {
    calls.push([file === original,opts.maxWidthOrHeight,opts.useWebWorker]);
    if (opts.useWebWorker) throw Error('worker unavailable');
    return webp(opts.maxWidthOrHeight === 600 ? 285000 : 335000);
  });
  assert.equal((await prepareCandidateMedia(original,'en')).size, 285000);
  assert.deepEqual(calls, [[true,1200,true],[true,1200,false],[true,600,true],[true,600,false]]);
  await assert.rejects(media(async () => webp(310000)).prepareCandidateMedia(original,'ko'), /처리/);
  await assert.rejects(media(async () => null).prepareCandidateMedia(original,'ko'), /처리/);
});

test('animated WebP stays intact through 1 MiB, oversized animations are never flattened', async () => {
  const {prepareCandidateMedia} = media();
  const animated = webp(1024**2,true);
  assert.equal(await prepareCandidateMedia(animated,'ko'), animated);
  await assert.rejects(prepareCandidateMedia(webp(1024**2+1,true),'ko'), /움직이는 WebP/);
});

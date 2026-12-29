'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const {prepare, encode, inspect, makeWriter, publish, verifyPublic, nameOf} = require('../scripts/ai-images-r2.cjs');
const {candidateMedia} = require('../src/utils/worldcupCandidateMedia');
const {boardImage} = require('../src/components/topNine/boardImage');
const {templateImage} = require('../src/components/topNine/templateIntroCore');
const {getQuizSeo, LANGS} = require('../src/seo/quizSeo.cjs');
const {postImage} = require('../src/seo/blogSeo');
const sanitize = require('../rich-text-server.cjs');

const origin = 'https://www.onepickgame.com';
const host = 'https://images.onepickgame.com/';
const source = path.join(__dirname,'../public/ui/onepick-logo-v78.webp');
function reply(body, headers = {}, status = 200) {
  return new Response(body,{status, headers:{'Content-Type':'image/webp','Access-Control-Allow-Origin':origin,...headers}});
}

test('oversized RGB source stays proportional and <= 150000 bytes',async()=>{
  const raw = Buffer.alloc(1024*768*3);
  let seed = 3;
  for (let i=0;i<raw.length;i++) {
    seed = (1664525*seed + 1013904223) >>> 0;
    raw[i] = seed >>> 24;
  }
  const input = await sharp(raw,{raw:{width:1024,height:768,channels:3}}).png().toBuffer();
  assert.ok(input.length > 150000);
  const data = await encode(input);
  const item = await inspect(data);
  assert.ok(Math.abs(item.width/item.height-4/3)<0.005 && item.bytes <= 150000);
  assert.deepEqual(await encode(data), data);
});

test('remove metadata, apply orientation and retain transparency',async()=>{
  const input = await sharp({create:{width:7,height:4,channels:4,background:'#2050e040'}})
    .withMetadata({orientation:6}).webp().toBuffer();
  await assert.rejects(inspect(input));
  const data = await encode(input);
  const meta = await sharp(data).metadata();
  assert.deepEqual([meta.width,meta.height,meta.hasAlpha,meta.exif,meta.icc],[4,7,true,undefined,undefined]);
});

test('reject animation, corrupt bytes, hidden trailing bytes and oversize files',async()=>{
  const frames = Buffer.alloc(96,190);
  frames.fill(7,0,48);
  const animation = await sharp(frames,{raw:{width:4,height:8,channels:3,pageHeight:4}})
    .webp({delay:[100,100]}).toBuffer();
  await assert.rejects(encode(animation));
  await assert.rejects(inspect(animation));
  await assert.rejects(inspect(Buffer.alloc(150001)),/size/);
  await assert.rejects(inspect(Buffer.from('fake')));
  await assert.rejects(inspect(Buffer.concat([await fs.readFile(source),Buffer.from('tail')])));
});

test('preflight entire batch, deduplicate, check exact bytes after upload or dashboard import',async t=>{
  const out = await fs.mkdtemp(path.join(os.tmpdir(),'opg-r2-'));
  t.after(()=>fs.rm(out,{recursive:true,force:true}));
  const [row] = await prepare(out,[source,source]);
  assert.ok(!row.url);
  const file = path.join(out,row.key);
  const bytes = await fs.readFile(file);
  const writes = [];
  const write = async (key,body)=>writes.push([key,body]);
  const read = async (url,opts)=>{
    assert.equal(url,host+row.key);
    assert.equal(opts.headers.Origin,origin);
    assert.equal(opts.redirect,'error');
    return reply(bytes);
  };
  await assert.rejects(publish([file,source],write,read));
  assert.equal(writes.length,0);
  const manifest = await publish([file,file],write,read);
  assert.equal(manifest.length,1);
  assert.equal(manifest[0].url,host+row.key);
  assert.deepEqual(await publish([file],null,read),manifest);
  assert.deepEqual(writes,[[row.key,bytes]]);
  await fs.writeFile(file,'corrupt');
  await assert.rejects(prepare(out,[source]),/mismatch/);
});

test('do not emit URLs on failed GET, bad CORS, wrong MIME, crawler restrictions or mismatched body',async()=>{
  const bytes = await encode(await fs.readFile(source));
  const item = await inspect(bytes);
  for (const response of [
    reply(bytes,{},403), reply(bytes,{},302), reply(bytes,{'Content-Type':'text/html'}),
    reply(bytes,{'Access-Control-Allow-Origin':'https://other.example'}),
    reply(bytes,{'X-Robots-Tag':'googlebot: noimageindex'}),
    reply(Buffer.alloc(bytes.length)),reply(bytes.subarray(1)),reply(Buffer.alloc(150001))
  ]) await assert.rejects(verifyPublic(item,async()=>response));
});

test('bucket-only conditional PUT and 412 reuse, fail closed on missing keys or other errors',async()=>{
  assert.throws(()=>makeWriter({}),/credentials/);
  let status = 412;
  let put;
  const sdk = {
    S3Client: class {
      constructor(o) {
        assert.equal(o.endpoint,'https://'+'0'.repeat(32)+'.r2.cloudflarestorage.com');
        assert.equal(o.region,'auto');
      }
      async send(command) { put=command.input; throw {$metadata:{httpStatusCode:status}}; }
    },
    PutObjectCommand: class {constructor(input) { this.input=input; }}
  };
  const upload = makeWriter({R2_ACCOUNT_ID:'0'.repeat(32),R2_ACCESS_KEY_ID:'test',R2_SECRET_ACCESS_KEY:'test'},sdk);
  const body = await encode(await fs.readFile(source));
  await upload(nameOf(body),body);
  assert.equal(put.Bucket,'onepickgame-ai-images');
  assert.equal(put.IfNoneMatch,'*');
  assert.equal(put.ContentType,'image/webp');
  assert.match(put.CacheControl,/immutable/);
  status = 403;
  await assert.rejects(upload(nameOf(body),body),/403/);
});

test('mix legacy and R2 URLs and retain public thumbnails and share metadata in 20 languages',async()=>{
  const url = host + nameOf(await encode(await fs.readFile(source)));
  const data = [url, origin+'/images/ai/example/a.webp','https://example.supabase.co/storage/v1/object/public/images/old.jpg']
    .map((image,id)=>Object.freeze({id,name:'Test '+id,image}));
  assert.equal(LANGS.length,20);
  for (const item of data) {
    assert.equal(candidateMedia(item),item.image);
    assert.equal(boardImage([{src:item.image}]),item.image);
  }
  for (const lang of LANGS) {
    const quiz = {id:'preview',title:'Preview',thumbnail_url:url,content_languages:LANGS};
    assert.equal(getQuizSeo(lang,quiz).image,url);
    for (const mode of ['tier','nine']) assert.equal(templateImage({data},lang,mode),url);
  }
  const preview = src => postImage(origin,sanitize('<img src="'+src+'" alt="Reference">'));
  assert.equal(preview(url),url);
  for (const invalid of [url+'?token=x',url.replace('.com/','.com.example/'),host+'other.webp',url.replace('https:','http:')]) {
    assert.equal(preview(invalid),origin+'/onepick-social.png');
  }
});

test('browser check downloads the same public fixture under its content-derived name and stays unindexed',async()=>{
  const html = await fs.readFile(path.join(__dirname,'../public/r2-image-check.html'),'utf8');
  assert.match(html,/name="robots" content="noindex, nofollow, noimageindex"/);
  assert.ok(html.includes('download="'+nameOf(await fs.readFile(source))+'"'));
  assert.ok(html.includes("credentials:'omit'") && html.includes("mode:'cors'"));
  assert.ok(!html.includes('R2_SECRET') && !html.includes('R2_ACCESS_KEY'));
});

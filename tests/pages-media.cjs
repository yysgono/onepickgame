'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {inventory, publish, marker, sri} = require('../scripts/pages/assets.cjs');
const {mediaPath, mediaInventory} = require('../scripts/pages/media.cjs');
const prepare = require('../scripts/pages/prepare.cjs');
const site = 'https://www.onepickgame.com';
const cdn = 'https://example-opg.pages.dev';
const commit = '5'.repeat(40);
const image = '/images/ai/topic/47c83c.webp';
const sound = '/quiz-media/sounds/1.mp3';
const html = '<html><head><link rel="canonical" href="' + site + '/"></head><body>hello</body></html>';

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'opg-media-'));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  const file = name => path.join(root,name);
  function put(name,data) {
    fs.mkdirSync(path.dirname(file(name)),{recursive:true});
    fs.writeFileSync(file(name),data);
  }
  put('index.html',html);
  put('candidate-cache.js','// existing worker');
  put('/static/js/main.12345678.js','script');
  put('/static/css/main.12345678.css','style');
  put('/static/initial-translations/ko.1234567890123456abcd.js','ko');
  put(image,'photo');
  put('/images/ai/topic/other.webp','photo');
  put('/images/original.jpg','original');
  put(sound,'0123456789');
  return {root,file,put};
}

test('mirror reads public files from the same checkout, deduplicates, and omits unrelated data',async t => {
  const {root,file,put} = setup(t);
  for (const name of ['/private/x.jpg','/uploads/a.webp','/images/x.svg','/images/x.mp3',
    '/images/.private.png','/quiz-banners/jp-rpg-v1.svg','/quiz-media/credits.txt','/images/x.gif']) put(name,'skip');
  put('/images/big.jpg',Buffer.alloc(150001));
  fs.symlinkSync(file('/private'),file('/images/link'));
  fs.symlinkSync(file('/private/x.jpg'),file('/images/other.png'));
  const record = inventory(root,commit);
  assert.deepEqual([record.media.images,record.media.audio,record.media.outputs],[3,1,6]);
  const reads = [];
  const out = file('mirror');
  await publish(record,out,n => { reads.push(n); return fs.readFileSync(file(n)); },root);
  assert.deepEqual(reads.sort(),Object.keys(record.files).sort());
  assert.equal(fs.existsSync(path.join(out,image)),false);
  const hash = record.media.directories['/images/ai/topic/'];
  const index = fs.readFileSync(path.join(out,mediaPath(hash,'json')));
  assert.equal(sri(index),hash);
  assert.equal(JSON.parse(index)['47c83c.webp'],sri('photo'));
  assert.equal(fs.readdirSync(path.join(out,'opg-media')).length,6);
  assert.match(fs.readFileSync(path.join(out,'_headers'),'utf8'),/noindex[\s\S]*\/opg-media\/\*[\s\S]*immutable/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out,marker))),record);
});

test('different bytes or filenames in the Pages checkout prevent promotion',async t => {
  const {root,file,put} = setup(t);
  const record = inventory(root,commit);
  put(image,'different');
  await assert.rejects(publish(record,file('mirror'),()=>assert.fail(),root),/Mismatched public media/);
  assert.equal(fs.existsSync(file('mirror')),false);
  put(image,'photo');
  fs.renameSync(file(image),file(image+'x.webp'));
  await assert.rejects(publish(record,file('mirror'),()=>assert.fail(),root),/Mismatched public media/);
  assert.ok(!fs.readdirSync(root).some(n=>n.startsWith('mirror')));
});

test('an exhausted file budget preserves earlier collections and leaves extra URLs on origin',t => {
  const {root} = setup(t);
  const result = mediaInventory(root,null,4);
  assert.equal(result.outputs,4);
  assert.equal(result.skipped,2);
  assert.ok(result.directories['/images/']);
  assert.ok(result.directories['/quiz-media/sounds/']);
  assert.equal(result.directories['/images/ai/topic/'],undefined);
  assert.equal(mediaInventory(root,null,1).outputs,0);
});

async function worker(t,override) {
  const {root,file} = setup(t);
  prepare(root,commit,cdn);
  const out = file('mirror');
  await publish(inventory(root,commit),out,n=>fs.readFileSync(file(n)),root);
  const script = fs.readFileSync(file('candidate-cache.js'),'utf8');
  assert.ok(!script.includes('47c83c.webp'));
  assert.ok(fs.readFileSync(file('index.html'),'utf8').includes(html.slice(12)));
  const listeners = [], reads = [], fallbacks = [];
  const self = {location:{origin:site},addEventListener(type,cb){if(type==='fetch') listeners.push(cb);}};
  async function fetch(input,options) {
    if (typeof input !== 'string') {
      fallbacks.push(input);
      return new Response('origin');
    }
    reads.push([input,options]);
    const bytes = fs.readFileSync(path.join(out,new URL(input).pathname));
    assert.equal(options.integrity,sri(bytes));
    if (override) return override(input,bytes,options);
    const mime = {json:'application/json',webp:'image/webp',mp3:'audio/mpeg',js:'application/javascript'};
    return new Response(bytes,{headers:{'content-type':mime[input.split('.').pop()],'set-cookie':'ignored'}});
  }
  vm.runInNewContext(script,{self,fetch,Request,Response,setTimeout,clearTimeout,AbortController});
  function request(name,opts={}) {
    let result;
    const request = {url:site+name,method:'GET',destination:'image',headers:new Headers(),cache:'default',...opts};
    for (const listener of listeners) listener({request,respondWith(p){assert.equal(result,undefined);result=p;}});
    return result;
  }
  return {reads,request,fallbacks};
}

test('two candidates share a single lazy index and preserve the app asset channel',async t => {
  const {reads,request,fallbacks} = await worker(t);
  const pair = await Promise.all([request(image),request('/images/ai/topic/other.webp')]);
  assert.equal(reads.filter(([url])=>url.endsWith('.json')).length,1);
  for (const [url,opts] of reads) {
    assert.ok(url.startsWith(cdn+'/opg-media/'));
    assert.ok(!url.includes('topic'));
    assert.deepEqual([opts.mode,opts.credentials,opts.redirect,opts.referrerPolicy],['cors','omit','error','no-referrer']);
  }
  for (const response of pair) {
    assert.equal(response.headers.get('x-onepick-asset'),'pages');
    assert.equal(response.headers.get('set-cookie'),null);
    assert.equal(await response.text(),'photo');
  }
  assert.equal(await (await request('/static/js/main.12345678.js',{destination:'script'})).text(),'script');
  assert.equal(fallbacks.length,0);
  assert.equal(await (await request('/images/ai/topic/missing.webp')).text(),'origin');
  assert.equal(fallbacks[0].url,site+'/images/ai/topic/missing.webp');
});

test('mixed uploads, SEO, private and cache bypass requests stay out of Pages',async t => {
  const {reads,request} = await worker(t);
  for (const name of ['/ko/quiz','/api/card.webp','/sitemap.xml','/images/unknown/file.png',image+'?v=2',
    image+'#test','/images/ai/topic/%2Ftest.webp','/images/ai/topic/raw.json',sound]) assert.equal(request(name),undefined);
  for (const options of [{url:'https://uploads.example.com'+image},{mode:'navigate'},{method:'POST'},
    {destination:'document'},{destination:'script'},{cache:'no-store'},{cache:'reload'},{integrity:'test'},
    {mode:'cors',credentials:'include'},{headers:new Headers({authorization:'test'})},
    {headers:new Headers({range:'bytes=0-1'})}]) assert.equal(request(image,options),undefined);
  assert.equal(reads.length,0);
});

test('audio replay, seek, suffix and full requests use verified bytes',async t => {
  const {request,fallbacks} = await worker(t);
  for (const [range,body,limits] of [['0-','0123456789','0-9'],['0-1','01','0-1'],['3-6','3456','3-6'],
    ['-3','789','7-9'],['8-100','89','8-9']]) {
    const res = await request(sound,{destination:'audio',headers:new Headers({range:'bytes='+range})});
    assert.equal(res.status,206);
    assert.equal(res.headers.get('content-range'),'bytes '+limits+'/10');
    assert.equal(res.headers.get('content-length'),String(body.length));
    assert.equal(await res.text(),body);
  }
  const full = await request(sound,{destination:'audio'});
  assert.equal(full.status,200);
  assert.equal(await full.text(),'0123456789');
  assert.equal(fallbacks.length,0);
  for (const range of ['bytes=10-','bytes=3-1','bytes=-0'])
    assert.equal(await (await request(sound,{destination:'audio',headers:new Headers({range})})).text(),'origin');
  for (const range of ['bytes=-','bytes=1-2,3-4'])
    assert.equal(request(sound,{destination:'audio',headers:new Headers({range})}),undefined);
});

for (const failure of ['offline','wrong type','stale index','404']) {
  test('media falls back to the same request on '+failure,async t => {
    const {request,fallbacks} = await worker(t,(url,data)=>{
      if (failure === 'offline') throw new Error('offline');
      if (url.endsWith('.json')) return new Response(failure==='stale index'?'bad':data,{headers:{'content-type':'application/json'}});
      return new Response('wrong',{status:failure==='404'?404:200,headers:{'content-type':'text/html'}});
    });
    assert.equal(await (await request(image)).text(),'origin');
    assert.equal(fallbacks[0].url,site+image);
    assert.equal(request(image),undefined);
  });
}

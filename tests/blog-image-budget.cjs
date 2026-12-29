const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const translations = require('../src/components/richEditorCopy.json');

function editor(encode, width = 1200, height = 800) {
  const uploaded = [], draws = [], colors = [];
  const storage = {upload(path, blob, options){ uploaded.push({path,blob,options}); return {}; },
    getPublicUrl(path) { return {data:{publicUrl:path}}; }};
  const ctx = {drawImage: (src,x,y,w,h) => draws.push([src,w,h])};
  const file = fs.readFileSync(require.resolve('../src/utils/compressBlogImage.js'),'utf8');
  const publishing = fs.readFileSync(require.resolve('../src/utils/publishingImages.js'),'utf8');
  const api = vm.runInNewContext(
    (file + '\n' + publishing).replace(/^import .*$/gm,'').replace(/^export /gm,'')+
    '\n({uploadPublishingImage,compressBlogImage})', {
      crypto: {randomUUID: ()=>'image-id'},
      supabase: {auth:{getUser:async()=>({data:{user:{id:'author'}}})},storage:{from:()=>storage}},
      document: {createElement:()=>({getContext:()=>ctx,
        toBlob(cb,type,q){colors.push(q);cb(encode(this,type,q));}})},
      window: {createImageBitmap:async f=>({width:f.width || width,height:f.height || height,close(){}})}
    });
  return {...api,uploaded,draws,colors};
}
const jpeg = () => new Blob([new Uint8Array([255,216]),new Uint8Array(155000)], {type:'image/jpeg'});
const upload = (e,f) => e.uploadPublishingImage(f,{blog:true});

test('at the decimal size limit preserve source bytes, including animation', async () => {
  const e = editor();
  const f = new Blob([new Uint8Array(150000)],{type:'image/gif'});
  await upload(e,f);
  assert.equal(e.uploaded[0].blob,f);
  assert.equal(e.draws.length,0);
});
test('oversized, unsupported and corrupt inputs never fall back to the original',async()=>{
  for (const file of [jpeg(),...['image/gif','image/png','image/webp','image/jpeg'].map(type =>
    new Blob([new Uint8Array(150001)],{type}))]) {
    const e = editor(()=>null);
    await assert.rejects(upload(e,file),/EDITOR_BLOG_IMAGE_SIZE/);
    assert.equal(e.uploaded.length,0);
  }
  const bad = editor(()=>({type:'image/webp',size:123,width:1,height:1}));
  await assert.rejects(upload(bad,jpeg()),/EDITOR_BLOG_IMAGE_SIZE/);
  assert.equal(bad.uploaded.length,0);
});
test('preserve resolution and choose the highest fitting quality',async()=>{
  const e = editor((canvas,type,q)=>({type,size:q>0.87?150001:149999,width:canvas.width,height:canvas.height}));
  await upload(e,jpeg());
  assert.equal(e.draws.length,1);
  assert.deepEqual(e.draws[0].slice(1),[1200,800]);
  assert.ok(e.colors.includes(0.87));
  assert.equal(e.uploaded[0].blob.size,149999);
  assert.equal(e.uploaded[0].path,'author/image-id.webp');
  assert.equal(e.uploaded[0].options.contentType,'image/webp');
  assert.equal(e.uploaded[0].options.upsert,false);
});
test('downsize from original only, never crop, stop on unachievable size',async()=>{
  const e = editor((canvas,type)=>({type,size:canvas.width>1000?210000:140000,width:canvas.width,height:canvas.height}));
  await upload(e,jpeg());
  assert.ok(e.draws.length>1);
  for(const [bitmap,w,h] of e.draws){
    assert.equal(bitmap,e.draws[0][0]);
    assert.ok(Math.abs(w*2/3-h)<=1);
  }
  const huge = editor((canvas,type)=>({type,size:200000}));
  await assert.rejects(upload(huge,jpeg()),/EDITOR_BLOG_IMAGE_SIZE/);
  assert.equal(huge.uploaded.length,0);
});
test('board limit unchanged and blog messages are available in every language',async()=>{
  const e=editor(), f=jpeg();
  await e.uploadPublishingImage(f,{blog:false});
  assert.equal(e.uploaded[0].blob,f);
  for(const lang of require('../src/seo/sitePaths').LANGUAGES){
    assert.match(translations[lang].blogHint,/150 KB/);
    assert.ok(translations[lang].EDITOR_BLOG_IMAGE_SIZE);
  }
});

const assert=require('node:assert/strict'),fs=require('fs'),babel=require('@babel/core'),{JSDOM}=require('jsdom');
const {renderTemplateHtml}=require('../top-nine-template-routes.cjs');
const copy=require('../src/components/topNine/copy.json');
const source={id:'b1168231-f7da-4be1-afb9-17db9dfb2fa1',title:'Test </script><script>alert(1)</script>',data:Array.from({length:20},(_,i)=>({name:'Candidate '+i,image:'https://example.com/'+i+'.jpg'}))};
const shell='<html><head></head><body><div id="root"><div class="loading-screen">Loading...</div></div></body></html>';
const moduleShim={exports:{}};
new Function('module','exports','require',babel.transformSync(fs.readFileSync('src/components/topNine/templateBootstrap.js','utf8'),{presets:[['@babel/preset-env',{targets:{node:'current'}}]],configFile:false,babelrc:false}).code)(moduleShim,moduleShim.exports,require('node:module').createRequire(require('node:path').resolve('src/components/topNine/templateBootstrap.js')));
const read=moduleShim.exports.readTemplateBootstrap;
for(const lang of Object.keys(copy)){
 const dom=new JSDOM(renderTemplateHtml(shell,'https://www.onepickgame.com',lang,source));global.document=dom.window.document;
 const preview=document.querySelector('article.tn-first');
 assert(document.head.querySelector('#tn-first-style').textContent.includes('.tn-first ul'));
 assert.equal(preview.querySelector('[role=status]').textContent,copy[lang].loading);
 assert.equal(preview.querySelectorAll('h1').length,1);
 assert.equal(preview.querySelector('header p').textContent,document.querySelector('meta[name=description]').content);
 assert.equal(preview.querySelectorAll('ul>li>img').length,12);
 assert.equal(preview.querySelectorAll('button').length,0);
 assert.equal(document.querySelectorAll('link[hreflang]').length,21);
 assert.equal(document.documentElement.dir,lang==='ar'?'rtl':'ltr');
 assert.equal(document.querySelectorAll('article img').length,12);
 assert.equal(document.querySelectorAll('script').length,2);
 const breadcrumb = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
 assert.equal(breadcrumb['@type'],'BreadcrumbList');
 assert.equal(breadcrumb.itemListElement[1].name,source.title);
 assert.equal(breadcrumb.itemListElement[1].item,document.querySelector('link[rel=canonical]').href);
 assert.equal(document.querySelector('meta[property="og:image"]').content,source.data[0].image);
 assert.equal(document.querySelector('.loading-screen'),null);
 assert.deepEqual(read(source.id),source);assert.equal(read('other-id'),null);
 assert.equal(document.querySelector('meta[name=robots]').content,'index,follow');
 assert(document.querySelector('link[rel=canonical]').href.includes('/'+lang+'/mytop9/templates/'));
 document.getElementById('top-nine-template-data').textContent='invalid json';assert.equal(read(source.id),null);dom.window.close();
}
const videoSource={...source,data:[{name:'직캠',videoUrl:'https://www.youtube.com/shorts/dQw4w9WgXcQ'}]};
const videoDom=new JSDOM(renderTemplateHtml(shell,'https://www.onepickgame.com','ko',videoSource));
global.document=videoDom.window.document;
assert.deepEqual(read(source.id),videoSource);
assert.equal(document.querySelector('article img').src,'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
videoDom.window.close();
delete global.document;assert.equal(read(source.id),null);
console.log('20-language template HTML, 12 candidate images, safe JSON, matching IDs and malformed/missing bootstrap fallback passed.');

const idol={...source,template_category:'kpop',top_nine_title_translations:{...Object.fromEntries(Object.keys(copy).map(lang=>[lang,copy[lang].nav+' K-pop'])),ko:'최애 여자 아이돌 여돌 구절판 만들기'}};
for(const lang of Object.keys(copy)){
 const origin='https://www.onepickgame.com';
 const dom=new JSDOM(renderTemplateHtml(shell,origin,lang,idol));
 const doc=dom.window.document;
 const path=JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent).itemListElement;
 assert.deepEqual(path.map(x=>x.position),[1,2,3]);
 assert.equal(path[1].item,origin+'/'+lang+'/mytop9?category=kpop');
 assert.equal(doc.querySelector('a[href="'+path[1].item+'"]').textContent,path[1].name);
 assert.equal(path[2].item,doc.querySelector('link[rel=canonical]').href);
 assert.deepEqual([...doc.querySelectorAll('.tn-template-guide dd')].map(x=>x.textContent),[copy[lang].center,copy[lang].gameHelp]);
 if(lang==='ko'){
  const heading='최애 여돌 구절판 만들기 – 여자 아이돌 9명 고르기';
  assert.equal(doc.title,heading+' | 원픽게임');
  assert.equal(doc.querySelector('h1').textContent,heading);
  assert.equal(path[2].name,heading);
  assert.equal(doc.querySelector('meta[property="og:title"]').content,heading);
  assert.deepEqual(JSON.parse(doc.getElementById('top-nine-template-data').textContent),idol);
 }else{
  assert.equal(doc.querySelector('h1').textContent,idol.top_nine_title_translations[lang]);
  assert(!doc.title.includes('여돌'));
 }
 dom.window.close();
}

const tierHtml=renderTemplateHtml(shell,'https://www.onepickgame.com','ko',source,'tier');
assert(!tierHtml.includes('tn-first'));

const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const {renderTopNineHtml}=require('../top-nine-routes.cjs');
const {listText}=require('../src/components/topNine/templateListing.js');
const categories=require('../src/components/topNine/categoryLabels.json');
const copy=require('../src/components/topNine/copy.json');
const origin='https://www.onepickgame.com';
const shell='<html><head><title>Old</title><meta name="robots" content="noindex"><meta property="og:image" content="old"></head><body><div id="root"></div></body></html>';
const titles=new Set();
for(const lang of Object.keys(copy)){
  for(const category of Object.keys(categories[lang])){
    for(const page of [1,2]){
      const {window}=new JSDOM(renderTopNineHtml(shell,origin,lang,{category,page}),{url:origin});
      const d=window.document, main=lang==='ko'&&category==='all'&&page===1;
      const model=listText(lang,category,page,[]);
      assert.equal(d.querySelectorAll('h1').length,1);
      assert.equal(d.querySelector('h1').textContent,model.title);
      assert(d.title.startsWith((model.searchTitle||model.title)+' | '));
      assert.equal(d.querySelectorAll('title').length,1);
      assert.equal(d.querySelector('meta[name=description]').content,model.intro);
      assert.equal(d.querySelector('meta[property="og:title"]').content,d.title);
      assert.equal(d.querySelectorAll('link[rel=canonical]').length,1);
      assert.equal(d.querySelectorAll('link[hreflang]').length,21);
      assert(!d.querySelector('meta[name=robots]').content.includes('noindex'));
      if(lang==='ko'){assert(!titles.has(d.title));titles.add(d.title);}
      assert.equal(d.querySelectorAll('a[download]').length,main?2:0);
      if(category==='all' && page===1){
        const image=origin+(main?'/ui/top9-example-v2.jpg':'/onepick-social.png');
        for(const selector of ['meta[property="og:image"]','meta[name="twitter:image"]']){
          assert.deepEqual([...d.querySelectorAll(selector)].map(tag=>tag.content),[image]);
        }
        assert.equal(d.querySelector('meta[property="og:image:type"]').content,main?'image/jpeg':'image/png');
        assert.equal(d.querySelector('meta[property="og:image:width"]').content,main?'900':'1200');
        assert.equal(d.querySelector('meta[property="og:image:height"]').content,main?'900':'630');
        assert.equal(d.querySelector('meta[name="twitter:card"]').content,'summary_large_image');
        assert.equal(d.querySelectorAll('main > img').length,main?1:0);
        if(!main) assert.equal(d.querySelector('meta[property="og:image:alt"]').content,d.title);
      } else {
        assert.equal(d.querySelector('meta[property="og:image"]'),null);
      }
      if(main){
        assert.equal(d.title,'최애 이상형 구절판 만들기 – 나만의 취향표 | 원픽게임');
        assert.equal(d.querySelector('h1').textContent,'최애 구절판 만들기');
        assert.equal(d.querySelector('link[rel=canonical]').href,origin+'/ko/mytop9');
        assert.equal(d.querySelector('meta[property="og:image"]').content,origin+model.image);
        assert.equal(d.querySelector('meta[name="twitter:image"]').content,origin+model.image);
        assert.equal(model.intro,copy.ko.introLines.join(' '));
        assert(d.querySelector('.game-guide').textContent.includes('투명 PNG'));
        for(const a of d.querySelectorAll('a[download]')){
          const bytes=fs.readFileSync('public'+a.pathname);
          assert.equal(bytes.toString('ascii',1,4),'PNG');
          assert.equal(bytes.readUInt32BE(16),1800);
          assert.equal(bytes.readUInt32BE(20),1800);
        }
      }
      window.close();
    }
  }
}
console.log('PASS: Korean landing page, distinct category titles, canonicals, OG, PNG frames and locale scope');

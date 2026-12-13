const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const {renderTemplateHtml} = require('../top-nine-template-routes.cjs');
const source = fs.readFileSync('src/components/TierListMaker.js', 'utf8');
const fn = source.match(/function candidateLimit\(isMobile, pages\) \{[^}]+\}/);
assert(fn);
const limit = new Function('return ' + fn[0])();
assert.match(source, /visibleCandidateCount = candidateLimit\(isMobile, visibleCandidatePages\)/);
assert.match(source, /\.slice\(0, visibleCandidateCount\)/);
assert.match(source, /visibleCandidates.length > visibleCandidateCount/);
assert.match(source, /setVisibleCandidatePages\(\(pages\) => pages \+ 1\)/);
assert.match(source, /\[isMobile, searchKeyword, selectedCup\?\.id\]/);
for (const mobile of [false,true]) {
  const counts = [];
  for (let page = 1; page <= 10; page++) {
    const max = limit(mobile, page);
    counts.push(Math.min(max, 76));
    if (max >= 76) break;
  }
  assert.deepEqual(counts, mobile ? [9,21,33,45,57,69,76] : [16,32,48,64,76]);
}
const cup = {id:'example',title:'게임',data:Array.from({length:76},(_,i)=>({
  name:'C'+(76-i),image:'https://example.com/'+(76-i)+'.webp'
}))};
const shell='<html><head></head><body><div id="root"></div></body></html>';
const html=renderTemplateHtml(shell,'https://www.onepickgame.com','ko',cup,'tier');
const doc=new JSDOM(html).window.document;
assert.equal(doc.querySelectorAll('article > ul > li').length,12);
assert.deepEqual(Array.from(doc.querySelectorAll('article > ul img'),img=>img.alt),
  Array.from({length:9},(_,i)=>'C'+(i+1)));
assert.equal(doc.querySelector('meta[name=robots]').content,'index,follow');
console.log('PASS: desktop and mobile card counts, sorted initial images and SEO labels');

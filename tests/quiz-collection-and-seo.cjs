const assert = require('node:assert/strict');
const {getListSeo} = require('../src/seo/listSeo');
const {directorySeo,hasDirectoryFilters} = require('../src/seo/worldcupDirectory');
const {renderTierMakerHtml} = require('../tier-maker-routes.cjs');
const {quizDescription} = require('../src/seo/contentDescription');
const {readCollection} = require('../src/utils/quizCollectionRows');
const tips = require('../src/seo/quizPictureTips.json');
const languages = require('../src/seo/sitePaths.js').LANGUAGES;

for (const lang of languages) {
  const params = new URLSearchParams('search=unsafe');
  assert(hasDirectoryFilters(params));
  const result = directorySeo(lang,undefined,'popular',params);
  assert.notEqual(directorySeo(lang).title,result.title);
  assert(!result.title.includes('unsafe') && !result.title.includes('undefined'));
  assert.deepEqual(result,directorySeo(lang,undefined,'popular',{search:'unsafe'}));
  for (const kind of ['tier-list','quiz']) {
    const meta = getListSeo(kind,lang,params);
    assert(!meta.title.includes('unsafe') && !meta.indexable);
    assert.notEqual(meta.title,getListSeo(kind,lang).title);
  }
  for (const quote of ['"',"'",""]) {
    const shell = '<html><head><meta charset=utf-8><title>old</title><meta name=description content=old><link rel=canonical href=old></head><body><div id='+quote+'root'+quote+'></div></body></html>';
    const html = renderTierMakerHtml(shell,'https://www.onepickgame.com',lang,false,{id:'123',title:'A & B',description:'<x>'});
    assert(!html.includes('old'));
    assert(html.includes('noindex,follow') && html.includes('A &amp; B') && html.includes('&lt;x&gt;'));
  }
  const quiz = {title:'Example',question_count:12,source_worldcup_ids:['1']};
  const rows = [{image_url:'foo.jpg',question_type:'multiple_choice'}];
  const text = quizDescription(quiz,rows,lang);
  assert(tips[lang]);
  if (!text.includes(tips[lang])) assert(Array.from(text).length >= 100);
  assert.equal(quizDescription({...quiz,description:'Manual'},rows,lang),'Manual');
}
async function verifyRetry() {
  for (const [failure,expected] of [[{error:{code:'57014'},status:500},2],[{error:{},status:403},1],[{error:{},status:503},2]]) {
    let calls = 0;
    const client = {rpc:()=>++calls === 1 ? failure : {data:[1]}};
    const result = await readCollection(client,'ko','ox').catch(()=>false);
    assert.equal(calls,expected);
    assert.equal(!!result,expected===2);
  }
  let requests = 0;
  await assert.rejects(readCollection({rpc:()=>{requests++;return {error:{code:'57014'}}}},'ko','ox'));
  assert.equal(requests,2);
}
verifyRetry().then(()=>console.log('Quiz and metadata regression checks passed'));

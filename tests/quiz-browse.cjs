// Local tests. Exercise the same SDK query builder as the client, without a live database.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const babel = require('@babel/core');
const {createClient} = require('@supabase/supabase-js');
const categories = require('../src/utils/contentCategories');
const {getListSeo} = require('../src/seo/listSeo');
const {LANGUAGES} = require('../src/seo/sitePaths');
function load(file, mocks={}) {
  const out={};
  const {code}=babel.transformSync(fs.readFileSync(file,'utf8'),{
    configFile:false,babelrc:false,plugins:['@babel/plugin-transform-modules-commonjs']
  });
  new Function('exports','require',code)(out,name=>{
    if (!Object.hasOwn(mocks,name)) throw Error('Unexpected import: '+name);
    return mocks[name];
  });
  return out;
}
const {quizCardSummary}=load('src/components/quizCardSummary.js');
const {getQuizCopy}=load('src/components/components/quizCopy.js',{'../../utils/contentCategories':categories});
test('category navigation, SEO and summaries across all languages',()=>{
  assert.deepEqual([...categories.QUIZ_HOME_CATEGORIES].sort(),[...categories.QUIZ_CATEGORIES].sort());
  const mixed={original_language:'ko',description:'설명',description_translations:{ja:'説明'},
    choice_sample:[{question_type:'multiple_choice'}],text_sample:[{question_type:'short_answer'}]};
  assert.equal(quizCardSummary(mixed,'ko'),'객관식 · 주관식 · 설명');
  assert.equal(quizCardSummary(mixed,'ja'),'選択式 · 記述式 · 説明');
  assert.equal(quizCardSummary(mixed,'en'),'Multiple choice · Short answer');
  assert.equal(quizCardSummary({},'ko'),'');
  for(const lang of LANGUAGES){
    const copy=getQuizCopy(lang);
    const words=['all',...categories.QUIZ_HOME_CATEGORIES].map(category=>copy[category]);
    assert(words.every(Boolean));
    assert.equal(new Set(words).size,words.length,lang);
    const descriptions=new Set();
    for(const category of categories.QUIZ_HOME_CATEGORIES){
      const seo=getListSeo('quiz',lang,'category='+category);
      assert.equal(seo.slug,'quiz?category='+category);
      assert(seo.indexable && seo.heading && seo.description);
      assert.equal(getListSeo('quiz',lang,'category='+category+'&mine=1').indexable,false);
      if(lang==='ko'){
        assert.match(seo.heading,/퀴즈 맞히기/);
        assert.doesNotMatch(seo.title+seo.description,/마추기|맞추기/);
      }
      descriptions.add(seo.description);
    }
    assert.equal(descriptions.size,12);
  }
});
function mockApi(fail) {
  const requests=[];
  const supabase=createClient('https://example.invalid','public-test',{auth:{persistSession:false},global:{fetch:async url=>{
    const params=new URL(url).searchParams;
    requests.push(params);
    if(fail&&params.has('choice_sample.limit'))return Response.json({code:'PGRST200',message:'missing relationship'},{status:400});
    return Response.json([{id:'a'},{id:'b'},{id:'c'}]);
  }}});
  const api=load('src/utils/supabaseQuizApi.js',{
    './supabaseClient':{supabase},'./contentTrashApi':{contentRevision:()=>0},
    './activityLanguage':{},'browser-image-compression':{},'../seo/quizLanguages':require('../src/seo/quizLanguages'),
    './contentTitle':require('../src/utils/contentTitle')
  });
  return {api,requests};
}
for(const fallback of [false,true]) test('bounded quiz cards with filters, paging and cache, fallback='+fallback,async()=>{
  const {api,requests}=mockApi(fallback);
  const params={category:'animation',contentLanguage:'ko',search:'포켓몬',pageSize:2,offset:4};
  const page=await api.getQuizPage(params);
  assert.equal(page.items.length,2);assert.equal(page.hasMore,true);assert.equal(page.nextOffset,6);
  await api.getQuizPage(params);
  assert.equal(requests.length,fallback?2:1);
  for(const query of requests){
    assert.equal(query.get('category'),'eq.animation');
    assert.equal(query.get('limit'),'3');assert.equal(query.get('offset'),'4');
    assert.equal(query.get('is_published'),'eq.true');assert.equal(query.get('deleted_at'),'is.null');
    assert(query.getAll('or').some(s=>s.includes('포켓몬')));
    assert(query.getAll('or').some(s=>s.includes('content_languages.cs.{ko}')));
    assert.doesNotMatch(query.get('select'),/correct_index|answers|question_text|options/);
  }
  assert.equal(requests[0].get('choice_sample.limit'),'1');
  assert.equal(requests[0].get('text_sample.limit'),'1');
  if(fallback)assert(!requests[1].get('select').includes('quiz_questions'));
  await api.getFeaturedQuizzes({contentLanguage:'ja',limit:5});
  assert.equal(requests.at(-1).get('limit'),'5');
  assert.equal(requests.at(-1).get('is_featured'),'eq.true');
  assert.equal(requests.at(-1).has('text_sample.limit'),!fallback);
});

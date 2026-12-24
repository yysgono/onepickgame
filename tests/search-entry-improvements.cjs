const {test} = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {createDiscovery} = require('../content-discovery.cjs');
const {readPublicCup,readEntryCup} = require('../public-worldcup-read.cjs');
const {LANGUAGES} = require('../src/seo/sitePaths');
const home = require('../src/seo/platformHome');
const {extraLinks, pickHeadings} = require('../src/seo/platformModes');
const {merge} = require('../src/seo/platformHomeData');
const {getListSeo} = require('../src/seo/listSeo');
const {hasDirectoryFilters} = require('../src/seo/worldcupDirectory');

const id = n => '00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const translations = Object.fromEntries(LANGUAGES.map(lang => [lang,lang+' <Game>']));
const row = n => ({id:id(n),original_language:'ko',title_translations:translations,content_languages:LANGUAGES});

test('20 languages share two public featured reads, without missing translations or restricted rows', async () => {
  let reads=0, time=0;
  const client={from(table) {
    reads++;
    const filters = {};
    const quiz=table==='quizzes';
    return {
      select(fields) {assert.doesNotMatch(fields,/\b(data|candidates|answers|owner|email)\b/);return this;},
      is(k,v) {filters[k]=v;return this;}, eq(k,v) {filters[k]=v;return this;},
      gt(k,v) {filters[k]=v;return this;}, order(){return this;},
      limit(n) {
        assert.equal(n,12);
        assert.deepEqual(filters,{deleted_at:null,is_featured:true,...(quiz?{is_published:true,question_count:0}:{})});
        return {data:[row(1), {...row(2),deleted_at:'deleted'}, {...row(3),visibility:'private'},
          {...row(4),unlisted:true}, {...row(5),is_public:false}, {...row(6),title_translations:{ko:'한글'},content_languages:['ko']},
          {...row(7),title:'porn'}, ...(quiz?[{...row(8),content_languages:['ko']}]:[])]};
      }
    };
  }};
  const d=createDiscovery(client,()=>time,{absentVisibilityColumns:{worldcup:['is_public','visibility']}});
  await Promise.all(LANGUAGES.map(async lang=>{
    const [cups,quizzes]=await Promise.all(['worldcup','quiz'].map(kind=>d.homePicks(kind,lang)));
    assert.equal(cups.length,lang==='ko'?2:1);
    assert.equal(quizzes.length,lang==='ko'?3:1);
    assert.deepEqual(cups[0],{label:translations[lang],href:'/'+lang+'/select-round/'+id(1)});
    assert.deepEqual(quizzes[0],{label:translations[lang],href:'/'+lang+'/quiz/'+id(1)});
  }));
  assert.equal(reads,2);
  assert.deepEqual(await d.homePicks('quiz','xx'),[]);
  await d.homePicks('quiz','ko');
  assert.equal(reads,2);
  time+=300001;
  await d.homePicks('quiz','ko');
  assert.equal(reads,3);
});

test('initial HTML and client links agree, with six thumbnails, no duplicate cards or tracking URLs', () => {
  assert.equal(LANGUAGES.length,20);
  for (const lang of LANGUAGES) {
    const data=home.empty(lang);
    const link=(kind,n)=>({href:'/'+lang+'/'+kind+'/'+id(n),label:translations[lang]});
    const template=n=>link('mytop9/templates',n);
    data.ninePicks=[1,2,3,4,5,6].map(template);
    data.recentGames=[link('select-round',2)];
    data.groups[0].rows=[link('select-round',1)];
    data.featuredLinks={
      worldcup:[1,2,3,3].map(n=>link('select-round',n)),
      quiz:[link('quiz',2),{href:'/'+lang+'/quiz/'+id(2)+'?search=bad',label:'filtered'},
        {href:'/xx/quiz/'+id(3),label:'wrong language'},{href:'https://example.com',label:'external'}],
      nine:[6,7,8,9,10,11].map(template),
    };
    const merged=merge(data,null,lang);
    const dom=new JSDOM(home.render(merged,lang)),doc=dom.window.document;
    assert.equal(doc.querySelectorAll('.platform-nine-picks a').length,6);
    assert.equal(doc.querySelectorAll('.platform-extra img, .platform-section-tier .platform-extra').length,0);
    assert.equal(doc.querySelectorAll('.platform-extra a').length,6);
    for(const group of merged.groups){
      const links=extraLinks(group,lang,merged);
      const node=doc.querySelector('.platform-section-'+group.kind+' .platform-extra');
      if(!links.length){assert(!node);continue;}
      assert.equal(node.querySelector('strong').textContent,pickHeadings[lang]);
      assert.equal(node.querySelector('a').textContent,translations[lang]);
      assert.deepEqual([...node.querySelectorAll('a')].map(a=>a.getAttribute('href')),links.map(x=>x.href));
    }
    dom.window.close();
    for(const key of ['source','tag','creator','search']){
      const filtered=getListSeo('tier-list',lang,'?'+key+'=abc');
      assert(!filtered.indexable);
      assert.equal(filtered.slug,'tier-list');
      assert(!filtered.title.includes('abc'));
    }
    assert(hasDirectoryFilters({search:'abc'}));
  }
});

test('entry requests share only compatible pending work and retain fields for public creation links', async()=>{
  const selects=[];
  const db={from() {return {
    select(s){selects.push(s);return this;},eq(){return this;},
    is(field,value){assert.equal(field,'deleted_at');assert.equal(value,null);return this;},
    maybeSingle(){return {data:null};}
  };}};
  await Promise.all([readEntryCup(db,'ABC'),readEntryCup(db,'abc'),readPublicCup(db,'abc')]);
  assert.equal(selects.length,2);
  assert.match(selects[0],/category,is_tier_preset,tier_preset_title_translations/);
  assert.doesNotMatch(selects[0],/\*|owner|email/);
  assert.doesNotMatch(selects[1],/tier_preset/);
  await readEntryCup(db,'abc');
  assert.equal(selects.length,3);
});

test('quiz sitemap shares a snapshot and dates only playable details with valid publication timestamps', async()=>{
  let reads=0, handler;
  const origin='https://www.onepickgame.com';
  const app={get(paths,fn){if(paths.includes('/sitemap-quizzes.xml'))handler=fn;},use(){}};
  const db={from(table) {
    assert.equal(table,'quizzes');reads++;
    return {
      select(s){assert.match(s,/updated_at,created_at/);return this;},
      is(k,v){assert.deepEqual([k,v],['deleted_at',null]);return this;},
      eq(k,v){assert.deepEqual([k,v],['is_published',true]);return this;}, order(){return this;},
      range(){return {data:[
        {...row(1),content_languages:['en','en','xx'],updated_at:'2025-01-01T12:00:00Z',created_at:'2024-02-03'},
        {...row(2),content_languages:[],updated_at:'invalid',created_at:'2025-01-02'},
        {...row(3),content_languages:[],updated_at:'2999-01-01'}]} ;}
    };
  }};
  require('../quiz-seo.cjs')(app,db,origin);
  const call=()=>handler({}, {set(){return this;},type(){return this;},send(xml){
    assert.equal((xml.match(/<lastmod>/g)||[]).length,3);
    for (const lang of ['en','ko']) assert(xml.includes('/'+lang+'/quiz/'+id(1)+'</loc><lastmod>2025-01-01T12:00:00.000Z</lastmod>'));
    assert(xml.includes('/ko/quiz/'+id(2)+'</loc><lastmod>2025-01-02T00:00:00.000Z</lastmod>'));
    assert(xml.includes('/ko/quiz/'+id(3)+'</loc></url>'));
    assert(!xml.includes('/ja/quiz/'+id(1)));
  }});
  await Promise.all([call(),call()]);
  await call();
  assert.equal(reads,1);
});

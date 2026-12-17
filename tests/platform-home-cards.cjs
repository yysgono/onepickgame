const { test } = require('node:test');
const assert = require('node:assert/strict');
const home = require('../src/seo/platformHome');
const { LANGUAGES, siteHome } = require('../src/seo/sitePaths');
const { INITIAL_TERMS } = require('../src/seo/homeSearchTerms');
const { createDiscovery, block } = require('../content-discovery.cjs');
const sourceId = 'a1111111-1111-4111-8111-111111111111';
const quizId = 'b2222222-2222-4222-8222-222222222222';

function query(rows, calls = []) {
  const value = { data: rows, error: null };
  for (const fn of ['order','range','limit','gt','in','is','eq','contains','select','abortSignal']) {
    value[fn] = (...args) => { calls.push([fn,...args]); return value; };
  }
  return value;
}

test('home uses the bounded view, preserves the true count, and shares one page across locales', async () => {
  const tables = [];
  const client = {
    rpc(name) {
      assert.equal(name, 'get_worldcup_play_counts');
      return query([{cup_id:sourceId,play_count:13}]);
    },
    from(table) {
      tables.push(table);
      if (table === 'worldcup_card_previews') return query([]);
      assert.equal(table, 'platform_worldcup_cards');
      return query([{id:sourceId,title:'Example',candidate_count:512,
        data:Array.from({length:12}, (_,i)=>({name:'Name '+i,name_translations:{ko:'후보 '+i},
          image:i < 2 ? 'https://example.org/'+i+'.webp' : undefined}))}]);
    },
  };
  const load = home.makeLoader(client);
  const cards = await Promise.all(['ko','en'].map(lang=>load(lang,{kind:'worldcup'})));
  assert.deepEqual(tables.sort(),['platform_worldcup_cards','worldcup_card_previews']);
  for (const [index,page] of cards.entries()) {
    const item = page.groups.find(group=>group.kind==='worldcup').rows[0];
    assert.equal(item.candidateCount,512);
    assert.equal(item.plays,13);
    assert.equal(item.images.length,2);
    assert.equal(item.description.split(' · ').length,12);
    assert.ok(item.description.startsWith(index ? 'Name 0' : '후보 0'));
  }
});

test('server home puts all languages beside search, then initial terms and popular cards before recent links',()=>{
  for(const lang of LANGUAGES){
    const page=home.empty(lang), href='/'+lang+'/select-round/';
    page.recentGames=[{label:'Latest',href:href+quizId}];
    page.groups[0].rows=[{href:href+sourceId,label:'Popular',images:[],candidateCount:100,plays:24}];
    const html=home.render(page,lang);
    assert.equal((html.match(/name="q" title=/g)||[]).length,INITIAL_TERMS);
    assert.equal((html.match(/hreflang=/g)||[]).length,20);
    const row = html.indexOf('<div class="home-search-language-row">');
    const terms = html.indexOf('<form class="home-search-terms"');
    assert.ok(row >= 0 && terms > row);
    const controls = html.slice(row, terms);
    assert.match(controls, /<form class="home-search".*<\/form><details class="platform-locales">/);
    assert.equal((controls.match(/hreflang=/g)||[]).length, LANGUAGES.length);
    assert.ok(controls.includes('hreflang="'+lang+'" dir="auto" href="'+siteHome(lang)+'" aria-current="page"'));
    assert.ok(controls.includes('<bdi>'+home.LANGUAGES.find(([code])=>code===lang)[1]+'</bdi>'));
    assert.ok(html.indexOf('Popular</span>')>=0);
    assert.ok(html.indexOf('Latest</a>')>html.indexOf('Popular</span>'));
  }
});

test('same-source discovery only links playable quizzes, and optional failures keep the page available',async()=>{
  const calls=[];
  const source = createDiscovery({from(table){
    if(table!=='quizzes') return query([]);
    return query([{id:quizId, title:'Name quiz', title_translations:{ko:'이름 퀴즈'},
      original_language:'en',content_languages:['ko','en']}],calls);
  }});
  const ko = await source.worldcupSections('ko',sourceId);
  assert.equal(ko.links[0]?.href,'/ko/quiz/'+quizId);
  assert.ok(block(ko.links,'ko','source-quiz').includes('이름 퀴즈'));
  assert.deepEqual((await source.worldcupSections('ja',sourceId)).links,[]);
  assert.equal(calls.filter(c=>c[0]==='select').length,1);
  for(const filter of [['is','deleted_at',null],['eq','is_published',true],['contains','source_worldcup_ids',[sourceId]],['gt','question_count',0]]){
    assert.ok(calls.find(c=>JSON.stringify(c)===JSON.stringify(filter)));
  }
  assert.deepEqual(await createDiscovery(null).worldcupSections('ko',sourceId),{latestWorldcups:[],links:[]});
});

test('published tier templates have clean links while imports keep their editor entry', () => {
  const { renderWorldcupCreationLinks } = require('../src/seo/worldcupEntryInfo.cjs');
  const site = 'https://www.onepickgame.com';
  for (const lang of LANGUAGES) {
    const base = site+'/'+lang+'/tier-list/create/'+sourceId;
    const cup = {id:sourceId,title:'Game',data:[]};
    const template = renderWorldcupCreationLinks({...cup,is_tier_preset:true},lang,site);
    assert.ok(template.includes('href="'+base+'"'));
    assert.ok(!template.includes('nofollow'));
    const editor = renderWorldcupCreationLinks(cup,lang,site);
    assert.ok(editor.includes('href="'+base+'?from=source-candidates" rel="nofollow"'));
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const {createSearch} = require('../home-search.cjs');
const {makeCache} = require('../content-discovery.cjs');

function fixture() {
  const state = {clock:0, names:0, previews:0, failure:''};
  const now = () => state.clock;
  const rows = Array.from({length:7}, (_,i) => ({
    id:String(i), title:'여자 ' + i, title_translations:{ko:'여자 ' + i, en:'Women ' + i}
  }));
  const handler = createSearch(async kind => ({
    rows:kind === 'worldcup' ? rows : [], next:null
  }), makeCache(now), async () => {
    state.previews++;
    const media = () => ({images:['img']});
    media.complete = state.failure !== 'media';
    return media;
  }, async () => {
    if (state.failure === 'counts') throw Error('counts');
    return new Map([['6',20]]);
  }, async term => {
    state.names++;
    if (state.failure === 'names') throw Error('names');
    return new Set(term === 'faker' ? ['0'] : []);
  }, makeCache, now);
  state.search = (q, args={}) => handler({query:{lang:'ko',q,...args}}, {
    setHeader(key,value) { if (key === 'Cache-Control') assert.equal(value,'no-store'); },
    json(value) { return value; }
  });
  state.handler = handler;
  return state;
}

test('coalesce duplicate searches, keep locale and pagination distinct, expire at 20s', async () => {
  const s = fixture();
  const results = await Promise.all(Array.from({length:10}, () => s.search('여자')));
  const first = results[0].groups.find(g => g.kind === 'worldcup');
  assert.equal(first.total,7);
  assert.equal(first.rows.length,5);
  assert.match(first.rows[0].href,/ko\/select-round\/6$/);
  assert.deepEqual(await s.search(' 여자 '),results[0]);
  assert.equal(s.previews,1);
  const en = await s.search('여자',{lang:'en'});
  assert.match(en.groups[0].rows[0].href,/^\/en\//);
  const next = await s.search('여자',{kind:'worldcup',offset:'5'});
  assert.equal(next.groups[0].rows.length,2);
  assert.equal(s.previews,3);
  assert.equal(s.names,1);
  s.clock = 20000;
  await s.search('여자');
  assert.equal(s.names,2);
  assert.equal(s.previews,4);
  assert.equal((await s.search('Faker')).groups[0].total,1);
  await s.search('롤');
  assert.equal(s.names,3);
});

test('retry failed candidate, ranking and thumbnail reads', async () => {
  for (const failure of ['names','counts','media']) {
    const s = fixture();
    s.failure = failure;
    const first = await s.search('여자');
    assert.equal(first.partial, failure === 'names');
    s.failure = '';
    const next = await s.search('여자');
    assert.equal(next.partial,false);
    assert.equal(s.previews,2);
    assert.equal(s.names,failure === 'names' ? 2 : 1);
    assert.match(next.groups[0].rows[0].href,/select-round\/6$/);
  }
});

const {homeSearchResponse} = require('../src/utils/homeSearchResponse.js');

test('opt-in preview preserves order, keeps private fields out and supports JSON hits', async () => {
  const s = fixture();
  const req = {query:{lang:'ko',q:'여자'},headers:{accept:'application/x-ndjson'}};
  const lines = [];
  const res = {
    setHeader() {},
    write(line) { assert.equal(s.previews,0); lines.push(JSON.parse(line)); },
    end(line) { lines.push(JSON.parse(line)); },
    json(data) { return data; }
  };
  await s.handler(req,res);
  const [preview, final] = lines;
  assert.equal(final.complete,true);
  assert.deepEqual(preview.groups[0].rows.map(r => r.href),final.groups[0].rows.map(r => r.href));
  assert.deepEqual(Object.keys(preview.groups[0].rows[0]).sort(),['href','label','template']);
  assert.deepEqual(await s.handler(req,res),final);
  assert.deepEqual(await s.search('여자'),{groups: final.groups,partial:false});
  assert.equal(s.previews,1);
});

test('split UTF-8, cache isolation, abort, incomplete and legacy responses', async t => {
  const cache = new Map();
  const params = new URLSearchParams({lang:'ko',q:'여자'});
  const titles = {groups:[{rows:[{label:'여자'}]}],partial:false};
  const data = {...titles,complete:true};
  const bytes = new TextEncoder().encode(JSON.stringify(titles)+'\n'+JSON.stringify(data)+'\n');
  let calls = 0, shown = 0;
  const controller = new AbortController();
  t.mock.method(globalThis,'fetch',async () => {
    calls++;
    const stream = new ReadableStream({start(c) {
      for (const byte of bytes) c.enqueue(Uint8Array.of(byte));
      c.close();
    }});
    return new Response(stream,{headers:{'Content-Type':'application/x-ndjson; charset=utf-8'}});
  });
  const read = () => homeSearchResponse(params,controller.signal,cache,p => {
    shown++; assert.deepEqual(p,titles);
  });
  assert.deepEqual(await read(),data);
  assert.deepEqual(await read(),data);
  assert.equal(calls,1);
  assert.equal(shown,1);
  cache.get(params.toString()).until = 0;
  await read();
  params.set('lang','en');
  await read();
  assert.equal(calls,3);
  params.set('q','other');
  await assert.rejects(homeSearchResponse(params,controller.signal,cache,() => controller.abort()));
  assert.equal(cache.size,2);
  t.mock.restoreAll();
  t.mock.method(globalThis,'fetch',async () => new Response(JSON.stringify(titles)+'\n',
    {headers:{'Content-Type':'application/x-ndjson'}}));
  await assert.rejects(homeSearchResponse(params,new AbortController().signal,cache,()=>{}));
  assert.equal(cache.size,2);
  t.mock.restoreAll();
  t.mock.method(globalThis,'fetch',async () => Response.json({...titles,partial:true}));
  assert.equal((await homeSearchResponse(params,new AbortController().signal,cache)).partial,true);
  assert.equal(cache.size,2);
});

const {LANGUAGES} = require('../src/seo/sitePaths');
const {tierTitleResolver, localizedTierCardTitle} = require('../src/seo/tierCardTitles');
const {localizedBoardTitle} = require('../src/components/topNine/localizedBoardTitleCore');

test('first five are clickable before works arrive, rankings and more agree in 20 locales', async () => {
  const localized = base => Object.fromEntries(LANGUAGES.map(lang => [lang, base + ' ' + lang]));
  const cups = Array.from({length:8}, (_,i) => ({
    id:String(i), title:i ? '롤 게임 '+i : '브롤스타즈', original_language:'ko',
    title_translations:localized(i ? '롤 게임 '+i : '브롤스타즈')
  }));
  const quizzes = cups.map(c => ({...c, content_languages:LANGUAGES}));
  for (const lang of LANGUAGES) {
    const gate = Promise.withResolvers(), first = Promise.withResolvers();
    let counts = 0;
    const handler = createSearch(async kind => {
      if (kind === 'tier') await gate.promise;
      const rows = {worldcup:cups, quiz:quizzes, tier:[{id:'t',title:'롤 티어표'}]}[kind] || [];
      return {rows, next:null};
    }, makeCache(Date.now), async () => () => ({image:'preview'}), async () => {
      counts++;
      return new Map([['0',9999],['7',10]]);
    }, async () => new Set(), makeCache);
    const frames = [];
    const req = {query:{lang,q:'롤'},headers:{accept:'application/x-ndjson','x-onepick-stages':'1'}};
    const response = {
      setHeader(){}, write(line){frames.push(JSON.parse(line));first.resolve();},
      end(line){frames.push(JSON.parse(line));},json(value){return value;}
    };
    const pending = handler(req,response);
    await first.promise;
    assert.equal(frames.length,1);
    const primary = frames[0];
    assert.equal(primary.pending,true);
    assert.deepEqual(primary.groups.map(g=>g.kind),['worldcup','quiz']);
    assert.ok(primary.groups.every(g=>g.rows.length===5 && g.total===8));
    assert.equal(primary.groups[0].rows[0].href,'/'+lang+'/select-round/7');
    gate.resolve();
    await pending;
    const final = frames.at(-1);
    assert.equal(final.complete,true);
    assert.deepEqual(final.groups.map(g=>g.kind),['worldcup','tier','quiz','random']);
    assert.equal(counts,1);
    for (const group of primary.groups) {
      assert.deepEqual(group.rows.map(r=>r.href),final.groups.find(g=>g.kind===group.kind).rows.map(r=>r.href));
    }
    const next=await handler({query:{lang,q:'롤',kind:'worldcup',offset:'5'}},response);
    const rows=primary.groups[0].rows.concat(next.groups[0].rows);
    assert.equal(new Set(rows.map(r=>r.href)).size,8);
    assert.equal(rows.at(-1).href,'/'+lang+'/select-round/0');
  }
});

test('split ranges use independent cursors, preserve order and never cache a failed half',async()=>{
  const mid='80000000-0000-0000-0000-000000000000';
  let failed=true, calls=0;
  const handler=createSearch(async (type, fields, after, size, signal, interval)=>{
    if(type!=='tier')return {rows:[],next:null};
    calls++;
    assert.equal(size,1000);
    if(interval.min && failed)throw Error('unavailable');
    const key=interval.min?'b':'a';
    if(after)assert.equal(after,key+'0');
    assert.deepEqual(interval,interval.min?{min:mid}:{max:mid});
    const id=key+(after?'1':'0');
    return {rows:[{id,title:'롤'}],next:after?null:id};
  },makeCache(Date.now),async()=>()=>({}),async()=>new Map(),null,makeCache,Date.now,{splitWorks:true});
  const get=()=>handler({query:{lang:'ko',q:'롤',kind:'tier'}},{setHeader(){},json:v=>v});
  const p=await get();
  assert.equal(p.partial,true);
  assert.deepEqual(p.groups,[]);
  failed=false;
  const recovered=await get();
  assert.equal(recovered.partial,false);
  assert.deepEqual(recovered.groups[0].rows.map(r=>r.href.split('/').pop()),['a0','a1','b0','b1']);
  const before=calls;
  assert.deepEqual(await get(),recovered);
  assert.equal(calls,before);
});

test('staged transport consumes coalesced frames and only caches final complete results',async t=>{
  const params=new URLSearchParams({lang:'ko',q:'롤'}), cache=new Map();
  const group={kind:'quiz',rows:[{label:'롤 퀴즈'}]};
  const early={pending:true,partial:false,groups:[group]};
  const titles={...early,groups:[group,{kind:'tier',rows:[]}]};
  const finished={...titles,pending:false,complete:true};
  const partial={...finished,partial:true,complete:false};
  let calls=0;
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    assert.equal(opts.headers['X-OnePick-Stages'],'1');
    const body=[early,titles,++calls===1?partial:finished].map(x=>JSON.stringify(x)).join('\n')+'\n';
    return new Response(body,{headers:{'Content-Type':'application/x-ndjson'}});
  });
  const read=async()=>{
    const shown=[];
    const result=await homeSearchResponse(params,new AbortController().signal,cache,v=>shown.push(v));
    assert.deepEqual(shown,[early,titles]);return result;
  };
  assert.deepEqual(await read(),partial);
  assert.equal(cache.size,0);
  assert.deepEqual(await read(),finished);
  assert.deepEqual(await homeSearchResponse(params,new AbortController().signal,cache),finished);
  assert.equal(calls,2);
});

test('sharing per-record title work preserves custom, translated and legacy names',()=>{
  const source={id:'cup',title:'롤',title_translations:{en:'League'},top_nine_title_translations:{ko:'롤 구절판',en:'League Grid'},tier_preset_title_translations:{en:'League Tier'}};
  for(const title of ['롤 - A','롤 구절판 취향표 - B','직접 작성한 제목']){
    const work={title,source_worldcup_id:'cup',source_worldcup_ids:['cup'],original_language:'ko',
      title_translations:{ja:'テスト'},tier_labels:{_titleTranslations:{ja:'旧',it:'Prova'}}};
    const resolve=tierTitleResolver(work,[source]), prefixes=new Map();
    for(const lang of LANGUAGES){
      assert.equal(resolve(lang),localizedTierCardTitle(work,[source],lang));
      assert.equal(localizedBoardTitle(work,[source],lang,prefixes),localizedBoardTitle(work,[source],lang));
    }
  }
});

test('Korean spacing variants share one rank, chip and lookup without collapsing other languages', async () => {
  const {popularTerms, searchSuggestions, homeSuggestions, rankingKey, searchLabel} = require('../src/seo/homeSearchTerms');
  const {LANGUAGES} = require('../src/seo/sitePaths');
  const rows = [
    {query:'롤', search_count:14},
    {query:'여자', search_count:10},
    {query:'나는솔로', search_count:6},
    {query:'나는 솔로', search_count:5},
    {query:'야 한', search_count:5},
    {query:'솔로', search_count:2}
  ];
  assert.deepEqual(popularTerms(rows, 'ko'), ['롤','나는 솔로','여자']);
  assert.deepEqual(popularTerms(rows, 'ko', 2), ['롤','나는 솔로']);
  const chips = searchSuggestions('ko', ['나는솔로','블루 아카이브'], ['나는 솔로','블루아카이브','롤']);
  assert.deepEqual(chips.terms.slice(0,3).map(t=>[t.word,t.marker]), [['나는 솔로','1'],['블루 아카이브','2'],['롤','★']]);
  assert.equal(chips.terms.length,14);
  const home = homeSuggestions('ko', ['나는 솔로','나는솔로','쿠키런 킹덤','쿠키런킹덤']);
  assert.equal(home.terms.length,20);
  assert.equal(new Set(home.terms.map(t=>rankingKey(t.word,'ko'))).size,20);
  assert.equal(searchLabel('나는  솔로', 'ko'), '나는 솔로');
  assert.equal(searchLabel('나는솔로 23기', 'ko'), '나는솔로 23기');
  assert.notEqual(rankingKey('A B','ko'),rankingKey('AB','ko'));
  assert.notEqual(rankingKey('나는 솔로','ko'),rankingKey('나는 솔로 2','ko'));
  assert.equal(LANGUAGES.length,20);
  for (const lang of LANGUAGES.filter(l=>l !== 'ko')) {
    assert.equal(searchLabel('나는솔로',lang),'나는솔로');
    assert.deepEqual(popularTerms(rows.slice(2,4),lang), ['나는솔로','나는 솔로']);
    assert.deepEqual(homeSuggestions(lang,['A B','AB']).terms.slice(0,2).map(t=>t.word), ['A B','AB']);
  }
  const state = fixture();
  assert.deepEqual(await state.search('나는솔로'), await state.search('나는 솔로'));
  assert.equal(state.names, 1);
});

test('a candidate-only cup stays in the first column, with title matches first inside each column', async () => {
  const handler = createSearch(async kind => ({
    rows: ({
      worldcup: [{id:'a',title:'게임',is_tier_preset:true}],
      templates: [{id:'a',top_nine_title_translations:{ko:'게임 구절판'}}],
      tier: [{id:'t',title:'래퍼 티어표'}],
      quiz: [{id:'q',title:'래퍼 퀴즈',content_languages:['ko']}]
    })[kind] || [], next:null
  }), makeCache(Date.now), async () => () => ({}), async () => new Map(), async () => new Set(['a']), makeCache);
  const result = await handler({query:{lang:'ko',q:'래퍼'}}, {setHeader(){},json(value){return value;}});
  assert.deepEqual(result.groups.map(g=>g.kind),['worldcup','nine','tier','quiz']);
  assert.deepEqual(result.groups.map(g=>g.label),['이상형 월드컵','최애 구절판','티어표','퀴즈 맞히기']);
  assert.deepEqual(result.groups.map(g=>g.href),['/ko/ideal-type-world-cup','/ko/mytop9','/ko/tier-list','/ko/quiz']);
  assert.deepEqual(result.groups[2].rows.map(r=>r.href),['/ko/tier-list/t','/ko/tier-list/create/a']);
});

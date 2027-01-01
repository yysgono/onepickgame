'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {LANGUAGES} = require('../src/seo/sitePaths');
const {selectExamples, example} = require('../src/seo/resultExamples');
const {renderExample} = require('../result-examples.cjs');
const {compareExamples} = require('../src/seo/compareExamples');
const {createDiscovery} = require('../content-discovery.cjs');
const groups = require('../src/seo/reviewedExamples.json');
const copy = require('../src/seo/resultExampleCopy.json');
const group = groups[0];
const ordinary = '33333333-0000-4000-8000-000000000000';
const tier = {id:group.tier[0],user_id:'fixture',source_worldcup_id:group.source,
  candidates:[{id:0,name:'A & B'},{id:1,name:'<unsafe>'},{id:2,name:'ignored'}],
  tiers:{ONE_PICK:0,S:[1,0]}};
const nine = {id:group.nine[0],author_id:'fixture',source_worldcup_ids:[group.source],
  show_names:true,design:'cards',show_ranks:false,
  slots:Array.from({length:9},(_,i)=>({id:'cell-'+i,name:'Item '+i}))};
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

test('each reviewed batch is explicit and uniquely scoped, with no cross-topic defaults', () => {
  const ids = new Set();
  for (const g of groups) {
    for (const key of ['source','tier','nine']) {
      const values = key === 'source' ? [g.source] : g[key];
      if (key !== 'source') assert.equal(values.length,4);
      for (const value of values) {
        assert.match(value,/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
        assert(!ids.has(value));
        ids.add(value);
      }
    }
  }
  for (const [kind,row] of [['tier',tier],['nine',nine]]) {
    for (const patch of [{id:ordinary},{unlisted:true},{deleted_at:'x'},{visibility:'private'},
      {user_id:null,author_id:null},{source_worldcup_id:ordinary,source_worldcup_ids:[ordinary]}]) {
      assert.equal(renderExample(kind,{...row,...patch},'ko',escape),'');
    }
  }
  for (const patch of [{title_is_custom:true},{show_names:false},{slots:nine.slots.slice(1)}]) {
    assert.equal(example('nine',nine.id,{...nine,...patch},'en'),null);
  }
  assert.equal(example('tier',tier.id,{...tier,tiers:{S:['deleted']}},'ko'),null);
});

for (const kind of ['tier','nine']) test(kind+' XML keeps members, translations, lead and shard boundaries',async()=>{
  const stamp = group.created.replace('Z','+00:00');
  const rows = [ordinary,...group[kind]].map(id=>({id,created_at:stamp,updated_at:stamp}));
  const expected = rows.slice(0,2);
  assert.deepEqual(selectExamples(kind,rows),expected);
  for (const input of [rows.slice(1,4),rows.slice(2),rows.map((r,i)=>i===2?{...r,created_at:null}:r)]) {
    assert.deepEqual(selectExamples(kind,input),input);
  }
  if (kind === 'tier') {
    const edited=rows.map((r,i)=>i===2?{...r,updated_at:'2027-01-01'}:r);
    assert.deepEqual(selectExamples(kind,edited),edited);
  }
  const db={from(){return {select(){return this},is(){return this},order(){return this},range(){return this},abortSignal(){return {data:rows}}}}};
  const discovery=createDiscovery(db,Date.now,{absentVisibilityColumns:{tier:['is_public','visibility']}});
  const xml=await discovery.sitemap('https://www.onepickgame.com',kind,'1');
  const locs=Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g),m=>m[1]);
  assert.equal(locs.length,40);
  for(const lang of LANGUAGES) for(const {id} of expected){
    assert(locs.includes('https://www.onepickgame.com/'+lang+'/'+(kind==='tier'?'tier-list':'mytop9')+'/'+id));
  }
});

test('20 locales, exact compact S/One Pick, unranked and ranked boards, no HTML injection',()=>{
  assert.equal(LANGUAGES.length,20);
  for (const lang of LANGUAGES) {
    assert.deepEqual(Object.keys(copy[lang]).sort(),Object.keys(copy.en).sort());
    assert(Object.values(copy[lang]).every(value=>value.trim()));
    assert(!Object.hasOwn(copy[lang], 'example'));
    const doc=JSDOM.fragment(renderExample('tier',tier,lang,escape));
    assert.equal(doc.querySelector('h2').textContent, example('tier',tier.id,tier,lang).heading);
    assert(!doc.querySelector('unsafe'));
    assert.deepEqual(Array.from(doc.querySelectorAll('li'),el=>el.textContent),['<unsafe>','A & B']);
    assert(doc.querySelector('p').textContent.endsWith('A & B'));
    assert.equal(doc.querySelector('a').getAttribute('href'),'/'+lang+'/result/'+group.source);
    const empty=renderExample('tier',{...tier,tiers:{S:[1],ONE_PICK:[]}},lang,escape);
    assert(!empty.includes('<p>'));
    for (const ranked of [true,false]) {
      const html=renderExample('nine',{...nine,show_ranks:ranked},lang,escape);
      const board=JSDOM.fragment(html);
      assert.equal(board.querySelector('h2').textContent,copy[lang].picks);
      const list=board.querySelector(ranked?'ol':'ul');
      assert.deepEqual(Array.from(list.children,n=>n.textContent),nine.slots.map(c=>c.name));
    }
  }
});

test('comparisons stay separate from aggregate wins, ignore unknown IDs and tolerate failed reads',async()=>{
  const fake=(data, error=false)=>({
    select(){return this},in(){return this},eq(){return this},gt(){return this},is(){return this},
    abortSignal(){return Promise.resolve({data,error})}
  });
  const client={
    from:()=>fake([{id:group.nine[1],...Object.fromEntries(nine.slots.map((c,i)=>['p'+i,c.name]))},{id:ordinary,p0:'Item 0'}]),
    rpc:()=>fake(['Item 0','Item 1','Item 2'].map((name,i)=>({candidate_id:i,name,win_count:[1,3,3][i]})))
  };
  const entry=example('nine',nine.id,nine,'ko');
  const r=await compareExamples(client,entry,nine);
  assert.equal(r.peerCount,1);
  assert.equal(r.games,7);
  assert.equal(r.leaders.length,2);
  assert.deepEqual(r.items.map(x=>x.rank),[3,1,1,null,null,null,null,null,null]);
  assert.equal(r.items[0].overlap,1);
  const failed=await compareExamples({from:()=>fake([],true),rpc:()=>fake([],true)},entry,nine);
  assert.equal(failed.games,null);
  assert(failed.items.every(x=>x.wins===null&&x.overlap===null));
});

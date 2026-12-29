const {test} = require('node:test');
const assert = require('node:assert/strict');
const {loadCatalog,clearCatalog} = require('../src/components/topNine/templateCatalog');
const {createDirectory} = require('../template-directory.cjs');

const id = i => '00000000-0000-4000-8000-' + String(i).padStart(12,'0');
function fixture() {
  const templates = Array.from({length:1366},(_,i)=>({
    source_worldcup_id:id(i), enabled:true, sort_order:i, title_translations:{ko:'구절판 '+i,en:'Board '+i},
    cup:{id:id(i), title:'Item '+i, category:'game', title_translations:{ko:'게임 '+i},
      created_at:'2026-12-01T00:00:00+00:00', tier_preset_thumbnail_url:i%100?'stored'+i:null}
  }));
  // Tied ranks straddle a page boundary. The newer cup must precede the older one.
  templates[500].sort_order=499;
  templates[500].cup.created_at='2026-12-02T00:00:00+00:00';
  const requests=[];
  const client={
    failAt:-1,
    from(table){
      const filters=[],order=[];
      let fields, range, ids;
      return {
        select(value){fields=value;return this;},
        eq(key,value){filters.push([key,value]);return this;},
        is(key,value){filters.push([key,value]);return this;},
        order(key){order.push(key);return this;},
        range(a,b){range=[a,b];return this;},
        in(key,values){ids=values;return this;},
        abortSignal(signal){
          assert(!signal.aborted);
          requests.push({table,range,fields,ids,filters,order});
          if(table==='top_nine_templates'){
            if(range[0]===client.failAt)return {error:{message:'unavailable'}};
            return {data:templates.slice(range[0],range[1]+1)};
          }
          if(table==='worldcups')return {data:ids.map(key=>({id:key,image:'fallback'+key}))};
          if(table==='top_nine_template_categories')return {data:[{source_worldcup_id:id(0),category:'music'}]};
          return {data:[]};
        }
      };
    },
    rpc(){throw Error('unexpected RPC');}
  };
  return {client,templates,requests};
}

test('a cold catalog reads 1366 enabled titles in 3 batches without candidate payloads',async()=>{
  const {client,requests}=fixture();
  const [catalog,other]=await Promise.all([loadCatalog(client),loadCatalog(client)]);
  assert.equal(other,catalog);
  assert.equal(catalog.partial,false);
  assert.equal(catalog.rows.length,1366);
  assert.equal(catalog.rows[499].id,id(500));
  assert.equal(catalog.rows[500].id,id(499));
  assert.equal(catalog.rows[0].template_category,'music');
  assert.equal(catalog.rows[0].thumbnail,'fallback'+id(0));
  assert.equal(catalog.rows[1].thumbnail,'stored1');
  assert.equal(catalog.rows[1].top_nine_title_translations.en,'Board 1');
  const batches=requests.filter(r=>r.table==='top_nine_templates');
  assert.deepEqual(batches.map(r=>r.range),[[0,499],[500,999],[1000,1499]]);
  for(const batch of batches){
    assert.deepEqual(batch.filters,[['enabled',true],['cup.deleted_at',null]]);
    assert.deepEqual(batch.order,['sort_order','source_worldcup_id']);
    assert.match(batch.fields,/worldcups!inner/);
    assert.doesNotMatch(batch.fields,/data|owner|creator|guest/);
  }
  const photos=requests.filter(r=>r.table==='worldcups');
  assert.equal(photos.length,1);
  assert.equal(photos[0].ids.length,14);
  assert.equal(photos[0].fields,'id,image:data->0->image');
  assert.deepEqual(photos[0].filters,[['deleted_at',null]]);
  assert.equal((await loadCatalog(client)),catalog);
  assert.equal(requests.length,5);
});

test('never cache disabled, deleted or unlisted cup records, retry partial directories',async()=>{
  const {client,templates,requests}=fixture();
  templates[0].enabled=false;
  templates[1].cup.deleted_at='2026-12-01';
  templates[2].cup.unlisted=true;
  templates[3].cup.visibility='private';
  templates[4].cup.is_public=false;
  templates[5].cup.id=id(1);
  const catalog=await loadCatalog(client);
  assert.deepEqual(catalog.rows.map(r=>r.id).slice(0,2),[id(6),id(7)]);
  clearCatalog(client);
  const dir=createDirectory(client,{rpc:name=>{
    assert.equal(name,'opg_template_scores_json_v2');
    return {data:{count:1,items:[{kind:'nine',source:id(6),score:1}]}};
  }});
  client.failAt=500;
  const a=await dir.list('nine','ko','all',1,'recommended');
  assert(a.partial);
  assert.equal(a.total,494);
  client.failAt=-1;
  const b=await dir.list('nine','en','all',1,'recommended');
  assert.equal(b.partial,false);
  assert.equal(b.total,1360);
  assert.equal(b.templates[0].title,'Board 6');
  assert.equal(requests.filter(r=>r.table==='top_nine_templates'&&r.range[0]===0).length,3);
  assert.equal(JSON.stringify(b).includes('title_translations'),false);
});

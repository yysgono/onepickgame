'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {transformFileSync} = require('@babel/core');
const express = require('express');
const {LANGUAGES} = require('../src/seo/sitePaths');
const {tierPreview} = require('../public-detail-data.cjs');
const {readEntryCup,readPublicCup} = require('../public-worldcup-read.cjs');
const {getTierListDetailSeo} = require('../src/seo/tierDetailSeo');
const {worldcupDescription,candidateName} = require('../src/seo/worldcupMetadata');
const {loadCatalog,readTemplateIndex,clearCatalog} = require('../src/components/topNine/templateCatalog');
const {install} = require('../template-directory.cjs');
const id='00112233-4455-4677-8899-aabbccddeeff';
const prefix='https://example.org/public/';
const titles=Object.fromEntries(LANGUAGES.map(lang=>[lang, lang+' title']));
const items=Array.from({length:64},(_,i)=>({id:'id-'+i,name:'Candidate '+i,image:prefix+i+'.webp'}));

test('compact tier projection includes placements past candidate 20 and preserves every translated description',async()=>{
  const labels={_titleTranslations:titles,_descriptionTranslations:{},_description:''};
  const row={id,thumbnail_url:items[0].image,title:'Demo',title_translations:titles,description_translations:{},
    tier_labels:labels,_authorNickname:'Tester',_sourcePreset:null};
  const original={...row,candidates:items,tiers:{ONE_PICK:'id-63',S:['id-0','deleted','id-53'],A:['id-2']}};
  const compact={...row,tier_labels:{_description:''},_same:['title','description'],
    _names:items.map(x=>x.name),tiers:{ONE_PICK:63,S:[0,null,53],A:[2]}};
  const service={rpc:async name=>({data:name==='opg_tier_preview_v2'?compact:original})};
  const read=await tierPreview({},service,id.toUpperCase());
  assert(read.joined);
  assert.equal(read.data.candidates[63].id,63);
  for(const lang of LANGUAGES){
    const seo=getTierListDetailSeo(read.data,lang,'Tester');
    assert.deepEqual(seo,getTierListDetailSeo(original,lang,'Tester'));
    assert(seo.description.includes('Candidate 63'));
  }
  service.rpc=async name=>name==='opg_tier_preview_v2'?{error:true}:{data:original};
  assert.equal((await tierPreview({},service,id)).data,original);
});

test('concurrent entry and result restore mixed media with distinct projections, retry on RPC error',async()=>{
  let calls=0;
  const rows=[...items,{id:'extra',videoUrl:'https://example.org/watch',name_translations:titles}];
  const doc={id,title:'Demo',category:'music',title_translations:titles,_prefix:prefix,
    _items:rows.map(({image,...rest})=>[image?image.slice(prefix.length):null,rest])};
  const service={rpc:async name=>{assert.equal(name,'opg_cup_preview_v1');calls++;return {data:doc};}};
  const original={id,title:doc.title,category:doc.category,title_translations:titles,data:rows};
  const [entry,result]=await Promise.all([readEntryCup({},id,service),readPublicCup({},id.toUpperCase(),service)]);
  assert.equal(calls,1);
  assert.deepEqual(entry.data.data,rows);
  assert(!Object.hasOwn(result.data,'category'));
  for(const lang of LANGUAGES){
    assert.equal(worldcupDescription(entry.data,lang),worldcupDescription(original,lang));
    assert.equal(candidateName(result.data.data.at(-1),lang),titles[lang]);
  }
  const client={from(){return this;},select(){return this;},eq(){return this;},is(){return this;},
    maybeSingle:async()=>({data:original})};
  service.rpc=async()=>({error:true});
  assert.equal((await readEntryCup(client,id,service)).data,original);
  service.rpc=async()=>({data:null});
  assert.equal((await readEntryCup(client,id,service)).data,null);
});

function load(file,deps={}){
  const out={};
  const {code}=transformFileSync(file,{babelrc:false,configFile:false,plugins:['@babel/plugin-transform-modules-commonjs']});
  new Function('exports','require',code)(out,name=>deps[name]||{});
  return out;
}
test('quiz outline has no answer key, retains OX and SEO metadata, play honors chosen IDs and translated distractors',async()=>{
  const {quizFormat,oxQuestion}=load('src/utils/quizFormats.js');
  const full=['a','b','c'].map((key,i)=>({id:key,quiz_id:id,question_type:'multiple_choice',
    question_text:key,correct_index:0,auto_choices:true,source_candidate_id:key,options:[key],
    answer_match_options:{ox:{mode:'both',correctIndex:i%2,statements:titles}}}));
  let fallback=false, partial=false, reads=0;
  const db={
    async rpc(name,params){
      if(fallback)return {error:true};
      assert.equal(params.p_quiz_id,id);
      if(name==='opg_quiz_outline_v1')return {data:{
        rows:full.map((q,i)=>[q.id,q.question_type,'source','image',i===0,'both',true,i]),
        prompts:full.map(q=>[q.question_text,{[params.p_lang]:titles[params.p_lang]}])}};
      assert.equal(name,'opg_quiz_play_v1');
      assert.deepEqual(params.p_ids,['c','a']);
      return {data:{rows:partial?[]:[full[0],full[2]],pool:[['b',titles]]}};
    },
    from(){reads++;return this;},select(){return this;},eq(){return this;},order(){return this;},
    range:async()=>({data:full,count:full.length})
  };
  const api=load('src/utils/supabaseQuizApi.js',{'./supabaseClient':{supabase:db}});
  for(const language of LANGUAGES){
    const outline=await api.getQuizQuestions(id,{outline:true,language});
    assert(!Object.hasOwn(outline[0],'correct_index'));
    assert.equal(outline[0].has_audio,true);
    assert.equal(outline[0].question_translations[language],titles[language]);
    assert.equal(quizFormat(outline),'both');
    assert.equal(quizFormat([...outline,{...outline[0],ox_valid:false}]),'standard');
    const {rows,pool}=await api.getQuizSelection(id,['c','a'],false);
    assert.deepEqual(rows,[full[2],full[0]]);
    assert.equal(pool[0].options_translations[language][0],titles[language]);
    assert.equal(oxQuestion(rows[0],language).question_text,titles[language]);
  }
  partial=true;
  await assert.rejects(api.getQuizSelection(id,['c','a'],false),/changed/);
  assert.equal(reads,0);
  fallback=true;
  assert.deepEqual((await api.getQuizSelection(id,['c','a'],false)).rows,[full[2],full[0]]);
  assert.deepEqual(await api.getQuizQuestions(id),full);
});

function fixture(){
  let categories=0;
  const client={get categories(){return categories;},from(table){
    const q={select(){return this;},order(){return this;},range(){return this;},is(){return this;},
      eq(){return this;},in(){return this;},abortSignal(){
        if(table==='top_nine_template_categories'){categories++;return {data:[{source_worldcup_id:id,category:'games'}]};}
        if(table==='top_nine_templates')return {data:[{source_worldcup_id:id,enabled:true,ko:'게임',
          title_translations:titles,cup:{id,title:'Alien',category:'game',ko:'게임',title_translations:titles,
            tier_preset_thumbnail_url:prefix+'card.jpg'}}]};
        return {data:[]};
      }};
    return q;
  }};
  return client;
}
test('category map shared between anonymous index and directory only, invalidation refetches',async()=>{
  const client=fixture(),other=fixture();
  await Promise.all([readTemplateIndex(client),loadCatalog(client),loadCatalog(other)]);
  assert.equal(client.categories,1);
  assert.equal(other.categories,1);
  clearCatalog(client);
  await loadCatalog(client);
  assert.equal(client.categories,2);
});

test('category search ranks across languages and returns a localized card, only complete public lists get CDN caching',async()=>{
  const app=express();
  app.use(express.json());
  const admin={rpc:()=>({data:{count:1,items:[{kind:'nine',source:id,score:1}]}})};
  install(app,fixture(),admin,'https://example.org');
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try{
    const base='http://127.0.0.1:'+server.address().port;
    for(const lang of LANGUAGES){
      const response=await fetch(base+'/api/nine-category-search',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({category:'games',keyword:'ko title',lang,offset:0})});
      assert.equal(response.status,200);
      assert.match(response.headers.get('cache-control'),/no-store/);
      const {templates}=await response.json();
      assert.equal(templates.length,1);
      assert.equal(templates[0].title,titles[lang]);
      assert(!Object.hasOwn(templates[0],'title_translations'));
    }
    const url=base+'/api/template-directory?kind=nine&category=all&lang=ko&page=1&sort=recommended';
    const publicList=await fetch(url);
    assert.equal(publicList.status,200);
    assert.match(publicList.headers.get('vercel-cdn-cache-control'),/s-maxage=120/);
    assert.equal((await fetch(url,{headers:{authorization:'test'}})).headers.get('cache-control'),'no-store');
    const invalid=await fetch(url.replace('lang=ko','lang=xx'));
    assert.equal(invalid.status,400);
    assert.equal(invalid.headers.get('cache-control'),'no-store');
  }finally{server.close();}
});

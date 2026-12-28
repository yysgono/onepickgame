const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const babel = require('@babel/core');
const { shouldRecordView } = require('../src/utils/viewAudience');

const tracking = babel.transformFileSync('src/utils/tierViewTracking.js', {
  configFile:false, babelrc:false, presets:[['@babel/preset-env',{targets:{node:'current'}}]]
});
const trackingExports = {};
new Function('require','exports',tracking.code)(key=>{
  assert.equal(key,'./viewAudience');
  return {shouldRecordView};
}, trackingExports);
const {recordTierView,applyTierViewCount}=trackingExports;

const crawlers = [
  'Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)',
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  'yeti/1.0'
];
const visitors = [
  'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 NAVER(inapp; search) Chrome/135.0 Mobile',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Safari/604.1',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0',
  'MyYetiApp/2.0', ''
];

test('recognized search crawlers are excluded, normal browsers including NAVER app still count', () => {
  crawlers.forEach(ua=>assert.equal(shouldRecordView(ua),false,ua));
  visitors.forEach(ua=>assert.equal(shouldRecordView(ua),true,ua));
});

const source = name=>fs.readFileSync('src/components/'+name+'.js','utf8');
// Exercise the actual React effects with isolated counter and storage spies.
function effect(name, marker, bindings) {
  const code=source(name);
  const ast=babel.parseSync(code,{sourceType:'module',configFile:false,babelrc:false,parserOpts:{plugins:['jsx']}});
  let handler;
  babel.traverse(ast,{CallExpression(path) {
    const node=path.node;
    if(node.callee.name!=='useEffect')return;
    const first=node.arguments[0], body=code.slice(first.start,first.end);
    if(body.includes(marker)) handler=body;
  }});
  assert(handler,marker);
  // These tests isolate the original per-tab writers after engagement.
  // The browser gate and effect cleanup are tested separately.
  if (!bindings.onEngagedView) bindings.onEngagedView = (_kind, _id, record) => { record(); return () => {}; };
  return new Function(...Object.keys(bindings),'return ('+handler+');')(...Object.values(bindings));
}

test('crawler visits skip view inserts and visitor tracking, preserving the visible blog count', async t=>{
  const descriptor=Object.getOwnPropertyDescriptor(global,'navigator');
  const storageDesc=Object.getOwnPropertyDescriptor(global,'sessionStorage');
  t.after(()=>{
    if(descriptor) Object.defineProperty(global,'navigator',descriptor); else delete global.navigator;
    if(storageDesc) Object.defineProperty(global,'sessionStorage',storageDesc); else delete global.sessionStorage;
  });
  for (const userAgent of [...crawlers,...visitors]) {
    Object.defineProperty(global,'navigator',{configurable:true,value:{userAgent}});
    const id='11111111-1111-4111-8111-111111111111', calls=[],seen=new Map(), writes=[];
    const sessionStorage={getItem:k=>seen.get(k),setItem:(k,v)=>{seen.set(k,v);writes.push(k)}};
    Object.defineProperty(global,'sessionStorage',{configurable:true,value:sessionStorage});
    const supabase={
      rpc:async (name,args)=>{if(name==="record_top_nine_view_v3")assert.equal(args.p_language,"ja");calls.push(name);return {data:41,error:null}},
      from:name=>({insert:async row=>{assert.equal(row.tier_list_id,id);assert.equal(row.page_language,'ko');calls.push(name);return {error:null}}})
    };
    const bindings={id,supabase,shouldRecordView,sessionStorage,lang:'ko',currentActivityLanguage:x=>x,setTierList:()=>{}};
    const tier=effect('TierListResultPage','recordTierView(',{...bindings,tierList:{id},loading:false,error:'',recordTierView,applyTierViewCount});
    tier();tier();
    const count=[];
    effect('BlogPostPage','record_blog_view_v149',{
      ...bindings,post:{slug:'topic',language:'ko'},getVisitorId:()=>{writes.push('visitor');return 'visitor'},
      setViewCount:v=>count.push(v),setViewCountLoading:()=>{}
    })();
    const mod={exports:{}};
    const compiled=babel.transformSync(source('topNine/viewTracking'),{presets:[['@babel/preset-env',{targets:{node:'current'}}]],babelrc:false,configFile:false});
    new Function('require','module','exports','crypto',compiled.code)(
      key=>{if(key==='../../utils/activityLanguage')return {currentActivityLanguage:()=> 'ja'};assert.equal(key,'../../utils/viewAudience');return {shouldRecordView}},mod,mod.exports,require('node:crypto').webcrypto
    );
    const logged=await mod.exports.recordBoardView(supabase,id);
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(count,[41]);
    if(crawlers.includes(userAgent)){
      assert.deepEqual(calls,['get_blog_view_count']);
      assert.equal(logged,false);assert.deepEqual(writes,[]);
    } else {
      assert.equal(logged,true);
      assert.deepEqual(calls.sort(),['get_blog_view_count','increment_tier_list_view','record_blog_view_v149','record_top_nine_view_v3','tier_list_play_logs']);
    }
  }
});

const tierId='abcdef12-1234-4000-8000-000000000001';
const otherId='abcdef12-1234-4000-8000-000000000002';
const marker='onepick_tier_viewed_'+tierId;
const timeout={code:'57014',message:'canceling statement due to statement timeout'};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function session(t,initial) {
  const old=Object.getOwnPropertyDescriptor(global,'sessionStorage');
  const values=new Map(initial ? [[marker,initial]] : []);
  Object.defineProperty(global,'sessionStorage',{configurable:true,value:{
    getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)
  }});
  t.after(()=>old?Object.defineProperty(global,'sessionStorage',old):delete global.sessionStorage);
  return values;
}
function service(outcomes) {
  const rpc=[],logs=[];
  const client={
    rpc:async(name,args)=>{
      rpc.push([name,args]);
      const result=outcomes.shift();
      if(result instanceof Error)throw result;
      return result;
    },
    from:name=>({insert:async row=>{logs.push([name,row]);return {error:null};}})
  };
  return {client,rpc,logs};
}

test('only a confirmed PostgreSQL statement timeout gets one retry, with one independent play log', async t=>{
  const values=session(t);
  const {client,rpc,logs}=service([{error:timeout},{data:'82'}]);
  const request=recordTierView(client,tierId,'ja');
  assert.equal(recordTierView(client,tierId.toUpperCase(),'en'),request);
  assert.equal(values.get(marker),'pending');
  assert.equal(await request,82);
  assert.equal(values.get(marker),'1');
  assert.equal(await recordTierView(client,tierId,'ko'),82);
  assert.deepEqual(rpc,[0,1].map(()=>['increment_tier_list_view',{p_tier_list_id:tierId}]));
  assert.deepEqual(logs,[['tier_list_play_logs',{tier_list_id:tierId,page_language:'ja'}]]);
});

test('a second timeout stops, and a disconnected response or another error is never replayed', async t=>{
  for(const [response,expected] of [
    [{error:timeout},2],
    [new Error('connection reset'),1],
    [{error:{code:'57014',message:'canceling statement due to user request'}},1],
    [{error:{code:'42501',message:'permission denied'}},1],
    [{error:{code:'500',message:'statement timeout'}},1],
    [{data:0},1], [{data:-4},1], [{data:'46.2'},1], [{data:true},1], [{data:'9007199254740993'},1]
  ]) {
    const values=session(t);
    const {client,rpc,logs}=service([response,response,{data:3}]);
    assert.equal(await recordTierView(client,tierId,'ko'),null);
    assert.equal(await recordTierView(client,tierId,'ko'),null);
    assert.equal(values.get(marker),'attempted');
    assert.equal(rpc.length,expected);
    assert.equal(logs.length,1);
  }
});

test('prior session flags, independent tabs, blocked session storage and malformed IDs',async t=>{
  const {client,rpc,logs}=service([{data:3},{data:4},{data:5}]);
  for (const status of ['1','pending','attempted']) {
    session(t,status);
    assert.equal(await recordTierView(client,tierId,'ko'),null);
  }
  assert.equal(await recordTierView(client,'bad-id','ko'),null);
  assert.equal(rpc.length,0);
  session(t);
  assert.equal(await recordTierView(client,tierId,'en'),3);
  session(t);
  assert.equal(await recordTierView(client,tierId,'ja'),4);
  Object.defineProperty(global,'sessionStorage',{configurable:true,get(){throw Error('disabled')}});
  await Promise.all([recordTierView(client,tierId,'it'),recordTierView(client,tierId,'de')]);
  assert.equal(await recordTierView(client,tierId,'de'),5);
  assert.equal(rpc.length,3);
  assert.deepEqual(logs.map(([,row])=>row.page_language),['en','ja','it']);
});

test('only the visible matching tier is counted and route changes ignore late results',async t=>{
  session(t);
  let resolve;
  const {client,rpc,logs}=service([new Promise(done=>{resolve=done})]);
  const original={id:tierId,view_count:9};
  let current=original, updates=0;
  const mount=overrides=>effect('TierListResultPage','recordTierView(',{
    id:tierId,lang:'ko',tierList:original,loading:false,error:'',supabase:client,
    currentActivityLanguage:lang=>lang,recordTierView,applyTierViewCount,
    setTierList:update=>{updates++;current=update(current);},...overrides
  })();
  for(const p of [{loading:true},{error:'not found'},{tierList:null},{tierList:{id:otherId}}])mount(p);
  await settle();
  assert.equal(rpc.length,0);
  assert.equal(logs.length,0);
  const unmount=mount();
  await settle();
  unmount();
  current={id:otherId,view_count:7};
  resolve({data:41});
  await settle();
  assert.equal(updates,0);
  assert.equal(current.view_count,7);
  assert.equal(applyTierViewCount(current,tierId,41),current);
  current=original;
  mount({lang:'en'});
  await settle();
  assert.equal(current.view_count,41);
  assert.equal(rpc.length,1);
  assert.equal(logs.length,1);
  for(const invalid of [null,undefined,{},0,-1,40,'40.5',Infinity,true]) {
    assert.equal(applyTierViewCount(current,tierId,invalid),current);
  }
  assert.equal(applyTierViewCount(current,tierId,'42').view_count,42);
});

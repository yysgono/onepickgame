const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const babel = require('@babel/core');
const { shouldRecordView } = require('../src/utils/viewAudience');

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
    const tier=effect('TierListResultPage','increment_tier_list_view',bindings);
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

// Local-only Auth & ad regression checks. No accounts, network or real email.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {readFileSync} = require('node:fs');
const {transformSync} = require('@babel/core');
const {JSDOM} = require('jsdom');

function load(path, mocks) {
  const {code} = transformSync(readFileSync(path, 'utf8'), {
    presets:[['@babel/preset-env', {targets:{node:'current'}}], '@babel/preset-react'],
    babelrc:false, configFile:false,
  });
  const exports = {};
  new Function('exports', 'require', code)(exports, name => {
    assert(Object.hasOwn(mocks, name), name);
    return mocks[name];
  });
  return exports;
}

test('Pending and obfuscated signups never create a profile', async () => {
  for (const identities of [[], [{provider:'email'}]]) {
    const supabase = {auth:{signUp:async input => {
      assert.equal(input.email, 'test@example.test');
      return {data:{user:{id:'pending', identities}, session:null}};
    }}};
    const {signupUser} = load('src/utils/supabaseUserApi.js', {'./supabaseClient':{supabase}});
    await signupUser(' Test@Example.Test ', 'local-test');
  }
});

const verified = {id:'test',email:'test@example.test',email_confirmed_at:'2026-10-01',app_metadata:{provider:'email'}};
const {subscribeToAuthProfile} = load('src/utils/authSession.js', {
  './randomNickname':{generateRandomNickname:()=>'testName'},
});
const tick = () => new Promise(resolve => setTimeout(resolve, 10));
async function profile(user, read, insert) {
  let nickname, authEvent;
  const client = {
    auth:{
      onAuthStateChange:cb=>{authEvent=cb;return {data:{subscription:{unsubscribe(){}}}};},
      getSession:async()=>({data:{session:{user}}}),
    },
    rpc:async()=>({data:false}),
    from:table=>table==='public_member_names' ?
      {select:()=>({eq:()=>({maybeSingle:()=>read(authEvent)})})} : {insert},
  };
  const stop = subscribeToAuthProfile(client, {
    setUser(){}, setNickname:n=>{nickname=n;}, setIsAdmin(){}, setNicknameLoading(){},
  });
  try {await tick();return nickname;} finally {stop();}
}

test('Confirmed sign-in never replaces an existing or concurrent nickname',async()=>{
  let writes=0;
  const existing={data:{nickname:'MyName'}};
  const conflict=async()=>{writes++;return {error:{code:'23505'}};};
  assert.equal(await profile(verified,()=>existing,conflict),'MyName');
  for(const user of [{...verified,email_confirmed_at:null},{...verified,app_metadata:{provider:'custom:naver'}}]){
    await profile(user,()=>({data:null}),conflict);
  }
  await profile(verified,cb=>{cb('SIGNED_OUT',null);return {data:null};},conflict);
  assert.equal(writes,0);
  assert.equal(await profile(verified,()=>writes?existing:{data:null},conflict),'MyName');
  assert.equal(writes,1);
  const result=await profile(verified,()=>({data:null}),async row=>{
    assert.equal(row.id,verified.id);
    return writes===1?conflict():(writes++,{error:null});
  });
  assert.equal(result,'testName');
  assert.equal(writes,3);
});

test('A late guest session or lookup error cannot load ads over an ad-free login',async()=>{
  const dom=new JSDOM('<main></main>',{url:'https://local.test/ko/random-pick'});
  global.window=dom.window; global.document=window.document;
  global.IS_REACT_ACT_ENVIRONMENT=true;
  const React=require('react'), {act}=React, {createRoot}=require('react-dom/client');
  const root=createRoot(document.querySelector('main'));
  let emit, finish;
  const supabase={
    auth:{
      getSession:()=>new Promise(resolve=>{finish=resolve;}),
      onAuthStateChange:cb=>{emit=cb;return {data:{subscription:{unsubscribe(){}}}};},
    },
    from:()=>({select:()=>({eq:(_,id)=>({maybeSingle:async()=>id==='paid'?
      {data:{user_id:id}}:{error:{code:503}}})})}),
  };
  const {AdExclusionProvider,useAffiliateAdsAllowed}=load('src/ads/AdExclusionProvider.js',{
    react:React, '../utils/supabaseClient':{supabase},'./mobilePolicy':require('../src/ads/mobilePolicy'),
    'react-router-dom':{useLocation:()=>window.location},
  });
  function State(){return String(useAffiliateAdsAllowed());}
  const scripts=()=>document.querySelectorAll('script[data-onepick-adsense]').length;
  try {
    await act(async()=>root.render(React.createElement(AdExclusionProvider,null,React.createElement(State))));
    await act(async()=>emit('SIGNED_IN',{user:{id:'paid'}}));
    await act(async()=>finish({data:{session:null}}));
    assert.equal(scripts(),0);
    assert.equal(document.body.textContent,'false');
    await act(async()=>emit('SIGNED_IN',{user:{id:'unavailable'}}));
    assert.equal(scripts(),0);
    assert.equal(document.body.textContent,'false');
    await act(async()=>emit('SIGNED_OUT',null));
    assert.equal(scripts(),1);
    assert.equal(document.body.textContent,'true');
  } finally {await act(async()=>root.unmount());dom.window.close();}
});

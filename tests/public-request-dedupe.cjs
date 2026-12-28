const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const React = require('react');
const {act, createElement: h} = React;
const {JSDOM} = require('jsdom');

function load(path, deps = {}, transform = s => s) {
  const source = transform(readFileSync('src/' + path + '.js', 'utf8'));
  const {code} = require('@babel/core').transformSync(source, {
    plugins: ['@babel/plugin-transform-modules-commonjs'],
    presets: ['@babel/preset-react'], configFile:false, babelrc:false
  });
  const mod = {exports:{}};
  Function('require','module','exports',code)(name => name === 'react' ? React : deps[name],mod,mod.exports);
  return mod.exports;
}
function setup(t) {
  const dom = new JSDOM('<div id="app"></div>');
  Object.assign(global,{window:dom.window, document:dom.window.document, IS_REACT_ACT_ENVIRONMENT:true});
  const root = require('react-dom/client').createRoot(document.getElementById('app'));
  const clock = require('@sinonjs/fake-timers').install({toFake:['setTimeout','clearTimeout','Date']});
  t.after(() => {act(()=>root.unmount());clock.uninstall();dom.window.close();});
  return {
    render: (Page, props) => act(async()=>root.render(Page ? h(Page,props) : null)),
    tick: ms => act(async()=>{await clock.tickAsync(ms);})
  };
}

test('Top Nine: submit flushes debounce and skips identical pending, completed or paged searches', async t=>{
  const {render,tick}=setup(t);
  const useSearch=load('hooks/useTopNineLiveSearch').default;
  const calls=[], gate=Promise.withResolvers();
  let state, fail=true;
  const all=async (term,offset,opts)=>{
    calls.push([term,offset]);
    if(!offset)await gate.promise;
    assert(!opts.signal.aborted);
    return Array.from({length:offset ? 1 : 30},(_,i)=>({id:i+offset}));
  };
  const category=async term=>{
    calls.push(['category',term]);
    if(fail)throw Error('offline');
    return [];
  };
  function Page({term,fetchRows}){state=useSearch(term,fetchRows);return null;}
  const submit=()=>act(async()=>{state.submit();});
  await render(Page,{term:'고양이',fetchRows:all});
  await tick(300);
  await submit();await tick(1);
  assert.equal(calls.length,1);
  await act(async()=>gate.resolve());
  await render(Page,{term:' 고양이  ',fetchRows:all});
  await submit();await tick(1);
  assert.equal(calls.length,1);
  await act(async()=>{await state.loadMore();});
  await submit();await tick(1);
  assert.equal(state.rows.length,31);
  assert.deepEqual(calls,[['고양이',0],['고양이',30]]);
  await render(Page,{term:'고양이',fetchRows:category});
  await submit();await tick(1);
  assert(state.error);
  fail=false;
  await submit();await tick(1);
  assert(!state.error);
  await submit();await tick(500);
  assert.equal(calls.length,4);
  await render(Page,{term:'다른 주제',fetchRows:category});await tick(300);
  await submit();await tick(1);
  assert.equal(calls.length,5);
});

test('World Cup: only an anonymous first page survives account resolution, never RPC or retry',async t=>{
  const {render,tick}=setup(t);
  const pager=load('utils/worldcupHomePager');
  const calls=[], rpc=[], gate=Promise.withResolvers();
  let current,success=true,invalidate;
  const page=keys=>({totals:{},activity:{created:[]},rows:Object.fromEntries(keys.map(key=>
    [key,{items:[{id:key,data:[]}],total:1,offset:0}]))});
  t.mock.method(global,'fetch',async (url,{signal})=>{
    calls.push(url);
    await gate.promise;
    assert(!signal.aborted);
    return {ok:success,json:async()=>page(pager.PRIMARY_HOME_ROWS)};
  });
  const api=load('utils/worldcupHomeApi',{
    './contentTrashApi':{contentRevision:()=>0},'./worldcupHomePager':pager,
    './supabaseClient':{supabase:{rpc:(name,args)=>{
      rpc.push(args);
      return {abortSignal:async()=>({data:page(args.p_requests.map(r=>r.key))})};
    }}}
  });
  const usePages=load('hooks/useWorldcupHomePages',{
    '../utils/contentTrashApi':{subscribeContentChanges:(_,fn)=>{invalidate=fn;}},
    '../utils/worldcupHomePager':pager,'../utils/worldcupHomeApi':api
  }).default;
  function Page(props){current=usePages(props);return null;}
  const show=async(searchScope,patch={})=>{
    await render(Page,{enabled:true,searchScope,search:'',creator:'',sorts:{},includeActivity:true,pageSize:3,...patch});
    await tick(5);
  };
  api.warmWorldcupHome(1440);
  await show('guest');await show('member');
  await act(async()=>gate.resolve());
  await show('admin');
  assert.deepEqual(calls,['/api/worldcup-first/3']);
  assert.equal(current.cups.length,3);
  assert.equal(rpc.length,0);
  await act(async()=>current.retry());await tick(5);
  assert.equal(calls.length,2);
  await act(async()=>invalidate());await tick(5);
  assert.equal(calls.length,3);
  await tick(5100);await show('other');
  assert.equal(calls.length,4);
  await show('A',{creator:'someone'});await show('B',{creator:'someone'});
  assert.equal(rpc.length,2);
  for(const scope of ['A','B']){
    await show(scope,{search:'cat',includeActivity:false});await tick(260);
  }
  assert.equal(rpc.length,4);
  success=false;
  await show('A');await show('B');
  assert.equal(calls.length,6);
  assert.equal(rpc.length,6);
  assert.equal(current.cups.length,3);
});

test('Tier list: anonymous public cards, names and source titles are loaded once. Private cards follow current session',async t=>{
  const {render}=setup(t);
  const calls=[],authReads=[], gate=Promise.withResolvers();
  let search='',onSession;
  function client(kind){
    return {from(table){
      let owner=null;
      const q={select:()=>q,in:()=>q,is:()=>q,order:()=>q,range:()=>q,
        eq(field,value){if(field==='user_id')owner=value;return q;},
        then(resolve,reject){
          calls.push([kind,table,owner]);
          const data=table==='tier_list_home_cards'?[{id:owner||'public',user_id:'author',source_worldcup_id:'s'}]:[];
          return Promise.resolve({data}).then(resolve,reject);
        }};
      return q;
    }};
  }
  const privateClient={...client('private'),auth:{
    getUser(){authReads.push('get');return gate.promise;},
    onAuthStateChange(fn){authReads.push('listen');onSession=fn;return {data:null};}
  }};
  const tKey=x=>x;
  const Page=load('components/TierListPage',{
    'react-router-dom':{useLocation:()=>({search}),useNavigate:()=>()=>{}},
    'react-i18next':{useTranslation:()=>({t:tKey,i18n:{language:'ko'}})},
    '../utils/supabaseClient':{supabase:privateClient},
    '../utils/publicSupabaseConfig':{url:'mock',key:'mock'},
    '@supabase/supabase-js':{createClient:(_,__,{auth})=>{
      assert(!auth.persistSession&&!auth.autoRefreshToken&&!auth.detectSessionInUrl);
      return client('public');
    }},
    './TierTagTools':{normalizeTags:values=>values},
    '../seo/homeSearchTerms':{searchLabel:x=>x},
    '../utils/tierSearchAliases':{tierAliasSource:()=>null},
    '../utils/tierSearchFilter':{tierPresetSearchFilter:()=>'',normalizeTierSearch:x=>x},
    '../utils/contentTrashApi':{contentRevision:()=>0},
    '../seo/listSeo':{getListSeo:()=>({page:1})},
    './catalog/TemplateDirectory':{useDirectory:()=>({templates:[]})}
  },source=>{
    // Keep the real route wrapper and data effects. Replace the heavy card-only UI.
    const end=source.indexOf('const cards = useMemo(');
    assert(end>0);
    return source.slice(0,end)+'return <span>{tierLists.map(row=>row.id).join(",")}</span>;} export default TierListPage;';
  }).default;
  await render(Page);await render(Page,{user:'member'});await render(Page,{isAdmin:true});
  assert.deepEqual(authReads,[]);
  assert.deepEqual(calls.map(c=>c.slice(0,2)),[
    ['public','tier_list_home_cards'],['public','public_member_names'],['public','worldcups']
  ]);
  assert.equal(document.body.textContent,'public');
  search='?mine=1';await render(Page);
  assert.equal(document.body.textContent,'');
  for(const id of ['A','B','A']){
    await act(async()=>onSession('SIGNED_IN',{user:{id}}));
    assert.equal(document.body.textContent,id);
  }
  await act(async()=>gate.resolve({data:{user:{id:'stale'}}}));
  assert.equal(document.body.textContent,'A');
  await act(async()=>onSession('SIGNED_OUT',null));
  assert.equal(document.body.textContent,'');
  assert.deepEqual(calls.filter(c=>c[0]==='private'&&c[1]==='tier_list_home_cards').map(c=>c[2]),['A','B','A']);
  search='';await render(Page);
  assert.equal(document.body.textContent,'public');
  assert.equal(calls.filter(c=>c[0]==='public'&&c[1]==='tier_list_home_cards').length,1);
});

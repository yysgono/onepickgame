const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {eligibleBrowser, onEngagedView} = require('../src/utils/engagedView');
const chrome = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0.0.0 Safari/537.36';

const userAgents = [
  'Googlebot/2.1', 'AdsBot-Google-Mobile', 'Google-InspectionTool/1.0', 'Yeti/1.1', 'bingbot/2.0',
  'ClaudeBot/1.0', 'GPTBot/1.4', 'OAI-SearchBot/1.4', 'ChatGPT-User/1.0', 'Claude-SearchBot/1.0',
  'Claude-User/1.0', 'PerplexityBot', 'Perplexity-User', 'AhrefsBot', 'facebookexternalhit/1.1',
  'Meta-WebIndexer', 'SEranking-backlinks', 'Amazonbot', 'GoogleOther', 'Bytespider',
  'HeadlessChrome/130', 'Chrome-Lighthouse', 'Playwright', 'curl/8.0', 'python-requests/2'
];

test('automated traffic does not qualify even with a browser prefix', () => {
  for (const ua of userAgents) assert.equal(eligibleBrowser({userAgent:chrome+' (compatible; '+ua+')'}),false,ua);
  assert.equal(eligibleBrowser({userAgent:chrome,webdriver:true}),false);
  assert.equal(eligibleBrowser({userAgent:''}),false);
  for (const ua of [chrome, 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15 Safari/604.1',
    'Mozilla/5.0 Android NAVER(inapp; search) Chrome/133 Mobile', 'Mozilla/5.0 KAKAOTALK 11.0']) {
    assert.equal(eligibleBrowser({userAgent:ua}),true,ua);
  }
});

function browser(t) {
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1_800_000_000_000});
  const events = () => {
    const handlers = new Map();
    return {
      addEventListener(type,fn) {if (!handlers.has(type)) handlers.set(type,new Set());handlers.get(type).add(fn);},
      removeEventListener(type,fn) {handlers.get(type)?.delete(fn);},
      fire(type,props={}) {for (const f of handlers.get(type)||[]) f({type,isTrusted:true,...props});},
      size() {return [...handlers.values()].reduce((sum,x)=>sum+x.size,0);}
    };
  };
  const memory = new Map();
  const doc = {...events(), visibilityState:'visible', prerendering:false};
  const win = {...events(), navigator:{userAgent:chrome,userActivation:{isActive:false}},
    localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}};
  for (const [name,value] of Object.entries({window:win,document:doc})) {
    const old=Object.getOwnPropertyDescriptor(global,name);
    Object.defineProperty(global,name,{configurable:true,value});
    t.after(()=>old?Object.defineProperty(global,name,old):delete global[name]);
  }
  return {win,doc,tick:n=>t.mock.timers.tick(n)};
}

test('passive, synthetic, hidden, prerendered and abandoned visits never commit', t=>{
  const {win,doc,tick}=browser(t);
  const calls=[];
  const mount=id=>onEngagedView('tier',id,()=>calls.push(id));
  const stop=mount('a');
  tick(10000);
  doc.fire('click',{isTrusted:false});doc.fire('wheel');doc.fire('keydown',{key:'Shift'});
  doc.fire('scroll');doc.fire('mousemove');
  assert.deepEqual(calls,[]);
  stop();
  const stopB=mount('b');
  doc.fire('pointerdown');tick(1199);
  doc.visibilityState='hidden';doc.fire('visibilitychange');tick(5000);doc.fire('click');
  doc.visibilityState='visible';doc.fire('visibilitychange');tick(1500);stopB();
  doc.prerendering=true;
  const stopC=mount('c');
  doc.fire('touchstart');tick(4000);
  doc.prerendering=false;doc.fire('prerenderingchange');tick(1500);
  stopC();
  const stopD=mount('d');doc.fire('pointerdown');stopD();tick(2000);
  assert.deepEqual(calls,[]);
  assert.equal(doc.size()+win.size(),0);
});

test('real input, SPA navigation, cooldown, language and result boundaries',t=>{
  const {win,doc,tick}=browser(t);
  const calls=[];
  const mount=(kind,id)=>onEngagedView(kind,id,()=>calls.push(kind+id));
  mount('tier','ABC');doc.fire('touchstart');tick(1199);assert.deepEqual(calls,[]);
  tick(1);doc.fire('click');assert.deepEqual(calls,['tierABC']);
  mount('tier','abc');doc.fire('wheel',{deltaY:20});tick(1200);assert.equal(calls.length,1);
  mount('board','abc');tick(1200);doc.fire('keydown',{key:'ArrowDown'});
  win.navigator.userActivation.isActive=true;
  mount('tier','def');tick(1200);
  win.navigator.userActivation.isActive=false;
  tick(30*60*1000);
  mount('tier','abc');tick(1200);doc.fire('wheel',{deltaY:5});
  assert.deepEqual(calls,['tierABC','boardabc','tierdef','tierabc']);
  assert.equal(doc.size()+win.size(),0);
});

test('automation, page lifecycle and unavailable storage',t=>{
  const {win,doc,tick}=browser(t);
  let n=0;
  const mount=()=>onEngagedView('board','id',()=>n++);
  win.navigator.webdriver=true;
  mount();doc.fire('click');tick(1200);
  win.navigator.webdriver=false;
  win.navigator.userAgent='ClaudeBot/1.0';
  mount();doc.fire('click');tick(1200);
  win.navigator.userAgent=chrome;
  Object.defineProperty(win,'localStorage',{get:()=>{throw Error('blocked')}});
  mount();doc.fire('click');win.fire('pagehide');tick(5000);
  win.fire('pageshow');tick(1200);assert.equal(n,0);
  doc.fire('click');doc.fire('click');assert.equal(n,1);
});

test('only selected training and backlink crawlers are denied, public discovery and sitemaps remain',()=>{
  const rules=fs.readFileSync('public/robots.txt','utf8').trim().split(/\n\s*\n/);
  const denied=rules.filter(block=>/^Disallow: \/$/m.test(block)).map(block=>block.split('\n')[0]);
  assert.deepEqual(denied.sort(),['User-agent: AhrefsBot','User-agent: ClaudeBot','User-agent: GPTBot']);
  for(const agent of ['Claude-SearchBot','Googlebot','Yeti','AdsBot-Google','AdsBot-Google-Mobile','*']) {
    assert.ok(rules.some(block=>block.startsWith('User-agent: '+agent+'\nAllow: /\n')||block==='User-agent: '+agent+'\nAllow: /'));
  }
  assert.ok(rules.some(block=>block.includes('sitemap_index-v2.xml')&&block.includes('sitemap-worldcups.xml')));
});

test('both real page effects wait for engagement; unlisted boards, navigation and known bots do not write', t=>{
  const {doc,win,tick}=browser(t);
  const babel=require('@babel/core');
  function getEffect(name, marker) {
    const source=fs.readFileSync('src/components/'+name+'.js','utf8');
    const ast=babel.parseSync(source,{configFile:false,babelrc:false,parserOpts:{plugins:['jsx']}});
    let effect;
    babel.traverse(ast,{CallExpression(p){
      if(p.node.callee.name !== 'useEffect')return;
      const arg=p.node.arguments[0];
      const body=source.slice(arg.start,arg.end);
      if(body.includes(marker))effect=body;
    }});
    assert.ok(effect);
    return bindings=>new Function(...Object.keys(bindings),'return ('+effect+')();')(...Object.values(bindings));
  }
  const board=getEffect('topNine/PublicBoardPage','recordBoardView(');
  const tier=getEffect('TierListResultPage','recordTierView(');
  const writes=[];
  const bind={id:'abc',tierList:{id:'abc'},lang:'en',publicResult:true,loading:false,error:null,
    supabase:{},currentActivityLanguage:x=>x,onEngagedView,setTierList:()=>{},
    recordTierView:async(_,id,lang)=>{writes.push(['tier',id,lang]);return null;},
    recordBoardView:async(_,id)=>writes.push(['board',id])};
  board({...bind,publicResult:false});
  const leave=tier(bind);
  doc.fire('click');leave();tick(2000);
  assert.deepEqual(writes,[]);
  board(bind);tick(2000);
  doc.fire('click',{isTrusted:false});
  assert.deepEqual(writes,[]);
  doc.fire('touchstart');doc.fire('click');
  tier(bind);doc.fire('wheel',{deltaY:3});tick(1200);
  assert.deepEqual(writes,[['board','abc'],['tier','abc','en']]);
  win.navigator.userAgent='GPTBot/1.4';
  const bot={...bind,id:'def',tierList:{id:'def'}};
  board(bot);tier(bot);doc.fire('click');tick(2000);
  assert.equal(writes.length,2);
});

test('block AhrefsBot on public pages only, preserve discovery and site audits',()=>{
  const rule=require('../vercel.json').routes.find(r=>r.has?.some(h=>h.value?.includes('AhrefsBot')));
  assert.equal(rule.status,403);
  assert.deepEqual(rule.methods,['GET','HEAD']);
  assert.equal(rule.headers['Cache-Control'],'private, no-store');
  assert.equal(rule.has[0].key,'user-agent');
  const ua=new RegExp('^'+rule.has[0].value+'$');
  assert.match('Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',ua);
  for(const name of ['Googlebot','Yeti','bingbot','Applebot','Claude-SearchBot','PerplexityBot','AhrefsSiteAudit','facebookexternalhit','Chrome','NotAhrefsBot']){
    assert.doesNotMatch('Mozilla/5.0 (compatible; '+name+'/1.0)',ua);
  }
  const path=new RegExp('^'+rule.src);
  assert.match('/',path);
  for(const lang of require('../src/seo/sitePaths').LANGUAGES) assert.match('/'+lang+'/blog',path);
  for(const p of ['/robots.txt','/api/visitor-country','/sitemap.xml','/static/js/app.js']) assert.doesNotMatch(p,path);
  assert.match(fs.readFileSync('public/robots.txt','utf8'),/User-agent: Claude-SearchBot\nAllow: \/\nDisallow: [^\n]+\nDisallow: [^\n]+\nCrawl-delay: 10/);
});

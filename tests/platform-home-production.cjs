const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{JSDOM,VirtualConsole}=require('jsdom'),fixture=require('./platform-home-fixtures.cjs'),home=require('../src/seo/platformHome');
const { Local } = require('./platform-home-navigation-production.cjs');
const build=path.resolve(process.argv[2]||'../platform-home-build');
async function run(lang,legacy=false){const errors=[],calls=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(e.type!=='not implemented')errors.push(e.message)});const data=await home.load(fixture.client(),lang);if(lang==='ko')data.popularSearches=['여자 아이돌','축구'];if(lang==='ko'&&!legacy){const first=data.groups[0].rows[0];data.groups[0].rows=Array.from({length:8},(_,i)=>Object.assign({},first,{href:first.href+'?card='+i}));}let html=fs.readFileSync(path.join(build,'index.html'),'utf8');if(!legacy)html=html.replace('</body>',()=>'<script type="application/json" id="platform-home-data">'+JSON.stringify(data)+'</script></body>');let commits=0;
 const dom=new JSDOM(html,{url:'https://www.onepickgame.com/'+(lang==='ko'?'':lang)+(legacy?'?search=football&focus=search':''),runScripts:'dangerously',resources:new Local(build),pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.__REACT_DEVTOOLS_GLOBAL_HOOK__={supportsFiber:true,inject:()=>1,onCommitFiberRoot:()=>{commits++},onCommitFiberUnmount:()=>{}};
 Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto});w.innerWidth=1900;w.fetch=async(input,init)=>{const u=new URL(String(input),'https://www.onepickgame.com');calls.push({path:u.pathname,query:u.searchParams,body:init?.body});let value=[];
  if(u.pathname==='/api/home-search'){
    const label = home.COPY[lang].titles[0];
    const offset = Number(u.searchParams.get('offset') || 0);
    const rows = Array.from({length: offset ? 1 : 5},(_,i)=>({
      images:['https://example.com/a.jpg','https://example.com/b.jpg'],
      backups:i===1?['https://example.com/c.jpg']:[],
      label:label+' '+(offset+i+1),href:'/'+lang+'/select-round/'+(offset+i+1)
    }));
    value={groups:u.searchParams.get('q')==='empty' ? [] : [{kind:'worldcup',label,href:home.hrefs(lang)[0],total:6,rows}],partial:false};
  }
  else if(u.pathname==='/api/platform-home')value=await home.load(fixture.client(),u.searchParams.get('lang'));
  else if(u.pathname.endsWith('/rpc/get_worldcup_home_rows')){
    const {p_requests,p_search}=JSON.parse(init.body);
    value=fixture.listingRows(p_requests);
    if(p_search==='football' && p_requests.some(r=>r.key==='search' && r.offset===0)){
      value.rows.search={offset:0,total:1,items:[fixture.cup]};
      value.totals.search=1;
    }
  }
  else if(u.pathname.endsWith('/rpc/get_worldcup_play_counts'))value=[{cup_id:fixture.id,play_count:99}];
  else if(u.pathname.endsWith('/worldcup_card_previews'))value=fixture.tables.worldcup_card_previews;
  else if(u.pathname.endsWith('/worldcups'))value=u.searchParams.has('id')&&u.searchParams.get('id').startsWith('eq.')?fixture.cup:[fixture.cup];
  else if(u.pathname.endsWith('/api/worldcup-seo-image'))value={image:'https://example.com/a.jpg'};
  else if(u.pathname.endsWith('/winner_stats')||u.pathname.endsWith('/rpc/get_winner_stats'))value=[];
  return new Response(JSON.stringify(value),{headers:{'content-type':'application/json'}});
 };w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};w.IntersectionObserver=class{constructor(cb){this.cb=cb}observe(target){queueMicrotask(()=>this.cb([{isIntersecting:true,target}]))}unobserve(){}disconnect(){}};
 }});
 const wait=async fn=>{for(let i=0;i<350;i++){if(fn())return;await new Promise(r=>setTimeout(r,30));}throw Error('timeout '+lang+' '+legacy+' '+errors.join(' / ')+' '+dom.window.document.body.textContent.slice(-350));};
 try{const d=dom.window.document,w=dom.window;
  let modeTargets;
  if(!legacy){await wait(()=>d.querySelectorAll('.platform-section').length===5);assert.equal(d.querySelector('.platform-hero h1'),null);assert.equal(d.querySelector('h1').textContent.trim(),'One Pick Game');assert.equal(calls.filter(c=>c.path==='/api/platform-home').length,0,'reuse SSR data');const sections=[...d.querySelectorAll('.platform-section')];for(const s of sections)assert.equal(s.querySelector('h2 a').href,s.querySelector('.platform-section-heading>a').href);assert.equal(d.querySelector('.platform-section-worldcup .platform-card-link').getAttribute('href'),`/${lang}/select-round/${fixture.id}`+(lang==='ko'?'?card=0':''));assert.equal(d.querySelector('.platform-section-tier .platform-card').getAttribute('href'),`/${lang}/tier-list/${fixture.other}`);assert.equal(d.querySelector('.platform-section-nine .platform-card').getAttribute('href'),`/${lang}/mytop9/${fixture.other}`);
   assert(d.querySelector('.onepick-header--platform'));assert.equal(d.querySelector('.onepick-header-modes'),null);
   assert.equal(d.querySelectorAll('.header-language-control select').length,1);
   assert.equal(d.querySelector('.header-language-control select').value,lang);
   assert.equal(d.querySelectorAll('.header-language-control option').length,20);
   assert.equal(d.querySelector('.platform-home .content-language-select'),null);
   assert(d.querySelector('.onepick-login-link'));
   assert.deepEqual(sections.map(s=>s.className.split(' ').find(c=>c.startsWith('platform-section-'))),['platform-section-worldcup','platform-section-nine','platform-section-tier','platform-section-quiz','platform-section-random']);
   await wait(()=>d.querySelectorAll('.platform-section-tier .tier-card-preview-label').length===4);
   assert.equal(d.querySelector('.platform-section-tier .platform-card>strong').textContent,fixture.cup.tier_preset_title_translations[lang] || fixture.tables.tier_lists[0].title);
   const search = d.querySelector('.onepick-header--platform #onepick-global-search form[role="search"].home-search');
   assert.equal(d.querySelectorAll('form.home-search').length,1);
   const field = search.querySelector('input');
   const searchText = require('../src/seo/homeSearchCopy.json')[lang];
   const submit = term => {
     Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(field,term);
     field.dispatchEvent(new w.Event('input',{bubbles:true}));
     search.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
   };
   assert.equal(field.placeholder,searchText.placeholder);
   assert.equal(search.querySelector('button').textContent,searchText.submit);
   assert.equal(calls.filter(c=>c.path==='/api/home-search').length,0);
   const terms=d.querySelector('.home-search-terms');
   assert.equal(terms.dataset.ranked,String(lang==='ko'));
   const keyword=lang==='ko'?'여자 아이돌':searchText.topics[0];
   assert.equal(terms.querySelector('strong').textContent,lang==='ko'?searchText.popular:searchText.recommended);
   const tag=terms.querySelector('button');
   assert.equal(tag.textContent,keyword);
   tag.click();
   await wait(()=>d.querySelectorAll('.home-search-item').length===5 && field.value===keyword);
   assert.equal(new URL(w.location.href).searchParams.get('q'),keyword);
   assert.equal(tag.getAttribute('aria-pressed'),'true');
   const records=()=>calls.filter(c=>c.path.endsWith('/rpc/record_search'));
   assert.equal(records().length,0);
   submit('축구 선수');
   await wait(()=>records().length===1);
   assert.deepEqual(JSON.parse(records()[0].body),{p_query:'축구 선수',p_language:lang});
   await wait(()=>d.querySelectorAll('.home-search-item').length===5);
   assert.equal(new URL(w.location.href).searchParams.get('q'),'축구 선수');
   const firstCard = d.querySelector('.home-search-item');
   assert.equal(firstCard.querySelectorAll('img[loading=lazy]').length,3);
   assert.equal(firstCard.querySelector('.home-search-vs').getAttribute('src'),'/ui/vs-badge-v78.webp');
   firstCard.querySelector('img').dispatchEvent(new w.Event('error'));
   await wait(()=>!firstCard.querySelector('.home-search-vs'));
   assert.equal(firstCard.querySelector('img').src,'https://example.com/b.jpg');
   const secondCard = d.querySelectorAll('.home-search-item')[1];
   assert(!secondCard.querySelector('img[src$="c.jpg"]'));
   secondCard.querySelector('img').dispatchEvent(new w.Event('error'));
   await wait(()=>secondCard.querySelector('img[src$="c.jpg"]'));
   assert(secondCard.querySelector('.home-search-vs'));
   assert.equal(d.querySelector('.home-search-group h3 a').getAttribute('href'),home.hrefs(lang)[0]);
   assert(d.querySelector('.home-search-group h3 a').textContent.includes(home.COPY[lang].titles[0]));
   d.querySelector('.home-search-group button').click();
   await wait(()=>d.querySelectorAll('.home-search-item').length===6);
   assert.equal(d.querySelectorAll('.home-search-item')[5].getAttribute('href'),'/'+lang+'/select-round/6');
   submit('empty');
   await wait(()=>d.querySelector('.home-search-results')?.textContent.includes(searchText.empty));
   d.querySelector('.home-search-results header button').click();
   await wait(()=>!d.querySelector('.home-search-results'));
   assert.equal(records().length,1);
   submit('축구 선수');
   await wait(()=>d.querySelectorAll('.home-search-item').length===5);
   assert.equal(records().length,1);
   d.querySelector('.home-search-results header button').click();
   await wait(()=>!d.querySelector('.home-search-results'));
   assert.equal(field.value,'');
   assert.equal(w.location.search,'');
   modeTargets=[...d.querySelectorAll('.platform-modes>a')].map(node=>node.getAttribute('href'));
   if(lang==='ko'){
     const track=d.querySelector('.platform-section-worldcup .platform-cards'),moves=[];
     Object.defineProperties(track,{clientWidth:{value:1000,writable:true},scrollWidth:{value:2000}});
     track.scrollBy=({left})=>{
       moves.push(left);
       track.scrollLeft=Math.max(0,Math.min(track.scrollWidth-track.clientWidth,track.scrollLeft+left));
       track.dispatchEvent(new w.Event('scroll'));
     };
     const [previous,next]=d.querySelectorAll('.platform-section-worldcup .platform-rail-arrow');
     w.dispatchEvent(new w.Event('resize'));
     await wait(()=>previous.disabled && !next.disabled);
     next.click();
     await wait(()=>!previous.disabled && next.disabled);
     previous.click();
     await wait(()=>previous.disabled && !next.disabled);
     assert.deepEqual(moves,[1000,-1000]);
     track.clientWidth=track.scrollWidth;
     w.dispatchEvent(new w.Event('resize'));
     await wait(()=>previous.disabled && next.disabled);
     assert.equal(w.location.pathname,'/');
     assert.equal(track.querySelectorAll('.platform-card').length,8);
   }
   d.querySelector('.platform-section-worldcup h2 a').dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true,button:0}));
  }
  await wait(()=>d.querySelector('.home-page')&&d.querySelector('.worldcup-card'));assert.equal(w.location.pathname,`/${lang}/ideal-type-world-cup`);assert(calls.some(c=>c.path.endsWith('/rpc/get_worldcup_home_rows')));assert.equal(d.querySelector('.onepick-header-mode.mode-worldcup').classList.contains('is-active'),true);
  assert.equal(d.querySelector('.onepick-header--platform'),null);if(modeTargets)assert.deepEqual([...d.querySelectorAll('.onepick-header-mode-main')].map(node=>node.getAttribute('href')),modeTargets);
  if(legacy){
    assert(w.location.search.includes('search=football'));
    assert.equal(d.querySelector('.home-search-input').value,'football');
    await wait(()=>calls.some(c=>c.path.endsWith('/rpc/get_worldcup_home_rows') && JSON.parse(c.body).p_search==='football'));
    await wait(()=>d.querySelector('.worldcup-card a[href*="/select-round/'+fixture.id+'"]'));
  }
  for(const width of [450,1900]){w.innerWidth=width;w.dispatchEvent(new w.Event('resize'));await new Promise(r=>setTimeout(r,300));assert(d.querySelector('.worldcup-card'));}
  const before=commits;await new Promise(r=>setTimeout(r,400));assert(commits-before<5,'listing settles after resize');
  if(!legacy){await wait(()=>d.querySelector('link[rel=canonical]')?.href.endsWith('/ideal-type-world-cup'));assert.equal(d.querySelector('link[rel=canonical]').href,`https://www.onepickgame.com/${lang}/ideal-type-world-cup`);
   const selector=d.querySelector('.header-language-control select');selector.value=lang==='en'?'ko':'en';selector.dispatchEvent(new w.Event('change',{bubbles:true}));await wait(()=>w.location.pathname===`/${lang==='en'?'ko':'en'}/ideal-type-world-cup`);assert(d.querySelector('.home-page'));
  }
  assert.equal(errors.length,0,errors.join('\n'));console.log('PASS built '+lang+(legacy?' legacy search':' hub → listing → language switch')+': five sections, preserved detail links, working paged listing/search, canonical, resize and no render loop.');
 }finally{dom.window.close();}
}
(async()=>{for(const lang of ['ko','en','ja','ar'])await run(lang);await run('ko',true)})().catch(e=>{console.error(e);process.exitCode=1});

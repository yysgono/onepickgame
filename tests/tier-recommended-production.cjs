const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{JSDOM,ResourceLoader,VirtualConsole}=require('jsdom');
const build=path.resolve(process.argv[2]||'../tier-recommended-build'),lang=process.argv[3]||'en';
const copy=require('../src/components/tierList/recommendedImageCopy.json')[lang];
const id='a1111111-1111-4111-8111-111111111111',id2='b2222222-2222-4222-8222-222222222222';
const rows=[{id,title:'Source one',title_translations:{en:'Tournament One',ko:'월드컵 하나'},candidate_count:1},{id:id2,title:'Source two',title_translations:{en:'Tournament Two',ko:'월드컵 둘'},candidate_count:1}];
const errors=[],console=new VirtualConsole();console.on('jsdomError',error=>{if(error.type!=='not implemented')errors.push(error.message)});
class LocalBuild extends ResourceLoader{fetch(url){const pathname=new URL(url).pathname;if(pathname.startsWith('/static/')){const file=path.join(build,pathname);if(fs.existsSync(file))return Promise.resolve(fs.readFileSync(file));}return null;}}
const delay=()=>new Promise(resolve=>setTimeout(resolve,40));
(async()=>{
 let detailLoads=0, saved;
 const created='c3333333-3333-4333-8333-333333333333';
 const dom=new JSDOM(fs.readFileSync(path.join(build,'index.html'),'utf8'),{url:`https://www.onepickgame.com/${lang}/tier-list`,runScripts:'dangerously',resources:new LocalBuild(),pretendToBeVisual:true,virtualConsole:console,beforeParse(window){
  Object.defineProperty(window,'crypto',{value:require('node:crypto').webcrypto,configurable:true});
  window.fetch=async(input,init)=>{
   const url=new URL(String(input),'https://www.onepickgame.com');let data=[];
   if(url.pathname.endsWith('/rpc/create_guest_tier_list')){
     saved=JSON.parse(init.body);
     data=created;
   }else if(url.pathname.endsWith('/tier_lists') && saved){
     data={id:created,title:saved.p_title,guest_nickname:'Guest',tier_labels:saved.p_tier_labels,tiers:saved.p_tiers,candidates:saved.p_candidates,created_at:'2026-11-16T00:00:00Z'};
   }else if(url.pathname.endsWith('/rpc/get_tier_source_catalogue'))data=rows;
   else if(url.pathname.endsWith('/worldcups')&&url.searchParams.get('select')==='id,title,title_translations,data'){
    detailLoads++;const second=url.searchParams.get('id')==='eq.'+id2;data={id:second?id2:id,title:second?'Source two':'Source one',data:second?[{id:1,name:'Second candidate',image:'https://example.com/second.jpg'}]:Array.from({length:50},(_,i)=>({id:i,name:'First candidate '+i,image:'https://example.com/first-'+i+'.jpg'}))};
   }
   return new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
  };
  window.alert=()=>{};window.confirm=()=>true;
  window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
  window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
  window.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});window.scrollTo=()=>{};window.structuredClone=structuredClone;window.TextEncoder=TextEncoder;window.TextDecoder=TextDecoder;
  window.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};window.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};
 }});
 try{
  const document=dom.window.document;
  const wait=async predicate=>{for(let i=0;i<250;i++){if(predicate())return;await delay();}throw Error('Timed out: '+errors.join('\n').slice(0,1000));};
  await wait(()=>document.querySelector('.tier-editor-recommended:not(:disabled)'));
  const button=document.querySelector('.tier-editor-recommended');assert.equal(button.previousElementSibling.className,'tier-editor-upload-button');
  const title=document.querySelector('#tier-original-title');const setValue=Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set;setValue.call(title,'My saved title');title.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
  button.click();await wait(()=>document.querySelector('.tier-recommended-titles button'));
  assert.equal(detailLoads,0);assert.equal(document.querySelectorAll('.tier-recommended-dialog img,.tier-recommended-dialog video').length,0);
  document.querySelector('.tier-recommended-titles button').click();await wait(()=>document.querySelectorAll('.tier-recommended-candidates input').length===24);
  assert.equal(document.querySelector('.tier-recommended-import button').disabled,true);
  document.querySelector('.tier-recommended-selection-actions button').click();await wait(()=>!document.querySelector('.tier-recommended-import button').disabled);
  assert(document.querySelector('.tier-recommended-import button').textContent.includes('(50)'));document.querySelector('.tier-recommended-import button').click();await wait(()=>!document.querySelector('.tier-recommended-dialog')&&document.querySelector('.tier-editor-candidate-pool').textContent.includes('First candidate'));
  assert.equal(document.querySelector('#tier-original-title').value,'My saved title');
  const pool=document.querySelector('.tier-editor-candidate-pool');
  const size=()=>pool.querySelectorAll('.tier-candidate-name-text').length;
  async function showMore(count) {
    const more=pool.querySelector(':scope > div:last-child > button');
    assert(more);
    more.click();await wait(()=>size()===count);
  }
  assert.equal(size(),16);
  await showMore(32);
  document.querySelector('.tier-editor-recommended').click();await wait(()=>document.querySelectorAll('.tier-recommended-titles button').length===2);
  document.querySelectorAll('.tier-recommended-titles button')[1].click();await wait(()=>document.querySelectorAll('.tier-recommended-candidates input').length===1);document.querySelector('.tier-recommended-candidates input').click();await wait(()=>!document.querySelector('.tier-recommended-import button').disabled);document.querySelector('.tier-recommended-import button').click();await wait(()=>!document.querySelector('.tier-recommended-dialog'));
  // Adding another source resets the visible page, not the imported list.
  assert.equal(size(),16);
  for(const count of [32,48,51]) await showMore(count);
  assert(pool.textContent.includes('Second candidate') && pool.textContent.includes('First candidate'));
  assert.equal(title.value,'My saved title');assert.equal(detailLoads,2);
  const w=dom.window;
  const transfer={types:['text/plain'],files:[],setData(){}};
  function drag(el,type){
    const event=new w.Event(type,{bubbles:true,cancelable:true});
    Object.defineProperty(event,'dataTransfer',{value:transfer});
    el.dispatchEvent(event);
  }
  drag(pool.querySelector('[draggable=true]'),'dragstart');
  drag(document.querySelector('.tier-editor-row'),'drop');
  await wait(()=>document.querySelector('.tier-editor-row [draggable=true]'));
  document.querySelector('.tier-editor-publish').click();
  await wait(()=>document.querySelector('dialog[open] form'));
  const form=document.querySelector('dialog[open] form');
  for(const [type,value] of [['text','Guest'],['password','password123']]){
    const input=form.querySelector('input[type='+type+']');
    setValue.call(input,value);input.dispatchEvent(new w.Event('input',{bubbles:true}));
  }
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await wait(()=>w.location.pathname.endsWith('/tier-list/'+created));
  assert.equal(saved.p_candidates.length,51);
  assert.equal(new Set(saved.p_candidates.map(item=>item.name)).size,51);
  assert(saved.p_title.includes('My saved title'));
  assert(saved.p_candidates.some(item=>item.name==='Second candidate'));
  process.stdout.write('PASS: '+lang+' imports both sources, pages 16/32/48/51, saves 51 candidates and title.\n');
 }finally{dom.window.close();}
})().catch(error=>{process.stderr.write(String(error.stack)+'\n');process.exitCode=1});

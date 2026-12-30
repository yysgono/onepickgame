const assert=require('assert/strict'),{JSDOM}=require('jsdom');const dom=new JSDOM('<div id="root"></div>');Object.assign(global,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client'),{Simulate}=require('react-dom/test-utils');
const initial=['Alpha','Beta','Charlie','Delta','Echo','Foxtrot','Golf'].map((title,i)=>({id:String(i),title,title_translations:{ko:title},enabled:i<3,sort_order:i<3?i+1:0,topic:'games',category:i===3?'anime_manga':'korea',top_nine_title_translations:i===0?{en:'Old English',ko:'이전 이름',fr:'Conserver'}:{},created_at:'2026-11-04'}));
const categoryCalls = [];
let categoryReads = 0;
let failCategory = false;
const supabase = {
  from(table) {
    assert.equal(table, 'top_nine_template_categories');
    categoryReads++;
    return {
      select() {return this;}, order() {return this;},
      range() {return {data:[]};}
    };
  },
  async rpc(name, args) {
    assert.equal(name, 'save_top_nine_template_category');
    categoryCalls.push(args);
    return failCategory && args.p_id === '1' ? {error:Error('category failure')} : {};
  }
};
let saves=[],fail=true,failRead=false,failLastBatch=false;
const load=require('./preset-admin-test-loader.cjs')({
  '../utils/supabaseClient':{supabase},'../../utils/supabaseClient':{supabase},
  './topNine/adminApi':{
    loadAdminRows:async()=>{
      if(failRead)throw Error('page two failed');
      return structuredClone(initial);
    },
    saveAdminRows:async payload=>{
      saves.push(structuredClone(payload));
      if(fail || (failLastBatch && payload.length===1))throw Error('test failure');
    }
  }
});
const Admin=load('src/components/TopNinePresetAdmin.js').default;
const row=id=>document.querySelector(`[data-top-nine-preset-id="${id}"]`),input=(id,code)=>row(id).querySelector(`input[aria-label$="(${code})"]`),order=()=>[...document.querySelectorAll('[data-top-nine-preset-id]')].filter(e=>e.querySelector('input[type=checkbox]').checked).map(e=>e.dataset.topNinePresetId);
const transfer={setData(){},setDragImage(){}};const root=createRoot(document.getElementById('root'));
async function change(node,value){await act(async()=>Simulate.change(node,{target:{value}}));}
(async()=>{await act(async()=>root.render(React.createElement(Admin)));assert.equal(document.querySelectorAll('[data-top-nine-preset-id]').length,5);assert.equal(row('0').querySelector('details').open,false);assert.equal(row('0').querySelectorAll('input[aria-label*="추천 카드 제목"]').length,20);
 row('0').querySelector('details').open=true;await change(input('0','en'),'New English');await change(input('0','ko'),'새 한글 이름');await change(input('1','ja'),'日本語タイトル');
 await act(async()=>Simulate.dragStart(row('2').querySelector('[draggable]'),{dataTransfer:transfer}));await act(async()=>Simulate.dragOver(row('0'),{dataTransfer:transfer,clientY:-1}));await act(async()=>Simulate.drop(row('0'),{dataTransfer:transfer,clientY:-1}));assert.deepEqual(order(),['2','0','1']);assert.equal(input('0','ko').value,'새 한글 이름');assert(row('0').querySelector('details').open);
 await act(async()=>Simulate.change(row('3').querySelector('input[type=checkbox]')));const category = id => row(id).querySelector('select');
 assert.equal(category('3').options[0].textContent,'자동 · 애니 / 만화');
 await change(category('3'),'sports');
 const search=document.querySelector('[aria-label="구절판 취향표 프리셋 검색"]');await change(search,'새 한글');assert.equal(document.querySelectorAll('[data-top-nine-preset-id]').length,1);await change(search,'');assert.equal(input('1','ja').value,'日本語タイトル');assert.equal(saves.length,0);
 const save=()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('한 번에 저장'));await act(async()=>Simulate.click(save()));assert.equal(saves.length,1);assert(document.querySelector('[role=alert]').textContent.includes('test failure'));assert.equal(input('0','ko').value,'새 한글 이름');
 fail=false;await act(async()=>Simulate.click(save()));assert.equal(saves.length,2);const payload=saves[1];assert.equal(payload.find(p=>p.source_worldcup_id==='0').title_translations.fr,'Conserver');assert.equal(payload.find(p=>p.source_worldcup_id==='1').title_translations.ja,'日本語タイトル');assert.equal(payload.find(p=>p.source_worldcup_id==='3').topic,'games');
 assert.deepEqual(categoryCalls,[{p_id:'3',p_category:'sports'}]);assert.equal(payload.find(p=>p.source_worldcup_id==='2').sort_order,1);assert(save().disabled);
 await act(async()=>Simulate.click([...document.querySelectorAll('button')].find(b=>b.textContent.includes('더보기'))));assert.equal(document.querySelectorAll('[data-top-nine-preset-id]').length,7);assert.equal(input('0','en').value,'New English');
 const missing = () => document.querySelector('button[aria-pressed]');
 assert.equal(missing().textContent, '카테고리 미지정만 보기 (3)');
 await act(async()=>Simulate.click(missing()));
 assert.equal(row('3'),null);
 assert.equal(category('0').options[0].textContent,'자동 · 인물·셀럽');
 await change(category('0'),'games');
 await change(category('1'),'music');
 failCategory=true;
 await act(async()=>Simulate.click(save()));
 assert.equal(row('0'),null);
 assert.equal(category('1').value,'music');
 assert.match(document.querySelector('[role=alert]').textContent,/category failure/);
 failCategory=false;
 await act(async()=>Simulate.click(save()));
 assert.deepEqual(categoryCalls.map(item=>item.p_id),['3','0','1','1']);
 assert.equal(saves.length,2);
 assert.equal(missing().textContent, '카테고리 미지정만 보기 (1)');
 await act(async()=>Simulate.click([...row('2').querySelectorAll('button')].find(b=>b.textContent==='이 분류로 지정')));
 assert.deepEqual(categoryCalls.at(-1),{p_id:'2',p_category:'celebrities'});
 assert.equal(missing().textContent, '카테고리 미지정만 보기 (0)');
 await act(async()=>Simulate.click(missing()));
 await change(category('0'),'');
 await act(async()=>Simulate.click(save()));
 assert.equal(missing().textContent, '카테고리 미지정만 보기 (1)');
 assert.equal(categoryReads,1,'Read categories once per dashboard');
 // A deliberate clear can be cancelled without submitting any edits.
 let prompted=false;
 window.confirm=()=>{prompted=true;return false;};
 await change(input('0','en'),' ');
 await act(async()=>Simulate.click(save()));
 assert(prompted);
 assert.equal(saves.length,2);
 assert.equal(input('0','fr').value,'Conserver');
 await act(async()=>root.unmount());

 // A failed page cannot become an editable partial list. Retry, then move
 // the first preset past the last using the filtered view.
 const largeRoot=createRoot(document.getElementById('root'));
 initial.length=0;
 for(let i=0;i<=1000;i++){
   const title=i===0||i===1000?'Edge '+i:'Middle '+i;
   initial.push({id:String(i),title,enabled:true,sort_order:i+1,category:'korea',
     top_nine_title_translations:{en:'Nine '+i,ko:'제목 '+i}});
 }
 failRead=true;
 await act(async()=>largeRoot.render(React.createElement(Admin)));
 assert.match(document.querySelector('[role=alert]').textContent,/page two failed/);
 assert.equal(row('0'),null);
 assert(save().disabled);
 failRead=false;
 const retry=[...document.querySelectorAll('button')].find(b=>b.textContent==='다시 시도');
 await act(async()=>Simulate.click(retry));
 await change(document.querySelector('[aria-label="구절판 취향표 프리셋 검색"]'),'Edge');
 assert.deepEqual(order(),['0','1000']);
 await act(async()=>Simulate.dragStart(row('0').querySelector('[draggable]'),{dataTransfer:transfer}));
 await act(async()=>Simulate.drop(row('1000'),{dataTransfer:transfer,clientY:1}));
 assert.deepEqual(order(),['1000','0']);
 saves=[];
 failLastBatch=true;
 await act(async()=>Simulate.click(save()));
 assert.deepEqual(saves.map(batch=>batch.length),[1000,1]);
 assert.match(document.querySelector('[role=alert]').textContent,/1000건/);
 assert.equal(input('1000','ko').value,'제목 1000');
 failLastBatch=false;
 await act(async()=>Simulate.click(save()));
 assert.deepEqual(saves.map(batch=>batch.length),[1000,1,1]);
 assert.deepEqual(saves[1],saves[2]);
 assert.equal(saves[2][0].title_translations.ko,'제목 1000');
 assert(save().disabled);
 await act(async()=>largeRoot.unmount());console.log('Top 9 admin: 20 collapsed translation fields, multi-row edits, drag, selection, search, More, bulk save, category filter, partial failure retention and retry passed');})().catch(e=>{console.error(e);process.exitCode=1;});

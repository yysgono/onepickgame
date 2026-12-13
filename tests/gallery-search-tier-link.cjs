const assert=require('node:assert/strict'),fs=require('fs'),babel=require('@babel/core');
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<div id="app"></div>',{url:'https://www.onepickgame.com/ko/mytop9'});
Object.assign(global,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client'),{Simulate}=require('react-dom/test-utils');
const discovery=require('../src/seo/templateDiscovery');
const id='00000000-0000-4000-8000-000000000023';
const calls=[];
const service={
 auth:{getUser:async()=>({data:{}})},rpc:async()=>({data:false}),
 from:()=>({select(){return this},order(){return this},range:async()=>({data:[]})})
};
const mocks={'../MediaRenderer':p=>React.createElement('img',{src:p.url}),react:React,'react-router-dom':{Link:p=>React.createElement('a',{href:p.to,className:p.className},p.children)},
 '../../utils/supabaseClient':{supabase:service},'./copy.json':require('../src/components/topNine/copy.json'),
 './searchCopy.json':require('../src/components/topNine/searchCopy.json'),
 './localizedTitle':{loadBoardTitleSources:async()=>[]},
 './searchCategoryBoards':{searchCategoryBoards:async(_,params)=>{calls.push(params);return {data:[]}}},
 '../../seo/templateDiscovery':{...discovery,loadSourcePreview:null,load:async()=>null}};
function load(path){
 const m={exports:{}};
 const code=babel.transformSync(fs.readFileSync(path,'utf8'),{presets:[['@babel/preset-env',{targets:{node:'current'}}],'@babel/preset-react'],configFile:false,babelrc:false}).code;
 new Function('require','module','exports',code)(key=>mocks[key]||{},m,m.exports);
 return m.exports.default;
}
const Gallery=load('src/components/topNine/PublicBoards.js'),Discovery=load('src/components/templates/TemplateDiscovery.js');
const root=createRoot(document.getElementById('app'));
const render=(c,p)=>act(async()=>root.render(React.createElement(c,p)));
const wait=()=>act(async()=>new Promise(r=>setTimeout(r,380)));
(async()=>{
 await render(Gallery,{lang:'ko',hideCategoryNav:true});
 const input=document.querySelector('.tn-gallery h2 + form input');
 assert(input);
 const type=value=>act(async()=>{input.value=value;Simulate.change(input)});
 await act(async()=>Simulate.compositionStart(input));
 await type('브');await wait();assert.equal(calls.length,0);
 await type('브롤');await act(async()=>Simulate.compositionEnd(input));await wait();
 assert.equal(calls.length,1);assert.equal(calls[0].keyword,'브롤');
 await type('게임');await act(async()=>Simulate.submit(input.form));
 assert.equal(calls.at(-1).keyword,'게임');
 await act(async()=>Simulate.click(document.querySelector('.tn-sort-filters button')));
 assert.equal(calls.at(-1).sort,'popular');assert.equal(calls.at(-1).page,0);
 await type('');await wait();assert(calls.at(-1).signal.aborted);
 await render(Gallery,{lang:'ko',hideCategoryNav:true,searchTerm:'치어리더'});
 assert.equal(input.value,'치어리더');assert.equal(calls.at(-1).keyword,'치어리더');
 const script=document.createElement('script');script.id='template-discovery-data';script.type='application/json';document.body.append(script);
 const css=fs.readFileSync('src/components/templates/templateDiscovery.css','utf8');
 const style=document.createElement('style');style.textContent=css;document.head.append(style);
 function verifyPair(container){
   const pair=container.querySelector('.tn-template-actions.result-source-actions');
   assert(pair);assert.equal(pair.children.length,2);
   assert(pair.children[0].querySelector('.td-source-card'));
   assert(pair.children[1].querySelector('.td-tier-action'));
   assert.equal(pair.querySelectorAll('h2').length,2);
   const computed=window.getComputedStyle(pair);
   assert.equal(computed.display,'grid');
   assert.equal(computed.gridTemplateColumns,'repeat(2,minmax(0,1fr))');
 }
 const server=document.createElement('div');document.body.append(server);
 for(const lang of Object.keys(discovery.COPY)){
   const source={href:'/'+lang+'/select-round/'+id,label:'Original',images:[],tierImage:'https://example.com/tier.jpg'};
   const expected='/'+lang+'/tier-list/create/'+id+'?from=source-candidates';
   assert.equal(discovery.tierAction(source,'tier',lang),null);
   assert.equal(discovery.tierAction(null,'nine',lang),null);
   assert.equal(discovery.tierAction({href:'/'+lang+'/mytop9/'+id},'nine',lang),null);
   const groups={source,works:[],templates:[]};
   assert(discovery.render(groups,'nine',lang).includes(expected));
   assert(!discovery.render(groups,'tier',lang).includes(expected));
   script.textContent=JSON.stringify({kind:'nine',lang,id,groups});
   await render(Discovery,{cup:{id},kind:'nine',lang});
   verifyPair(document.getElementById('app'));
   server.innerHTML=discovery.render(groups,'nine',lang);verifyPair(server);server.innerHTML='';
   assert.equal(document.querySelector('.td-tier-action img').src,source.tierImage);
   assert(discovery.render(groups,'nine',lang).includes(source.tierImage));
   assert.equal(document.querySelector('.td-tier-action').getAttribute('href'),expected);
 }
 await act(async()=>root.unmount());
 console.log('PASS: gallery typing, Korean IME, submit, sort, clear, parent search and 20 locale source links');
})().catch(err=>{console.error(err);process.exitCode=1});

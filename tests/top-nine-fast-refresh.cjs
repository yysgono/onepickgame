const assert=require('assert/strict'),fs=require('fs'),babel=require('@babel/core'),{JSDOM}=require('jsdom');
const dom=new JSDOM('<div id="root"></div>',{url:'https://www.onepickgame.com/ko/top-nine'});global.window=dom.window;global.document=dom.window.document;global.navigator=dom.window.navigator;global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client'),{Simulate}=require('react-dom/test-utils');
function compile(file,mocks){const mod={exports:{}};new Function('require','module','exports',babel.transformSync(fs.readFileSync(file,'utf8'),{presets:[['@babel/preset-env',{targets:{node:'current'}}],'@babel/preset-react'],plugins:[require.resolve('react-refresh/babel')],configFile:false,babelrc:false}).code)(name=>{if(name in mocks)return mocks[name];const extras=require('./top-nine-editor-mocks.cjs');if(Object.hasOwn(extras,name))return extras[name];if(name==='./topNine/game')return compile('src/components/topNine/game.js',{});if(name==='./topNine/TopNineGame'||name==='./topNine/GameCountSelect')return compile('src/components/'+name.slice(2)+'.js',{react:React,'./game':compile('src/components/topNine/game.js',{}),'./gameCopy.json':require('../src/components/topNine/gameCopy.json')});throw Error(name);},mod,mod.exports);return mod.exports;}
const core=compile('src/components/topNine/core.js',{'../../utils/originalStorageImageUrl':{originalStorageImageUrl:x=>x}}),pool=Array.from({length:18},(_,i)=>({id:i,name:'Candidate '+i,image:'https://example.com/'+i+'.jpg'}));
global.$RefreshSig$=require('react-refresh/runtime').createSignatureFunctionForTransform;global.$RefreshReg$=()=>{};
const noop=()=>null;
const Component=compile('src/components/TopNinePage.js',{
 'react':React, 'react-dom':require('react-dom'),
 'react-router-dom':{Link:props=>React.createElement('a',{href:props.to},props.children),useNavigate:()=>noop,useParams:()=>({lang:'ko'}),useLocation:()=>({pathname:'/ko/mytop9',hash:'',search:''})},
 '../utils/supabaseClient':{supabase:{auth:{getUser:async()=>({data:{user:null}})}}},
 './topNine/authDraft':{readAuthDraft:async()=>null},
 './topNine/registrationCopy.json':require('../src/components/topNine/registrationCopy.json'),
 './topNine/collageLayout.js':compile('src/components/topNine/collageLayout.js',{}),
 './topNine/GuestEditPrompt':noop,'./topNine/guestEditSession':{},'./topNine/shortLinks':{},
 './topNine/privateCompletions':{createPrivateCompletionTracker:()=>async()=>true},
 './topNine/localizedTitle':require('../src/components/topNine/localizedTitle.cjs'),
 './topNine/templateIntro':require('../src/components/topNine/templateIntro.cjs'),
 './topNine/categoryLabels.json':require('../src/components/topNine/categoryLabels.json'),
 './CommentBox':noop,
 '../seo/Seo':{default:noop,__esModule:true},'./ContentLanguageSelect':{default:noop,__esModule:true},'./TopNineIcon':{default:noop,__esModule:true},'../utils/templateTitles':{templateTitle:()=> 'Test Template'},'./topNine/copy.json':require('../src/components/topNine/copy.json'),'./topNine/SiteCandidatePicker':{default:({onAdd,onClose})=>React.createElement('button',{onClick:()=>{onAdd([{id:'site:test',name:'From site',src:'https://example.com/site.jpg'}]);onClose();}},'Import test candidate'),__esModule:true},'./topNine/PublicBoards':{default:noop,PublishBoard:noop,__esModule:true},'./topNine/memberImages':{prepareMemberSlots:async slots=>slots},'./topNine/api':{listTemplates:async()=>[{id:'cup'}],loadSource:async()=>({data:pool}),searchSources:async()=>[],sourcePage:async()=>[]},'./topNine/core':core,'./topNine/media':{importFile:async f=>({id:'file:'+f.name,name:f.name,src:'data:image/jpeg;base64,YQ==',x:50,y:50,zoom:1}),isVideo:()=>false,mediaFrame:()=>new Promise(()=>{})},'./topNine/draft':{draftStore:async()=>null},'./topNine/topNine.css':{}}).default;
const root=createRoot(document.getElementById('root'));const button=text=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text);const click=async b=>{assert(b);await act(async()=>Simulate.click(b));};
const find=selector=>document.querySelector(selector);
const count=expected=>assert.equal(find('.tn-board-complete strong').textContent,expected+' / 9');
const drag=async(from,to)=>{
 const dataTransfer={setData(){}};
 await act(async()=>Simulate.dragStart(from,{dataTransfer}));
 await act(async()=>Simulate.drop(to,{dataTransfer}));
};
(async()=>{
 await act(async()=>root.render(React.createElement(Component)));
 assert(!find('.tn-template-direct'));
 assert(find('.tn-pool-game button').disabled);
 assert(find('.opg-start-nine button'));

 // Template links now open a dedicated route. Exercise the same editor under React Refresh.
 const templateSource={id:'00000000-0000-4000-8000-000000000001',title:'Test Template',template_category:'games',data:pool};
 await act(async()=>root.render(React.createElement(Component,{key:templateSource.id,templateSource})));
 assert(find('.tn-template-direct'));
 assert(!find('.tn-pool-game button'));
 assert(![...document.querySelectorAll('.top-nine>.tn-actions button')].some(b=>b.textContent==='게임으로 골라내기'));
 await click(find('.tn-template-play'));
 assert(find('.tn-game'));
 const batch=()=>[...document.querySelectorAll('.tn-game .tn-candidates button')];
 assert.equal(batch().length,9);
 const firstNames=batch().map(b=>b.textContent);
 for(const b of batch().slice(0,3))await click(b);
 assert.equal(button('다음').disabled,false);
 await click(button('다음'));
 assert.equal(batch().length,9);
 assert(batch().every(b=>!firstNames.includes(b.textContent)));
 for(const b of batch().slice(0,6))await click(b);
 await click(button('다음'));
 assert(find('.tn-editor'));
 assert(find('.tn-board-panel .tn-board-complete'));
 assert(!find('.tn-pool h2').textContent.includes('/ 9'));
 count(9);
 const occupied=()=>find('.tn-grid button[draggable=true]');
 for(let i=0;i<4;i++)await drag(occupied(),find('.tn-pool'));
 count(5);
 const candidate=find('.tn-pool button[data-candidate-id][aria-pressed=false]');
 await click(candidate);count(6);
 await click(candidate);count(5);
 assert.equal(document.querySelectorAll('.tn-grid canvas').length,0);
 const target=find('.tn-grid button[draggable=false]');
 await drag(candidate,target);count(6);
 await drag(candidate,target);count(6);
 await drag(target,find('.tn-pool'));count(5);
 await act(async()=>Simulate.drop(target,{dataTransfer:{files:[{name:'local.jpg'}]}}));
 count(6);
 assert(target.getAttribute('aria-label').includes('local.jpg'));
 await click(button('사이트 내에서 골라오기'));
 await click(button('Import test candidate'));
 count(6);
 await act(async()=>Simulate.change(find('.tn-pool input[type=search]'),{target:{value:'From site'}}));
 assert([...document.querySelectorAll('.tn-pool-name')].some(input=>input.value==='From site'));
 await act(async()=>root.unmount());
 console.log('Fast Refresh instrumented UI: home controls, template -> game, next batch, duplicate placement, drag in and out, local drop and site import passed');
})().catch(e=>{console.error(e);process.exitCode=1;});

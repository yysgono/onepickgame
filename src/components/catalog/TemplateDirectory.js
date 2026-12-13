import React,{useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import MediaRenderer from '../MediaRenderer';
import copy from '../topNine/copy.json';
import labels from './labels.json';
import {slug,sorts} from './order';
import './TemplateDirectory.css';

const cache=new Map();
const keyFor=({kind,lang,category,page,sort})=>[kind,lang,category,page,sort].join(':');
function initial(key){
 const stored=cache.get(key);
 if(stored)return stored.expires>Date.now()?stored.data:null;
 try{
  const data=JSON.parse(document.getElementById('opg-template-data')?.textContent||'null');
  if(data&&keyFor(data)===key&&Array.isArray(data.templates)){
   cache.set(key,{data,expires:Date.now()+60000});return data;
  }
 }catch{}
 return null;
}
async function read(params,signal){
 const key=keyFor(params);
 const prior=cache.get(key);
 if(prior?.expires>Date.now())return prior.data;
 const res=await fetch('/api/template-directory?'+new URLSearchParams(params),{signal});
 if(!res.ok)throw Error('Template request failed');
 const data=await res.json();
 if(keyFor(data)!==key||!Array.isArray(data.templates))throw Error('Invalid template response');
 if(cache.size>=24)cache.delete(cache.keys().next().value);
 cache.set(key,{data,expires:Date.now()+(data.partial?10000:60000)});
 return data;
}

export function useDirectory(kind,lang,category,page,enabled,isAdmin){
 const navigate=useNavigate();
 const [sort,setSort]=useState('recommended');
 const key=keyFor({kind,lang,category,page,sort});
 const [data,setData]=useState(()=>enabled?initial(key):null);
 const [attempt,retry]=useState(0);
 const [small,setSmall]=useState(()=>window.matchMedia?.('(max-width:700px)').matches||false);
 const [visible,setVisible]=useState(6);
 const pending=useRef();
 const current=data&&keyFor(data)===key?data:null;
 const preloaded=useRef(current);
 // Sorting the lower directory should not move the editor or the scroll position.
 const rail=useRef(null);
 useEffect(()=>{
  if(current?.sort==='recommended'&&current?.category==='all'&&current?.page===1&&!current.error){
   rail.current={lang,items:current.highlights};
  }
 },[current,lang]);
 const highlights=category==='all'&&page===1
  ? (current?.highlights?.length ? current.highlights : (rail.current?.lang===lang?rail.current.items:[]))
  : [];
 useEffect(()=>{
  const mq=window.matchMedia?.('(max-width:700px)');
  if(!mq)return;
  const change=()=>{setSmall(mq.matches);if(mq.matches)setVisible(v=>Math.max(6,v));};
  mq.addEventListener?.('change',change);
  return ()=>mq.removeEventListener?.('change',change);
 },[]);
 useEffect(()=>{
  const request=new AbortController();
  pending.current=request;
  const stop=()=>request.abort();
  if(!enabled){preloaded.current=null;return stop;}
  setVisible(6);
  const params={kind,lang,category,page,sort};
  if(preloaded.current&&keyFor(preloaded.current)===key&&!attempt){
   preloaded.current=null;return stop;
  }
  preloaded.current=null;
  setData(null);
  read(params,request.signal).then(value=>{
   if(!request.signal.aborted)setData(value);
  }).catch(()=>{
   if(!request.signal.aborted)setData({...params,templates:[],error:true});
  });
  return stop;
 },[enabled,kind,lang,category,page,sort,key,attempt]);

 const list=current?.templates||[];
 const nextPage=(current?.lastPage||page)+1;
 const reveal=small&&list.length>visible;
 function choose(next){
  if(next===sort)return;
  if(page>1)navigate('/'+lang+'/'+slug(kind,category),{state:{preserveScroll:true}});
  setSort(next);
 }
 async function more(event){
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  if(!current||current.loading)return;
  if(reveal){setVisible(v=>v+6);return;}
  if(!current.hasNext)return;
  const request=pending.current;
  if(!request||request.signal.aborted||request.busy)return;
  request.busy=true;
  setData({...current,loading:true,error:false});
  try{
   const next=await read({kind,lang,category,page:nextPage,sort},request.signal);
   if(request.signal.aborted)return;
   const unique=new Map(list.map(r=>[r.id,r]));
   next.templates.forEach(r=>unique.set(r.id,r));
   setData({...current,templates:[...unique.values()],lastPage:nextPage,hasNext:next.hasNext,error:false,loading:false});
   setVisible(v=>small?v+6:unique.size);
  }catch{if(!request.signal.aborted)setData({...current,error:true,loading:false});}
  finally{request.busy=false;}
 }
 return {kind,lang,category,page,sort,choose,isAdmin,loading:!current||current.loading,error:current?.error,
  templates:small?list.slice(0,visible):list,highlights,hasNext:current?.hasNext,
  more,reveal,nextPage,retry:()=>retry(x=>x+1)};
}

export function recordSelection(kind,id,isAdmin){
 if(isAdmin)return;
 try{
  const key='opg-choice:'+kind+':'+id;
  if(sessionStorage.getItem(key))return;
  sessionStorage.setItem(key,'1');
  fetch('/api/template-selection',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({kind,id}),keepalive:true,credentials:'omit'}).catch(()=>{});
 }catch{}
}

function Card({row,d,rank}){
 const {lang,kind,isAdmin}=d;
 const path=kind==='tier'?'/tier-list/create/':'/mytop9/templates/';
 return <Link to={'/'+lang+path+row.id} className="opg-card" title={row.title}
  onClick={()=>recordSelection(kind,row.id,isAdmin)}>
  <div className="opg-art">
   {row.thumbnail?<MediaRenderer url={row.thumbnail} alt="" playable={false} loading="lazy"
    deferUntilVisible viewportMargin="0px" style={{width:'100%',height:'100%',objectFit:'cover',objectPosition:'center 30%'}}/>:<span aria-hidden="true">▦</span>}
   {rank&&<b className="opg-rank">{rank}</b>}
  </div>
  <strong><span>{row.title}</span></strong>
 </Link>;
}
export function Highlights({d}){
 const ref=useRef(null);
 const {kind,lang,highlights}=d;
 if(!highlights.length)return null;
 const ui=copy[lang]||copy.en;
 const move=dir=>{
  const el=ref.current;
  const n=window.matchMedia?.('(max-width:700px)').matches?2:4;
  const step=(el.firstElementChild.offsetWidth+12)*n;
  el.scrollBy({left:(lang==='ar'?-dir:dir)*step,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 };
 return <section className={'opg-catalog opg-hot opg-'+kind} aria-labelledby="opg-trending">
  <h2 id="opg-trending">{(labels[lang]||labels.en)[kind==='tier'?3:4]}</h2>
  <div className="opg-rail">
   <button type="button" aria-label={ui.back} onClick={()=>move(-1)}>{lang==='ar'?'›':'‹'}</button>
   <div className="opg-track" ref={ref}>{highlights.map((row,i)=><Card d={d} key={row.id} row={row} rank={i+1}/>)}</div>
   <button type="button" aria-label={ui.more} onClick={()=>move(1)}>{lang==='ar'?'‹':'›'}</button>
  </div>
 </section>;
}
export function TemplateDirectory({d}){
 const {kind,lang,category,page,templates,sort,hasNext,reveal,error,loading}=d;
 const ui=copy[lang]||copy.en,words=labels[lang]||labels.en;
 const link=n=>'/'+lang+'/'+slug(kind,category,n);
 const moreText=loading?ui.loading:error?ui.retry:ui.more;
 return <div className={'opg-catalog opg-'+kind}>
  <div className="opg-tabs" role="group" aria-label={words[kind==='tier'?5:6]}>
   {sorts.map((value,i)=><button type="button" key={value} aria-pressed={sort===value} onClick={()=>d.choose(value)}>{words[i]}</button>)}
  </div>
  {page>1&&<Link rel="prev" to={link(page-1)}>{ui.back} · {page-1}</Link>}
  <div className="opg-grid" aria-busy={!!loading}>{templates.map(row=><Card d={d} key={row.id} row={row}/>)}</div>
  <div className="opg-controls">
   {!templates.length&&(loading?<span role="status">{ui.loading}</span>:error?<button type="button" onClick={d.retry}>{ui.retry}</button>:<span>{ui.empty}</span>)}
   {(reveal&&!hasNext)||sort!=='recommended'?(reveal||hasNext)&&<button type="button" disabled={loading} onClick={d.more}>{moreText}</button>:
    hasNext&&<Link rel="next" to={link(d.nextPage)} aria-disabled={!!loading} onClick={d.more}>{moreText}</Link>}
  </div>
 </div>;
}

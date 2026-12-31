import React,{useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import MediaRenderer from '../MediaRenderer';
import copy from '../topNine/copy.json';
import labels from './labels.json';
import {slug,directorySorts} from './order';
import './TemplateDirectory.css';

const cache=new Map();
const keyFor=({kind,lang,category,page,sort})=>[kind,lang,category,page,sort].join(':');
function initial(key){
 const stored=cache.get(key);
 if(stored)return stored.expires>Date.now()?stored.data:null;
 try{
  const data=JSON.parse(document.getElementById('opg-template-data')?.textContent||'null');
  // A cached v3 shell may still contain two disjoint lists. Refresh it once.
  if(data&&keyFor(data)===key&&Array.isArray(data.templates)&&(data.sort==='recommended'||!data.highlights?.length)){
   cache.set(key,{data,expires:Date.now()+60000});return data;
  }
 }catch{}
 return null;
}
async function read(params,signal){
 const key=keyFor(params);
 const prior=cache.get(key);
 if(prior?.expires>Date.now())return prior.data;
 const res=await fetch('/api/template-directory?'+new URLSearchParams({...params,v:'5'}),{signal});
 if(!res.ok)throw Error('Template request failed');
 const data=await res.json();
 if(keyFor(data)!==key||!Array.isArray(data.templates))throw Error('Invalid template response');
 if(cache.size>=24)cache.delete(cache.keys().next().value);
 cache.set(key,{data,expires:Date.now()+(data.partial?10000:60000)});
 return data;
}

// Match the 6 / 4 / 2 columns in TemplateDirectory.css without changing
// the canonical server pages or the twelve-card highlights carousel.
const ROWS_PER_BATCH=4;
function batchSize(){
 const columns=window.matchMedia?.('(max-width:700px)').matches?2:
  window.matchMedia?.('(max-width:1100px)').matches?4:6;
 return columns*ROWS_PER_BATCH;
}
export function useDirectory(kind,lang,category,page,enabled){
 const navigate=useNavigate();
 const defaultSort=directorySorts(kind,category)[0];
 const [choice,setSort]=useState(null);
 const sort=choice?.category===category?choice.value:defaultSort;
 const key=keyFor({kind,lang,category,page,sort});
 const [data,setData]=useState(()=>enabled?initial(key):null);
 const [attempt,retry]=useState(0);
 const [batch,setBatch]=useState(batchSize);
 const [visible,setVisible]=useState(0);
 const current=data&&keyFor(data)===key?data:null;
 const featured=React.useMemo(()=>current?.sort==='recommended'?current.highlights||[]:
  current?.templates.filter(row=>row.featured)||[],[current]);
 const preloaded=useRef(current);
 // Sorting the lower directory should not move the editor or the scroll position.
 const rail=useRef(null);
 useEffect(()=>{
  if(current?.sort===defaultSort&&current?.category==='all'&&current?.page===1&&!current.error){
   rail.current={lang,items:featured};
  }
 },[current,lang,featured,defaultSort]);
 const highlights=category==='all'&&page===1
  ? (current?.sort===defaultSort&&!current.error ? featured : (rail.current?.lang===lang?rail.current.items:[]))
  : [];
 useEffect(()=>{
  const queries=['(max-width:700px)','(max-width:1100px)'].map(q=>window.matchMedia?.(q));
  const change=()=>setBatch(batchSize());
  queries.forEach(q=>q?.addEventListener?.('change',change));
  return ()=>queries.forEach(q=>q?.removeEventListener?.('change',change));
 },[]);
 useEffect(()=>{
  const request=new AbortController();
  const stop=()=>request.abort();
  if(!enabled){preloaded.current=null;return stop;}
  setVisible(0);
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
 // Show the next batch from the initial HTML before requesting another page.
 const shown=Math.max(batch,visible);
 const reveal=list.length>shown;
 // The first popular response already has up to 24 cards. Only read a
 // continuation when the requested rows actually cross a server page.
 const filling=!!(enabled&&current?.hasNext&&!current.error&&list.length<shown);
 useEffect(()=>{
  if(!filling)return;
  const request=new AbortController();
  read({kind,lang,category,page:nextPage,sort},request.signal).then(next=>{
   if(request.signal.aborted)return;
   const unique=new Map(current.templates.map(row=>[row.id,row]));
   next.templates.forEach(row=>unique.set(row.id,row));
   if(next.hasNext&&unique.size===current.templates.length)throw Error("Repeated template page");
   setData({...current,templates:[...unique.values()],lastPage:nextPage,hasNext:next.hasNext,error:false});
  }).catch(()=>{
   if(!request.signal.aborted)setData({...current,error:true});
  });
  return ()=>request.abort();
 },[filling,current,kind,lang,category,nextPage,sort]);
 function choose(next){
  if(next===sort)return;
  if(page>1)navigate('/'+lang+'/'+slug(kind,category),{state:{preserveScroll:true}});
  setSort({category,value:next});
 }
 function more(event){
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  if(!current||filling)return;
  if(current.error){setData({...current,error:false});return;}
  if(reveal||current.hasNext)setVisible(shown+batch);
 }
 return {kind,lang,category,page,pages:current?.pages,sort,choose,loading:!current||filling,error:current?.error,
  templates:list.slice(0,shown),loaded:list,highlights,hasNext:current?.hasNext,
  pendingCards:enabled&&!current?batch:0,
  pendingHighlights:enabled&&!current&&category==='all'&&page===1&&sort===defaultSort&&!highlights.length,
  more,reveal,nextPage,retry:()=>retry(x=>x+1)};
}

function Card({row,d,rank,folded=false}){
 const {lang,kind}=d;
 const path=kind==='tier'?'/tier-list/create/':'/mytop9/templates/';
 return <Link to={'/'+lang+path+row.id} hidden={folded} className={folded?undefined:"opg-card"} title={row.title}>
  {!folded&&<div className="opg-art">
   {row.thumbnail?<MediaRenderer url={row.thumbnail} alt="" playable={false} loading="lazy"
    deferUntilVisible viewportMargin="0px" style={{width:'100%',height:'100%',objectFit:'cover',objectPosition:'center 30%'}}/>:<span aria-hidden="true">▦</span>}
   {rank&&<b className="opg-rank">{rank}</b>}
  </div>}
  <strong><span>{row.title}</span></strong>
 </Link>;
}
function PendingCards({count}){
 return Array.from({length:count},(_,i)=>
  <div key={i} className="opg-card opg-placeholder" aria-hidden="true"><div className="opg-art"/><strong/></div>
 );
}
export function Highlights({d}){
 const ref=useRef(null);
 const {kind,lang,highlights,pendingHighlights}=d;
 if(!highlights.length&&!pendingHighlights)return null;
 const ui=copy[lang]||copy.en;
 const move=dir=>{
  const el=ref.current;
  const n=window.matchMedia?.('(max-width:700px)').matches?2:4;
  const step=(el.firstElementChild.offsetWidth+12)*n;
  el.scrollBy({left:(lang==='ar'?-dir:dir)*step,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 };
 return <section className={'opg-catalog opg-hot opg-'+kind} aria-labelledby="opg-trending">
  <h2 id="opg-trending">{(labels[lang]||labels.en)[kind==='tier'?'hotTier':'hotNine']}</h2>
  <div className="opg-rail" aria-busy={pendingHighlights}>
   <button type="button" disabled={pendingHighlights} aria-label={ui.back} onClick={()=>move(-1)}>{lang==='ar'?'›':'‹'}</button>
   <div className="opg-track" ref={ref}>
    {pendingHighlights?<PendingCards count={4}/>:highlights.map((row,i)=><Card d={d} key={row.id} row={row} rank={i+1}/>)}
   </div>
   <button type="button" disabled={pendingHighlights} aria-label={ui.more} onClick={()=>move(1)}>{lang==='ar'?'‹':'›'}</button>
  </div>
 </section>;
}
export function TemplateDirectory({d}){
 const {kind,lang,category,page,templates,loaded,sort,hasNext,reveal,error,loading}=d;
 const ui=copy[lang]||copy.en,words=labels[lang]||labels.en;
 const sorts=directorySorts(kind,category);
 const link=n=>'/'+lang+'/'+slug(kind,category,n);
 const moreText=loading?ui.loading:error?ui.retry:ui.more;
 return <div className={'opg-catalog opg-'+kind}>
  <div className="opg-tabs" role="group" aria-label={words[kind]}>
   {sorts.map(value=><button type="button" key={value} aria-pressed={sort===value} onClick={()=>d.choose(value)}>{words[value]}</button>)}
  </div>
  {page>1&&<Link rel="prev" to={link(page-1)}>{ui.back} · {page-1}</Link>}
  <div className="opg-grid" aria-busy={!!loading}>
   {d.pendingCards>0&&<PendingCards count={d.pendingCards}/>}
   {/* Keep the loaded links in order. More reveals them without mounting media early. */}
   {loaded.map((row,i)=><Card d={d} key={row.id} row={row} folded={i>=templates.length}/>)}
  </div>
  <div className="opg-controls">
   {!templates.length&&(loading?<span role="status">{ui.loading}</span>:error?<button type="button" onClick={d.retry}>{ui.retry}</button>:<span>{ui.empty}</span>)}
   {(reveal&&!hasNext)||sort!==sorts[0]?(reveal||hasNext)&&<button type="button" disabled={loading} onClick={d.more}>{moreText}</button>:
    hasNext&&<Link rel="next" to={link(d.nextPage)} aria-disabled={!!loading} onClick={d.more}>{moreText}</Link>}
  </div>
  {sort===sorts[0]&&d.pages>1&&d.pages<=100&&<details className="opg-pages">
    <summary>{words[kind]} · <bdi>1–{d.pages}</bdi></summary>
    <nav aria-label={words[kind]}>
      {Array.from({length:d.pages},(_,i)=>i+1).map(n=>n===page
       ? <span key={n} aria-current="page">{n}</span>
       : <Link key={n} to={link(n)}>{n}</Link>)}
    </nav>
  </details>}
 </div>;
}

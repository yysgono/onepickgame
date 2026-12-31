import { graphicProps } from "../utils/renderAssets";
import React,{useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import Link from '../ads/EntryLink';
import {Navigate,useLocation,useParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import Seo from '../seo/Seo';
import homeCopy from '../seo/siteHomeCopy.json';
import home from '../seo/platformModes';
import paths from '../seo/sitePaths';
import languages from '../utils/siteLanguages.json';
import {getCommunityUi} from './communityUi';
import homeData from '../seo/platformHomeData';

import worldcupContent from '../seo/worldcupCardContent';
import quizCopy from '../seo/quizCardCopy.json';
import MediaRenderer from './MediaRenderer';
import {BoardThumbnail} from './topNine/BoardThumbnail';
import layout from './topNine/collageLayout';
import ToolArt from './randomPick/ToolArt';
import TierCardPreview from './tierList/TierCardPreview';
import QuizCard from './QuizCard';
import {quickRound, resetRoundSession} from '../utils/homeRound';
import createdDate from './platformCreatedDate.json';
import HomeSearch from './HomeSearch';
import ModeIcon from './ModeIcon';
import {launchCards, actions, compact} from '../seo/homeLaunch';
import './PlatformHome.css';
const icons=home.MODES.map(mode=>mode.icon);
function bootstrap(){
  try {return JSON.parse(document.getElementById('platform-home-data')?.textContent || 'null');}
  catch {return null;}
}
const pages = homeData.firstPages(bootstrap());
async function loadPublicPlatformHome(lang, options) {
  const {default: load} = await import('../utils/publicPlatformHome');
  return load(lang, options);
}

// Wait for the card to approach the viewport before mounting the miniature
// images in a ranking or collage, including cards off to the side of a rail.
function DeferredPreview({row, index}) {
 const ref = useRef(null);
 const [visible, setVisible] = useState(() => typeof IntersectionObserver !== 'function');
 useEffect(() => {
   if (visible) return undefined;
   const observer = new IntersectionObserver(entries => {
     if (entries.some(entry => entry.isIntersecting)) {
       setVisible(true);
       observer.disconnect();
     }
   }, {rootMargin:'180px 80px'});
   observer.observe(ref.current);
   return () => observer.disconnect();
 }, [visible]);
 return <div ref={ref} className="platform-card-media">{visible && <Preview row={row} index={index}/>}</div>;
}
function Preview({row,index,priority=false}){
 if(row.tierPreview)return <TierCardPreview item={row.tierPreview}/>;
 if(row.mode)return <ToolArt mode={row.mode}/>;
 if(row.slots)return <div className="platform-collage" dir="ltr">{row.slots.map((slot,i)=><div key={i} className="platform-collage-cell" style={layout.layouts[i]?.style}>{slot&&<BoardThumbnail candidate={slot} index={i}/>}</div>)}<svg viewBox="0 0 100 100" aria-hidden="true"><path d={layout.boundaryPath} vectorEffect="non-scaling-stroke"/></svg></div>;
 if(row.images?.length)return <div className={'platform-duel'+(row.images.length===1?' platform-single':'')}>
  {row.images.map((src,i)=><div className="platform-contender" key={i+':'+src}>
   <MediaRenderer url={src} alt="" playable={false} loading={priority?'eager':'lazy'} fetchPriority={priority?'high':undefined} deferUntilVisible={!priority} style={{width:'100%',height:'100%',objectFit:'cover'}}/>
  </div>)}
  {row.images.length>1&&<img className="platform-vs" {...graphicProps("/ui/vs-badge-v78.webp")} alt="" width="72" height="72"/>}</div>;
 return row.image?<MediaRenderer url={row.image} alt="" playable={false} loading="lazy" deferUntilVisible style={{width:'100%',height:'100%',objectFit:'cover'}}/>:<span className="platform-placeholder" aria-hidden="true">{icons[index]}</span>;
}
function startRound(quick, event) {
 if(quick && !event.defaultPrevented && event.button===0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey)
   resetRoundSession(quick.id,16);
}
function Launch({data,lang}){
 const cards=launchCards(data,lang);
 if(cards.length<2)return null;
 return <section className="launch" aria-labelledby="launch-title">
  <h2 id="launch-title">{actions[lang][0]}</h2>
  <div className="launch-grid">
   {cards.map(card=><Link key={card.kind} className={'launch-card platform-mode-'+card.kind}
       to={card.href} rel={card.quick?'nofollow nosublink':'nosublink'} onClick={e=>startRound(card.quick,e)}>
    <div className="launch-art" dir="ltr">
     {card.images.map((src,i)=><div key={src}>
       <MediaRenderer url={src} alt="" playable={false} loading={card.quick?'eager':'lazy'}
        fetchPriority={card.quick?'high':undefined} style={{width:'100%',height:'100%',objectFit:'cover'}}/>
     </div>)}
     {card.quick && card.images.length===2 && <span aria-hidden="true">VS</span>}
    </div>
    <div className="launch-body">
     <span className="launch-kind"><ModeIcon kind={card.kind}/>{card.title}</span>
     <strong title={card.label}><bdi>{card.label}</bdi></strong>
     <span className="launch-action">{card.action}<span aria-hidden="true">{lang==='ar'?'←':'→'}</span></span>
    </div>
   </Link>)}
  </div>
 </section>;
}
function Card({row,group,index,copy,lang,priority}){
 if(group.kind==='quiz')return <QuizCard rel="nosublink" className="platform-card platform-card--quiz" href={row.href} title={row.label} image={row.image} questionCount={row.questionCount} plays={row.plays} copy={quizCopy[lang]||quizCopy.en}/>;
 const content=<>{row.slots || row.tierPreview ? <DeferredPreview row={row} index={index}/> : <div className="platform-card-media"><Preview row={row} index={index} priority={priority}/></div>}<strong title={row.label}><span>{row.label}</span></strong></>;
 if(group.kind==='worldcup'){
  const quick=quickRound(row,lang);
  const meta=worldcupContent.COPY[lang]||worldcupContent.COPY.en;
  return <article className="platform-card platform-card--worldcup" style={{'--card-accent':row.accent||'#F97316'}}><Link className="platform-card-link" to={row.href} rel="nosublink">{content}<p className="platform-card-candidates"><span>{row.description}</span></p><div className="platform-card-meta"><span>👤 {meta.candidates} <strong>{new Intl.NumberFormat(lang).format(row.candidateCount||0)}</strong></span><span>▶ {meta.plays} <strong>{new Intl.NumberFormat(lang).format(row.plays||0)}</strong></span><span>🕒 {createdDate[lang]||createdDate.en} <strong>{worldcupContent.formatDate(row.date)}</strong></span></div></Link><Link className="platform-card-start" to={quick?.href || row.href} rel={quick?"nofollow nosublink":"nosublink"} onClick={event=>startRound(quick,event)}>{quick?.start || copy.start}</Link>
    {quick && <Link className="platform-round-choice" to={row.href} rel="nosublink">{quick.choose}</Link>}</article>;
 }
 return <Link className={'platform-card platform-card--'+group.kind} to={row.href} rel="nosublink">{content}</Link>;
}
function MorePicks({group,lang,data}) {
 const links=home.extraLinks(group,lang,data);
 if(!links.length)return null;
 return <div className="platform-extra"><strong>{home.pickHeadings[lang]}</strong>
  {links.map(row=><Link key={row.href} rel="nosublink" to={row.href}><bdi>{row.label}</bdi></Link>)}
 </div>;
}
function FeaturedLinks({group, lang, recent, ninePicks}) {
 const {heading, links, preview} = home.homeLinks(group, lang, recent, ninePicks);
 if (!links.length) return null;
 if (preview) return <div className="platform-nine-picks">
  <h3>{heading}</h3>
  <div>{links.map(row=><Link key={row.href} to={row.href} rel="nosublink" title={row.label}>
   {row.image?<img src={row.image} alt="" loading="lazy" onError={e=>{e.currentTarget.hidden=true;}}/>:<span aria-hidden="true">▦</span>}
   <bdi>{row.label}</bdi>
  </Link>)}</div>
 </div>;
 return <div className="platform-templates"><strong>{heading}</strong>
  {links.map(row => <Link key={row.href} to={row.href} rel="nosublink">{row.label}</Link>)}
 </div>;
}
function CardRail({group,index,copy,lang,current,onLoadMore,paging,pageError}){
 const [edges,setEdges]=useState({start:true,end:false});
 const measureEdges=useCallback(node=>{
   const x=Math.abs(node.scrollLeft),start=x<=1,end=x+node.clientWidth>=node.scrollWidth-1;
   setEdges(old=>old.start===start&&old.end===end?old:{start,end});
 },[]);
 const track=useRef(null),hasMore=Boolean(group.hasMore),busy=paging||current?.loading;
 const fill=useCallback(()=>{const node=track.current;if(node)measureEdges(node);if(node&&node.clientWidth>0&&node.scrollWidth<=node.clientWidth+1&&hasMore&&!busy&&!pageError)onLoadMore(group.kind);},[hasMore,busy,pageError,onLoadMore,group.kind,measureEdges]);
 useEffect(()=>{
  const node=track.current;if(!node)return undefined;
  const frame=requestAnimationFrame(fill),observer=typeof ResizeObserver==='function'?new ResizeObserver(fill):null;
  observer?.observe(node);window.addEventListener('resize',fill);
  return()=>{cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('resize',fill);};
 },[fill,group.rows.length]);
 const scroll=async direction=>{const node=track.current;if(!node)return;
  if(direction>0&&hasMore&&node.scrollWidth-Math.abs(node.scrollLeft)-node.clientWidth<node.clientWidth){await onLoadMore(group.kind);requestAnimationFrame(()=>node.scrollBy({left:(lang==='ar'?-1:1)*node.clientWidth,behavior:'smooth'}));}
  else node.scrollBy({left:direction*(lang==='ar'?-1:1)*node.clientWidth,behavior:'smooth'});
 };
 const onScroll=()=>{const node=track.current;if(node)measureEdges(node);if(node&&hasMore&&!busy&&!pageError&&node.scrollWidth-Math.abs(node.scrollLeft)-node.clientWidth<=2)onLoadMore(group.kind);};
 return <><div className="platform-rail"><button className="platform-rail-arrow" type="button" aria-label={copy.titles[index]+' ←'} disabled={edges.start} onClick={()=>scroll(-1)}>{lang==='ar'?'›':'‹'}</button><div className="platform-cards" ref={track} onScroll={onScroll} aria-busy={!current||current.loading||paging}>{group.rows.length?group.rows.map((row,position)=><Card priority={group.kind==='worldcup'&&position===0} row={row} group={group} index={index} copy={copy} lang={lang} key={row.href}/>):<p role="status">{!current||current.loading||paging?copy.loading:current.error||group.unavailable?copy.failed:copy.empty}</p>}</div><button className="platform-rail-arrow" type="button" aria-label={copy.titles[index]+' →'} disabled={edges.end&&!hasMore} onClick={()=>scroll(1)}>{lang==='ar'?'‹':'›'}</button></div>{paging&&<p className="platform-page-status" role="status">{copy.loading}</p>}{pageError&&<button className="platform-retry" onClick={()=>onLoadMore(group.kind,true)}>{copy.retry}</button>}</>;
}
export default function PlatformHome({language,listingAd=null}){
 const params=useParams(),location=useLocation(),{i18n}=useTranslation(),lang=paths.language(language||params.lang),copy=home.COPY[lang];
 const [retry,setRetry]=useState(null),[state,setState]=useState(()=>{
  const {data,fresh}=pages.read(lang);
  return {lang,data,loading:!fresh||data.groups.some(group=>group.unavailable),error:false};
 });
 const stateRef=useRef(state);stateRef.current=state;
 const jobs=useRef(new Map()),generation=useRef(null);
 // A scroll event can run after the response and before React commits its
 // updated nextOffset. Keep the completed job until the new row is visible.
 useLayoutEffect(()=>{
   for(const [key,job] of jobs.current){
     if(job.done)jobs.current.delete(key);
   }
 },[state]);
 const [paging,setPaging]=useState({}),[pageErrors,setPageErrors]=useState({});
 const query=new URLSearchParams(location.search),legacy=['search','creator','focus'].some(key=>query.has(key));
 useLayoutEffect(()=>{generation.current=Symbol();setPaging({});setPageErrors({});const pending=jobs.current;return()=>{generation.current=null;pending.forEach(job=>job.controller.abort());pending.clear();};},[lang,retry]);
 const loadMore=useCallback((kind,refresh=false)=>{
  const current=stateRef.current,group=current.data?.groups.find(item=>item.kind===kind),key=lang+':'+kind;
  if(current.lang!==lang||current.loading||!group?.hasMore)return Promise.resolve(false);
  if(jobs.current.has(key))return jobs.current.get(key).promise;
  const token=generation.current,offset=group.nextOffset,job={controller:new AbortController(),promise:null};jobs.current.set(key,job);
  setPaging(prev=>({...prev,[key]:true}));setPageErrors(prev=>({...prev,[key]:false}));
  job.promise=(async()=>{
   try{
    const data=await homeData.load({lang,kind,offset,limit:home.LIMIT,fetch,readPublic:loadPublicPlatformHome,signal:job.controller.signal,refresh});
    const next=data.groups.find(item=>item.kind===kind);
    if(next.unavailable||next.hasMore&&next.nextOffset<=offset)throw Error('HOME_PAGE_UNAVAILABLE');
    if(generation.current!==token)return false;
    job.done=true;
    setState(prev=>{
     if(prev.lang!==lang||!prev.data)return prev;
     const existing=prev.data.groups.find(item=>item.kind===kind);if(existing.nextOffset!==offset)return prev;
     const rows=Array.from(new Map(existing.rows.concat(next.rows).map(row=>[row.href,row])).values());
     return {...prev,data:{...prev.data,groups:prev.data.groups.map(item=>item.kind===kind?{...next,rows}:item)}};
    });return true;
   }catch(error){if(generation.current===token&&error.name!=='AbortError')setPageErrors(prev=>({...prev,[key]:true}));return false;}
   finally{if(!job.done&&jobs.current.get(key)===job)jobs.current.delete(key);if(generation.current===token)setPaging(prev=>({...prev,[key]:false}));}
  })();return job.promise;
 },[lang]);
 useEffect(()=>{if(i18n.language!==lang)i18n.changeLanguage(lang);},[lang,i18n]);
 useEffect(()=>{
  if(legacy)return;
  // Restoring a document from history or another tab need not remount React.
  // Check only on return, without a polling timer or a second in-flight fetch.
  const resume=()=>{
   if(!stateRef.current.loading && !pages.read(lang).fresh)setRetry({manual:false});
  };
  const restored=event=>{if(event.persisted)resume();};
  const visible=()=>{if(document.visibilityState==='visible')resume();};
  window.addEventListener('pageshow',restored);
  document.addEventListener('visibilitychange',visible);
  return()=>{
   window.removeEventListener('pageshow',restored);
   document.removeEventListener('visibilitychange',visible);
  };
 },[lang,legacy]);
 useEffect(()=>{
  if(legacy)return;
  const page=pages.read(lang);
  const sameLang=stateRef.current.lang===lang;
  if(page.fresh&&!page.data.groups.some(group=>group.unavailable)){
    if(!sameLang)setState({lang,data:page.data,loading:false,error:false});
    return;
  }
  const previous=sameLang ? stateRef.current.data : page.data;
  const repair=retry?.manual && sameLang && previous?.groups.some(g=>g.unavailable) && previous.groups.some(g=>!g.unavailable);
  const initial=repair ? previous : page.fresh && !retry?.manual ? page.data : null;
  const controller=new AbortController();let live=true;
  setState({lang,data:previous,loading:true,error:false});
  homeData.load({lang,initial,fetch,readPublic:loadPublicPlatformHome,signal:controller.signal,refresh:Boolean(repair || (previous&&!initial))}).then(data=>{
   if(!live)return;
   pages.save(lang,data);
   setState({lang,data:homeData.retainUnavailable(data,previous),loading:false,error:false});
  }).catch(error=>{
   if(live&&error.name!=='AbortError')setState({lang,data:previous,loading:false,error:true});
  });
  return()=>{live=false;controller.abort();};
 },[lang,retry,legacy]);
 if(legacy)return <Navigate replace to={paths.worldcupHome(lang)+location.search+location.hash}/>;
 const current=state.lang===lang?state:null,groups=current?.data?.groups||home.empty(lang).groups;
 return <main className="platform-home" lang={lang} dir={lang==='ar'?'rtl':'ltr'}>
  <Seo lang={lang} indexable={!query.has('q')} title={homeCopy[lang].title} description={homeCopy[lang].description}/>
  <header className="platform-hero">
   <div className="platform-controls">
   <nav className="platform-modes" aria-label={copy.titles.join(', ')}>{groups.map((group,index)=><Link key={group.kind} to={group.href} aria-label={copy.titles[index]} data-short={compact[lang][index]} className={'platform-mode platform-mode-'+group.kind}><span aria-hidden="true"><ModeIcon kind={group.kind}/></span><strong>{copy.titles[index]}</strong></Link>)}</nav>
   <HomeSearch key={lang} lang={lang} popular={current?.data?.popularSearches}/>
   </div></header>
  {!query.get('q')?.trim() && <Launch data={current?.data} lang={lang}/>}
  {groups.map((group,index)=><React.Fragment key={group.kind}>
  {index===1 && listingAd}
  <section className={'platform-section platform-section-'+group.kind} aria-labelledby={'platform-'+group.kind}>
   <div className="platform-section-heading"><h2 id={'platform-'+group.kind}><Link className="platform-section-main-link" to={group.href}><span aria-hidden="true"><ModeIcon kind={group.kind}/> </span>{copy.titles[index]}</Link></h2><Link to={group.href}>{copy.all} <span aria-hidden="true">→</span></Link></div>
   <p className="platform-section-intro">{copy.descriptionLines[index].map((line,i)=><span key={i}>{line}{i<copy.descriptionLines[index].length-1?' ':''}</span>)}</p>
   {group.kind!=='worldcup' && <FeaturedLinks ninePicks={current?.data?.ninePicks} group={group} lang={lang} recent={current?.data?.recentGames}/>}
   <CardRail group={group} index={index} copy={copy} lang={lang} current={current} onLoadMore={loadMore} paging={paging[lang+':'+group.kind]} pageError={pageErrors[lang+':'+group.kind]}/>
   {group.kind==='worldcup' && <FeaturedLinks group={group} lang={lang} recent={current?.data?.recentGames}/>}
   <MorePicks group={group} lang={lang} data={current?.data}/>
   {!current?.loading&&(current?.error||group.unavailable)&&<button className="platform-retry" onClick={()=>setRetry({manual:true})}>{copy.retry}</button>}
  </section>
  </React.Fragment>)}
 <p className="platform-home-heading">{homeCopy[lang].heading}</p>
 <details className="platform-locales">
   <summary>🌐 {getCommunityUi(lang).language}</summary>
   <nav aria-label={getCommunityUi(lang).language}>
    {languages.map(([code,label]) => <a key={code} lang={code} hrefLang={code} dir="auto"
      href={paths.siteHome(code)} aria-current={lang===code?'page':undefined}>{label}</a>)}
   </nav>
  </details>
 </main>;
}

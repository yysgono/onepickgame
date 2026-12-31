import {showSuggestedQuiz} from './quizVisibility';
import contentTitle from '../utils/contentTitle';
import contentCategories from "../utils/contentCategories";
import QuizCard from './QuizCard';
import React,{useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {getQuizPage, getQuizHomeCharts, getRecentCreatedQuizCards} from '../utils/supabaseQuizApi';
import {createQuizListPager} from '../utils/quizListPager';
import COPY from './quizCategoryHomeCopy.json';
import './QuizCategorySections.css';
const CATEGORIES=contentCategories.QUIZ_HOME_CATEGORIES;
const cardWidth = 440;
function columnCount(viewport, width = viewport - 44) {
  return viewport <= 650 ? 2 : Math.max(1, Math.min(40, Math.ceil((width - 24) / (cardWidth + 10) - 0.0001)));
}
// The mounted components consume these same in-flight requests via getCachedQuizList.
export function warmQuizHome(contentLanguage, viewport) {
  const requests = [
    getQuizHomeCharts(contentLanguage),
    getQuizPage({ pageSize: columnCount(viewport), category: CATEGORIES[0], contentLanguage, sort: 'popular', homeOnly: true }),
  ];
  if (viewport >= 800) requests.push(getRecentCreatedQuizCards({ contentLanguage, category: 'all' }));
  return Promise.allSettled(requests);
}
function useColumns(container){
 const read=()=>columnCount(typeof window==='undefined'?1600:window.innerWidth, container.current?.getBoundingClientRect().width || undefined);
 const [columns,setColumns]=useState(read);
 const [mobile,setMobile]=useState(()=>typeof window!=='undefined'&&window.innerWidth<=650);
 useEffect(()=>{const resize=()=>{setColumns(read());setMobile(window.innerWidth<=650);};resize();window.addEventListener('resize',resize);const observer=typeof window.ResizeObserver==='function'?new window.ResizeObserver(resize):null;if(container.current)observer?.observe(container.current);return()=>{window.removeEventListener('resize',resize);observer?.disconnect();};},[container]);
 return {columns,cardWidth,mobile};
}
function CategoryRow({category,index,columns,lang,contentLanguage,sort,copy,c,mobile}){
 const node=useRef(null),pagerRef=useRef(null),[active,setActive]=useState(index===0),[state,setState]=useState(null),[start,setStart]=useState(0);
 const track=useRef(null),[mobileIndex,setMobileIndex]=useState(0);
 const sizeRef=useRef(columns);sizeRef.current=columns;
 useEffect(()=>{if(active)return;const Observer=window.IntersectionObserver;if(!Observer){setActive(true);return;}const observer=new Observer(entries=>{if(entries.some(entry=>entry.isIntersecting)){setActive(true);observer.disconnect();}},{rootMargin:'0px'});if(node.current)observer.observe(node.current);return()=>observer.disconnect();},[active]);
 useEffect(()=>{if(!active)return;let live=true;setState(null);setStart(0);const pager=createQuizListPager({pageSize:sizeRef.current,fetchPage:page=>getQuizPage({...page,category,contentLanguage,sort,homeOnly:true}),onChange:next=>{if(live)setState(next);}});pagerRef.current=pager;pager.loadMore(sizeRef.current);return()=>{live=false;pager.dispose();if(pagerRef.current===pager)pagerRef.current=null;};},[active,category,contentLanguage,sort]);
 useEffect(()=>{if(!active||!pagerRef.current)return;const pager=pagerRef.current,desired=start+columns;pager.setPageSize(Math.max(1,Math.min(columns,desired-pager.snapshot().items.length)));pager.loadMore(desired);},[columns,active]);
 // Keep API offsets in the pager independent of the visible, safe cards.
 // Filtering must never trigger an unbounded scan to fill an automatic rail.
 const items=state?.items.filter(showSuggestedQuiz)||[];
 const hidden=(state?.items.length||0)-items.length;
 const busy=active&&(!state||state.loading),hasNext=start+columns<items.length||Boolean(state?.hasMore);
 useEffect(()=>{if(mobile){setStart(0);setMobileIndex(0);if(track.current)track.current.scrollLeft=0;}},[mobile]);
 function cardStep(el) {
   const width = el.firstElementChild?.getBoundingClientRect().width || el.clientWidth;
   return width + 12;
 }
 function onMobileScroll(event) {
   if (!mobile) return;
   const el = event.currentTarget;
   const offset = Math.abs(el.scrollLeft);
   const remaining = el.scrollWidth - offset - el.clientWidth;
   // At the last snap point the preceding card can still be mostly visible.
   setMobileIndex(remaining < 2 ? Math.max(0, items.length - 1) : Math.round(offset / cardStep(el)));
   if (remaining < el.clientWidth * 0.35 && state?.hasMore && !busy && pagerRef.current) {
     pagerRef.current.setPageSize(2);
     pagerRef.current.loadMore(items.length + hidden + 2);
   }
 }
 function scrollMobile(index) {
   const el = track.current;
   if (!el) return;
   const left = (lang === 'ar' ? -1 : 1) * index * cardStep(el);
   el.scrollTo({left, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
 }
 async function next(){
   const pager=pagerRef.current;
   if(!pager||busy)return;
   const step=mobile?1:columns;
   // A filtered first page can be shorter than the viewport. Advance from
   // the last visible card so the next safe item is never skipped.
   const target=Math.min((mobile?mobileIndex:start)+step,items.length);
   pager.setPageSize(step);
   const loaded=await pager.loadMore(target+step+hidden);
   if(pagerRef.current!==pager || loaded===false || pager.snapshot().items.filter(showSuggestedQuiz).length<=target)return;
   if(mobile)requestAnimationFrame(()=>scrollMobile(target));
   else setStart(target);
 }
 if(active&&state?.initialized&&!busy&&!state.error&&!items.length)return null;
 const categoryTo=`/${lang}/quiz?category=${encodeURIComponent(category)}` + (sort === 'latest' ? '&sort=latest' : '');
 return <section className="quiz-category-row" ref={node} aria-busy={busy}>
 <header><h2><Link to={categoryTo}>{c[category]}</Link></h2><Link className="quiz-category-all" to={categoryTo}>{copy.viewAll} →</Link></header>
 <div className="quiz-category-carousel">
 {items.length>0&&<button type="button" className="quiz-category-arrow quiz-category-arrow-prev" aria-label={copy.previous} disabled={busy||(mobile?mobileIndex===0:start===0)} onClick={()=>mobile?scrollMobile(Math.max(0,mobileIndex-1)):setStart(value=>Math.max(0,value-columns))}>‹</button>}
 <div ref={track} onScroll={onMobileScroll} className="quiz-category-cards" style={{'--quiz-columns':items.length?Math.min(columns,Math.max(1,items.length-start)):columns}}>
 {(mobile?items:items.slice(start,start+columns)).map(q=>{const title=contentTitle.workTitle(q,lang);return <QuizCard quiz={q} lang={lang} key={q.id} href={`/${lang}/quiz/${q.id}`} title={title} image={q.thumbnail_url} questionCount={q.question_count} plays={q.play_count} copy={c}/>;})}
 {!items.length&&(!active||busy)&&Array.from({length:columns},(_,i)=><div key={i} className="quiz-category-placeholder" aria-hidden="true"/>)}
 </div>
 {items.length>0&&<button type="button" className="quiz-category-arrow quiz-category-arrow-next" aria-label={copy.next} disabled={busy||!(mobile?(mobileIndex+1<items.length||state?.hasMore):hasNext)} onClick={next}>›</button>}
 </div>
 {busy&&<p className="quiz-category-status" role="status">{c.loading}</p>}
 {state?.error&&<div className="quiz-category-status" role="alert">{copy.loadFailed} <button type="button" disabled={busy} onClick={()=>pagerRef.current?.loadMore(start+columns+hidden)}>{copy.retry}</button></div>}

 </section>;
}
export default function QuizCategorySections({lang,contentLanguage,sort,c,section='all',afterSecondCategory=null}){
 const container=useRef(null),{columns,cardWidth,mobile}=useColumns(container),[visible,setVisible]=useState(4),copy=COPY[lang]||COPY.en;
 const start = section === 'remaining' ? 1 : 0;
 const end = section === 'first' ? 1 : visible;
 return <div ref={container} className="quiz-category-sections" style={{'--quiz-card-width':`${cardWidth}px`}} dir={lang==='ar'?'rtl':'ltr'}>
   {CATEGORIES.slice(start,end).map((category,index)=>
     <React.Fragment key={`${category}:${contentLanguage}:${sort}`}>
       <CategoryRow index={start+index} {...{category,columns,lang,contentLanguage,sort,copy,c,mobile}}/>
       {start + index === 1 && afterSecondCategory}
     </React.Fragment>)}
   {section !== 'first' && visible<CATEGORIES.length &&
     <button type="button" className="quiz-more-categories" onClick={()=>setVisible(value=>Math.min(CATEGORIES.length,value+2))}>{copy.moreCategories} ↓</button>}
 </div>;
}

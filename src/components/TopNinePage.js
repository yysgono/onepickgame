import {isTopNineTemplateExcluded} from '../utils/topNineSourceMedia';
import {searchLabel} from '../seo/homeSearchTerms';
import GameSearchTerms, {useTypedSearch} from './GameSearchTerms';
import {isPublicStorageImage} from '../utils/originalStorageImageUrl';
import {HomeGuide} from './HomeGuide';
import { startMetric, finishMetric, countAction } from '../utils/gameMetrics';
import boardMedia from './topNine/boardImage';
import sourceReconciliation from './topNine/reconcileSourceCandidates';
import CategoryNav from './topNine/CategoryNav';
import categoryLabels from './topNine/categoryLabels.json';
import {normalizeCategory, templateCategory} from './topNine/categoryGroups';
import useTopNineLiveSearch from '../hooks/useTopNineLiveSearch';
import searchCopy from './topNine/searchCopy.json';
import TemplateDiscovery from './templates/TemplateDiscovery';
import SourceWorldcupCards from './templates/SourceWorldcupCards';
import ResultRecommendations from './recommendations/ResultRecommendations';
import { RecentTopNineLinks } from './ContentDiscoveryLinks';
import {guestPhotoAllowed,guestUploadCopy} from '../utils/guestContentUpload';
import SocialShareButtons from './sharing/SocialShareButtons';
import ImageDownload, {needsImageSavePreview} from './topNine/ImageDownload';
import {saveAuthDraft,readAuthDraft,clearAuthReturn} from './topNine/authDraft';
import registrationCopy from './topNine/registrationCopy.json';
import {createPortal} from 'react-dom';
import {CandidateImageHover,useCandidateImageHover} from './CandidateImageHover';
import {publicCandidateMedia,youtubeThumbnailVideoId} from '../utils/worldcupCandidateMedia';
import collageLayout from './topNine/collageLayout.js';
import CandidateCaption from './topNine/CandidateCaption';
import GuestEditPrompt from './topNine/GuestEditPrompt';
import {getGuestEditSession} from './topNine/guestEditSession';
import {createShortLink} from './topNine/shortLinks';
import {createPrivateCompletionTracker} from './topNine/privateCompletions';
import {TemplateDirectory, Highlights, useDirectory} from './catalog/TemplateDirectory';
import labels from './catalog/labels.json';
import {pageNumber, listSlug, listText} from './topNine/templateListing';
import {recommendationTitle} from './topNine/templateCatalog';
import {templateHeading,templateCategoryLink,templatePageTitle,templatePageIntro,templateChoiceGuide,templateSearchTitle,templateImage,breadcrumbJson} from './topNine/templateIntro';
import CommentBox from './CommentBox';
import {supabase} from '../utils/supabaseClient';
import {boardDescription, boardSearchTitle} from './topNine/boardDescriptionCore';
import {localizedBoardTitle} from './topNine/localizedTitle';
// @refresh reset
import TopNineGame from "./topNine/TopNineGame";
import GameCountSelect from "./topNine/GameCountSelect";
import {createGame,advanceGame as advanceGameState,chooseMore,fillRemaining,activatedPhoto} from "./topNine/game";
import {prepareMemberSlots} from "./topNine/memberImages";
import SiteCandidatePicker from "./topNine/SiteCandidatePicker";
import TopNineIcon from "./TopNineIcon";
import ContentLanguageSelect from "./ContentLanguageSelect";
import React,{useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Link,useNavigate,useLocation,useParams} from 'react-router-dom';
import Seo from '../seo/Seo';
import {templateTitle} from '../utils/templateTitles';
import copy from './topNine/copy.json';
import PublicBoards,{PublishBoard,DeleteBoard,PublicBoardPreview} from './topNine/PublicBoards';
import {categorySourcePage,searchSources,loadSource} from './topNine/api';
import {insertUploadedCandidates,normalizeCandidates,candidateMatches,toggleCandidate,placeCandidate,clearSlot,swapSlots,normalizeZoom,normalizeCaptionPosition,readShared,safeMedia,cropRect,normalizeBoardDesign} from './topNine/core';
import {importFile,mediaFrame,exportPNG,downloadBlob,isVideo} from './topNine/media';
import {draftStore} from './topNine/draft';
import './topNine/topNine.css';
import "../styles/presetCardSizes.css";
const blank=()=>Array(9).fill(null);

// Keep the editable board and its instructions together as one form control group.
// The preview and desktop layout retain the original markup.
function BoardTools({editing,label,children}) {
 const [phone,setPhone]=useState(()=>typeof window!=='undefined' && window.innerWidth<=700);
 useEffect(()=>{
  if(!window.matchMedia)return;
  const mq=window.matchMedia('(max-width: 700px)');
  const sync=()=>setPhone(mq.matches);
  sync();
  if(mq.addEventListener){
   mq.addEventListener('change',sync);
   return ()=>mq.removeEventListener('change',sync);
  }
  mq.addListener(sync);
  return ()=>mq.removeListener(sync);
 },[]);
 if(!editing||!phone)return <>{children}</>;
 return <form className="tn-board-tools" aria-label={label} onSubmit={e=>e.preventDefault()}>
  <fieldset aria-label={label}>{children}</fieldset>
 </form>;
}

const poolLabels={
 ko:'후보',en:'Candidates',ja:'候補',zh:'候选',es:'Opciones',fr:'Choix',vi:'Lựa chọn',
 de:'Auswahl',ru:'Варианты',id:'Pilihan',pt:'Opções',hi:'विकल्प',tr:'Seçenekler',th:'ตัวเลือก',
 ar:'الخيارات',bn:'বিকল্প',it:'Opzioni',pl:'Opcje',nl:'Keuzes',cs:'Možnosti'
};

const CANDIDATE_PAGE_SIZE=12;
function restoreCandidateMedia(candidate){
 const src=safeMedia(candidate?.src);
 return src?{...candidate,src}:null;
}
function Photo({candidate}) {
  const {src} = candidate;
  const [failed, setFailed] = useState(null);
  if (failed === src) return <span className="tn-missing">◇</span>;
  if (isVideo(src)) return <video src={src} draggable={false} muted playsInline preload="metadata" onError={() => setFailed(src)}/>;
  return <img crossOrigin={isPublicStorageImage(src) ? 'anonymous' : undefined}
    src={src} draggable={false} alt="" loading="lazy" decoding="async" onError={() => setFailed(src)}/>;
}
// The sample is local to the heading. It never changes a draft, a play or a saved board.
function SampleBoard({photos, hint}) {
 const [order,setOrder]=useState(()=>Array.from({length:9},(_,i)=>i));
 return <figure className="tn-sample">
  <div className="tn-sample-grid" role="group" aria-label={hint} dir="ltr">
   {order.map((index,slot)=>{
    const photo=photos[index],center=slot===4;
    return <button key={index} type="button" title={photo.name} aria-label={photo.name||String(index+1)}
        aria-pressed={center} aria-disabled={center}
        onClick={()=>{if(!center)setOrder(items=>swapSlots(items,slot,4));}}>
     <Photo candidate={photo}/>
    </button>;
   })}
  </div>
  <figcaption>{hint}</figcaption>
 </figure>;
}
function jumpTo(ref) {
 ref.current?.focus?.({preventScroll:true});
 ref.current?.scrollIntoView?.({block:'start'});
}
function PoolCandidateName({candidate,copy,disabled,onSave}) {
 const [draftName,setDraftName]=useState(null);
 return <input className="tn-pool-name" type="text" value={draftName??candidate.name??''} maxLength={150}
  aria-label={`${copy.edit}: ${candidate.name||copy.choose}`} title={candidate.name}
  disabled={disabled} onChange={event=>setDraftName(event.target.value)}
  onBlur={()=>{if(draftName!==null&&draftName!==candidate.name)onSave(draftName);setDraftName(null);}}
  onKeyDown={event=>{if(event.key==='Enter'&&!event.nativeEvent.isComposing)event.currentTarget.blur();}}/>;
}
function CropPhoto({candidate,frame,index,cardDesign=false}) {
 const ref=useRef();
 const {zoom,x,y}=candidate;
 useEffect(()=>{let live=true;if(!frame)return;const img=new Image();img.onload=()=>{if(!live||!ref.current)return;const ctx=ref.current.getContext('2d');const {width,height}=collageLayout.layouts[index];const w=ref.current.width=600,h=ref.current.height=(cardDesign?600:Math.round(600*height/width));ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(img,...(cardDesign?cropRect(img.naturalWidth,img.naturalHeight,zoom,x,y):collageLayout.cropForSlot(img.naturalWidth,img.naturalHeight,index,zoom,x,y)),0,0,w,h);};img.src=frame;return()=>{live=false;};},[zoom,x,y,frame,index,cardDesign]);
 return <canvas ref={ref} draggable={false} width="400" height="400" role="img" aria-label={candidate.name}/>;
}
function BoardVideo({video,closeLabel,onClose}) {
 const dialog=useRef(null);
 useEffect(()=>{
  dialog.current.showModal();
 },[]);
 return createPortal(<dialog ref={dialog} className="tn-video-dialog" aria-label={video.label} onClose={onClose}>
  <div className="tn-video-header"><strong>{video.label}</strong><button type="button" onClick={()=>dialog.current.close()}>{closeLabel}</button></div>
  <iframe title={video.label} src={'https://www.youtube-nocookie.com/embed/'+video.id+'?autoplay=1&playsinline=1'} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
 </dialog>,document.body);
}
function DesignSample({id}) {
 return <span className="tn-design-sample" aria-hidden="true">
  {collageLayout.layouts.map((cell,i)=><span key={i} style={id==='classic'?cell.style:undefined}/>)}
 </span>;
}
function DesignOptions({lang,design,disabled,onChange}) {
 const t=copy[lang];
 const options=[
  {id:'classic',label:t.classicDesign,detail:t.classicDetail},
  {id:'cards',label:t.cardsDesign,detail:t.cardsDetail}
 ];
 return <div className="tn-design-options" role="group" aria-label={t.designLabel}>
  {options.map(({id,label,detail})=>(
   <button key={id} type="button" className={'tn-design-'+id} aria-label={label} aria-pressed={design===id}
     disabled={disabled} onClick={()=>onChange(id)}>
    <DesignSample id={id}/>
    <span className="tn-design-label">{label}<small>{detail}</small></span>
   </button>
  ))}
 </div>;
}
function YoutubeCandidateForm({lang,disabled,onAdd}) {
 const [link,setLink]=useState(''),[invalid,setInvalid]=useState(false);
 const ko=lang==='ko',label=ko?'유튜브 링크':'YouTube link';
 function submit(event){
  event.preventDefault();
  if(disabled)return;
  const src=publicCandidateMedia(link.trim()),videoId=youtubeThumbnailVideoId(src);
  if(!videoId){setInvalid(true);return;}
  onAdd({id:'youtube:'+videoId+':manual',src,zoom:1,x:50,y:50},videoId);
  setLink('');
  setInvalid(false);
 }
 return <form className="tn-youtube-form" onSubmit={submit}>
  <div>
   <input type="text" inputMode="url" aria-label={label} placeholder={label} value={link} maxLength={2048} disabled={disabled} aria-invalid={invalid} onChange={event=>{setLink(event.target.value);setInvalid(false);}} />
   <button type="submit" disabled={disabled||!link.trim()}>{ko?'영상 추가':'Add video'}</button>
  </div>
  {invalid&&<p role="alert">{ko?'유튜브 영상 링크를 입력해 주세요.':'Enter a valid YouTube video link.'}</p>}
 </form>;
}
export default function TopNinePage({publicBoard=null,publicId='',templateSource=null,onHome,canEdit=false,listingAd=null}={}){
 const {lang:routeLang}=useParams(),location=useLocation(),navigate=useNavigate();const lang=copy[routeLang]?routeLang:'en',t=copy[lang];
 const candidateNameOrder=useMemo(()=>new Intl.Collator(lang,{numeric:true,sensitivity:'base'}),[lang]);
 const requestedCategory=normalizeCategory(new URLSearchParams(location.search).get('category'));
 const activeCategory=Object.prototype.hasOwnProperty.call(categoryLabels.en,requestedCategory)?requestedCategory:'all';
 const page = pageNumber(new URLSearchParams(location.search).get('page')) || 1;
 const fetchCategorySources=useCallback((term,offset,options)=>{
   const lookup=searchLabel(term,lang);
   const request={...options,lang};
   return activeCategory==='all'?searchSources(lookup,offset,request):categorySourcePage(activeCategory,lookup,offset,request);
 },[activeCategory,lang]);
 const registration=registrationCopy[lang]||registrationCopy.en;
 const [titleIsCustom,setTitleIsCustom]=useState(publicBoard?.titleIsCustom===true);
 const [uploadGate,setUploadGate]=useState(false),[authSaving,setAuthSaving]=useState(false),[authSaveError,setAuthSaveError]=useState(false);
 const restoredAuth=useRef(false);
 const shared=useMemo(()=>publicBoard||readShared(location.hash),[publicBoard,location.hash]);
 const [rankPreference,setShowRanks]=useState(shared?.showRanks===true);
 const [sitePicker,setSitePicker]=useState(false),[galleryTick]=useState(0),[stage,setStage]=useState(shared?'preview':templateSource?'pick':'home'),[slots,setSlots]=useState(shared?.slots||blank),[title,setTitle]=useState(shared?.title||(templateSource?templatePageTitle(templateSource,lang):'')),[baseTitle,setBaseTitle]=useState(shared?null:templateSource?templatePageTitle(templateSource,lang):''),[namePreference,setNames]=useState(shared?.names??null);
 const [design,setDesign]=useState(()=>normalizeBoardDesign(shared?.design));
 const cardDesign=design==='cards';
 const showRanks=cardDesign&&rankPreference;
 const CardSection=cardDesign?'div':React.Fragment;
 const names=namePreference??cardDesign;
 const templatePool=useMemo(()=>templateSource?normalizeCandidates(templateSource.data):[],[templateSource]);
 // Match the initial editor and server gallery. Skip videos, never fetch an extra page.
 const sample=useMemo(()=>{
  const first=templatePool.slice().sort((a,b)=>candidateNameOrder.compare(a.name,b.name)).slice(0,12);
  return [...new Map(first.filter(c=>!isVideo(c.src)).map(c=>[c.src,c])).values()].slice(0,9);
 },[templatePool,candidateNameOrder]);
 const [candidates,setCandidates]=useState(()=>!shared?templatePool:[]),[query,setQuery]=useState(''),[searchComposing,setSearchComposing]=useState(false),[candidateQuery,setCandidateQuery]=useState(''),[limit,setLimit]=useState(CANDIDATE_PAGE_SIZE);
 const listing = useDirectory('nine',lang,activeCategory,page,stage==='home');
 const templates = listing.templates;
 const sourceSearch=useTopNineLiveSearch(query,fetchCategorySources,{enabled:stage==='home',composing:searchComposing});
 // Keep the raw page length and offset for the search hook's next page.
 const sources=useMemo(()=>sourceSearch.rows.filter(row=>!isTopNineTemplateExcluded(row.id)),[sourceSearch.rows]);
 const searched=Boolean(sourceSearch.term),moreSources=sourceSearch.more,searchText=searchCopy[lang]||searchCopy.en;
 const noteSearch = useTypedSearch(lang, 'nine',
   stage === 'home' && !sourceSearch.pending && !sourceSearch.error && sources.length ? sourceSearch.term : ''
 );
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[focus,setFocus]=useState(null),[draft,setDraft]=useState(null),[draftError,setDraftError]=useState(false),[shareURL,setShareURL]=useState('');
 const [editRequest,setEditRequest]=useState(null),[draftNotice,setDraftNotice]=useState(''),[draftBusy,setDraftBusy]=useState(false),[noticeTick,setNoticeTick]=useState(0);
 const shareNoticeRef=useRef(null),shareInputRef=useRef(null);
 const [copyStatus,setCopyStatus]=useState('');
 useEffect(()=>{setCopyStatus('');},[shareURL]);
 useEffect(()=>{setShareURL('');},[slots,title,names,lang,design]);
 const [shareNotice,setShareNotice]=useState(''),[quietOperation,setQuietOperation]=useState(false);
 const [frames,setFrames]=useState({}),[frameRetry,setFrameRetry]=useState(0),[game,setGame]=useState(null),[history,setHistory]=useState([]),[gameCount,setGameCount]=useState('54');
 const privateCompletionTracker=useMemo(()=>createPrivateCompletionTracker(supabase),[]);
 const dragItem=useRef(null),uploadTarget=useRef(null),fileRef=useRef(),poolRef=useRef(),poolListRef=useRef(),lock=useRef(false),operation=useRef(0),alive=useRef(true),draftReady=useRef(false),frameJobs=useRef(new Map());
 const [dropCell,setDropCell]=useState(null);
 useEffect(()=>{if(shareNotice)shareNoticeRef.current?.scrollIntoView?.({block:'nearest',behavior:'smooth'});},[noticeTick,shareNotice]);
 function showShareNotice(text){setShareNotice(text===t.localShare?t.uploadShareRestriction:text);if(text)setNoticeTick(n=>n+1);}
 useEffect(()=>{const clear=()=>{setDropCell(null);dragItem.current=null;document.body.classList.remove("tn-internal-drag");};window.addEventListener("drop",clear);window.addEventListener("dragend",clear);window.addEventListener("blur",clear);return()=>{window.removeEventListener("drop",clear);window.removeEventListener("dragend",clear);window.removeEventListener("blur",clear);document.body.classList.remove("tn-internal-drag");};},[]);
 const [editingId,setEditingId]=useState(publicId);
 const savedBoard=useRef(publicBoard?JSON.stringify({slots:publicBoard.slots,title:publicBoard.title,titleIsCustom:publicBoard.titleIsCustom===true,names:publicBoard.names,design:normalizeBoardDesign(publicBoard.design),showRanks:publicBoard.design==='cards'&&publicBoard.showRanks===true,sourceIds:publicBoard.sourceIds||[],category:publicBoard.category||''}):null);
 const [templatePoolLoaded,setTemplatePoolLoaded]=useState(!!templateSource&&!shared);
 const [previewNames,setPreviewNames]=useState(null);
 const [previewVideo,setPreviewVideo]=useState(null);
 const photoHover=useCandidateImageHover(stage);
 const [category,setCategory]=useState(() => publicBoard?.category || (templateSource && !shared ? templateCategory(templateSource) : ''));
 const [sourceIds,setSourceIds]=useState(publicBoard?.sourceIds||(templateSource&&!shared?[templateSource.id]:[]));
 const restoredSources=useRef(new Set(templateSource&&!shared?[templateSource.id]:[])),poolWasReset=useRef(false);
 const poolPosition=useRef(null);
 function rememberPoolPosition(excludedId){
  const list=poolListRef.current;if(!list)return;
  const top=list.getBoundingClientRect().top;
  const anchor=[...list.querySelectorAll('[data-candidate-id]')].find(node=>node.dataset.candidateId!==String(excludedId)&&node.getBoundingClientRect().bottom>top);
  poolPosition.current={scrollTop:list.scrollTop,anchorId:anchor?.dataset.candidateId,offset:anchor?anchor.getBoundingClientRect().top-top:0};
 }
 useLayoutEffect(()=>{
  const position=poolPosition.current,list=poolListRef.current;poolPosition.current=null;
  if(!position||!list)return;
  const anchor=[...list.querySelectorAll('[data-candidate-id]')].find(node=>node.dataset.candidateId===position.anchorId);
  list.scrollTop=anchor?list.scrollTop+anchor.getBoundingClientRect().top-list.getBoundingClientRect().top-position.offset:position.scrollTop;
 },[slots]);
 const previousTap=useRef(null),previousSlotTap=useRef(null);
 useEffect(()=>{
  previousTap.current=null;previousSlotTap.current=null;
  if(stage!=='home' && window.scrollY)window.scrollTo({top:0,behavior:'instant'});
 },[stage]);
 const languageRef=useRef(lang);languageRef.current=lang;
 const count=slots.filter(Boolean).length;
 const creation = useRef(null);
 const lastCount = useRef(count);
 useEffect(() => {
  const previous = lastCount.current;
  lastCount.current = count;
  if (shared || publicId || editingId || stage === 'preview') return;
  if (!creation.current && (stage === 'game' || count > previous)) {
   creation.current = startMetric('nine');
  }
  if (count === 9) finishMetric(creation.current);
 }, [count, stage, shared, publicId, editingId]);
 useEffect(()=>{setMessage('');setShareNotice('');},[lang]);
 // Candidates are available in the first render; category lookup must not delay picking.
 useEffect(()=>{
  if(!templateSource||shared||templateSource.template_category !== undefined)return undefined;
  let live=true;
  supabase.from('top_nine_template_categories').select('category').eq('source_worldcup_id',templateSource.id).maybeSingle()
   .then(({data,error})=>{if(live&&!error&&!restoredAuth.current&&data?.category)setCategory(normalizeCategory(data.category));}).catch(()=>{});
  return()=>{live=false;};
 },[templateSource,shared]);
 useEffect(()=>{
  if(location.state?.contentHome!=='top-nine'||location.hash)return;
  operation.current++;lock.current=false;setBusy(false);setStage('home');setFocus(null);
  setSitePicker(false);setGame(null);setHistory([]);setMessage('');setShareURL('');dragItem.current=null;
 },[location.key,location.hash,location.state]);
 useEffect(()=>{if(poolListRef.current)poolListRef.current.scrollTop=0;},[candidateQuery]);
 useEffect(()=>{alive.current=true;Promise.all([draftStore(),readAuthDraft(location.search)]).then(([d,authDraft])=>{if(!alive.current)return;if(authDraft&&!publicId&&!shared){restoredAuth.current=true;setDraft(authDraft);resume(authDraft);clearAuthReturn();navigate(location.pathname,{replace:true});setDraftNotice(t.draftLoaded);return;}if(d?.v===1)setDraft(d);if(publicBoard&&canEdit&&new URLSearchParams(location.search).get('edit')==='1')requestEdit(d?.v===1?d:null);}).catch(()=>{if(alive.current&&publicBoard&&canEdit&&new URLSearchParams(location.search).get('edit')==='1')requestEdit(null);}).finally(()=>{draftReady.current=true;});return()=>{alive.current=false;operation.current++;};},[]);
 useEffect(()=>{if(!shared)return;setSlots(shared.slots);setTitle(shared.title);setTitleIsCustom(publicBoard?.titleIsCustom===true);setBaseTitle(publicBoard?.titleIsCustom===true?null:shared.title);setNames(shared.names);setShowRanks(shared.showRanks===true);setDesign(normalizeBoardDesign(shared.design));setStage('preview');setFocus(null);setShareURL('');},[shared]);
 useEffect(()=>{
  if(stage==='home'||stage==='choose'||(templateSource&&!templatePoolLoaded&&!count&&!candidates.length)||!draftReady.current||shared)return;
  const timer=setTimeout(()=>draftStore({v:1,boardId:editingId,slots,title,titleIsCustom,baseTitle,names,design,showRanks,candidates,sourceIds,category},true).catch(()=>{if(alive.current)setDraftError(true);}),600);
  return()=>clearTimeout(timer);
 },[slots,title,titleIsCustom,baseTitle,names,design,showRanks,candidates,sourceIds,category,editingId,stage,shared,templatePoolLoaded,templateSource,count]);
 useEffect(() => {
  const jobs = frameJobs.current;
  const selected = new Set(slots.filter(Boolean).map(candidate => candidate.src));
  for (const src of selected) {
    if (jobs.has(src)) continue;
    const preview = Array.from(poolListRef.current?.querySelectorAll('img') || [])
      .find(image => image.src === src && image.complete && image.naturalWidth);
    const task = mediaFrame(src, preview);
    jobs.set(src, task);
    const record = result => {
      if (alive.current && jobs.get(src) === task) {
        setFrames(previous => ({...previous, [src]: result}));
      }
    };
    task.then(frame => record({frame}), () => record({error:true}));
  }
  // Keep the nine current photos plus a small history for swaps and undo.
  if (jobs.size > 18) {
    for (const src of jobs.keys()) {
      if (!selected.has(src)) jobs.delete(src);
      if (jobs.size <= 18) break;
    }
    const retained = new Set(jobs.keys());
    setFrames(previous => Object.fromEntries(Object.entries(previous).filter(([src]) => retained.has(src))));
  }
 }, [slots, frameRetry]);
 useEffect(()=>{setShareURL('');setShareNotice('');},[slots,title,titleIsCustom,names,design,showRanks]);
 useEffect(()=>{
  const id=new URLSearchParams(location.search).get('template');
  if(shared||publicId||!id||isTopNineTemplateExcluded(id)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return;
  navigate('/'+lang+'/mytop9/templates/'+id,{replace:true});return;

 },[location.search,shared,publicId]);

 async function work(fn,quiet=false){if(lock.current)return;lock.current=true;setQuietOperation(quiet);setBusy(true);setMessage('');const op=++operation.current;try{await fn(()=>alive.current&&op===operation.current);}catch(e){if(alive.current&&op===operation.current)setMessage((copy[languageRef.current]||copy.en).error);}finally{if(alive.current&&op===operation.current){lock.current=false;setBusy(false);}}}
 function resume(restoredDraft=draft){const record=restoredDraft?.v===1?restoredDraft:draft;if(!record)return;const pool=(record.candidates||[]).slice(0,2048).map(restoreCandidateMedia).filter(Boolean);const restored=Array.isArray(record.slots)&&record.slots.length===9?record.slots.map(restoreCandidateMedia).map(c=>c?{...c,zoom:normalizeZoom(c.zoom),x:Math.max(0,Math.min(100,Number(c.x)||0)),y:Math.max(0,Math.min(100,Number(c.y)||0))}:null):blank();
  lastCount.current = restored.filter(Boolean).length;
  creation.current = null;
  setSlots(restored);setCandidates(pool);setTitle(String(record.title||'').slice(0,100));setTitleIsCustom(record.titleIsCustom===true);setBaseTitle(typeof record.baseTitle==='string'?record.baseTitle:null);setNames(!!record.names);setShowRanks(record.showRanks===true);setDesign(normalizeBoardDesign(record.design));setSourceIds(record.sourceIds||[]);setCategory(record.category||'');setEditingId(record.boardId||'');setStage('pick');setFocus(null);}
 function privateView(){setUploadGate(false);setStage('preview');setFocus(null);if(!editingId&&!publicId&&!shared)privateCompletionTracker(slots,title,names).catch(()=>{});}
 function requireUploadLogin(){setAuthSaveError(false);setUploadGate(true);}
 async function continueToAuth(destination){
  if(authSaving)return;setAuthSaving(true);setAuthSaveError(false);
  try{
   await saveAuthDraft({v:1,boardId:editingId,slots,title,titleIsCustom,baseTitle,names,design,showRanks,candidates,sourceIds,category},lang);
   navigate('/'+lang+'/'+destination);
  }catch{setAuthSaveError(true);}finally{setAuthSaving(false);}
 }
 async function saveDraft(){
  if(busy||draftBusy)return;setDraftBusy(true);setDraftNotice('');
  try{const record={v:1,boardId:editingId,slots,title,titleIsCustom,baseTitle,names,design,showRanks,candidates,sourceIds,category};await draftStore(record,true,'manual');setDraft(record);setDraftNotice(t.draftSaved);}catch{setDraftNotice(t.draftSaveFailed);}finally{setDraftBusy(false);}
 }
 async function loadDraft(){
  if(publicId&&publicBoard?.isGuest&&!getGuestEditSession(publicId)){setEditRequest({loadDraft:true});return;}
  if(busy||draftBusy)return;setDraftBusy(true);setDraftNotice('');
  try{const record=await draftStore(undefined,false,'manual')||await draftStore();if(record?.v!==1){setDraftNotice(t.noDraft);return;}setDraft(record);resume(record);setDraftNotice(t.draftLoaded);}catch{setDraftNotice(t.draftSaveFailed);}finally{setDraftBusy(false);}
 }
 function requestEdit(restoredDraft){
  if(publicId&&!canEdit)return;
  if(publicId&&publicBoard?.isGuest&&!getGuestEditSession(publicId)){setEditRequest({draft:restoredDraft?.v===1?restoredDraft:null});return;}
  editBoard(restoredDraft);
 }
 const jumpToPool=useRef(false);
 useLayoutEffect(()=>{
  if(!jumpToPool.current||stage!=='pick'||busy)return;
  jumpToPool.current=false;
  if(poolListRef.current)poolListRef.current.scrollTop=0;
  jumpTo(poolRef);
 },[candidates,stage,busy]);
 function beginTemplateMode(mode){
  if(!templateSource||busy)return;
  if(mode==='game'&&count&&!window.confirm(t.confirmReset))return;
  work(async current=>{
   const pool=templatePool;
   if(!pool.length)throw Error('EMPTY');
   if(!current())return;
   if(!sourceIds.includes(templateSource.id))setCategory(templateCategory(templateSource));
   const merged=[...new Map([...pool,...candidates,...slots.filter(Boolean)].map(c=>[c.src,c])).values()].slice(0,2048);
   setCandidates(merged);setSourceIds(old=>[...new Set([...old,templateSource.id])]);setTemplatePoolLoaded(true);poolWasReset.current=false;restoredSources.current.add(templateSource.id);setCandidateQuery('');setLimit(CANDIDATE_PAGE_SIZE);
   if(mode==='game'&&merged.length>=9){setSlots(blank());setFocus(null);setHistory([]);setGame(createGame(merged,gameCount));setStage('game');}
   else {jumpToPool.current=true;setStage('pick');}
  });
 }
 function search(e,append=false){e?.preventDefault();if(searchComposing)return;if(append)sourceSearch.loadMore();else sourceSearch.submit();}

 function pickUpload(index=null){uploadTarget.current=index;fileRef.current.click();}
 async function ingestFiles(fileList,target=null,place=true){const files=Array.from(fileList||[]);if(!files.length)return;work(async current=>{const {data:auth}=await supabase.auth.getUser();const guest=!auth?.user||auth.user.is_anonymous;const imported=[];let failed=0;for(const file of files.slice(0,50)){try{if(guest&&!guestPhotoAllowed(file))throw Error('GUEST_IMAGE_TYPE');imported.push(await importFile(file));}catch{failed++;}if(!current())return;}if(imported.length){poolWasReset.current=false;setCandidates(old=>insertUploadedCandidates(old,imported,slots));if(poolListRef.current)poolListRef.current.scrollTop=0;if(place)setSlots(old=>{let next=[...old];imported.forEach((c,i)=>{next=placeCandidate(next,c,i===0?target:null);});return next;});setStage('pick');setFocus(target);setLimit(CANDIDATE_PAGE_SIZE);setCandidateQuery('');}if(failed||files.length>50){const latest=copy[languageRef.current]||copy.en;setMessage(latest.error+' '+(guest?(guestUploadCopy[languageRef.current]||guestUploadCopy.en).type:latest.uploadHelp)+' (50)');}});}
 async function upload(event){const files=Array.from(event.target.files||[]);event.target.value='';const target=uploadTarget.current;uploadTarget.current=null;await ingestFiles(files,target);}
 function addSiteCandidates(items){poolWasReset.current=false;setSourceIds(old=>[...new Set([...old,...items.map(c=>c.id?.match(/^site:([0-9a-f-]{36}):/i)?.[1]).filter(Boolean)])].slice(0,20));setCandidates(old=>{const map=new Map(old.map(c=>[c.id,c]));items.forEach(c=>{if(map.size<2048&&!map.has(c.id))map.set(c.id,c);});return [...map.values()];});setCandidateQuery('');setLimit(CANDIDATE_PAGE_SIZE);setStage('pick');}
 // Clicking only focuses or removes a photo. Reordering belongs to slotDrop.
 function slotClick(i,event){
  if(stage==='preview'||busy)return;
  if(!slots[i]){previousSlotTap.current=null;setFocus(i);pickUpload(i);return;}
  if(event.detail>0&&activatedPhoto(event,previousSlotTap)){
   setSlots(old=>clearSlot(old,i));setFocus(null);return;
  }
  setFocus(i);
 }
 function clearDragSelection(){window.getSelection?.()?.removeAllRanges();}
 function dragStart(event,item){
  if(busy){event.preventDefault();return;}
  event.stopPropagation();clearDragSelection();
  if(item.kind==='candidate')rememberPoolPosition(item.candidate.id);
  previousTap.current=null;previousSlotTap.current=null;dragItem.current=item;
  document.body.classList.add('tn-internal-drag');
  if(event.dataTransfer){
   event.dataTransfer.setData('text/plain','onepick-top-nine');event.dataTransfer.effectAllowed='copyMove';
   // An existing page text selection must never become the native drag preview.
   const card=event.currentTarget,rect=card.getBoundingClientRect();
   event.dataTransfer.setDragImage?.(card,Math.round(rect.width/2),Math.min(80,Math.round(rect.height/2)));
  }
 }
 function boardDragOver(event){
  if(busy||!Array.from(event.dataTransfer?.types||[]).includes('Files'))return;
  event.preventDefault();event.dataTransfer.dropEffect='copy';
  if(!event.target.closest?.('.tn-cell')){
   const empty=slots.findIndex(candidate=>!candidate);
   setDropCell(empty<0?null:empty);
  }
 }
 function slotDrop(event,index){document.body.classList.remove('tn-internal-drag');setDropCell(null);event.preventDefault();event.stopPropagation();if(busy||!['home','pick'].includes(stage))return;if(event.dataTransfer?.files?.length){dragItem.current=null;ingestFiles(event.dataTransfer.files,index);return;}const item=dragItem.current;dragItem.current=null;if(!item)return;if(item.kind==='slot')setSlots(old=>swapSlots(old,item.index,index));else setSlots(old=>placeCandidate(old,item.candidate,index));setFocus(index);}
 function poolDrop(event){document.body.classList.remove('tn-internal-drag');event.preventDefault();event.stopPropagation();if(busy)return;if(event.dataTransfer?.files?.length){dragItem.current=null;ingestFiles(event.dataTransfer.files,null,false);return;}const item=dragItem.current;dragItem.current=null;if(item?.kind==='slot'){const candidate=slots[item.index];if(candidate)setCandidates(old=>old.some(c=>c.id===candidate.id)?old:[...old,candidate]);setSlots(old=>clearSlot(old,item.index));setFocus(null);}}
 function addYoutubeCandidate(candidate,videoId){
  work(async current=>{
   const existing=candidates.find(item=>item.src===candidate.src);
   let name=existing?.name;
   if(!name||name==='YouTube · '+videoId||name==='YouTube'){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),8500);
    try{
     const response=await fetch('/api/top-nine/youtube-title?videoId='+encodeURIComponent(videoId),{signal:controller.signal});
     if(response.ok){
      const data=await response.json();
      if(typeof data.title==='string'&&data.title.trim())name=data.title.trim().slice(0,150);
     }
    }catch{/* Leave the caption editable if YouTube cannot provide a title. */}
    finally{clearTimeout(timeout);}
   }
   if(!current())return;
   const item={...(existing||candidate),addedFromYoutube:true,name:name&&name!=='YouTube · '+videoId?name:'YouTube'};
   setCandidates(old=>insertUploadedCandidates(old.filter(entry=>entry.id!==item.id),[item],slots));
   setSlots(old=>placeCandidate(old.map(entry=>entry?.id===item.id&&entry.name===existing?.name?{...entry,name:item.name}:entry),item));
   poolWasReset.current=false;
   setCandidateQuery('');
   setLimit(CANDIDATE_PAGE_SIZE);
   setStage('pick');
  },true);
 }
 function changeDesign(nextDesign){
  if(nextDesign===design)return;
  setDesign(nextDesign);
  if(names)setNames(true);
  setSlots(previous=>previous.map(candidate=>{
   if(!candidate?.labelPosition)return candidate;
   const next={...candidate};
   delete next.labelPosition;
   return next;
  }));
 }
 function updateCaption(index,update){
  setSlots(previous=>previous.map((item,i)=>i===index&&item?{...item,...update}:item));
 }
 function adjust(key,value){setSlots(old=>old.map((c,i)=>i===focus&&c?{...c,[key]:Number(value)}:c));}
 function startGame(){if(candidates.length<9)return;if(count&&!window.confirm(t.confirmReset))return;setSlots(blank());setFocus(null);setHistory([]);setGame(createGame(candidates,gameCount));setStage('game');}
 function applyGame(next){if(next.status==='done'){setSlots(next.chosen);setStage('pick');setGame(null);setFocus(null);}else setGame(next);}
 function advanceGame(){if(!game)return;setHistory(previous=>[...previous,game]);applyGame(advanceGameState(game));}
 function moreGame(){setHistory(previous=>[...previous,game]);applyGame(chooseMore(game));}
 function fillGame(){applyGame(fillRemaining(game));}
 const [downloadImage,setDownloadImage]=useState(null);
 async function download(){
  const preview=needsImageSavePreview();
  work(async current=>{
   const cache=Object.fromEntries(Object.entries(frames).filter(([,v])=>v.frame).map(([k,v])=>[k,v.frame]));
   const blob=await exportPNG(slots,displayTitle,stage==='preview'?(previewNames??names):names,cache,design,showRanks);
   if(!current())return;
   if(preview)setDownloadImage(blob);
   else downloadBlob(blob);
   countAction('nine_png');
  });
 }
 async function share(){
  if(busy)return;
  if(publicId&&slots===publicBoard?.slots&&title===publicBoard.title&&names===publicBoard.names&&showRanks===(publicBoard.design==='cards'&&publicBoard.showRanks===true)&&design===normalizeBoardDesign(publicBoard.design)){setShareNotice('');setShareURL(window.location.origin+'/'+lang+'/mytop9/'+publicId);return;}
  work(async current=>{try{
   const prepared=await prepareMemberSlots(slots);
   const linkId=await createShortLink(supabase,prepared,title,names,design,showRanks);
   if(current()){setShareURL(window.location.origin+`/${lang}/mytop9/`+linkId);setShareNotice('');}
  }catch(error){if(current())showShareNotice(['MEMBER_REQUIRED','PRIVATE_IMAGE','LOCAL_IMAGE_INVALID','LOCAL_SHARE'].includes(error?.message)?(copy[languageRef.current]||copy.en).uploadShareRestriction:(copy[languageRef.current]||copy.en).error);}},true);
 }

 async function copyShareLink(){
  if(!shareURL)return;
  countAction('share_copy');
  try{
   if(!navigator.clipboard?.writeText)throw Error('CLIPBOARD_UNAVAILABLE');
   await navigator.clipboard.writeText(shareURL);setCopyStatus('copied');
  }catch{
   const input=shareInputRef.current;input?.focus();input?.select();
   try{setCopyStatus(typeof document.execCommand==='function'&&document.execCommand('copy')?'copied':'failed');}catch{setCopyStatus('failed');}
  }
 }
 function publishedBoard(boardId){
  setShareNotice('');
  setEditingId(boardId);savedBoard.current=JSON.stringify({slots,title,titleIsCustom,names,design,showRanks,sourceIds,category});
  draftStore({v:1,boardId,slots,title,titleIsCustom,baseTitle,names,design,showRanks,candidates,sourceIds,category},true).catch(()=>{});
  setStage('preview');setFocus(null);setShareURL('');setMessage('');
  navigate('/'+lang+'/mytop9/'+encodeURIComponent(boardId),{state:{refreshBoard:Date.now()}});
  window.scrollTo({top:0,behavior:'instant'});
 }
 function editBoard(restoredDraft=draft){
  setShareNotice('');
  if(publicId&&(!canEdit||publicBoard?.isGuest&&!getGuestEditSession(publicId)))return;
  // Event handlers pass a click event; only explicit draft objects override state.
  const editDraft=restoredDraft?.v===1?restoredDraft:draft;
  setStage('pick');setFocus(null);setCandidateQuery('');setLimit(CANDIDATE_PAGE_SIZE);
  const occupied=slots.filter(Boolean);
  const matchingDraft=editDraft?.candidates?.length&&(editDraft.boardId===publicId&&publicId||occupied.length&&occupied.every(c=>editDraft.candidates.some(item=>safeMedia(item?.src)===c.src)));
  const draftPool=matchingDraft?editDraft.candidates.map(restoreCandidateMedia).filter(Boolean):[];
  const ids=[...new Set([...sourceIds,...(matchingDraft?editDraft.sourceIds||[]:[])])];
  const initialPool=[...new Map([...draftPool,...candidates,...occupied].map(c=>[c.src,c])).values()].slice(0,2048);
  setCandidates(initialPool);
  // Refresh every edit, including a second edit in the same session.
  const missing=ids;
  if(!missing.length)return;
  work(async current=>{
   const results=await Promise.allSettled(missing.map(async id=>{try{return await loadSource(id);}catch(error){if(error?.message==='NOT_FOUND')return {id,data:[]};throw error;}}));
   if(!current())return;
   const pool=results.flatMap((result,index)=>{
    if(result.status!=='fulfilled')return [];
    restoredSources.current.add(missing[index]);
    return normalizeCandidates(result.value.data).map(c=>({...c,id:'site:'+missing[index]+':'+c.id}));
   });
   const reconciled=sourceReconciliation.reconcileSourceCandidates(slots,initialPool,ids,results,safeMedia);
   setSlots(reconciled.slots);
   setSourceIds(ids);
   setCandidates([...new Map([...(poolWasReset.current?[]:pool),...reconciled.pool].map(c=>[c.src,c])).values()].slice(0,2048));
   if(results.some(result=>result.status==='rejected'))setMessage(t.error);
  });
 }
 function renamePoolCandidate(id,name){
  const rename=candidate=>candidate?.id===id?{...candidate,name}:candidate;
  setCandidates(previous=>previous.map(rename));
  setSlots(previous=>previous.map(rename));
 }
 function removeCandidate(id){
  rememberPoolPosition(id);
  previousTap.current=null;
  setCandidates(pool=>pool.filter(candidate=>candidate.id!==id));
  setSlots(board=>board.map(candidate=>candidate?.id===id?null:candidate));
  if(focus!==null&&slots[focus]?.id===id)setFocus(null);
 }
 function resetPool(){
  if(!window.confirm(t.resetCandidatesConfirm))return;
  poolWasReset.current=true;
  setCandidates([]);setSourceIds([]);setCandidateQuery('');setLimit(CANDIDATE_PAGE_SIZE);setFocus(null);
 }
 function reset(){setShareNotice('');if((count||candidates.length)&&!window.confirm(t.confirmReset))return;creation.current=null;if(onHome){onHome();return;}setStage('home');setSlots(blank());setCandidates([]);setSourceIds([]);setCategory('');setEditingId('');setTitle('');setTitleIsCustom(false);setBaseTitle('');setNames(null);setShowRanks(false);setDesign('classic');setGame(null);setFocus(null);setShareURL('');setMessage('');setDraft(null);draftStore(null,true).catch(()=>{});}
 const selectedIds=new Set(slots.filter(Boolean).map(candidate=>candidate.id));
 const visibleCandidates=candidates.filter(c=>candidateMatches(c,candidateQuery)).sort((a,b)=>{
  const aSelected=selectedIds.has(a.id),bSelected=selectedIds.has(b.id);
  if(aSelected||bSelected)return Number(bSelected)-Number(aSelected);
  const aYoutube=Boolean(a.addedFromYoutube)||/^youtube:[A-Za-z0-9_-]{11}:manual$/.test(a.id);
  const bYoutube=Boolean(b.addedFromYoutube)||/^youtube:[A-Za-z0-9_-]{11}:manual$/.test(b.id);
  if(aYoutube||bYoutube)return Number(bYoutube)-Number(aYoutube);
  return candidateNameOrder.compare(a.name,b.name);
 });
 const templateStart=useRef(null),galleryStart=useRef(null);
 const editorStart=useRef(null);
 const showEditor=stage==='pick'||(stage==='home'&&activeCategory==='all'&&page===1);
 const templateGuide=useMemo(()=>templateChoiceGuide(templateSource,lang),[templateSource,lang]);
 const categoryLink=templateCategoryLink(templateSource,lang);
 const showNames=stage==='preview'?(previewNames??names):names;
 const displayTitle=localizedBoardTitle({id:publicId,title,sourceIds,titleIsCustom},publicBoard?.titleSources,lang);
 const publicDescription=boardDescription({id:publicId,title,slots,sourceIds,titleIsCustom,titleSources:publicBoard?.titleSources,authorNickname:publicBoard?.authorNickname},lang);
 const changedSinceSave=savedBoard.current!==JSON.stringify({slots,title,titleIsCustom,names,design,showRanks,sourceIds,category});
 const ready=count>0&&slots.every(c=>!c||frames[c.src]?.frame);
 const list = listText(lang, activeCategory, page, templates);
 const heading = templateSource ? templateHeading(templateSource,lang) : list.title;
 const seoTitle = publicId ? boardSearchTitle(displayTitle,publicBoard,lang) : templateSource ? templateSearchTitle(templateSource,lang) : (list.searchTitle || list.title);
 const templateInfo = useMemo(() => templateSource ? {
   intro: templatePageIntro(templateSource,lang), image: templateImage(templateSource,lang)
 } : null, [templateSource, lang]);
 const description = publicId ? publicDescription.replace(/\n/g,' ') :
   templateInfo?.intro || list.intro;
 const slug = publicId ? 'mytop9/'+publicId : templateSource ? 'mytop9/templates/'+templateSource.id : listSlug(activeCategory,page);
 const previewImage = publicId && !publicBoard?.unlisted ? boardMedia.boardImage(publicBoard?.slots)
   : templateInfo?.image || (!publicId && !templateSource ? list.image || list.shareImage : undefined);
 const lines = !templateSource && activeCategory==='all' && page===1 ? t.introLines : [description];
 const landing=stage==='home'&&showEditor&&!templateSource&&!publicId;
 const choosing=templateSource&&stage==='pick';
 const directLabel=templatePool.length<9
  ? templateGuide?.direct.label||(lang==='ko'?'직접 고르기':t.direct)
  : lang==='ko'&&['kpop','celebrities'].includes(templateCategory(templateSource))?'바로 9명 고르기':t.direct;
 return <main className="top-nine" dir={lang==='ar'?'rtl':'ltr'}>
 <Seo image={previewImage} title={seoTitle+' | One Pick Game'} description={description} lang={lang} slug={slug}
   indexable={publicId?stage==='preview'&&!publicBoard?.unlisted:!location.hash&&(!!templateSource||(!query.trim()&&!['search','q','edit','clone'].some(k=>new URLSearchParams(location.search).has(k))))}/>
 {!publicId&&<header className={landing?'tn-heading tn-showcase tn-landing':choosing?'tn-heading tn-showcase':'tn-heading'}>
  <div className="tn-lead">
  {templateSource&&<>
   <Link to={'/'+lang+'/mytop9'}>{lang==='ar'?'→':'←'} {t.title}</Link>
   {categoryLink&&<><span aria-hidden="true"> · </span><Link to={categoryLink.href}>{categoryLink.name}</Link></>}
   <script type="application/ld+json" dangerouslySetInnerHTML={{__html:breadcrumbJson('https://www.onepickgame.com',templateSource,lang)}}/>
  </>}
  <h1>{heading}</h1>
  <p>{lines.map((line,i)=><span className="tn-description-line" key={i}>{line}</span>)}</p>
  {landing&&<>
   <div className="opg-start opg-start-nine">
    <button type="button" onClick={()=>jumpTo(templateStart)}>
     {lang==='ko'?'템플릿에서 고르기':t.templates} <span aria-hidden="true">↓</span>
    </button>
    <button type="button" disabled={busy} onClick={()=>{pickUpload();jumpTo(editorStart);}}>
     <span aria-hidden="true">＋</span> {t.upload}
    </button>
   </div>
   <div className="tn-shortcuts">
    <button type="button" disabled={busy} onClick={()=>jumpTo(editorStart)}>{lang==='ko'?'빈 구절판 만들기':t.title}</button>
    <button type="button" onClick={()=>jumpTo(galleryStart)}>{lang==='ko'?'완성작 보기':searchText.community}</button>
   </div>
  </>}
 {choosing&&<div className="tn-template-modes">
  <div>
   <button type="button" className="tn-template-direct" disabled={busy||!templatePool.length} aria-describedby={templateGuide?'tn-template-direct-help':undefined} onClick={()=>beginTemplateMode('direct')}>{directLabel}</button>
   {templateGuide&&<p className="tn-template-mode-help" id="tn-template-direct-help">{templateGuide.direct.description===t.center?t.doublePhoto:templateGuide.direct.description}</p>}
  </div>
  <div className="tn-template-game">
   <button type="button" className="tn-template-play" disabled={busy||templatePool.length<9} aria-describedby={templateGuide?'tn-template-game-help':undefined} onClick={()=>beginTemplateMode('game')}>{templateGuide?.game.label||(lang==='ko'?'게임으로 고르기':t.game)}</button>
   {templateGuide&&<p className="tn-template-mode-help" id="tn-template-game-help">{templateGuide.game.description}</p>}
  </div>
  {templatePool.length>=9&&<GameCountSelect lang={lang} value={gameCount} onChange={setGameCount} total={templatePool.length} disabled={busy}/>}
 </div>}
  <ContentLanguageSelect />
  </div>
  {landing&&list.image
   ? <img className="tn-showcase-image" src={list.image} alt="동물 사진 아홉 장으로 만든 최애 구절판 예시" width={176} height={176}/>
   : landing
   ? <div className="tn-layout-preview" aria-hidden="true">
      <span className="tn-design-classic"><DesignSample id="classic"/></span>
      <span className="tn-design-cards"><DesignSample id="cards"/></span>
     </div>
   : choosing&&sample.length===9
   ? <SampleBoard key={lang+templateSource.id} photos={sample} hint={searchText.preview}/>
   : choosing&&<div className="tn-hero-icon"><TopNineIcon size={52}/></div>}
 </header>}
 {stage==='home'&&<>
 {!searched&&!templateSource&&!publicId&&<Highlights d={listing}/>}
 <CategoryNav lang={lang} category={activeCategory} navRef={templateStart}/>
 <form className="tn-search" onSubmit={search}>
   <input aria-label={searchText.placeholder} placeholder={searchText.placeholder} maxLength={100}
     value={query} onChange={event=>{noteSearch(event.target.value);setQuery(event.target.value);}}
     onCompositionStart={()=>setSearchComposing(true)}
     onCompositionEnd={event=>{setQuery(event.currentTarget.value);setSearchComposing(false);}}/>
   <button type="submit">{searchText.search}</button>
 </form>
 <GameSearchTerms lang={lang} game="nine" value={query} onSelect={setQuery}/>
 <h2>{searched?searchText.templates:activeCategory==='all'?labels[lang].recommendedNine:labels[lang].nine}</h2>
 {sourceSearch.pending&&<p role="status">{t.loading}</p>}{sourceSearch.error&&<p role="alert">{t.error} <button onClick={()=>sourceSearch.submit()}>{t.retry}</button></p>}
 {!searched?<TemplateDirectory d={listing}/>:<>
 <div className="tn-templates tn-picture-templates" aria-busy={sourceSearch.pending}>{sources.filter(c=>{
   if(!query.trim()||sourceSearch.term===query.trim())return true;
   const normalize=value=>String(value||'').normalize('NFC').toLowerCase().replace(/\s/g,'');
   return [templateTitle(c,'nine',lang,t.nav),c.baseTitle||c.title].some(value=>normalize(value).includes(normalize(query)));
 }).map(c=>{
   const label=recommendationTitle(templateTitle(c,'nine',lang,t.nav),lang);
   return <Link key={c.id} className="tn-template-link" to={'/'+lang+'/mytop9/templates/'+c.id}>
     {safeMedia(c.thumbnail)?<Photo candidate={{src:safeMedia(c.thumbnail)}}/>:<span className="tn-card-placeholder" aria-hidden="true">▦</span>}
     <strong title={label}><span className="tn-template-title">{label}</span></strong>
   </Link>;
 })}</div>
 {searched&&!sourceSearch.pending&&!sourceSearch.error&&!sources.length&&<p>{t.empty}</p>}
 {moreSources&&<button className="tn-more-button" disabled={sourceSearch.pending} onClick={()=>search(null,true)}>{t.more}</button>}
 </>}
 {(page===1||searched)&&<PublicBoards key={activeCategory} galleryRef={galleryStart} lang={lang} category={activeCategory} tick={galleryTick} searchTerm={searchLabel(sourceSearch.term,lang)} hideCategoryNav/>}
 </>}
 <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.webp,.gif,.mp4,.svg" multiple hidden onChange={upload}/>
 {message&&<div role="alert" className="tn-message"><p>{message}</p></div>}
 {draftError&&<p role="status" className="tn-message">{t.draftError}</p>}
 {busy&&!quietOperation&&<p role="status" className="tn-message">{t.loading}</p>}
 {stage==='game'?<TopNineGame game={game} lang={lang} text={t} Photo={Photo} onChange={setGame} onNext={advanceGame} onBack={()=>{setGame(history[history.length-1]);setHistory(previous=>previous.slice(0,-1));}} onMore={moreGame} onFill={fillGame} canBack={history.length>0}/>:(showEditor||stage==='preview')&&<>
 <div className="tn-actions" tabIndex={-1} ref={editorStart} style={{scrollMarginTop:88}}>{stage!=='home'&&<button disabled={busy} onClick={()=>{if(onHome){onHome();return;}setStage('home');setFocus(null);setMessage('');}}>{lang==='ko'?'홈으로':'Home'}</button>}<button disabled={busy} onClick={reset}>{t.reset}</button>{(!publicId||canEdit)&&<><button disabled={busy||draftBusy} onClick={saveDraft}>{t.saveDraft}</button><button disabled={busy||draftBusy} onClick={loadDraft}>{t.loadDraft}</button></>}{showEditor&&<><button className="tn-upload-button" disabled={busy} onClick={()=>pickUpload()}>{t.upload}</button><button className="tn-site-import" disabled={busy} onClick={()=>setSitePicker(true)}>{lang==='ko'?'사이트 내에서 골라오기':'Choose from the site'}</button></>}{stage==='preview'&&<>{(!publicId||canEdit)&&<button disabled={busy} onClick={requestEdit}>{t.edit}</button>}<button type="button" className="tn-candidate-names-button" aria-pressed={showNames} onClick={()=>setPreviewNames(!showNames)}>{showNames?t.hideCandidateNames:t.showCandidateNames}</button>{publicId&&!publicBoard?.unlisted&&<DeleteBoard id={publicId} lang={lang} onDeleted={onHome}/>}</>}</div>
 {stage==='preview'&&publicId&&<div className="tn-public-intro"><h1 className="tn-result-title">{displayTitle}</h1><p className="tn-public-description">{publicDescription}</p><div className="tn-actions">{(publicBoard?.titleSources||[]).filter(source=>sourceIds.includes(source.id)&&!isTopNineTemplateExcluded(source.id)).map(source=><a className="tn-reuse-template" key={source.id} href={'/'+lang+'/mytop9/templates/'+encodeURIComponent(source.id)}>{t.reuseTemplate}{sourceIds.length>1?' — '+templateTitle(source,'nine',lang):''}</a>)}</div></div>}
 {stage==='preview'&&<DesignOptions lang={lang} design={design} disabled={busy} onChange={setDesign}/>}
 <div className={`tn-editor ${stage==='preview'?'tn-preview':''}`}>
 <section className={`tn-board-panel ${dropCell!==null?'tn-drop-active':''}`} aria-label={t.nav} onDragOver={showEditor?boardDragOver:undefined} onDragLeave={event=>{if(!event.currentTarget.contains(event.relatedTarget))setDropCell(null);}} onDrop={event=>{if(!showEditor)return;event.preventDefault();setDropCell(null);if(!busy&&event.dataTransfer?.files?.length)ingestFiles(event.dataTransfer.files);}}>
 {stage==='preview'&&!publicId&&title&&<h2 className="tn-result-title">{displayTitle}</h2>}
 {showEditor&&<DesignOptions lang={lang} design={design} disabled={busy} onChange={changeDesign}/> }
 {showEditor&&cardDesign&&title.trim()&&<h2 className="tn-card-title">{displayTitle}</h2>}
 <BoardTools editing={showEditor} label={t.nav}>
 <div className={`tn-grid ${cardDesign?'tn-card-grid':'tn-collage'}`} dir="ltr">{slots.map((c,i)=>{
 const videoId=stage==='preview'?youtubeThumbnailVideoId(c?.src):'';
 const photo=stage==='preview'&&c&&!videoId&&!isVideo(c.src);
 const center=!cardDesign&&i===4;
 return <div key={i} style={cardDesign?undefined:collageLayout.layouts[i].style} className={`tn-cell ${center?'tn-onepick':''} ${focus===i&&showEditor?'tn-focused':''} ${dropCell===i?'tn-drop-target':''}`} onPointerEnter={photo?event=>photoHover.show(event,frames[c.src]?.frame,c.name):undefined} onPointerLeave={photo?photoHover.hide:undefined}>
 <CardSection {...(cardDesign?{className:c?"tn-card-photo":"tn-card-photo tn-card-photo-empty"}:{})}>
 <button type="button" disabled={busy||stage==='preview'} aria-label={`${i+1}: ${c?.name|| (center?'One Pick':'+')}`} aria-pressed={showEditor?focus===i:undefined} onClick={event=>slotClick(i,event)} onPointerDown={event=>{if(showEditor&&c&&event.pointerType==='mouse')clearDragSelection();}} draggable={showEditor&&!!c&&!busy} onDragStart={e=>dragStart(e,{kind:'slot',index:i})} onDragEnd={()=>{dragItem.current=null;document.body.classList.remove('tn-internal-drag');}} onDragOver={event=>{if(!showEditor||busy)return;event.preventDefault();if(Array.from(event.dataTransfer?.types||[]).includes('Files'))setDropCell(i);}} onDrop={e=>slotDrop(e,i)}>
 {dropCell===i&&<span className="tn-drop-label" aria-hidden="true"><span>↓</span>{t.upload}</span>}
 {c?frames[c.src]?.frame?<CropPhoto index={i} candidate={c} frame={frames[c.src].frame} cardDesign={cardDesign}/>:<span>{frames[c.src]?.error?'◇':t.loading}</span>:<span>{center?'One Pick':'+'}</span>}</button>
 {showRanks&&(c||showEditor)&&<span className="tn-card-rank" aria-label={`${t.showRanks}: ${i+1}`}>{i+1}</span>}
 {videoId&&<button type="button" className="tn-play-video" aria-label={`YouTube · ${c.name||i+1}`} onClick={()=>{photoHover.hide();setPreviewVideo({id:videoId,label:c.name||'YouTube'});}}>▶</button>}
 {c&&frames[c.src]?.error&&<button className="tn-retry" onClick={()=>{frameJobs.current.delete(c.src);setFrames(f=>({...f,[c.src]:null}));setFrameRetry(v=>v+1);}}>{t.retry}</button>}
 </CardSection>
 {showNames&&(cardDesign||c)&&<CardSection {...(cardDesign?{className:"tn-card-caption"}:{})}>
 {c&&<CandidateCaption candidate={c} index={i} cards={cardDesign} editing={showEditor} disabled={busy} copy={t}
 onFocus={()=>setFocus(i)} onName={name=>updateCaption(i,{name})}
 onMove={position=>updateCaption(i,{labelPosition:normalizeCaptionPosition(position)})}/>}
 </CardSection>}
 </div>})}{!cardDesign&&<svg className="tn-collage-lines" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d={collageLayout.boundaryPath} vectorEffect="non-scaling-stroke"/></svg>}</div>
 {showEditor&&(<div className="tn-drag-help"><p>{t.boardPhotoHelp}</p>{(lang==='ko'?['빈칸을 누르면 사진을 등록할 수 있어요.','등록된 후보는 후보 목록에서 드래그하여 넣을 수 있어요.']:['Tap an empty cell to add a photo.','Drag candidates from the list into any cell.']).map(line=><p key={line}>{line}</p>)}</div>)}
 </BoardTools>
 {showEditor?<>
 {focus!==null&&slots[focus]&&<fieldset disabled={busy} className="tn-crop"><legend title={slots[focus].name||'One Pick'}>{slots[focus].name||'One Pick'}</legend>{[['zoom',t.zoom,0,3,.05],['x',t.horizontal,0,100,1],['y',t.vertical,0,100,1]].map(([key,label,min,max,step])=><label key={key}>{label}<input type="range" min={min} max={max} step={step} value={slots[focus][key]??(key==='zoom'?1:50)} onChange={e=>adjust(key,e.target.value)}/></label>)}<button onClick={()=>{setSlots(old=>old.map((c,i)=>i===focus?null:c));setFocus(null);}}>{t.remove}</button></fieldset>}
 <label className="tn-title-field">{lang==='ko'?'구절판 취향표 이름 (선택)':t.titleLabel}<input value={title} maxLength={100} disabled={busy} onChange={e=>{setTitle(e.target.value);setTitleIsCustom(!!e.target.value.trim());}}/></label><div className="tn-display-options"><label className="tn-toggle"><input type="checkbox" checked={names} disabled={busy} onChange={e=>setNames(e.target.checked)}/>{t.names}</label>{cardDesign&&<label className="tn-toggle"><input type="checkbox" checked={showRanks} disabled={busy} onChange={e=>setShowRanks(e.target.checked)}/>{t.showRanks}</label>}</div>
 <p className="tn-caption-help">
  {cardDesign?<span>{t.editNameHelp}</span>:<>
   <span className="tn-caption-full">{t.editAndMoveNameHelp}</span>
   <span className="tn-caption-compact">{t.compactNameHelp}</span>
  </>}
 </p>
 </>:<p className="tn-credit">OnePickGame.com</p>}
 {showEditor&&<div className="tn-actions tn-sticky tn-board-complete"><strong aria-live="polite">{count} / 9</strong><PublishBoard label={registration.register} onLocalGuest={requireUploadLogin} existingId={editingId} sourceIds={sourceIds} category={category} slots={slots} title={title} autoTitle={!titleIsCustom&&(!title.trim()||(baseTitle!==null&&title.trim()===baseTitle.trim()))} names={names} design={design} showRanks={showRanks} lang={lang} disabled={busy||!count||!!editingId&&!changedSinceSave} onNotice={showShareNotice} onPublished={publishedBoard}/></div>}
 </section>

 {showEditor&&<section className={candidates.length ? "tn-pool" : "tn-pool tn-pool-empty"} ref={poolRef} tabIndex={-1} onDragOver={e=>e.preventDefault()} onDrop={poolDrop}><div className="tn-pool-heading"><h2>{t.choose}</h2><button type="button" className="tn-upload-button" disabled={busy} onClick={()=>pickUpload()}>{t.upload}</button></div><div className="tn-pool-reset"><p className="tn-photo-help">{t.doublePhoto}</p><button type="button" disabled={busy||!candidates.length} onClick={resetPool}>{t.resetCandidates}</button></div>
 <YoutubeCandidateForm lang={lang} disabled={busy} onAdd={addYoutubeCandidate} />
 <input type="search" aria-label={t.candidateSearch} placeholder={t.candidateSearch} value={candidateQuery} onChange={e=>{setCandidateQuery(e.target.value);setLimit(CANDIDATE_PAGE_SIZE);}}/>
 {!!candidates.length&&<div className="tn-pool-summary">
  <span role="status">{poolLabels[lang]||poolLabels.en} <b dir="ltr">{candidateQuery.trim()?visibleCandidates.length+' / '+candidates.length:candidates.length}</b></span>
  {visibleCandidates.length>6&&<span className="tn-pool-hint">{lang==='ko'?'아래로 스크롤':t.more} <span aria-hidden="true">↓</span></span>}
 </div>}
 <div className="tn-pool-scroll" style={{overflowAnchor:'none'}} ref={poolListRef} role="region" aria-label={t.choose} tabIndex={0}>
 <div className="tn-candidates">{visibleCandidates.slice(0,limit).map(c=>{const checked=slots.some(s=>s?.id===c.id);return <div className={`tn-candidate-card${checked?' is-selected':''}`} key={c.id}><button type="button" aria-label={`${t.choose}: ${c.name||t.nav}`} data-candidate-id={c.id} className={checked?'selected':''} aria-pressed={checked} disabled={busy} draggable={!busy} onDragStart={e=>dragStart(e,{kind:'candidate',candidate:c})} onDragEnd={()=>{dragItem.current=null;document.body.classList.remove('tn-internal-drag');}} onPointerDown={e=>{if(e.pointerType==='mouse')clearDragSelection();previousTap.pointerType=e.pointerType;rememberPoolPosition(c.id);}} onClick={e=>{if(activatedPhoto(e,previousTap,true)){if(!poolPosition.current)rememberPoolPosition(c.id);setSlots(old=>toggleCandidate(old,c));setFocus(null);}}}><Photo candidate={c}/></button>
 <PoolCandidateName candidate={c} copy={t} disabled={busy} onSave={name=>renamePoolCandidate(c.id,name)}/>
 <button type="button" className="tn-remove-candidate" aria-label={c.name?`${t.remove} ${c.name}`:t.remove} title={t.remove} disabled={busy} onClick={()=>removeCandidate(c.id)}>×</button>
 </div>;})}</div>
 {!visibleCandidates.length&&(stage==='home'&&!templateSource&&!publicId
  ? <div className="tn-pool-placeholder tn-pool-start">
     <p role="status"><strong>{t.poolEmptyTitle}</strong><span>{t.poolEmptyHint}</span></p>
     <button type="button" className="tn-pool-start-upload" disabled={busy} onClick={()=>pickUpload()}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
       <path d="M12 15V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>
      </svg>
      {t.upload}
     </button>
    </div>
  : <p className="tn-pool-placeholder">{templateSource&&!templatePoolLoaded?t.templateCandidatePrompt:t.empty}</p>)}
 {visibleCandidates.length>limit&&<button className="tn-more-button" onClick={()=>setLimit(n=>n+CANDIDATE_PAGE_SIZE)}>{t.more}<span className="tn-pool-remainder" dir="ltr"> (+{Math.min(CANDIDATE_PAGE_SIZE,visibleCandidates.length-limit)})</span></button>}
 </div>
 {!templateSource&&<div className="tn-pool-game"><div className="tn-game-start"><GameCountSelect lang={lang} value={gameCount} onChange={setGameCount} total={candidates.length} disabled={busy}/><button className="tn-primary" disabled={busy||candidates.length<9} onClick={startGame}>{t.game}</button></div></div>}
 </section>}
 </div>
 {(showEditor||stage==='preview'&&!publicId)&&<div className="tn-share-notice">{t.memberUploadHelp.split('\n').map((line,i)=><p key={i} className={i===1?'tn-upload-warning':undefined}>{line}</p>)}</div>}
 {stage==='preview'&&<div className="tn-actions tn-sticky tn-result-actions"><strong aria-live="polite">{count} / 9</strong>{(!publicId||canEdit)&&<button disabled={busy} onClick={requestEdit}>{t.edit}</button>}<button type="button" className="tn-candidate-names-button" aria-pressed={showNames} onClick={()=>setPreviewNames(!showNames)}>{showNames?t.hideCandidateNames:t.showCandidateNames}</button>{publicId&&!publicBoard?.unlisted&&<DeleteBoard id={publicId} lang={lang} onDeleted={onHome}/>}<button className="tn-primary" disabled={busy||!ready} onClick={download}>{busy?t.loading:'↓ '+t.download}</button><button disabled={busy||!count} onClick={share}>{busy&&quietOperation?t.loading:t.share}</button>{!editingId&&!shared&&<PublishBoard label={registration.register} onLocalGuest={requireUploadLogin} existingId={editingId} sourceIds={sourceIds} category={category} slots={slots} title={title} autoTitle={!titleIsCustom&&(!title.trim()||(baseTitle!==null&&title.trim()===baseTitle.trim()))} names={names} design={design} showRanks={showRanks} lang={lang} disabled={busy||!count||!!editingId&&!changedSinceSave} onNotice={showShareNotice} onPublished={publishedBoard}/>}</div>}

 {uploadGate&&createPortal(<div className="top-nine tn-picker-overlay tn-public-overlay" dir={lang==='ar'?'rtl':'ltr'}><section className="tn-publish-dialog" role="dialog" aria-modal="true" aria-labelledby="tn-upload-access-title"><h2 id="tn-upload-access-title">{registration.title}</h2><p className="tn-upload-warning">{registration.help}</p><p>{registration.kept}</p>{authSaveError&&<p role="alert">{t.draftSaveFailed}</p>}<div className="tn-actions"><button autoFocus disabled={authSaving} onClick={privateView}>{t.privateView}</button><button className="tn-primary" disabled={authSaving} onClick={()=>continueToAuth('login')}>{authSaving?t.loading:registration.login}</button><button disabled={authSaving} onClick={()=>continueToAuth('signup')}>{registration.signup}</button><button disabled={authSaving} onClick={()=>setUploadGate(false)}>{registration.keepEditing}</button></div></section></div>,document.body)}
 {shareNotice&&<div ref={shareNoticeRef} className="tn-action-notice tn-upload-warning" role="alert"><p>{shareNotice}</p></div>}
 {stage==='preview'&&(shareURL||(publicId&&!changedSinceSave))&&<SocialShareButtons lang={lang} title={displayTitle} url={shareURL||`${window.location.origin}/${lang}/mytop9/${encodeURIComponent(publicId)}`}/>}
 {shareURL&&<div className="tn-share"><span>{t.share}</span><div className="tn-share-row"><input ref={shareInputRef} aria-label={t.share} type="text" readOnly value={shareURL} onFocus={e=>e.target.select()}/><button type="button" onClick={copyShareLink}>{t.copyLink}</button></div>{copyStatus&&<p className="tn-copy-status" role="status">{copyStatus==='copied'?t.linkCopied:t.copyLinkFailed}</p>}</div>}
 </>}
 {stage==='home'&&<>
 {!templateSource&&!publicId&&list.frames&&<section className="tn-blank-frames">
   <h2>{list.frameLabel}</h2>
   {list.frames.map(frame=><a key={frame.src} href={frame.src} download>{frame.label} PNG</a>)}
 </section>}
 {listingAd}
 {page===1&&activeCategory==='all'&&!searched&&<RecentTopNineLinks BoardPreview={PublicBoardPreview}/>}
 {page===1&&activeCategory==='all'&&!searched&&<HomeGuide lang={lang} kind="nine"/>}
 </>}
 {draftNotice&&<p className="tn-draft-notice" role="status">{draftNotice}</p>}
 {editRequest&&<GuestEditPrompt id={publicId} nickname={publicBoard?.authorNickname} lang={lang} onClose={()=>setEditRequest(null)} onVerified={()=>{const request=editRequest;setEditRequest(null);if(request.loadDraft)loadDraft();else editBoard(request.draft);}}/>}
 {templateSource&&!publicId&&<SocialShareButtons lang={lang} title={templatePageTitle(templateSource,lang)} url={`${window.location.origin}/${lang}/mytop9/templates/${encodeURIComponent(templateSource.id)}`}/>}
 {templateSource&&stage==='pick'&&<TemplateDiscovery cup={templateSource} kind="nine" lang={lang}/>}
 {stage==='preview'&&sourceIds.length>0&&<SourceWorldcupCards sourceIds={sourceIds} lang={lang}/>}
 {publicId&&!publicBoard?.unlisted&&stage==='preview'&&<ResultRecommendations kind="nine" id={publicId} lang={lang} sourceIds={sourceIds} authorId={publicBoard?.authorId} topicOnly/>}
 {publicId&&!publicBoard?.unlisted&&stage==='preview'&&<CommentBox cupId={publicId} kind="top-nine"/>}
 {sitePicker&&<SiteCandidatePicker lang={lang} onAdd={addSiteCandidates} onClose={()=>setSitePicker(false)}/>}
 {stage==='preview'&&<CandidateImageHover hover={photoHover.hover} onClose={photoHover.hide} />}
 {stage==='preview'&&previewVideo&&<BoardVideo video={previewVideo} closeLabel={t.close} onClose={()=>setPreviewVideo(null)} />}
 {downloadImage&&<ImageDownload blob={downloadImage} lang={lang} onClose={()=>setDownloadImage(null)}/>}
 </main>;
}

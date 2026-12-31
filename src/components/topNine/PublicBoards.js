import CategoryNav from './CategoryNav';
import {categoryValues} from './categoryGroups';
import {searchCategoryBoards} from './searchCategoryBoards';
import searchCopy from './searchCopy.json';
import {guestPhotoBlob,beginGuestImageUpload,completeGuestImageUpload,cancelGuestImageUpload,guestUploadCopy} from '../../utils/guestContentUpload';
import collageLayout from './collageLayout.js';
import {getGuestEditSession,rememberGuestEditSession,clearGuestEditSession} from './guestEditSession';
import {ownsGuestBoard,rememberGuestBoard} from './guestOwnership';
import categoryLabels from './categoryLabels.json';
import {localizedBoardTitle,loadBoardTitleSources} from './localizedTitle';
import {Link} from 'react-router-dom';
import {createPortal} from 'react-dom';
import {authoredTitle,publishWithTitleRetry} from './publicTitle';
import {prepareMemberSlots} from "./memberImages";
import copy from './copy.json';
import {guestSalt,guestProof,normalizeGuestSalt} from './guestProof';
import React,{useEffect,useState} from 'react';
import {supabase} from '../../utils/supabaseClient';
import {makeShareHash,readShared,isShareable} from './core';
import {BoardThumbnail} from './BoardThumbnail';
export {BoardThumbnail};
import {hasBadword} from '../../badwords-multilang';
// The public RPC stores nine image records. Use one shared static tile for empty positions.
const emptyTile={id:'tn-empty-cell',name:'',src:'https://www.onepickgame.com/top-nine-empty.png',zoom:1,x:50,y:50};
// Member edits reuse the publication check for 30 seconds after creation.
// Keep just the latest successful creation in this tab. An edit never restarts it.
const MEMBER_WAIT_MS=30000;
let lastCreation=null;
function useSaveWait(boardId){
 const [retry,setRetry]=useState(null);
 const creation=boardId && lastCreation?.id===boardId ? lastCreation.until : 0;
 const deadline=retry?.id===boardId ? retry.until : creation;
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{
  if(!deadline)return;
  let timer;
  function tick(){
   const current=Date.now(),left=deadline-current;
   setNow(current);
   if(left>0)timer=setTimeout(tick,left%1000||1000);
  }
  tick();
  return ()=>clearTimeout(timer);
 },[deadline]);
 function waitUntil(until){
  setNow(Date.now());
  setRetry({id:boardId,until});
 }
 return [Math.max(0,Math.ceil((deadline-now)/1000)),waitUntil];
}

export function PublishBoard({slots,title,names,lang,onPublished,onNotice,onLocalGuest,label,disabled=false,sourceIds=[],category='',existingId='',autoTitle=false,design='classic',showRanks=false}) {
 const t=copy[lang]||copy.en,[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[open,setOpen]=useState(false),[guest,setGuest]=useState(false),[nickname,setNickname]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[editSalt,setEditSalt]=useState('');
 const [seconds,waitUntil]=useSaveWait(existingId);
 const action=existingId?t.saveChanges:(label||t.publish);
 const waitText=seconds>0?t.saveWait.replace('{seconds}',String(seconds)).replace('{action}',action):'';
 async function saveBoard(auth){
  let uploadJob=null;
  try{
   if(hasBadword(title,lang)||slots.some(c=>c&&hasBadword(c.name,lang))||hasBadword(auth.nickname,lang))throw Error('TEXT');
   let prepared=slots;
   if(auth.guest){
    const locals=[...new Set(slots.filter(c=>c&&!isShareable(c)).map(c=>c.src))];
    if(locals.some(src=>!/^data:image\/(jpeg|png|webp);base64,/i.test(src)))throw Error('GUEST_IMAGE_INVALID');
    const blobs=[];for(const src of locals)blobs.push(await guestPhotoBlob(src,512*1024));
    uploadJob=await beginGuestImageUpload('nine',blobs);
    if(uploadJob)prepared=slots.map(c=>c&&!isShareable(c)?{...c,src:uploadJob.urls[locals.indexOf(c.src)]}:c);
   }else prepared=await prepareMemberSlots(slots);
   makeShareHash(prepared,title,names,showRanks,design);
   const result=await publishWithTitleRetry(supabase,{p_title:authoredTitle(title,auth.nickname),p_custom_title:!autoTitle,p_slots:prepared.map(c=>c??emptyTile),p_names:names,p_show_ranks:showRanks,p_nickname:auth.guest?auth.nickname:null,p_salt:auth.salt||null,p_proof:auth.proof||null,p_source_worldcup_ids:sourceIds,p_category:category,...(design==='cards'||existingId?{p_design:design}:{}),...(existingId?{p_board_id:existingId}:{})});
   if(!result.data)throw Error('PUBLISH_FAILED');
   if(!auth.guest&&!existingId)lastCreation={id:result.data,until:Date.now()+MEMBER_WAIT_MS};
   await completeGuestImageUpload(uploadJob);
   if(auth.guest){rememberGuestBoard(result.data);rememberGuestEditSession(result.data,auth);}
   setMessage(t.published);setOpen(false);setPassword('');setConfirm('');onPublished(result.data);
  }catch(error){
   if(uploadJob)await cancelGuestImageUpload(uploadJob);
   if(error?.message!=='BOARD_WAIT')throw error;
   // No per-board deadline for the shared guest limit. Suggest a short retry
   // there and when the member's creation time is unavailable or out of range.
   const now=Date.now(),until=Date.parse(auth.createdAt)+MEMBER_WAIT_MS;
   waitUntil(until>now && until<=now+MEMBER_WAIT_MS ? until : now+5000);
   onNotice?.('');
  }
 }
 async function begin(){if(disabled||busy||seconds>0)return;setMessage('');setBusy(true);try{
  let createdAt;
  const {data}=await supabase.auth.getUser();const isGuest=!data?.user||data.user.is_anonymous;
  setGuest(isGuest);setEditSalt('');
  if(existingId){
   const original=await supabase.from('top_nine_public_boards').select('author_id,guest_nickname,created_at').eq('id',existingId).maybeSingle();
   if(original.error||!original.data)throw Error('EDIT_PERMISSION');
   if(original.data.author_id){
    if(isGuest||original.data.author_id!==data.user.id)throw Error('EDIT_PERMISSION');
    createdAt=original.data.created_at;
   }
   else{
    if(!isGuest)throw Error('EDIT_PERMISSION');
    const cached=getGuestEditSession(existingId);
    if(cached){await saveBoard({...cached,guest:true,nickname:original.data.guest_nickname||cached.nickname});return;}
    const salt=await supabase.rpc('get_top_nine_guest_salt',{p_id:existingId});
    if(salt.error||!salt.data)throw Error('EDIT_PERMISSION');setEditSalt(normalizeGuestSalt(salt.data));setNickname(original.data.guest_nickname||'OnePick');
   }
  }
  if(!isGuest){
   const profile=await supabase.from('profiles').select('nickname').eq('id',data.user.id).maybeSingle();
   const memberNickname=profile.data?.nickname||data.user.user_metadata?.nickname||data.user.user_metadata?.name||('OnePick-'+data.user.id.slice(0,6));
   await saveBoard({guest:false,nickname:memberNickname,createdAt});
   return;
  }
  setOpen(true);onNotice?.('');
 }catch(error){if(existingId)clearGuestEditSession(existingId);const text=error.message==='EDIT_PERMISSION'?t.editDenied:['LOCAL_SHARE','MEMBER_REQUIRED','PRIVATE_IMAGE'].includes(error.message)?t.localShare:t.error;if(onNotice)onNotice(text);else setMessage(text);}finally{setBusy(false);}}
 async function publish(e){e.preventDefault();if(busy||seconds>0)return;setBusy(true);setMessage('');try{
  if(guest&&(password.length<4||!existingId&&password!==confirm))throw Error('PASSWORD');
  const salt=guest?(editSalt||guestSalt()):null,proof=guest?await guestProof(password,salt):null;
  await saveBoard({guest,nickname,salt,proof});
 }catch(error){if(existingId)clearGuestEditSession(existingId);const c=guestUploadCopy[lang]||guestUploadCopy.en;setMessage(error.message==='GUEST_UPLOAD_RATE'?c.rate:/^GUEST_IMAGE/.test(error.message)?c.type:/^GUEST_UPLOAD/.test(error.message)?c.failed:t.publishFailed);}finally{setBusy(false);}}
 return <><button className={label?"tn-publish-button tn-primary":"tn-publish-button"} disabled={busy||disabled||seconds>0} onClick={begin}>{action}</button>
  {!open&&waitText&&<span className="tn-publish-status" role="timer">{waitText}</span>}
  {!open&&message&&!onNotice&&<div className="tn-publish-status" role="status"><p>{message}</p>{message===t.localShare&&<a href={`/${lang}/login`}>{t.memberAccess}</a>}</div>}{open&&createPortal(<div className="top-nine tn-picker-overlay tn-public-overlay" dir={lang==='ar'?'rtl':'ltr'}><section className="tn-publish-dialog" role="dialog" aria-modal="true" aria-label={action}><h2>{action}</h2><form onSubmit={publish}>{guest&&<>{!existingId&&<label>{t.nickname}<input required minLength={2} maxLength={30} value={nickname} onChange={e=>setNickname(e.target.value)}/></label>}<label>{t.password}<input type="password" required minLength={4} maxLength={100} autoComplete={existingId?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)}/></label>{!existingId&&<label>{t.confirmPassword}<input type="password" required minLength={4} maxLength={100} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>}</>}
  {waitText&&<p role="timer">{waitText}</p>}
  {message&&<p role="alert">{message}</p>}<div className="tn-actions"><button className="tn-primary" disabled={busy||seconds>0}>{action}</button><button type="button" disabled={busy} onClick={()=>{setOpen(false);setPassword('');setConfirm('');setMessage('');}}>{t.close}</button></div></form></section></div>,document.body)}</>;
}
export function PublicBoardPreview({slots,design}) {
 const cardDesign=design==='cards';
 return <div className={'tn-mini-grid '+(cardDesign?'tn-mini-cards':'tn-collage')} dir="ltr">
  {slots.map((candidate,index)=><div key={index} className="tn-mini-cell" style={cardDesign?undefined:collageLayout.layouts[index].style}>
   {candidate?<BoardThumbnail candidate={candidate} index={index} cardDesign={cardDesign}/>:<span className="tn-mini-empty"/>}
  </div>)}
  {!cardDesign&&<svg className="tn-collage-lines" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d={collageLayout.boundaryPath} vectorEffect="non-scaling-stroke"/></svg>}
 </div>;
}
export default function PublicBoards({lang,tick=0,searchTerm='',category='all',hideCategoryNav=false,galleryRef}) {
 const [moderator,setModerator]=useState(false);
 useEffect(()=>{let live=true;Promise.resolve().then(()=>supabase.rpc('is_top_nine_moderator')).then(({data,error})=>{if(live)setModerator(!error&&data===true);}).catch(()=>{});return()=>{live=false;};},[]);
 const [sort,setSort]=useState('latest');
 // The upper search seeds the gallery. Local edits never change the preset results.
 const parentTerm=String(searchTerm||'').normalize('NFC').trim().slice(0,100);
 const [filter,setFilter]=useState({parentTerm,text:parentTerm,term:parentTerm,composing:false});
 const {text,term:keyword,composing}=filter.parentTerm===parentTerm
   ?filter:{text:parentTerm,term:parentTerm,composing:false};
 useEffect(()=>{
   if(filter.parentTerm!==parentTerm){
     setFilter({parentTerm,text:parentTerm,term:parentTerm,composing:false});
     return;
   }
   const next=text.normalize('NFC').trim().slice(0,100);
   // In-progress Hangul syllables can stay in composition until the next keystroke.
   if(next===keyword||(composing&&!/[가-힣]$/.test(next))|| (composing&&next.length<2))return;
   const timer=setTimeout(()=>setFilter(old=>({...old,term:next})),next?350:0);
   return()=>clearTimeout(timer);
 },[filter.parentTerm,parentTerm,text,keyword,composing]);
 const listingKey=JSON.stringify([category,sort,tick,keyword]);
 const [paging,setPaging]=useState({key:listingKey,page:0});const page=paging.key===listingKey?paging.page:0;
 // A cursor belongs only to the currently displayed search in this gallery.
 const searchCursor=React.useRef(null);
 useEffect(()=>{
   if(paging.key!==listingKey)setPaging({key:listingKey,page:0});
 },[listingKey,paging.key]);
 const searchText=searchCopy[lang]||searchCopy.en;
 const t=copy[lang]||copy.en,ko=lang==='ko',[guestDelete,setGuestDelete]=useState(null),[deletePassword,setDeletePassword]=useState(''),[deleting,setDeleting]=useState(false),[rows,setRows]=useState([]),[more,setMore]=useState(false),[error,setError]=useState(false),[retry,setRetry]=useState(0),[actor,setActor]=useState(null),[busy,setBusy]=useState(false);
 useEffect(()=>{let live=true;supabase.auth.getUser().then(({data})=>{if(live)setActor(data.user?.id);});return()=>{live=false;};},[]);
 useEffect(()=>{let live=true;const controller=new AbortController(),request=q=>q.abortSignal?q.abortSignal(controller.signal):q;setBusy(true);setError(false);if(page===0){searchCursor.current=null;setRows([]);setMore(false);}(async()=>{
 if(keyword)return searchCategoryBoards(supabase,{keyword,category,sort,page,signal:controller.signal,cursor:searchCursor.current});
 let query=supabase.from('top_nine_public_boards').select('id,title,slots,show_names,show_ranks,created_at,author_id,guest_nickname,source_worldcup_ids,category,view_count,title_is_custom,design');
 if(category!=='all')query=query.in('category',categoryValues(category));
 if(sort==='popular')query=query.order('view_count',{ascending:false,nullsFirst:false});
 return request(query.order('created_at',{ascending:false}).order('id').range(page*12,page*12+11));
 })().then(async({data,error,cursor})=>{
   if(!live)return;
   if(error||!Array.isArray(data)){setError(true);return;}
   // Design flags and translated titles depend on the same page, not on each other.
   const [flags,titleSources]=await Promise.all([
     keyword&&data.length ? request(supabase.from('top_nine_public_boards')
       .select('id,title_is_custom,design').in('id',data.map(row=>row.id))) : null,
     loadBoardTitleSources(supabase,data,controller.signal)
   ]);
   if(!live)return;
   if(flags?.error){setError(true);return;}
   if(flags){
     const byId=new Map((flags.data||[]).map(row=>[String(row.id),row]));
     data=data.map(row=>({...row,title_is_custom:byId.get(String(row.id))?.title_is_custom===true,design:byId.get(String(row.id))?.design}));
   }
   const enriched=data.map(row=>({...row,titleSources}));
   // Only commit the next offsets when the full page (including design flags) succeeded.
   searchCursor.current=cursor;
   setRows(old=>page?[...old,...enriched]:enriched);
   setMore(data.length===12);
 }).catch(()=>{if(live)setError(true);}).finally(()=>{if(live)setBusy(false);});
 return()=>{live=false;controller.abort();};
 },[page,tick,retry,category,sort,keyword]);
 async function remove(id){if(!window.confirm(ko?'공개 목록에서 삭제할까요?':'Delete this public collage?'))return;const {error}=await supabase.rpc(moderator?'admin_delete_top_nine_board':'delete_top_nine_board',{p_id:id});if(error)setError(true);else {searchCursor.current=null;setRows(r=>r.filter(c=>c.id!==id));}}
 async function removeGuest(e){e.preventDefault();setDeleting(true);try{const saltResult=await supabase.rpc('get_top_nine_guest_salt',{p_id:guestDelete});if(saltResult.error||!saltResult.data)throw Error('GUEST');const proof=await guestProof(deletePassword,saltResult.data);const {data,error}=await supabase.rpc('delete_top_nine_guest_board',{p_id:guestDelete,p_proof:proof});if(error||!data)throw Error('GUEST');searchCursor.current=null;setRows(rows=>rows.filter(r=>r.id!==guestDelete));setGuestDelete(null);setDeletePassword('');}catch{setError(true);}finally{setDeleting(false);}}
 // Only filter already loaded cards while waiting for the existing debounced search.
 const typed=text.normalize('NFC').trim();
 const needle=typed.toLowerCase().replace(/\s/g,'');
 const visibleRows=needle&&typed!==keyword?rows.filter(row=>
   [row.title,localizedBoardTitle(row,row.titleSources,lang),row.guest_nickname]
     .some(value=>String(value||'').normalize('NFC').toLowerCase().replace(/\s/g,'').includes(needle))
 ):rows;
 return <section className="tn-gallery" tabIndex={-1} ref={galleryRef}><h2>{parentTerm?searchText.boards:searchText.community}</h2>
 <form className="tn-community-search" role="search" aria-label={searchText.community}
   onSubmit={event=>{
     event.preventDefault();
     if(!composing)setFilter(old=>({...old,term:text.normalize('NFC').trim().slice(0,100)}));
   }}>
   <input type="search" maxLength={100} value={text}
     aria-label={searchText.community+' · '+searchText.search}
     placeholder={ko?'공개 구절판 취향표 검색':searchText.search}
     onCompositionStart={()=>setFilter(old=>({...old,composing:true}))}
     onCompositionEnd={event=>{const value=event.currentTarget.value;setFilter(old=>({...old,text:value,composing:false}));}}
     onChange={event=>{const value=event.currentTarget.value;setFilter(old=>({...old,text:value}));}}/>
   <button type="submit">{searchText.search}</button>
 </form>
 {!hideCategoryNav&&<CategoryNav lang={lang} category={category}/>}
 <div className="tn-sort-filters" role="group" aria-label={ko?'정렬':'Sort'}>{[['popular',ko?'인기순':'Popular'],['latest',ko?'최신순':'Latest']].map(([key,label])=><button key={key} type="button" aria-pressed={sort===key} onClick={()=>{if(sort===key)return;setSort(key);setRows([]);}}>{label}</button>)}</div>
 {error?<p role="alert">{ko?'목록을 불러오지 못했어요.':'Unable to load the gallery.'} <button onClick={()=>setRetry(n=>n+1)}>{ko?'다시 시도':'Retry'}</button></p>:!busy&&!rows.length?<p>{keyword?t.empty:ko?'아직 공개된 구절판 취향표가 없어요. 첫 구절판 취향표를 공유해 보세요.':'No public collages yet. Share the first one.'}</p>:null}
 {busy&&<p role="status">{t.loading}</p>}
 <div className="tn-public-cards" aria-busy={busy}>{visibleRows.map(row=>{let data;try{data=readShared(makeShareHash(row.slots.map(c=>c?.id===emptyTile.id&&c.src===emptyTile.src?null:c),row.title,row.show_names,row.show_ranks,row.design));}catch{return null;}return <article key={row.id}><Link className="tn-public-card-link" to={`/${lang}/mytop9/${row.id}`}><PublicBoardPreview slots={data.slots} design={data.design}/><strong title={localizedBoardTitle(row,row.titleSources,lang)}>{localizedBoardTitle(row,row.titleSources,lang)}</strong></Link>{(!row.author_id?ownsGuestBoard(row.id):actor===row.author_id)&&<Link className="tn-public-edit-link" to={`/${lang}/mytop9/${row.id}?edit=1`}>{t.edit}</Link>}{!moderator&&!row.author_id&&ownsGuestBoard(row.id)&&<button onClick={()=>setGuestDelete(row.id)}>{t.deleteBoard}</button>}{(moderator||row.author_id&&actor===row.author_id)&&<button onClick={()=>remove(row.id)}>{ko?'삭제':'Delete'}</button>}</article>;})}</div>
 {more&&typed===keyword&&<button type="button" className="tn-gallery-more" disabled={busy||error} onClick={()=>setPaging({key:listingKey,page:page+1})}>{ko?'더보기':'Show more'}</button>}
 {guestDelete&&<div className="tn-picker-overlay"><form className="tn-publish-dialog" onSubmit={removeGuest}><label>{t.password}<input type="password" required minLength={4} value={deletePassword} onChange={e=>setDeletePassword(e.target.value)}/></label>{error&&<p role="alert">{t.error}</p>}<div className="tn-actions"><button disabled={deleting}>{t.deleteBoard}</button><button type="button" disabled={deleting} onClick={()=>{setGuestDelete(null);setDeletePassword('');}}>{t.close}</button></div></form></div>}
 </section>;
}

export function DeleteBoard({id,lang,onDeleted}){
 const t=copy[lang]||copy.en;
 const [permission,setPermission]=useState(null),[open,setOpen]=useState(false),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 useEffect(()=>{
  let live=true;setPermission(null);
  Promise.all([supabase.auth.getUser(),supabase.from('top_nine_public_boards').select('author_id').eq('id',id).maybeSingle(),Promise.resolve().then(()=>supabase.rpc('is_top_nine_moderator')).catch(()=>({data:false}))]).then(([auth,row,moderator])=>{
   if(!live||row.error||!row.data)return;
   const actor=auth.data?.user;
   if(moderator?.data===true)setPermission('admin');
   else if(!row.data.author_id&&ownsGuestBoard(id))setPermission('guest');
   else if(actor&&!actor.is_anonymous&&actor.id===row.data.author_id)setPermission('member');
  }).catch(()=>{});
  return()=>{live=false;};
 },[id]);
 async function remove(event){
  event.preventDefault();if(busy)return;setBusy(true);setError(false);
  try{
   let result;
   if(permission==='admin'){result=await supabase.rpc('admin_delete_top_nine_board',{p_id:id});if(result.data!==true)throw Error('DELETE_FAILED');}
   else if(permission==='guest'){
    const salt=await supabase.rpc('get_top_nine_guest_salt',{p_id:id});
    if(salt.error||!salt.data)throw Error('GUEST');
    const proof=await guestProof(password,salt.data);
    result=await supabase.rpc('delete_top_nine_guest_board',{p_id:id,p_proof:proof});
    if(!result.data)throw Error('GUEST');
   }else if(permission==='member')result=await supabase.rpc('delete_top_nine_board',{p_id:id});
   else throw Error('PERMISSION');
   if(result.error)throw result.error;
   setOpen(false);setPassword('');onDeleted?.();
  }catch{setError(true);}finally{setBusy(false);}
 }
 if(!permission)return null;
 return <><button type="button" onClick={()=>{setError(false);setOpen(true);}}>{t.deleteBoard}</button>{open&&createPortal(<div className="top-nine tn-picker-overlay tn-public-overlay" dir={lang==='ar'?'rtl':'ltr'}><section className="tn-publish-dialog" role="dialog" aria-modal="true" aria-label={t.deleteBoard}><h2>{t.deleteBoard}</h2><form onSubmit={remove}>{permission==='guest'&&<label>{t.password}<input type="password" required minLength={4} maxLength={100} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>}{error&&<p role="alert">{t.error}</p>}<div className="tn-actions"><button type="submit" disabled={busy}>{t.deleteBoard}</button><button type="button" disabled={busy} onClick={()=>{setOpen(false);setPassword('');}}>{t.close}</button></div></form></section></div>,document.body)}</>;
}

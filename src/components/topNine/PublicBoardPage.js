import {onEngagedView} from '../../utils/engagedView';
import {recordBoardView} from './viewTracking';
import {loadShortLink} from './shortLinks';
import {draftStore} from './draft';
import {ownsGuestBoard,rememberGuestBoard} from './guestOwnership';
import {loadBoardTitleSources} from './localizedTitle';
import React,{useEffect,useState} from 'react';
import {Link,useNavigate,useParams,useLocation} from 'react-router-dom';
import TopNinePage from '../TopNinePage';
import Seo from '../../seo/Seo';
import {supabase} from '../../utils/supabaseClient';
import {readBoardData} from './core';
import copy from './copy.json';

function toPublicBoard(data,titleSources) {
 const slots=data.slots?.map(candidate=>candidate?.id==='tn-empty-cell'&&candidate.src==='https://www.onepickgame.com/top-nine-empty.png'?null:candidate);
 const board=readBoardData({slots,title:data.title,names:data.show_names,showRanks:data.show_ranks,design:data.design});
 if(!board)return null;
 return {...board,unlisted:!!data.unlisted,isGuest:!data.author_id&&!data.unlisted,
  category:data.category||'',titleIsCustom:data.title_is_custom===true,authorId:data.author_id,
  authorNickname:data.guest_nickname||'',titleSources,sourceIds:data.source_worldcup_ids||[]};
}

function initialBoard(id,lang) {
 try {
  const node=document.getElementById('top-nine-board-data');
  const initial=JSON.parse(node?.textContent||'null');
  if(initial?.lang!==lang||initial.board?.id!==id||initial.board.unlisted)return null;
  const board=toPublicBoard(initial.board,initial.board.titleSources||[]);
  return board?{data:initial.board,board}:null;
 }catch{return null;}
}

export default function PublicBoardPage(){
 const location=useLocation();
 const refreshBoard=location.state?.refreshBoard;
 const {lang:routeLang,id}=useParams(),navigate=useNavigate(),lang=copy[routeLang]?routeLang:'en',t=copy[lang];
 const [settled,setSettled]=useState(null),[retry,setRetry]=useState(0);
 const [initial]=useState(()=>initialBoard(id,lang));
 const requestKey=JSON.stringify([id,refreshBoard,retry]);
 const bootstrap=!refreshBoard&&!retry&&initial?.data.id===id?initial:null;
 const result=settled?.key===requestKey?settled.result:(bootstrap?{board:bootstrap.board,canEdit:false}:null);
 const publicResult=Boolean(result?.board&&!result.board.unlisted);
 useEffect(()=>{
  if(!publicResult)return;
  return onEngagedView('board',id,()=>{
   recordBoardView(supabase,id).catch(error=>console.warn('Top 9 view tracking failed',error.code||'NETWORK'));
  });
 },[id,publicResult]);
 useEffect(()=>{
  let live=true;
  const setResult=result=>{if(live)setSettled({key:requestKey,result});};
  async function load(){
   try {
    let data=bootstrap?.data;
    if(bootstrap)document.getElementById('top-nine-board-data')?.remove();
    if(!data){
     const response=await supabase.from('top_nine_public_boards').select('id,title,slots,show_names,show_ranks,author_id,source_worldcup_ids,guest_nickname,category,title_is_custom,design').eq('id',id).maybeSingle();
     if(!live)return;
     if(response.error)throw response.error;
     data=response.data||await loadShortLink(supabase,id);
    }
    if(!live)return;
    if(!data){setResult({missing:true});return;}
    const [titleSources,auth]=await Promise.all([
     bootstrap?bootstrap.board.titleSources:data.unlisted?[]:loadBoardTitleSources(supabase,[data]),
     Promise.resolve().then(()=>supabase.auth.getUser()).catch(()=>null),
    ]);
    if(!live)return;
    const board=bootstrap?.board||toPublicBoard(data,titleSources);
    const actor=auth?.data?.user;
    const oldDraft=!data.unlisted&&!data.author_id&&!ownsGuestBoard(id)?await Promise.resolve().then(()=>draftStore()).catch(()=>null):null;
    const guestOwner=ownsGuestBoard(id)||oldDraft?.boardId===id;
    if(!data.author_id&&guestOwner)rememberGuestBoard(id);
    const canEdit=!data.unlisted&&(data.author_id?!!actor&&!actor.is_anonymous&&actor.id===data.author_id:guestOwner);
    if(!live)return;
    setResult(board?{canEdit,board}:{error:true});
   }catch{if(!bootstrap)setResult({error:true});}
  }
  load();
  return()=>{live=false;};
 },[id,requestKey,bootstrap]);
 if(!result)return <main className="top-nine tn-public-loading"><div role="status" aria-label={t.loading}><span className="tn-public-spinner" aria-hidden="true"/></div></main>;
 if(result.board)return <TopNinePage key={id} publicBoard={result.board} publicId={id} canEdit={result.canEdit} onHome={()=>navigate('/'+lang+'/mytop9')}/>;
 return <main className="top-nine">{result.missing&&<Seo title={t.title+' | One Pick Game'} lang={lang} slug={'mytop9/'+id} indexable={false}/>}<p role="status">{result.error?t.error:t.empty}</p>{result.error&&<button onClick={()=>setRetry(n=>n+1)}>{t.retry}</button>}<Link to={'/'+lang+'/mytop9'}>{lang==='ko'?'구절판 취향표 홈으로':t.back}</Link></main>;
}

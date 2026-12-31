import {isTopNineTemplateExcluded} from '../../utils/topNineSourceMedia';
import React,{useEffect,useMemo,useState} from 'react';
import {supabase} from '../../utils/supabaseClient';
import {templateTitle} from '../../utils/templateTitles';
import {Card} from './TemplateDiscovery';
import {Link} from 'react-router-dom';
import tierCopy from './sourceTierCopy.json';
import nineCopy from './sourceNineCopy.json';
import {candidateMedia,hasTemplateMedia,publicCandidateMedia} from '../../utils/worldcupCandidateMedia';
export default function WorldcupCreationCards({cup,lang='en',compact=false,children}){
 const id=String(cup?.id||''),[state,setState]=useState(null);
 const pool=cup?.data;
 const showNine=useMemo(()=>!isTopNineTemplateExcluded(id) && hasTemplateMedia(pool),[id,pool]);
 const candidates=useMemo(()=>{
  const previews=[];
  // Keep the first preview for the tier card even without a My Top 9 template.
  if(compact||!Array.isArray(pool))return previews;
  for(const candidate of pool){
   const src=candidateMedia(candidate);
   if(src)previews.push({src,zoom:1,x:50,y:50});
   if(previews.length===(showNine?9:1))break;
  }
  return previews;
 },[pool,showNine,compact]);
 useEffect(()=>{
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))return;
  let live=true;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3500);
  const read=async query=>{try{const {data,error}=await query.abortSignal(controller.signal);return error?[]:(data||[]);}catch{return [];}};
  Promise.all([
   read(supabase.from('worldcup_tier_preset_cards').select(compact?'id':'id,tier_preset_title_translations,tier_preset_thumbnail_url').eq('id',id)),
   compact ? [] : read(supabase.from('tier_preset_thumbnails').select('image_url').eq('source_worldcup_id',id)),
   !compact && showNine ? read(supabase.from('top_nine_templates').select('title_translations').eq('source_worldcup_id',id)) : [],
   !compact && showNine ? read(supabase.from('top_nine_thumbnails').select('image_url').eq('source_worldcup_id',id)) : [],
  ]).then(([tiers,tierImages,nines,nineImages])=>{if(live)setState({id,tier:tiers[0],tierImage:tierImages[0]?.image_url,nine:nines[0],nineImage:nineImages[0]?.image_url});}).finally(()=>clearTimeout(timer));
  return()=>{live=false;clearTimeout(timer);controller.abort();};
 },[id,showNine,compact]);
 if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))return null;
 const saved=state?.id===id?state:{};
 // Link to the public template whenever it exists. Only a plain candidate
 // import needs the editor flag to generate the initial translated title.
 const preset=cup?.is_tier_preset===true||saved.tier?.id===id;
 const tierHref=`/${lang}/tier-list/create/${id}`+(preset?'':'?from=source-candidates');
 // Text links beside Start need only the tier preset flag. Other pages
 // keep their full cards, thumbnails and translated template names.
 if(compact)return <div className="worldcup-creation-actions round-alternatives">
   {showNine && <h2><Link className="round-source-link" to={`/${lang}/mytop9/templates/${id}`}>{nineCopy[lang]||nineCopy.en}</Link></h2>}
   <h2><Link className="round-source-link" to={tierHref} rel={preset?undefined:'nofollow'}>{tierCopy[lang]||tierCopy.en}</Link></h2>
   {children}
 </div>;
 const tierImage=publicCandidateMedia(saved.tierImage)||publicCandidateMedia(saved.tier?.tier_preset_thumbnail_url)||candidates[0]?.src;
 const nineImage=publicCandidateMedia(saved.nineImage);
 const tierTitle=templateTitle({...cup,tier_preset_title_translations:saved.tier?.tier_preset_title_translations||cup.tier_preset_title_translations},'tier',lang);
 const nineTitle=templateTitle({...cup,top_nine_title_translations:saved.nine?.title_translations},'nine',lang);
 return <section className="template-discovery result-source-worldcups result-source-actions worldcup-creation-actions" dir={lang==='ar'?'rtl':undefined}>
  <div className="td-group td-source-group"><h2>{tierCopy[lang]||tierCopy.en}</h2><div className="result-source-worldcup-grid"><Card kind="tier" row={{href:tierHref,editorOnly:!preset,label:tierTitle,image:tierImage}}/></div></div>
  {showNine && <div className="td-group td-source-group">
   <h2>{nineCopy[lang]||nineCopy.en}</h2>
   <div className="result-source-worldcup-grid">
    <Card kind="nine" row={{href:`/${lang}/mytop9/templates/${id}`,label:nineTitle,image:nineImage,slots:nineImage?undefined:Array.from({length:9},(_,i)=>candidates[i]||null)}}/>
   </div>
  </div>}
 </section>;
}

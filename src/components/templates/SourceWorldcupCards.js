import React,{useEffect,useState} from 'react';
import {supabase} from '../../utils/supabaseClient';
import sharedCards from '../../utils/sharedWorldcupCards';
import {uuid,firstImage,eligibleTemplateIds} from '../../utils/topNineSourceMedia';
import contentTitle from '../../utils/contentTitle';
import discovery from '../../seo/templateDiscovery';
import tierCopy from './sourceTierCopy.json';
import nineCopy from './sourceNineCopy.json';
import {Card} from './TemplateDiscovery';

// Reuse stored card previews. Only ambiguous My Top 9 sources need a media lookup.
export default function SourceWorldcupCards({sourceIds=[],lang='en',secondaryKind='tier'}){
 const ids=[...new Set(sourceIds.filter(id=>uuid.test(String(id))))].slice(0,9);
 const key=JSON.stringify([ids,lang,secondaryKind]);
 const [state,setState]=useState({key:'',rows:[]});
 useEffect(()=>{
  const [values,language,kind]=JSON.parse(key);
  if(!values.length)return;
  let live=true;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),3500);
  const fields='id,title,title_translations,original_language'+(kind==='nine'?','+firstImage:'');
  const query=supabase.from('worldcups').select(fields).is('deleted_at',null).in('id',values).abortSignal(controller.signal);
  const optional=async query=>{try{const {data,error}=await query.abortSignal(controller.signal);return error?[]:(data||[]);}catch{return [];}};
  const presets=optional(kind==='nine'
   ?supabase.from('top_nine_templates').select('source_worldcup_id,title_translations').in('source_worldcup_id',values)
   :supabase.from('worldcup_tier_preset_cards').select('id,title,title_translations,tier_preset_title_translations,tier_preset_thumbnail_url').in('id',values));
  const thumbnails=optional(supabase.from(kind==='nine'?'top_nine_thumbnails':'tier_preset_thumbnails').select('source_worldcup_id,image_url').in('source_worldcup_id',values));
  Promise.all([query,sharedCards.loadCards(supabase,values),presets,thumbnails]).then(async ([{data,error},previews,tierPresets,tierThumbnails])=>{
   if(!live||error)return;
   const eligible=kind==='nine'
    ? await eligibleTemplateIds(supabase,data||[],controller.signal).catch(()=>new Set())
    : new Set(values);
   if(!live)return;
   const byId=new Map(previews.map(row=>[row.cup_id,row.images]));
   const cups=new Map((data||[]).map(row=>[String(row.id),row]));
   const presetById=new Map(tierPresets.map(row=>[String(kind==='nine'?row.source_worldcup_id:row.id),row]));
   const thumbnailById=new Map(tierThumbnails.map(row=>[String(row.source_worldcup_id),row.image_url]));
   const rows=values.filter(id=>cups.has(id)).map(id=>{
    const cup=cups.get(id),preset=presetById.get(id);
    const source={...cup,top_nine_title_translations:preset?.title_translations,
     tier_preset_title_translations:preset?.tier_preset_title_translations};
    return {
     id,showSecondary:eligible.has(id),secondaryTitle:contentTitle.templateTitle(source,kind,language),
     secondaryImage:thumbnailById.get(id)||preset?.tier_preset_thumbnail_url,
     href:`/${language}/select-round/${id}`,
     label:contentTitle.worldcupTitle(cup,language),images:byId.get(id)||[]
    };
   });
   setState({key,rows});
  }).catch(()=>{}).finally(()=>clearTimeout(timer));
  return()=>{live=false;clearTimeout(timer);controller.abort();};
 },[key]);
 if(state.key!==key||!state.rows.length)return null;
 const copy=discovery.COPY[lang]||discovery.COPY.en;
 const actionCopy=secondaryKind==='nine'?nineCopy:tierCopy;
 const secondaryHeading=actionCopy[lang]||actionCopy.en;
 const secondaryRows=state.rows.filter(row=>row.showSecondary);
 return <section className="template-discovery result-source-worldcups result-source-actions" aria-label={copy.title} dir={lang==='ar'?'rtl':undefined}>
  <div className="td-group td-source-group"><h2>{copy.source}</h2><div className="result-source-worldcup-grid">{state.rows.map(row=><Card key={row.href} row={row} source versusImage/>)}</div></div>
  {secondaryRows.length>0 && <div className="td-group td-source-group td-source-tier-group">
   <h2>{secondaryHeading}</h2>
   <div className="result-source-worldcup-grid">
    {secondaryRows.map(row=><Card key={row.id} kind={secondaryKind} row={{
     href:secondaryKind==='nine'?`/${lang}/mytop9/templates/${row.id}`:`/${lang}/tier-list/create/${row.id}?from=source-candidates`,
     label:row.secondaryTitle,
     image:/^https?:\/\//i.test(row.secondaryImage||'')?row.secondaryImage:row.images[0]
    }}/>)}
   </div>
  </div>}
 </section>;
}

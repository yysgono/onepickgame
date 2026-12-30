import {readTemplateRows} from './templateListing';
import { supabase } from '../../utils/supabaseClient';
import { hasTemplateMedia } from '../../utils/worldcupCandidateMedia';
export async function sourcePage(term='',offset=0,recommended=false,options={}) {
 const query=(name,args)=>{
  const request=supabase.rpc(name,{p_query:term.trim(),p_offset:offset,...args});
  return options.signal&&request.abortSignal?request.abortSignal(options.signal):request;
 };
 let result;
 if(options.lang&&!recommended){
  try{
   result=await query('opg_nine_search_v1',{p_lang:options.lang});
  }catch{ /* Rollback or transient failure: use the original search below. */ }
  if(options.signal?.aborted)throw options.signal.reason;
 }
 if(result?.error||!Array.isArray(result?.data)){
  result=await query('search_top_nine_sources',{p_recommended:recommended});
 }
 const {data,error}=result;
 if(error)throw error;
 const rows=Array.isArray(data)?data:[];
 if(!rows.length)return rows;
 let thumbnailRequest=supabase.from('top_nine_thumbnails').select('source_worldcup_id,image_url').in('source_worldcup_id',rows.map(row=>row.id));
 if(options.signal&&thumbnailRequest.abortSignal)thumbnailRequest=thumbnailRequest.abortSignal(options.signal);
 const thumbs=await thumbnailRequest;
 const map=new Map((thumbs.data||[]).map(row=>[String(row.source_worldcup_id),row.image_url]));
 return rows.map(row=>({...row,thumbnail:map.get(String(row.id))||row.thumbnail}));
}
export async function listTemplates(admin=false) {
 if(!admin)return sourcePage('',0,true);
 const {loadAdminSources}=await import('./adminApi');
 return (await loadAdminSources()).filter(row=>row.source_worldcup_id)
   .sort((a,b)=>a.sort_order-b.sort_order || a.id.localeCompare(b.id));
}
export async function searchSources(term,offset=0,options={}){return sourcePage(term,offset,false,options);}
export async function loadSource(id) {
 const {data,error}=await supabase.from('worldcups').select('id,title,title_translations,original_language,data,category').eq('id',id).is('deleted_at',null).maybeSingle();
 if(error)throw error;if(!data)throw new Error('NOT_FOUND');return data;
}
export async function loadTemplatePage(id){
 const [raw,settings,intro,category]=await Promise.all([
  loadSource(id),
  supabase.from('top_nine_templates').select('title_translations,enabled').eq('source_worldcup_id',id).maybeSingle(),
  supabase.from('top_nine_template_intros').select('candidate_sources').eq('source_worldcup_id',id).maybeSingle(),
  supabase.from('top_nine_template_categories').select('category').eq('source_worldcup_id',id).maybeSingle()
 ]);
 if(settings.error)throw settings.error;
 if(!hasTemplateMedia(raw.data))throw new Error('NOT_FOUND');
 return {...raw,top_nine_recommended:settings.data?.enabled===true,template_category:category.error ? undefined : category.data?.category || '',
  top_nine_title_translations:settings.data?.title_translations||{},intro_sources:intro.data?.candidate_sources||[]};
}

export async function categorySourcePage(category,term='',offset=0,options={}) {
 const keyword = String(term || '').trim().slice(0, 100);
 if(keyword&&options.lang&&category!=='all'){
  try{
   const response=await fetch('/api/nine-category-search',{
    method:'POST',headers:{'Content-Type':'application/json'},signal:options.signal,credentials:'omit',
    body:JSON.stringify({category,keyword,offset,lang:options.lang}),
   });
   if(response.ok){
    const {templates}=await response.json();
    if(Array.isArray(templates)&&templates.every(row=>row?.id&&row.localizedFor===options.lang))return templates;
   }
  }catch{ /* The direct public query also works on older servers. */ }
  if(options.signal?.aborted)throw options.signal.reason;
 }
 const result = await readTemplateRows(supabase, category, offset, options.signal, keyword);
 return result.templates;
}

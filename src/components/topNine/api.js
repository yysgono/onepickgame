import {categoryValues} from './categoryGroups';
import { supabase } from '../../utils/supabaseClient';
import { hasCandidateMedia } from '../../utils/worldcupCandidateMedia';
export async function sourcePage(term='',offset=0,recommended=false,options={}) {
 let request=supabase.rpc('search_top_nine_sources',{p_query:term.trim(),p_offset:offset,p_recommended:recommended});
 if(options.signal&&request.abortSignal)request=request.abortSignal(options.signal);
 const {data,error}=await request;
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
 const {data,error}=await supabase.from('top_nine_templates').select('source_worldcup_id,title_translations,enabled,sort_order,topic').order('sort_order').limit(1000);
 if(error)throw error;if(!data?.length)return [];
 const cups=await supabase.from('worldcups').select('id,title,title_translations,category').is('deleted_at',null).in('id',data.map(t=>t.source_worldcup_id));if(cups.error)throw cups.error;
 const map=new Map(cups.data.map(c=>[c.id,c]));
 return data.filter(t=>map.has(t.source_worldcup_id)).map(t=>({...map.get(t.source_worldcup_id),...t,id:t.source_worldcup_id,top_nine_title_translations:t.title_translations}));
}
export async function searchSources(term,offset=0,options={}){return sourcePage(term,offset,false,options);}
export async function loadSource(id) {
 const {data,error}=await supabase.from('worldcups').select('id,title,title_translations,original_language,data').eq('id',id).is('deleted_at',null).maybeSingle();
 if(error)throw error;if(!data)throw new Error('NOT_FOUND');return data;
}
export async function loadTemplatePage(id){
 const raw=await loadSource(id);
 const [settings,intro]=await Promise.all([
  supabase.from('top_nine_templates').select('title_translations,enabled').eq('source_worldcup_id',id).maybeSingle(),
  supabase.from('top_nine_template_intros').select('candidate_sources').eq('source_worldcup_id',id).maybeSingle()
 ]);
 if(settings.error||intro.error)throw settings.error||intro.error;
 if(!Array.isArray(raw.data)||!raw.data.some(hasCandidateMedia))throw new Error('NOT_FOUND');
 return {...raw,top_nine_title_translations:settings.data?.title_translations||{},intro_sources:intro.data?.candidate_sources||[]};
}

export async function categorySourcePage(category,term='',offset=0,options={}) {
 let query=supabase.from('top_nine_category_cards').select('id,title,title_translations,top_nine_title_translations,category,sort_order').in('category',categoryValues(category));
 const keyword=String(term||'').trim().slice(0,100);
 if(keyword){
  const pattern='"%'+keyword.replace(/[\\%_]/g,'\\$&').replace(/"/g,'\\"')+'%"';
  query=query.or(['title',...Object.keys((require('./categoryLabels.json'))).map(lang=>'title_translations->>'+lang),...Object.keys((require('./categoryLabels.json'))).map(lang=>'top_nine_title_translations->>'+lang)].map(field=>field+'.ilike.'+pattern).join(','));
 }
 query=query.order('sort_order',{ascending:true,nullsFirst:false}).order('id').range(offset,offset+29);
 if(options.signal&&query.abortSignal)query=query.abortSignal(options.signal);
 const {data,error}=await query;if(error)throw error;
 const rows=data||[];if(!rows.length)return [];
 let request=supabase.from('top_nine_thumbnails').select('source_worldcup_id,image_url').in('source_worldcup_id',rows.map(row=>row.id));
 if(options.signal&&request.abortSignal)request=request.abortSignal(options.signal);
 const thumbs=await request;const images=new Map((thumbs.data||[]).map(row=>[String(row.source_worldcup_id),row.image_url]));
 return rows.map(row=>({...row,thumbnail:images.get(String(row.id))||''}));
}

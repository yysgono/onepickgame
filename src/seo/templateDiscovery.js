const {isTopNineTemplateExcluded} = require('../utils/topNineSourceMedia.js');
const {needsJsonArrayFilter}=require('../utils/sourceArrayFilter.js');
const sharedCards=require('../utils/sharedWorldcupCards.js');
const tierCardTitles=require('./tierCardTitles.js');
const {localizedBoardTitle}=require('../components/topNine/localizedBoardTitleCore.js');
const {loadCatalog, relatedTemplates, recommendationTitle} = require('../components/topNine/templateCatalog.js');
const {templateCategory} = require('../components/topNine/categoryGroups.js');
// Shared public, read-only card metadata for the first HTML and React UI.
const COPY=require('./templateDiscoveryCopy.json');
const nineActions=require('../components/templates/sourceNineCopy.json');
const {hasTemplateMedia}=require('../utils/worldcupCandidateMedia.js');
const catalogLabels=require('../components/catalog/labels.json');
const tierActions=require('../components/templates/sourceTierCopy.json');
function tierAction(source,kind,lang){
 if(kind!=='nine'||!source)return null;
 const id=String(source.href||'').split('/').pop();
 if(!UUID.test(id)||source.href!=='/'+lang+'/select-round/'+id)return null;
 return {href:'/'+lang+'/tier-list/create/'+id+'?from=source-candidates',label:tierActions[lang]||tierActions.en,image:media(source.tierImage)||media(source.images?.[0])};
}
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const map=v=>{if(typeof v==='string'){try{return JSON.parse(v)||{};}catch{return {};}}return v||{};};
const media=v=>typeof v==='string'&&/^https?:\/\//i.test(v)?v:'';
const image=c=>media(c?.image||c?.image_url||c?.url);
function title(row,kind,lang){
 const text=require('../utils/contentTitle.js').templateTitle(row,kind,lang);
 return kind==='nine'?recommendationTitle(text,lang):text;
}
function homeLinks(rows,kind,lang){return (rows||[]).filter(r=>UUID.test(String(r.id))).slice(0,48).map(r=>({href:`/${lang}/${kind==='tier'?'tier-list/create':'mytop9/templates'}/${r.id}`,label:title(r,kind,lang),image:media(r.tier_preset_thumbnail_url||r.thumbnail)})).filter(r=>r.label);}
// Begin after this preset in the public directory, then prefer its own category.
// Rotating the start avoids always linking to the first few administrator picks.
function relatedTiers(rows,cup){
 const valid=rows.filter(row=>UUID.test(String(row.id)));
 const start=valid.findIndex(row=>row.id===cup.id)+1;
 const others=valid.slice(start).concat(valid.slice(0,start)).filter(row=>row.id!==cup.id);
 return others.sort((a,b)=>Number(b.category===cup.category)-Number(a.category===cup.category)).slice(0,12);
}
async function load(client,cup,kind,lang,directory){
 const c=COPY[lang]||COPY.en,id=String(cup?.id||'');if(!UUID.test(id))return null;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3500);
 const execute=query=>query.abortSignal?query.abortSignal(controller.signal):query;
 // Keep optional links best-effort, but do not persist a partially loaded page at the CDN.
 let partial=false;
 const missingRows=()=>{partial=true;return [];};
 const asRows=({data,error})=>!error&&Array.isArray(data)?data:missingRows();
 const read=async query=>{try{return asRows(await execute(query));}catch{return missingRows();}};

 const worksFields=kind==='tier'?'id,title,title_translations,original_language,tier_labels,source_worldcup_id,thumbnail_url,view_count':'id,title,slots,view_count,source_worldcup_ids,title_is_custom';
 const worksBase=()=>{let q=client.from(kind==='tier'?'tier_lists':'top_nine_public_boards').select(worksFields);return kind==='tier'?q.is('deleted_at',null):q;};
 const popular=q=>q.order('view_count',{ascending:false,nullsFirst:false}).order('created_at',{ascending:false}).limit(12);
 try{
  const choose=rows=>kind==='nine'?relatedTemplates(rows,cup):relatedTiers(rows,cup);
  const tierCatalog=typeof directory==='function'?directory:directory?.tier;
  const full = () => kind === 'nine' ? (directory?.nine ? directory.nine() : loadCatalog(client)) :
    tierCatalog ? tierCatalog().catch(missingRows) :
    read(client.from('worldcup_tier_preset_cards')
      .select('id,title,title_translations,tier_preset_title_translations,tier_preset_thumbnail_url,category')
      .neq('id',id).order('tier_preset_order',{ascending:true,nullsFirst:false}).order('id').limit(30));
  const presets = directory?.related && !directory.warm(kind)
    ? directory.related(kind,choose).catch(full) : full();
  const readWorks=async()=>{
   if(kind==='tier')return read(popular(worksBase().eq('source_worldcup_id',id)));
   const query=value=>popular(worksBase().contains('source_worldcup_ids',value));
   try{
    const result=await execute(query([id]));
    if(needsJsonArrayFilter(result.error)&&!controller.signal.aborted)return read(query(JSON.stringify([id])));
    return asRows(result);
   }catch{return missingRows();}
  };
  const [matchingWorks,templates,sourcePreview,tierThumbs,tierPresets]=await Promise.all([
   readWorks(),presets,sharedCards.loadSourcePreview(client,cup),
   kind==='nine'?read(client.from('tier_preset_thumbnails').select('source_worldcup_id,image_url').eq('source_worldcup_id',id).limit(1)):[],
   kind==='nine'?read(client.from('worldcup_tier_preset_cards').select('id,tier_preset_thumbnail_url,tier_preset_title_translations').eq('id',id).limit(1)):[]
  ]);
  let works=matchingWorks;
  const related = templates.selected || choose(templates);
  const category = kind === 'nine' ? templates.assigned.get(id) || templateCategory(cup) : '';
  const ids=related.map(r=>r.id);
  const [previews,thumbs]=await Promise.all([
   templates.previews || (ids.length?read(client.from('worldcups').select('id,title,title_translations,original_language,preview:data->0').is('deleted_at',null).in('id',ids)):Promise.resolve([])),
   related.length?read(client.from(kind==='tier'?'tier_preset_thumbnails':'top_nine_thumbnails').select('source_worldcup_id,image_url').in('source_worldcup_id',related.map(r=>r.id))):Promise.resolve([])
  ]);
  const byId=new Map(previews.map(r=>[String(r.id),r])),custom=new Map(thumbs.map(r=>[String(r.source_worldcup_id),media(r.image_url)]));
  works=[...new Map(works.filter(r=>UUID.test(String(r.id))&&
    (kind!=='nine'||(Array.isArray(r.source_worldcup_ids)&&r.source_worldcup_ids.includes(id)))).map(r=>[String(r.id),r])).values()].slice(0,12);
  // A full preset already contains the localized title used for its own cards.
  // Partial input and works from other presets still need their original lookup.
  const hasTitles=['title','original_language','title_translations','tier_preset_title_translations']
   .every(key=>Object.prototype.hasOwnProperty.call(cup,key));
  const tierSources=kind==='tier'?await tierCardTitles.loadTierCardTitleSources(client,
   hasTitles?works.filter(row=>row.source_worldcup_id!==id):works,controller.signal):[];
  const titleSources=new Map();
  if(kind==='nine'){
   previews.concat(related,[cup]).forEach(row=>titleSources.set(String(row.id),Object.assign({},titleSources.get(String(row.id)),row)));
   const sourceIds=Array.from(new Set(works.flatMap(row=>Array.isArray(row.source_worldcup_ids)?row.source_worldcup_ids:[]))).filter(value=>UUID.test(String(value)));
   const missing=sourceIds.filter(value=>!Object.keys(map(titleSources.get(String(value))?.top_nine_title_translations)).length);
   if(missing.length&&!controller.signal.aborted){
    const [sources,settings]=await Promise.all([
     read(client.from('worldcups').select('id,title,title_translations,original_language').is('deleted_at',null).in('id',missing)),
     read(client.from('top_nine_templates').select('source_worldcup_id,title_translations').in('source_worldcup_id',missing))
    ]);
    sources.forEach(row=>titleSources.set(String(row.id),Object.assign({},titleSources.get(String(row.id)),row)));
    settings.forEach(row=>{const source=titleSources.get(String(row.source_worldcup_id));if(source)source.top_nine_title_translations=row.title_translations;});
   }
  }
  const source=byId.get(id)||cup;
  const tierPreset=tierPresets.find(r=>r.id===id);
  const sourceImages=sourcePreview.status==='stored'?sourcePreview.images:[];
  const result = {
   tierPreset:tierPreset?{href:'/'+lang+'/tier-list/create/'+id,label:catalogLabels[lang].tier+' · '+title(Object.assign({},cup,{tier_preset_title_translations:tierPreset.tier_preset_title_translations}),'tier',lang)}:undefined,
   nine:kind==='tier'&&!isTopNineTemplateExcluded(id)&&hasTemplateMedia(cup.data)?{href:'/'+lang+'/mytop9/templates/'+id,label:nineActions[lang]||nineActions.en}:undefined,
   category,scope:kind==='nine'?'source':undefined,
   source:{tierTitle:kind==='nine'?title(Object.assign({},cup,{tier_preset_title_translations:tierPreset?.tier_preset_title_translations}),'tier',lang):undefined,tierImage:kind==='nine'?(media(tierThumbs.find(r=>r.source_worldcup_id===id)?.image_url)||
     media(tierPreset?.tier_preset_thumbnail_url)||sourceImages[0]||image(cup.data?.[0])||image(cup.preview)):undefined,
     href:`/${lang}/select-round/${id}`,label:String(map(source.title_translations)[lang]||source.title||c.source),action:c.source,images:sourceImages,rankingStatus:sourcePreview.status},
   works:works.map(r=>({href:`/${lang}/${kind==='tier'?'tier-list':'mytop9'}/${r.id}`,label:kind==='nine'?localizedBoardTitle(r,Array.from(titleSources.values()),lang):tierCardTitles.localizedTierCardTitle(r,tierSources.concat([cup]),lang),image:media(r.thumbnail_url),views:Number(r.view_count)||0,slots:kind==='nine'?(Array.isArray(r.slots)?r.slots:[]).slice(0,9).map(s=>s?.id==='tn-empty-cell'||!media(s?.src)?null:{src:media(s.src),zoom:s.zoom,x:s.x,y:s.y}):undefined})),
   templates:homeLinks(related.map(r=>Object.assign({},r,{thumbnail:custom.get(String(r.id))||r.thumbnail||image(byId.get(String(r.id))?.preview),tier_preset_thumbnail_url:custom.get(String(r.id))||r.tier_preset_thumbnail_url})),kind,lang)
  };
  if (partial || templates.partial || controller.signal.aborted) {
   Object.defineProperty(result,'partial',{value:true});
  }
  return result;
 }finally{clearTimeout(timer);}
}
function render(groups,kind,lang,origin=''){
 if(!groups)return '';const c=COPY[lang]||COPY.en;
 const e=v=>String(v||'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const img=src=>media(src)?'<img src="'+e(src)+'" alt="" loading="lazy" width="240" height="180">':'';
 const card=(r,source=false)=>'<a class="td-card'+(source?' td-source-card':'')+(r.tierAction?' td-tier-action':'')+'" href="'+e(origin+r.href)+'"><div class="td-card-media'+(r.slots?.some(Boolean)?' td-card-media--collage':'')+'">'+(source&&r.images?.length?'<div class="td-source-images">'+r.images.map(img).join('')+'</div>':r.slots?.some(Boolean)?'<div class="td-collage-ssr">'+r.slots.map(s=>'<div>'+img(s?.src)+'</div>').join('')+'</div>':img(r.image)||'<span aria-hidden="true">'+(source?'🏆':kind==='tier'?'📊':'▦')+'</span>')+'</div><div class="td-card-caption"><strong>'+e(r.label)+'</strong>'+'</div></a>';
 const list=(heading,rows)=>rows?.length?'<div class="td-group"><h2>'+e(heading)+'</h2><div class="td-rail-frame"><ul class="td-card-rail">'+rows.slice(0,5).map(r=>'<li>'+card(r)+'</li>').join('')+'</ul></div></div>':'';
 const action=tierAction(groups.source,kind,lang);
 const panel=(heading,body,extra='')=>'<div class="td-group td-source-group'+extra+'"><h2>'+e(heading)+'</h2><div class="result-source-worldcup-grid">'+body+'</div></div>';
 const nine=kind==='tier'&&groups.nine?'<p><a href="'+e(origin+groups.nine.href)+'">'+e(groups.nine.label)+'</a></p>':'';
 const original=groups.source?panel(c.source,card(groups.source,true))+nine:'';
 const preset=action&&groups.tierPreset?'<p><a href="'+e(origin+groups.tierPreset.href)+'">'+e(groups.tierPreset.label)+'</a></p>':'';
 const actions=action?'<div class="template-discovery result-source-worldcups result-source-actions tn-template-actions">'+original+
  panel(action.label,card(Object.assign({},action,{tierAction:true,label:groups.source.tierTitle||groups.source.label})),' td-source-tier-group')+'</div>':original;
 return '<section class="template-discovery" aria-label="'+e(c.title)+'">'+actions+preset+list(c[kind+'Works'],groups.works)+list(c.related,groups.templates)+'</section>';

}
module.exports={relatedTiers,load,render,tierAction,title,homeLinks,COPY,loadSourcePreview:sharedCards.loadSourcePreview};

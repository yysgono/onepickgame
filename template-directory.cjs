const {showWork} = require('./src/seo/homeExposure');
const {boardImage}=require('./src/components/topNine/boardImage');
const {LANGUAGES}=require('./src/seo/sitePaths');
const {templateTitle}=require('./src/utils/contentTitle');
const {categoryGroups}=require('./src/utils/tierSourcePage');
const {loadCatalog,readTemplateIndex,recommendationTitle}=require('./src/components/topNine/templateCatalog');
const {readTemplateRows}=require('./src/components/topNine/templateListing');
const {templateCategory}=require('./src/components/topNine/categoryGroups');
const categories=require('./src/components/topNine/categoryLabels.json').en;
const {windowFor,directorySorts}=require('./src/components/catalog/order');
const {originalStorageImageUrl}=require('./src/utils/originalStorageImageUrl');
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const allowed=(kind,category)=>['tier','nine'].includes(kind) &&
 (category==='all'||Object.hasOwn(kind==='tier'?categoryGroups:categories,category));

function memo(read,ttl,cacheable=()=>true) {
 let value,expires=0,pending;
 const get=async ()=>{
  if(value && expires>Date.now())return value;
  if(!pending)pending=read().then(data=>{
   if(cacheable(data)){value=data;expires=Date.now()+ttl;}
   return data;
  }).finally(()=>{pending=null;});
  return pending;
 };
 get.warm=()=>Boolean(pending || (value && expires>Date.now()));
 return get;
}
async function rows(query) {
 const result=await (query.abortSignal?query.abortSignal(AbortSignal.timeout(4000)):query);
 if(result.error||!Array.isArray(result.data))throw Error('Template data unavailable');
 return result.data;
}
async function readPages(make) {
 const out=[];
 for(let offset=0;offset<50000;offset+=500){
  const page=await rows(make().range(offset,offset+499));
  out.push(...page);
  if(page.length<500)return out;
 }
 throw Error('Template catalog too large');
}
function createDirectory(client,admin) {
 // Only publicly listed cards can enter the response. The private RPC supplies
 // lifetime result views, never candidate arrays, profiles or visitor records.
 const viewTotals=memo(async()=>{
  if(!admin)return null;
  // The two catalogues together exceed the REST row limit. Read a single
  // snapshot so that pagination cannot straddle a daily ranking refresh.
  const query=admin.rpc('opg_template_scores_json_v2');
  const {data,error}=await (query.abortSignal?query.abortSignal(AbortSignal.timeout(4000)):query);
  if(error||!Array.isArray(data?.items)||!data.count||data.items.length!==data.count)
   throw Error('Incomplete template scores');
  const scores=new Map(data.items.map(row=>[row.kind+row.source,row]));
  if(scores.size!==data.count)throw Error('Duplicate template scores');
  return scores;
 },300000);
 const tier=memo(()=>readPages(()=>client.from('worldcup_tier_preset_cards')
  .select('id,title,title_translations,category,tier_preset_order,tier_preset_title_translations,tier_preset_thumbnail_url')
  .order('tier_preset_order',{ascending:true,nullsFirst:false}).order('id')),120000);
 const nine=memo(async()=>{
  // The main directory may run on a cold connection. Optional related links retain their shorter deadline.
  const catalog=await loadCatalog(client,6500);
  if(catalog.partial&&!catalog.rows.length)throw Error('Incomplete template catalog');
  return catalog;
 },120000,catalog=>!catalog.partial);
 // Reuse a warm full catalogue. Otherwise rank by the narrow public index
 // and read complete titles only for the selected cards.
 const indexes={
  tier:memo(()=>readPages(()=>client.from('worldcup_tier_preset_cards')
   .select('id,category').order('tier_preset_order',{ascending:true,nullsFirst:false}).order('id')),120000),
  nine:memo(()=>readTemplateIndex(client),60000)
 };
 const warm=kind=>(kind==='nine'?nine:tier).warm();
 const pageCards=require('./content-discovery.cjs').makeCache(Date.now,24,60000,
  batch=>batch.selected.length>0 && Buffer.byteLength(JSON.stringify(batch))<=256*1024);

 async function cardsById(kind, selected, preview=false) {
  if(!selected.length)return {selected:[],previews:[]};
  const ids=selected.map(row=>row.id);
  if(ids.length>24 || !ids.every(id=>uuid.test(id)))throw Error('Invalid template window');
  const isNine=kind==='nine';
  const fields='id,title,title_translations,category,tier_preset_thumbnail_url'+
   (isNine?',original_language,settings:top_nine_templates!inner(title_translations,enabled)':',tier_preset_title_translations')+
   (preview?',preview:data->0'+(isNine?'':',original_language'):isNine?',image:data->0->image':'');
  const query=client.from('worldcups').select(fields).is('deleted_at',null).in('id',ids);
  const previews=await rows(query.eq(isNine?'settings.enabled':'is_tier_preset',true));
  const byId=new Map(previews.map(row=>[row.id,row]));
  const cards=selected.map(({id})=>{
   const row=byId.get(id);
   if(!row||row.deleted_at||row.unlisted||row.is_public===false||
     (row.visibility && row.visibility!=='public')||!Object.hasOwn(row,'title_translations'))
    throw Error('Template catalogue changed');
   const {title,title_translations,category,tier_preset_thumbnail_url}=row;
   if(!isNine)return {id,title,title_translations,category,tier_preset_thumbnail_url,
    tier_preset_title_translations:row.tier_preset_title_translations};
   const settings=Array.isArray(row.settings)?row.settings[0]:row.settings;
   if(!settings?.enabled)throw Error('Missing public template');
   return {id,title,title_translations,category,original_language:row.original_language,
    top_nine_title_translations:settings.title_translations,
    thumbnail:tier_preset_thumbnail_url||row.preview?.image||row.image};
  });
  return {selected:cards,previews};
 }

 async function related(kind,choose) {
  const catalog=await indexes[kind]();
  const selected=choose(catalog);
  const key=kind+':preview:'+selected.map(row=>row.id).join(',');
  const batch=await pageCards(key,()=>cardsById(kind,selected,true));
  return {...batch,assigned:catalog.assigned};
 }
 // Keep the home preview independent of public board views and directory sorting.
 // Fetch only the first recommended batch, once for all languages.
 const homeRows=memo(async()=>{
  const results=await rows(client.rpc('search_top_nine_sources',{p_query:'',p_offset:0,p_recommended:true}));
  const seen=new Set();
  const picks=results.filter(r=>{
   if(!uuid.test(r.id)||r.enabled===false||r.deleted_at||r.is_public===false||r.unlisted||
    (r.visibility&&r.visibility!=='public')||seen.has(r.id))return false;
   seen.add(r.id);
   return showWork(r,[r.id]) && showWork({title:templateTitle(r,'nine','ko')});
  }).sort((a,b)=>(a.sort_order??Infinity)-(b.sort_order??Infinity)).slice(0,10);
  if(!picks.length)return [];
  const custom=await rows(client.from('top_nine_thumbnails').select('source_worldcup_id,image_url')
    .in('source_worldcup_id',picks.slice(0,6).map(r=>r.id))).catch(()=>[]);
  const byId=new Map(custom.map(r=>[r.source_worldcup_id,r.image_url]));
  return picks.map(r=>({row:r,image:boardImage([byId.get(r.id),r.thumbnail].map(url=>({src:originalStorageImageUrl(url)})))||''}));
 },120000);
 async function homeNine(lang, includeTextLinks=false){
  return (await homeRows()).slice(0,includeTextLinks?10:6).map(({row,image})=>({
   href:'/'+lang+'/mytop9/templates/'+row.id,
   label:recommendationTitle(templateTitle(row,'nine',lang),lang),image
  })).filter(link=>link.label);
 }
 const images=kind=>memo(async()=>{
  const data=await readPages(()=>client.from(kind==='tier'?'tier_preset_thumbnails':'top_nine_thumbnails')
   .select('source_worldcup_id,image_url').order('source_worldcup_id'));
  return new Map(data.map(row=>[row.source_worldcup_id,row.image_url]));
 },120000);
 const thumbs={tier:images('tier'),nine:images('nine')};
 async function list(kind,lang,category='all',page=1,sort=directorySorts(kind,category)[0]){
  if(!allowed(kind,category)||!LANGUAGES.includes(lang)||!directorySorts(kind,category).includes(sort)||
    !Number.isInteger(page)||page<1||page>9999)throw Error('Invalid template request');
  // Recommendations demote mature titles *before* pagination. Keep the
  // complete multilingual check for that feed and legacy category entries.
  const compact=sort!=='recommended' && !warm(kind) && (kind==='tier'||category==='all');
  const scores=viewTotals().catch(()=>null);
  if(compact){
   try{return await render(true);}catch{/* Older schemas retain the full path. */}
  }
  return render(false);
  async function render(indexOnly){
  const [catalog,ranking,photos]=await Promise.all([
   indexOnly?indexes[kind]():(kind==='tier'?tier():nine()),scores,thumbs[kind]().catch(()=>null)
  ]);
  let cards=kind==='tier'?catalog:catalog.rows;
  if(kind==='nine' && category!=='all'){
   const featured=new Set(cards.map(r=>r.id));
   const extra=[...catalog.assigned].filter(([id,c])=>c===category&&!featured.has(id)).map(([id])=>id);
   if(extra.length){
    const legacy=await rows(client.from('top_nine_category_cards')
     .select('id,title,title_translations,top_nine_title_translations,category,sort_order')
     .in('id',extra).order('sort_order').order('id'));
    cards=cards.concat(legacy.map(r=>({...r,template_category:category})));
   }
  }
  const indexed=cards.filter(row=>uuid.test(row.id)).map((row,order)=>{
   const rank=ranking?.get(kind+row.id);
   // The existing service RPC retains its score field for v2 clients.
   const group=kind==='tier'?Object.keys(categoryGroups).find(k=>categoryGroups[k].includes(row.category))||'other':templateCategory(row);
   // New arrivals have not reached the daily snapshot yet.
   const added=rank?Date.parse(rank.added):Number.MAX_SAFE_INTEGER;
   const mature=!indexOnly && isMature(row);
   return {id:row.id,raw:row,order,group,added,views:Number(rank?.score)||0,mature};
  });
  // If the daily ranking is temporarily unavailable, preserve distinct curated
  // positions for the directory; never label manual order as live popularity.
  function isMature(row){
   return !showWork(row,[row.id]) || !showWork({title:templateTitle(row,kind,'ko')});
  }
  let result=windowFor(indexed,category,page,sort);
  if(indexOnly){
   const key=kind+':'+result.templates.map(row=>row.id).join(',');
   const {selected}=await pageCards(key,()=>cardsById(kind,result.templates));
   // In popular/latest, maturity affects only first-page highlight flags.
   // The eligible prefix within this page is independent of all later rows.
   result.templates.forEach((row,i)=>{row.raw=selected[i];row.mature=isMature(row.raw);});
   result=windowFor(indexed,category,page,sort);
  }
  // The recommended grid and popularity rail can contain different rows.
  const featured=new Set(result.highlights.map(row=>row.id));
  const localize=({raw:r,id})=>{
   const label=templateTitle(r,kind,lang);
   const title=kind==='nine'?recommendationTitle(label,lang):label;
   const thumbnail=originalStorageImageUrl(photos?.get(id)||r.tier_preset_thumbnail_url||r.thumbnail||'');
   return {id,title,thumbnail,localizedFor:lang,featured:featured.has(id)||undefined};
  };
  return {kind,lang,page,sort,category,total:result.total,
   pages:!catalog.partial && (sort==='recommended'||(sort==='popular'&&
     (category==='all'?ranking:kind==='nine'))) ? result.pages : undefined,
   hasNext:result.hasNext,
   redirectPage:!catalog.partial?result.redirectPage:undefined,
   templates:result.templates.map(localize),
   highlights:sort==='recommended'?result.highlights.map(localize):[],
   partial:!photos||!ranking||Boolean(catalog.partial)};
  }
 }
 const sitemap=memo(async ()=>{
  const cards=await (tier.warm()?tier():indexes.tier().catch(()=>tier()));
  const ids=[...new Set(cards.map(r=>r.id).filter(id=>uuid.test(id)))];
  if(!ids.length||ids.length*LANGUAGES.length>50000)throw Error('Invalid template sitemap size');
  return ids;
 },60000);
 return {list,sitemap,tier,nine,homeNine,related,warm};
}

function install(app,client,admin,origin){
 const directory=createDirectory(client,admin);
 // Search all translations on the anonymous server client. Never send the
 // entire catalogue to a visitor for a category search or cache user queries.
 app.post('/api/nine-category-search',async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const {category,lang,keyword,offset}=req.body||{};
  if(typeof category!=='string'||category==='all'||!allowed('nine',category)||!LANGUAGES.includes(lang)||
     typeof keyword!=='string'||!keyword.trim()||keyword.length>100||
     !Number.isInteger(offset)||offset<0||offset>50000||offset%30)return res.sendStatus(400);
  try {
   const result=await readTemplateRows(client,category,offset,AbortSignal.timeout(6500),keyword);
   if(result.partial)return res.sendStatus(503);
   const templates=result.templates.map(row=>({
    id:row.id,thumbnail:row.thumbnail,title:templateTitle(row,'nine',lang),localizedFor:lang,baseTitle:row.title
   }));
   return res.json({templates});
  } catch {return res.sendStatus(503);}
 });
 app.get('/api/template-directory',async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const {kind,lang,category='all',sort=directorySorts(kind,category)[0],page='1'}=req.query;
  if(!allowed(kind,category)||!LANGUAGES.includes(lang)||!directorySorts(kind,category).includes(sort)||
    typeof page!=='string'||!/^[1-9]\d{0,3}$/.test(page))return res.sendStatus(400);
  try{
   const result=await directory.list(kind,lang,category,Number(page),sort);
   if(!result.partial && result.templates.length && !req.headers?.authorization){
    const policy=sort==='recommended'?'s-maxage=120,stale-while-revalidate=60':'s-maxage=180,stale-while-revalidate=120';
    res.setHeader('Cache-Control','public,max-age=0,'+policy);
    res.setHeader('Vercel-CDN-Cache-Control','public,'+policy);
   }
   return res.json(result);
  }catch{return res.sendStatus(503);}
 });
 // Older, cached clients may still send selection events. Do not store them.
 app.post('/api/template-selection',(_req,res)=>res.status(204).end());
 app.use(async(req,res,next)=>{
  if(req.path!=='/sitemap-tier-templates.xml'&&req.query?.seo!=='tier-template-sitemap')return next();
  try{
   const sources=await directory.sitemap();
   const urls=sources.flatMap(id=>LANGUAGES.map(lang=>'<url><loc>'+origin+'/'+lang+'/tier-list/create/'+id+'</loc></url>')).join('');
   res.setHeader('Cache-Control','public,s-maxage=300,stale-while-revalidate=600');
   return res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls+'</urlset>');
  }catch{return res.status(503).send('Please try again');}
 });
 return directory;
}
module.exports={createDirectory,install};

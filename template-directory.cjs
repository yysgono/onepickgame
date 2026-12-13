const {LANGUAGES}=require('./src/seo/sitePaths');
const {templateTitle}=require('./src/utils/contentTitle');
const {categoryGroups}=require('./src/utils/tierSourcePage');
const {loadCatalog}=require('./src/components/topNine/templateCatalog');
const {templateCategory}=require('./src/components/topNine/categoryGroups');
const categories=require('./src/components/topNine/categoryLabels.json').en;
const {windowFor,sorts}=require('./src/components/catalog/order');
const {originalStorageImageUrl}=require('./src/utils/originalStorageImageUrl');
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const allowed=(kind,category)=>['tier','nine'].includes(kind) &&
 (category==='all'||Object.hasOwn(kind==='tier'?categoryGroups:categories,category));

function memo(read,ttl) {
 let value,expires=0,pending;
 return async ()=>{
  if(value && expires>Date.now())return value;
  if(!pending)pending=read().then(data=>{
   value=data;expires=Date.now()+ttl;return data;
  }).finally(()=>{pending=null;});
  return pending;
 };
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
 // numeric order weights, never candidate arrays, profiles or visitor records.
 const scores=memo(async()=>{
  if(!admin)return null;
  const data=await rows(admin.rpc('opg_template_scores_v1'));
  return new Map(data.map(row=>[row.kind+row.source,row]));
 },300000);
 const tier=memo(()=>readPages(()=>client.from('worldcup_tier_preset_cards')
  .select('id,title,title_translations,category,tier_preset_order,tier_preset_title_translations,tier_preset_thumbnail_url')
  .order('tier_preset_order',{ascending:true,nullsFirst:false}).order('id')),120000);
 const nine=memo(async()=>{
  const catalog=await loadCatalog(client);
  if(catalog.partial&&!catalog.rows.length)throw Error('Incomplete template catalog');
  return catalog;
 },120000);
 const images=kind=>memo(async()=>{
  const data=await readPages(()=>client.from(kind==='tier'?'tier_preset_thumbnails':'top_nine_thumbnails')
   .select('source_worldcup_id,image_url').order('source_worldcup_id'));
  return new Map(data.map(row=>[row.source_worldcup_id,row.image_url]));
 },120000);
 const thumbs={tier:images('tier'),nine:images('nine')};
 async function list(kind,lang,category='all',page=1,sort='popular'){
  if(!allowed(kind,category)||!LANGUAGES.includes(lang)||!sorts.includes(sort)||
    !Number.isInteger(page)||page<1||page>9999)throw Error('Invalid template request');
  const [catalog,ranking,photos]=await Promise.all([
   kind==='tier'?tier():nine(),scores().catch(()=>null),thumbs[kind]().catch(()=>null)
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
   const group=kind==='tier'?Object.keys(categoryGroups).find(k=>categoryGroups[k].includes(row.category))||'other':templateCategory(row);
   // New arrivals have not reached the daily snapshot yet.
   const added=rank?Date.parse(rank.added):Number.MAX_SAFE_INTEGER;
   const mature=/19금|야동|성인용|(?:^|[\s(])AV\s*배우/i.test(templateTitle(row,kind,'ko'));
   return {id:row.id,raw:row,order,group,added,score:Number(rank?.score)||0,mature};
  });
  // If the daily ranking is temporarily unavailable, preserve distinct curated
  // positions for the directory; never label manual order as live popularity.
  const result=windowFor(indexed,category,page,sort);
  const localize=({raw:r,id})=>{
   const title=templateTitle(r,kind,lang);
   const thumbnail=originalStorageImageUrl(photos?.get(id)||r.tier_preset_thumbnail_url||r.thumbnail||'');
   return {id,title,thumbnail,localizedFor:lang};
  };
  return {kind,lang,page,sort,category,total:result.total,hasNext:result.hasNext,
   redirectPage:!catalog.partial?result.redirectPage:undefined,
   templates:result.templates.map(localize),highlights:result.highlights.map(localize),
   partial:!photos||!ranking||Boolean(catalog.partial)};
 }
 const sitemap=memo(async ()=>{
  const cards=await tier();
  const ids=[...new Set(cards.map(r=>r.id).filter(id=>uuid.test(id)))];
  if(!ids.length||ids.length*LANGUAGES.length>50000)throw Error('Invalid template sitemap size');
  return ids;
 },60000);
 return {list,sitemap};
}

function install(app,client,admin,origin){
 const directory=createDirectory(client,admin);
 app.get('/api/template-directory',async(req,res)=>{
  const {kind,lang,category='all',sort='popular',page='1'}=req.query;
  if(!allowed(kind,category)||!LANGUAGES.includes(lang)||!sorts.includes(sort)||
    typeof page!=='string'||!/^[1-9]\d{0,3}$/.test(page))return res.sendStatus(400);
  try{
   const result=await directory.list(kind,lang,category,Number(page),sort);
   res.setHeader('Cache-Control',result.partial?'no-store':'public,s-maxage=120,stale-while-revalidate=300');
   return res.json(result);
  }catch{return res.sendStatus(503);}
 });
 // Aggregate selections only. No tracking cookies, accounts, IP or referrer logs.
 // Bound the short-lived in-memory rate limiter, including on serverless instances.
 const counts=new Map();
 let minute=0;
 app.post('/api/template-selection',async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const {kind,id}=req.body||{};
  if(!admin||!req.is('application/json')||req.get('origin')!==origin||
    !['tier','nine'].includes(kind)||typeof id!=='string'||!uuid.test(id))return res.sendStatus(204);
  const now=Math.floor(Date.now()/60000);
  if(minute!==now){counts.clear();minute=now;}
  const key=kind+id;
  if(counts.size>=2000||(counts.get(key)||0)>=90)return res.sendStatus(204);
  counts.set(key,(counts.get(key)||0)+1);
  try{await admin.rpc('opg_select_template_v1',{p_kind:kind,p_source:id}).abortSignal(AbortSignal.timeout(1800));}catch{}
  return res.status(204).end();
 });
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

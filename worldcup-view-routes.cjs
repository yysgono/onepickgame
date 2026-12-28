const { DEFAULT_LANGUAGE } = require('./src/seo/sitePaths.js');
const worldcupMetadataRules=require('./src/seo/worldcupMetadata.js');
const siteBrand=require('./src/seo/siteBrand.js');
const {rankPublicStats}=require('./src/utils/worldcupRanking.js');
const {readPublicCup}=require('./public-worldcup-read.cjs');
const {loadPublicStats,renderPublicStats}=require('./worldcup-public-stats.cjs');
const {worldcupHubLink}=require('./src/seo/detailLinks.js');
const COPY=require('./src/seo/worldcupViewSeoCopy.json');
const {loadSeoTemplate}=require('./seo-template.cjs');
const {socialImageHead}=require('./social-image-head.cjs');
const escape=value=>String(value||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function localize(value,lang,fallback){if(typeof value==='string'){try{value=JSON.parse(value);}catch{value=null;}}return value?.[lang]||value?.en||fallback||'';}
function renderWorldcupViewHtml(shell,origin,lang,kind,cup,round='',publicStats=null){
 kind=kind==='stats'?'result':kind;
 const words=COPY[lang],name=require('./src/utils/contentTitle.js').worldcupTitle(cup,lang);
 const heading=kind==='result'?worldcupMetadataRules.resultHeading(cup,lang):name+' · '+words.start;
 const leaders=kind==='result' && publicStats?.status==='ready'
  ? rankPublicStats(cup,publicStats.rows,lang).slice(0,3) : [];
 const description=worldcupMetadataRules.worldcupDescription(cup,lang,kind,leaders);
 const metaDescription=description.replace(/\s+/g,' ').trim();
 const descriptionStyle=kind==='result'?'display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;white-space:pre-line;overflow-wrap:anywhere':'';
 const indexable=kind!=='match';
 const canonical=origin+'/'+lang+'/'+kind+'/'+cup.id+(kind==='match'?'/'+round:'');
 const candidates=(Array.isArray(cup.data)?cup.data:[]).map(c=>c?.name||c?.title).filter(v=>typeof v==='string'&&v.trim()).slice(0,24);
 const html=shell.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi,'').replace(/<meta\b[^>]*(?:name=["'](?:description|robots|twitter:[^"']*)["']|property=["']og:[^"']*["'])[^>]*>/gi,'').replace(/<link\b[^>]*rel=["'](?:canonical|alternate)["'][^>]*>/gi,'').replace(/<html\b[^>]*>/i,'<html lang="'+lang+'" dir="'+(lang==='ar'?'rtl':'ltr')+'">');
 const alternateLink=(code,language=code)=>'<link data-rh="true" rel="alternate" hreflang="'+code+'" href="'+escape(origin+'/'+language+'/'+kind+'/'+cup.id)+'">';
 const alternates=indexable?[...Object.keys(COPY).map(code=>alternateLink(code)),alternateLink('x-default',DEFAULT_LANGUAGE)].join(''):'';
 const head='<title data-rh="true">'+escape(siteBrand.localizeTitle(heading+' | OnePickGame',lang))+'</title><meta data-rh="true" name="description" content="'+escape(metaDescription)+'"><meta data-rh="true" name="robots" content="'+(indexable?'index,follow':'noindex,follow')+'"><link data-rh="true" rel="canonical" href="'+escape(canonical)+'"><meta data-rh="true" property="og:title" content="'+escape(heading)+'"><meta data-rh="true" property="og:description" content="'+escape(metaDescription)+'"><meta data-rh="true" property="og:url" content="'+escape(canonical)+'">';
 const preview=kind==='result' ? socialImageHead(origin,worldcupMetadataRules.resultImage(cup),heading) : '';
 const hub=worldcupHubLink(lang);
 const body='<main style="max-width:1100px;margin:32px auto;padding:24px"><h1>'+escape(heading)+'</h1><p'+(descriptionStyle?' style="'+descriptionStyle+'"':'')+'>'+escape(description)+'</p><nav><a href="'+escape(origin+'/'+lang+'/select-round/'+cup.id)+'">'+escape(words.start)+' · '+escape(name)+'</a> · <a href="'+escape(origin+'/'+lang+'/result/'+cup.id)+'">'+escape(words.stats)+'</a> · <a href="'+escape(origin+hub.href)+'">'+escape(hub.label)+'</a></nav>'+(kind==='match'?'':renderPublicStats(cup,lang,publicStats))+(candidates.length?'<section><h2>'+escape(words.candidates)+'</h2><ul>'+candidates.map(name=>'<li>'+escape(name)+'</li>').join('')+'</ul></section>':'')+'</main>';
 const root=/<div\b[^>]*\bid=["']root["'][^>]*>/i;if(!root.test(html))throw Error('ROOT_MISSING');
 return html.replace('</head>',()=>head+preview+alternates+'</head>').replace(root,value=>value+body);
}
module.exports=function(app,supabase,origin,readStats=loadPublicStats){app.use(async(req,res,next)=>{
 const path=String(req.query?.path||req.path||'').replace(/^\//,'');
 const match=path.match(/^([a-z]{2})\/(stats|result|match)\/([^/]+)(?:\/([0-9]+))?\/?$/);
 if(req.query?.seo!=='worldcup-view'&&!match)return next();
 const lang=String(req.query?.lang||match?.[1]||DEFAULT_LANGUAGE),kind=String(req.query?.view||match?.[2]||''),id=String(req.query?.id||match?.[3]||''),round=String(req.query?.round||match?.[4]||'');
 if(!COPY[lang]||!['stats','result','match'].includes(kind)||!UUID.test(id)||kind==='match'&&!/^[0-9]+$/.test(round)||kind==='stats'&&round)return res.status(404).send('Not found');
 try{
  const {data,error}=kind==='result' ? await readPublicCup(supabase,id)
    : await supabase.from('worldcups').select(kind==='stats'?'id':'id,title,title_translations,description,description_translations,original_language,data').eq('id',id).is('deleted_at',null).maybeSingle();
  if(error)throw error;if(!data)return res.status(404).send('Not found');
  if(kind==='stats'){
   const extras=new URLSearchParams();
   for(const [key,value] of Object.entries(req.query||{})){
    if(['seo','lang','view','id','path','round'].includes(key))continue;
    for(const item of Array.isArray(value)?value:[value])if(typeof item==='string')extras.append(key,item);
   }
   const query=extras.toString();
   res.setHeader('Cache-Control','public,max-age=300');
   return res.redirect(301,origin+'/'+lang+'/result/'+id+(query?'?'+query:''));
  }
  const [shell,publicStats]=await Promise.all([loadSeoTemplate(origin),kind==='match'?Promise.resolve(null):readStats(supabase,data)]);
  const html=renderWorldcupViewHtml(shell,origin,lang,kind,data,round,publicStats);
  res.setHeader('Cache-Control',kind==='match'||publicStats?.status==='unavailable'?'no-store':'public,s-maxage=300,stale-while-revalidate=3600');
  if(kind==='match')res.setHeader('X-Robots-Tag','noindex,follow');
  return res.type('html').send(html);
 }catch{return res.status(503).send('Please try again');}
});};
module.exports.renderWorldcupViewHtml=renderWorldcupViewHtml;

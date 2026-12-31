const {isTopNineTemplateExcluded} = require('./src/utils/topNineSourceMedia.js');
const {tierMakerMetadata,tierPresetNavigation}=require('./src/seo/tierMakerMetadata.js');
const {renderTierMakerHtml}=require('./tier-maker-routes.cjs');
const {originalStorageImageUrl,isPublicStorageImage}=require('./src/utils/originalStorageImageUrl.js');
const {candidateName}=require('./src/seo/worldcupMetadata.js');
const { DEFAULT_LANGUAGE } = require('./src/seo/sitePaths.js');
const siteBrand=require('./src/seo/siteBrand.js');
const discovery=require('./src/seo/templateDiscovery.js');
const {templateData}=require('./public-detail-data.cjs');
const {loadSeoTemplate}=require('./seo-template.cjs');
const {templateHeading,templateCategoryLink,templatePageTitle,templatePageIntro,templateChoiceGuide,templateImage,templateSearchTitle,breadcrumbJson}=require('./src/components/topNine/templateIntro.cjs');
const firstPaint=require('./top-nine-preview.cjs');
const COPY=require('./src/components/topNine/copy.json');
const {candidateMedia,hasCandidateMedia,hasTemplateMedia}=require('./src/utils/worldcupCandidateMedia.js');
const escape=value=>String(value||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function cleanTemplateShell(shell,lang){
 return shell.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi,'').replace(/<meta\b[^>]*(?:name=["'](?:description|robots|twitter:[^"']*)["']|property=["']og:[^"']*["'])[^>]*>/gi,'').replace(/<link\b[^>]*rel=["'](?:canonical|alternate)["'][^>]*>/gi,'').replace(/<html\b[^>]*>/i,'<html lang="'+lang+'" dir="'+(lang==='ar'?'rtl':'ltr')+'">');
}
function renderTemplateHtml(shell,origin,lang,cup,kind='nine',groups=null){
 const route=kind==='tier'?'tier-list/create':'mytop9/templates';
 const tier=kind==='tier'?tierMakerMetadata({...cup,is_tier_preset:true},lang):null;
 const title=tier?templatePageTitle(cup,lang,kind):templateHeading(cup,lang),description=tier?.description||templatePageIntro(cup,lang,kind),url=origin+'/'+lang+'/'+route+'/'+cup.id;
 const clean=cleanTemplateShell(shell,lang);
 const searchTitle=kind==='nine'?templateSearchTitle(cup,lang):title;
 const nav=tier?tierPresetNavigation(cup,lang,origin):null;
 const image=new URL(nav?nav.image:templateImage(cup,lang),origin).href;
 const preview=image ? '<meta data-rh="true" property="og:image" content="'+escape(image)+'">'+
   '<meta data-rh="true" property="og:type" content="website">'+
   '<meta data-rh="true" name="twitter:card" content="summary_large_image">'+
   '<meta data-rh="true" name="twitter:image" content="'+escape(image)+'">' : '';
 const categoryLink=kind==='nine'?templateCategoryLink(cup,lang):null;
 const parent=nav?'<nav>'+nav.links.map(link=>'<a href="'+escape(origin+link.href)+'">'+escape(link.name)+'</a>').join(' · ')+'</nav>'+
   '<script type="application/ld+json">'+nav.json+'</script>':'<a href="'+escape(origin+'/'+lang+'/mytop9')+'">'+escape(COPY[lang].title)+'</a>'+
    (categoryLink?'<span aria-hidden="true"> · </span><a href="'+escape(origin+categoryLink.href)+'">'+escape(categoryLink.name)+'</a>':'')+
    '<script type="application/ld+json">'+breadcrumbJson(origin,cup,lang)+'</script>';
 const alternateLink=(code,language=code)=>'<link data-rh="true" rel="alternate" hreflang="'+code+'" href="'+escape(origin+'/'+language+'/'+route+'/'+cup.id)+'">';
 const alternates=[...Object.keys(COPY).map(code=>alternateLink(code)),alternateLink('x-default',DEFAULT_LANGUAGE)].join('');
 const head=preview+'<title data-rh="true">'+escape(tier?.title||siteBrand.localizeTitle(searchTitle+' | One Pick Game',lang))+'</title><meta data-rh="true" name="description" content="'+escape(description)+'"><meta data-rh="true" name="robots" content="index,follow"><link data-rh="true" rel="canonical" href="'+escape(url)+'">'+alternates+'<meta data-rh="true" property="og:title" content="'+escape(tier?.title||searchTitle)+'"><meta data-rh="true" property="og:description" content="'+escape(description)+'"><meta data-rh="true" property="og:url" content="'+escape(url)+'">';
 const items = Array.isArray(cup.data) ? cup.data : [];
 let candidates;
 if (kind === 'nine') {
  // Start with the same 12 images, order, URLs and request mode as the editor.
  const collator = new Intl.Collator(lang, {numeric:true, sensitivity:'base'});
  candidates = items.slice(0, 2048).filter(hasCandidateMedia)
    .sort((a,b) => collator.compare(String(a.name || a.title || '').slice(0,150), String(b.name || b.title || '').slice(0,150)))
    .slice(0,12).map(item => ({
      name: candidateName(item,lang),
      src: originalStorageImageUrl(candidateMedia(item))
    })).filter(item => item.src && !/\.(mp4|webm|mov)(?:[?#]|$)/i.test(item.src));
 } else {
  // Keep 12 SEO labels, but request images only for the smaller initial grid.
  const collator = new Intl.Collator(lang === 'ko' ? 'ko' : undefined, {numeric:true, sensitivity:'base'});
  candidates = items.map(c => ({name:candidateName(c,lang),src:originalStorageImageUrl(candidateMedia(c))}))
    .filter(c=>c.name&&c.src).sort((a,b)=>collator.compare(a.name,b.name)).slice(0,12);
 }
 const candidateHtml = candidates.map(({src, name}, index) => {
  if (kind === 'tier' && index >= 9) return '<li>' + escape(name) + '</li>';
  const cors = kind === 'nine' && isPublicStorageImage(src) ? ' crossorigin="anonymous"' : '';
  return '<li><img' + cors + ' src="' + escape(src) + '" alt="' + escape(name) +
    '" width="120" height="120" loading="lazy">' + escape(name) + '</li>';
 }).join('');
 const guide=kind==='nine'?templateChoiceGuide(cup,lang):null;
 const choices=guide?'<dl class="tn-template-guide">'+Object.values(guide).map(({label,description})=>'<div><dt>'+escape(label)+'</dt><dd>'+escape(description)+'</dd></div>').join('')+'</dl>':'';
 const summary='<h1>'+escape(title)+'</h1><p>'+escape(description)+'</p>';
 const opening=kind==='nine'
   ? '<article class="tn-first">'+firstPaint.shell(escape(COPY[lang].loading))+'<header>'+parent+firstPaint.icon+summary+'</header>'
   : '<article>'+parent+summary;
 const body=opening+choices+'<ul>'+candidateHtml+'</ul>'+discovery.render(groups,kind,lang,origin)+'</article>';
 // Reuse the public data already fetched by the server; escape raw script delimiters.
 const linksBootstrap=groups?'<script id="template-discovery-data" type="application/json">'+JSON.stringify({id:cup.id,kind,lang,groups}).replace(/</g,'\\u003c')+'</script>':'';
 const bootstrap=kind==='nine'?'<script id="top-nine-template-data" type="application/json">'+JSON.stringify(cup).replace(/</g,'\\u003c')+'</script>':'';
 const withoutLoading=clean.replace(/<div\b[^>]*class=["']loading-screen["'][^>]*>\s*Loading\.\.\.\s*<\/div>/gi,'');
 // Keep the title, summary and links ahead of large candidate arrays in the document.
 return withoutLoading.replace('</head>', () => head + (kind==='nine'?firstPaint.style:'') + '</head>')
   .replace(/<div\b[^>]*\bid=["']root["'][^>]*>/i, root => root + body)
   .replace('</body>', () => bootstrap + linksBootstrap + '</body>');
}
const htmlCache = require('./public-html-cache.cjs');
module.exports=function(app,supabase,origin,publicClient=supabase,readTemplate,directory,cacheEnabled=false){app.use(async(req,res,next)=>{
 const path=String(req.query?.path||req.path||'');
 const match=path.match(/^\/?([a-z]{2})\/(mytop9\/templates|tier-list\/create)\/([^/]+)\/?$/);
 const isTier=req.query?.seo==='tier-preset'||match?.[2]==='tier-list/create';
 if(!['top-nine-template','tier-preset'].includes(req.query?.seo)&&!match)return next();
 const lang=String(req.query.lang||match?.[1]||DEFAULT_LANGUAGE),id=String(req.query.id||match?.[3]||'');
 res.setHeader('Cache-Control','no-store');
 if(!COPY[lang]||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return res.status(404).send('Not found');
 if (!isTier && isTopNineTemplateExcluded(id)) {
  res.setHeader('X-Robots-Tag','noindex');
  return res.status(404).send('Not found');
 }
 try{
  const privateMode=Object.hasOwn(req.query,'edit')||Object.hasOwn(req.query,'clone');
  const importing=req.query.from==='source-candidates';
  // The editor renders its own noindex title. It needs no template intro.
  const editorOnly=isTier && (privateMode || importing);
  // A warm worker may hold a previous revision after a CDN purge. Start a
  // cache fill with a fresh, anonymous visibility check instead of a saved read.
  const publicRead=cacheEnabled && !privateMode && !importing && htmlCache.anonymous(req);
  const fetchTemplate=()=>templateData(publicRead?publicClient:supabase,id,isTier,editorOnly);
  const share=!publicRead&&readTemplate&&!privateMode&&!importing&&['GET','HEAD'].includes(req.method)&&!req.headers?.authorization;
  const [cup,settings,intro]=await (share?readTemplate(isTier,id,fetchTemplate):fetchTemplate());
  if(cup.error||settings.error)throw Error('LOAD_FAILED');
  if(!cup.data)return res.status(404).send('Not found');
  if(editorOnly || (isTier && !cup.data.is_tier_preset)){
   const metadata=privateMode?null:{id,...tierMakerMetadata(cup.data,lang)};
   res.setHeader('X-Robots-Tag','noindex,follow');
   return res.type('html').send(renderTierMakerHtml(await loadSeoTemplate(origin),origin,lang,false,metadata));
  }
  if(!isTier&&!hasTemplateMedia(cup.data.data))return res.status(404).send('Not found');
  const source={...cup.data,top_nine_recommended:settings.data?.enabled===true,top_nine_title_translations:settings.data?.title_translations||{},intro_sources:intro.data?.candidate_sources||[]};
  const kind=isTier?'tier':'nine';
  const [shell,groups]=await Promise.all([loadSeoTemplate(origin),discovery.load(isTier && !publicRead ? supabase : publicClient,source,kind,lang,directory).catch(()=>null)]);
  if (!isTier && groups?.category) source.template_category = groups.category;
  const html=renderTemplateHtml(shell,origin,lang,source,kind,groups);
  if(publicRead && !intro.error && html.includes('rel="canonical"') && html.includes('<h1>')) {
   htmlCache.template(res,source,kind,groups);
  }
  return res.type('html').send(html);
 }catch{return res.status(503).send('Please try again');}
 });};
module.exports.renderTemplateHtml=renderTemplateHtml;

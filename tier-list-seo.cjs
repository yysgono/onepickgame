const renderGameGuide = require('./src/seo/renderGameGuide.cjs');
const { localizedTierCardTitle, loadTierCardTitleSources } = require('./src/seo/tierCardTitles.js');
const { DEFAULT_LANGUAGE } = require('./src/seo/sitePaths.js');
const discoverySeo = require('./content-discovery.cjs');
const {categoryGroups} = require('./src/utils/tierSourcePage.js');
const discovery=require('./src/seo/templateDiscovery.js');
const { loadSeoTemplate } = require('./seo-template.cjs');
const { getListSeo } = require('./src/seo/listSeo.js');
const COPY = require('./src/seo/tierListSeoData.json');
const LANGS = Object.keys(COPY);
const escape = value => String(value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const safeJson = value => JSON.stringify(value).replace(/</g, '\\u003c');
const LOCALES = { en: 'en_US', ko: 'ko_KR', ja: 'ja_JP', zh: 'zh_CN', ru: 'ru_RU', pt: 'pt_BR', es: 'es_ES', fr: 'fr_FR', id: 'id_ID', hi: 'hi_IN', de: 'de_DE', vi: 'vi_VN', ar: 'ar_AR', bn: 'bn_IN', th: 'th_TH', tr: 'tr_TR' ,
"it":"it_IT",
"pl":"pl_PL",
"nl":"nl_NL",
"cs":"cs_CZ"
};

const labels = require('./src/components/catalog/labels.json');
const {slug:listSlug} = require('./src/components/catalog/order');
const navCopy = require('./src/components/topNine/copy.json');
module.exports = (app, supabase, origin, contentDiscovery, directory) => {
  const pageCache = discoverySeo.makeCache(Date.now, 16, 60000, rows => rows.length > 0, 300000);
  // Key by the exact public list snapshot. A refresh produces a new rows array.
  // The source helper also returns [] on failure, so never retain empty results.
  const titleSources = discoverySeo.makeCache(Date.now, 16, 60000, sources => sources.length > 0);
  async function readRows(query) {
    const {data, error} = await (query.abortSignal ? query.abortSignal(AbortSignal.timeout(5500)) : query);
    if (error || !Array.isArray(data)) throw error || Error('INVALID_TIER_LIST');
    return data;
  }
  app.use(async (req, res, next) => {
    if (String(req.query?.seo || '') !== 'tier-list-list') return next();
    const lang = String(req.query?.lang || DEFAULT_LANGUAGE).trim().toLowerCase();
    if (!LANGS.includes(lang)) return res.status(400).send('Unsupported language');
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(req.query || {})) {
      if (['seo', 'lang'].includes(key)) continue;
      for (const item of Array.isArray(value) ? value : [value]) {
        if (typeof item === 'string') params.append(key, item);
      }
    }
    const meta = getListSeo('tier-list', lang, params);
    if(params.has('page')&&!/^[1-9]\d{0,3}$/.test(params.get('page')))return res.status(404).send('Not found');
    const page = meta.page || 1;
    const canonical = `${origin}/${lang}/${meta.slug}`;
    const heading = meta.title.split('|')[0].trim();
    const image = `${origin}/ogimg.png`;
    try {
      const sort = ['popular','mostCreated'].includes(params.get('sort')) ? params.get('sort') : 'latest';
      const {category} = meta;
      let rows = [], presetLinks = [], partial = false, initial=null;
      // Independent public lists. A missing preset thumbnail or failed community
      // request should not discard the other list.
      if (meta.indexable) {
        const community = page>1?Promise.resolve([]):pageCache('works:' + category + ':' + sort, () => {
          let query = supabase.from('tier_lists')
            .select('id,title,title_translations,original_language,tier_labels,source_worldcup_id').is('deleted_at', null);
          if (category !== 'all') query = query.eq('category', category);
          if (sort === 'mostCreated') query = query.order('clone_count', {ascending:false});
          if (sort === 'popular') query = query.order('like_count', {ascending:false}).order('view_count', {ascending:false});
          return readRows(query.order('created_at', {ascending:false}).order('id').limit(60));
        });
        const presets = directory?directory.list('tier',lang,category,page):pageCache('presets:' + category, () => {
          let query = supabase.from('worldcups')
            .select('id,title,title_translations,original_language,tier_preset_title_translations')
            .is('deleted_at', null).eq('is_tier_preset', true);
          if (category !== 'all') query = query.in('category', categoryGroups[category] || [category]);
          return readRows(query.order('tier_preset_order', {ascending:true, nullsFirst:false}).order('id').limit(48));
        });
        const [works, templates] = await Promise.allSettled([community, presets]);
        rows = works.value || [];
        initial=directory?templates.value:null;
        if(initial?.redirectPage) {
          res.setHeader('Cache-Control','no-store');
          return res.redirect(302,'/'+lang+'/'+listSlug('tier',category,initial.redirectPage));
        }
        if(page>1 && (!initial || !initial.templates.length))return res.status(!initial||initial.partial?503:404).send('Page unavailable');
        presetLinks = discovery.homeLinks(initial?.templates || templates.value || [], 'tier', lang);
        partial = !!initial?.partial || works.status === 'rejected' || templates.status === 'rejected';
        if (partial && !rows.length && !presetLinks.length) throw Error('TIER_LIST_UNAVAILABLE');
      }
      const sources = rows.length ? await titleSources(rows, () =>
        loadTierCardTitleSources(supabase, rows, AbortSignal.timeout(2200))) : [];
      const links = rows.filter(item => item?.id).map(item => {
        const title = localizedTierCardTitle(item, sources, lang) || 'Tier List';
        return `<li><a href="${origin}/${lang}/tier-list/${encodeURIComponent(item.id)}">${escape(title)}</a></li>`;
      }).join('');
      const listAttributes = kind =>
        `data-public-list="${kind}" data-lang="${lang}" data-category="${category}" data-sort="${sort}"`;
      const pathFor=(cat,n)=>escape(origin+'/'+lang+'/'+listSlug('tier',cat,n));
      const words=labels[lang], ui=navCopy[lang];
      const categories=Object.entries(COPY[lang].categories).filter(([key])=>key==='all'||Object.hasOwn(categoryGroups,key))
        .map(([key,name])=>'<a href="'+pathFor(key,1)+'">'+escape(name)+'</a>').join(' ');
      const pageMenu=require('./src/seo/templatePages.js')(initial,words.tier,n=>pathFor(category,n),escape);
      const pager=(page>1?'<a rel="prev" href="'+pathFor(category,page-1)+'">'+escape(ui.back)+'</a> ':'')+
        (initial?.hasNext?'<a rel="next" href="'+pathFor(category,page+1)+'">'+escape(ui.more)+'</a>':'');
      function section(title,items,attrs=''){
        return !items.length?'':'<section><h2>'+escape(title)+'</h2><ul '+attrs+'>'+
         items.map(item=>'<li><a href="'+escape(origin+item.href)+'">'+escape(item.label)+'</a></li>').join('')+'</ul></section>';
      }
      const presetSection=meta.indexable?'<nav>'+categories+'</nav>'+
        section(words.hotTier,discovery.homeLinks(initial?.templates.filter(row=>row.featured)||[],'tier',lang))+
        section(words.tier,presetLinks,listAttributes('presets'))+'<nav>'+pager+'</nav>'+pageMenu:'';
      const bootstrap=initial?'<script type="application/json" id="opg-template-data">'+safeJson(initial)+'</script>':'';
      const alternates = meta.indexable ? LANGS.map(language => `<link data-rh="true" rel="alternate" hreflang="${language}" href="${escape(`${origin}/${language}/${meta.slug}`)}">`).join('')
        + `<link data-rh="true" rel="alternate" hreflang="x-default" href="${escape(`${origin}/${DEFAULT_LANGUAGE}/${meta.slug}`)}">` : '';
      const jsonLd = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: meta.title, description: meta.description, url: canonical, inLanguage: lang, isPartOf: { '@type': 'WebSite', name: 'OnePickGame', url: origin } };
      const head = `<title data-rh="true">${escape(meta.title)}</title>
<meta data-rh="true" name="description" content="${escape(meta.description)}">
<meta data-rh="true" name="robots" content="${meta.indexable ? 'index, follow, max-image-preview:large' : 'noindex, follow'}">
<link data-rh="true" rel="canonical" href="${escape(canonical)}">
${alternates}
<meta data-rh="true" property="og:type" content="website">
<meta data-rh="true" property="og:title" content="${escape(meta.title)}">
<meta data-rh="true" property="og:description" content="${escape(meta.description)}">
<meta data-rh="true" property="og:url" content="${escape(canonical)}">
<meta data-rh="true" property="og:site_name" content="OnePickGame">
<meta data-rh="true" property="og:locale" content="${LOCALES[lang]}">
<meta data-rh="true" property="og:image" content="${image}">
<meta data-rh="true" property="og:image:alt" content="${escape(heading)}">
<meta data-rh="true" name="twitter:card" content="summary_large_image">
<meta data-rh="true" name="twitter:title" content="${escape(meta.title)}">
<meta data-rh="true" name="twitter:description" content="${escape(meta.description)}">
<meta data-rh="true" name="twitter:image" content="${image}">
<script data-rh="true" type="application/ld+json">${safeJson(jsonLd)}</script>`;
      const defaultList = page===1 && meta.indexable && meta.category === 'all' && !params.has('sort');
      const recent = defaultList && contentDiscovery
        ? await discoverySeo.optional(contentDiscovery.recentTierLists(lang)) : [];
      const body = `<main id="seo-content" style="max-width:900px;margin:40px auto;padding:24px;font-family:Arial,sans-serif"><h1>${escape(heading)}</h1><p>${escape(meta.description)}</p>${presetSection}${links ? `<ul ${listAttributes('tiers')}>${links}</ul>` : ''}</main>${discoverySeo.block(recent,lang,'recent-tier-views')}${page===1 && meta.indexable && meta.category === 'all' ? renderGameGuide(lang,'tier') : ''}`;
      const bootHead = `<style>
.tier-boot-spinner{display:none}
html.tier-booting .tier-seo-content{display:none}
html.tier-booting .tier-boot-spinner{display:flex;align-items:center;justify-content:center;min-height:65vh;background:#fff}
.tier-boot-spinner span{width:42px;height:42px;border:4px solid #dbeafe;border-top-color:#2563eb;border-radius:50%;animation:tier-boot-spin .8s linear infinite}
@keyframes tier-boot-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.tier-boot-spinner span{animation:none}}
</style><script>document.documentElement.classList.add('tier-booting');setTimeout(function(){document.documentElement.classList.remove('tier-booting')},8000);</script>`;
      let html = await loadSeoTemplate(origin);
      html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
        .replace(/<meta\b[^>]*(?:name|property)=["'](?:description|robots|og:[^"']*|twitter:[^"']*)["'][^>]*>/gi, '')
        .replace(/<link\b[^>]*rel=["'](?:canonical|alternate)["'][^>]*>/gi, '')
        .replace(/<html\b[^>]*>/i, `<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">`);
      const root = /<div\s+id=["']root["']>\s*(?:<div\s+class=["']loading-screen["']>\s*Loading\.\.\.\s*<\/div>\s*)?<\/div>/i;
      if (!root.test(html)) throw new Error('SEO template root missing');
      html = html.replace(root, () => `<div id="root"><div class="tier-seo-content">${body}</div><div class="tier-boot-spinner" role="status" aria-label="Loading"><span aria-hidden="true"></span></div></div>`).replace('</head>', () => `${head}${bootHead}\n</head>`);
      html=html.replace('</body>',()=>bootstrap+'</body>');
      res.setHeader('Cache-Control', meta.indexable && !partial ? 'public, s-maxage=300, stale-while-revalidate=3600' : 'no-store');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      if (!meta.indexable) res.setHeader('X-Robots-Tag', 'noindex, follow');
      return res.status(200).send(html);
    } catch (error) {
      console.error('Tier list collection HTML unavailable:', error.message);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(503).send('Tier list page temporarily unavailable');
    }
  });
};

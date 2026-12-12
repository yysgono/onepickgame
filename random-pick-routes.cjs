const { DEFAULT_LANGUAGE } = require('./src/seo/sitePaths.js');
const siteBrand=require('./src/seo/siteBrand.js');
const PAGES=require('./src/components/randomPick/recommendationPages.json');
const LABELS=require('./src/components/randomPick/homeRecommendationLabels.json');
const {loadSeoTemplate}=require('./seo-template.cjs');
const {preloadHead,preloadBody}=require('./seo-preload.cjs');
const COPY=require('./src/components/randomPick/randomPickCopy.json');
const MODES=['wheel','lotto','pinball','ladder','boxes','cards','order','dice','teams'];
const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function renderRandomHtml(template,origin,lang,mode){
 const copy=COPY[lang],topic=PAGES[mode],game=topic?.mode||mode;if(!copy||mode&&!MODES.includes(mode)&&!topic)return null;
 const path=`/${lang}/random-pick${mode?'/'+mode:''}`,url=origin+path,rawTitle=topic?`${(LABELS[lang]||LABELS.en)[topic.index]} | OnePickGame`:mode?`${copy.modes[mode]} | ${lang==='ko'?'원픽게임':'OnePickGame'}`:copy.seoTitle,title=siteBrand.localizeTitle(rawTitle,lang),description=topic?`${(LABELS[lang]||LABELS.en)[topic.index]} · ${copy.modeDescriptions[game]}`:mode?copy.modeDescriptions[mode]:copy.intro;
 let html=template.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi,'').replace(/<meta\b[^>]*(?:name=["'](?:description|robots|twitter:[^"']*)["']|property=["']og:[^"']*["'])[^>]*>/gi,'').replace(/<link\b[^>]*rel=["'](?:canonical|alternate)["'][^>]*>/gi,'').replace(/<html\b[^>]*>/i,`<html lang="${lang}" dir="${lang==='ar'?'rtl':'ltr'}">`);
 const alternates=Object.keys(COPY).map(l=>`<link data-rh="true" rel="alternate" hreflang="${l}" href="${origin}/${l}/random-pick${mode?'/'+mode:''}">`).join('');
 const head=`<title data-rh="true">${escape(title)}</title><meta data-rh="true" name="description" content="${escape(description)}"><meta data-rh="true" name="robots" content="index,follow"><link data-rh="true" rel="canonical" href="${url}">${alternates}<link data-rh="true" rel="alternate" hreflang="x-default" href="${origin}/${DEFAULT_LANGUAGE}/random-pick${mode?'/'+mode:''}"><meta data-rh="true" property="og:title" content="${escape(title)}"><meta data-rh="true" property="og:description" content="${escape(description)}"><meta data-rh="true" property="og:url" content="${url}"><meta data-rh="true" property="og:type" content="website"><meta data-rh="true" property="og:image" content="${origin}/ogimg.png"><meta data-rh="true" name="twitter:card" content="summary_large_image">`;
 const body=`<main style="max-width:1100px;margin:40px auto;padding:24px;font-family:sans-serif"><h1>${escape(topic?(LABELS[lang]||LABELS.en)[topic.index]:mode?copy.modes[mode]:copy.heading)}</h1><p style="display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;line-height:1.5;max-height:3em">${escape(game?copy.modeDescriptions[game]:copy.intro)}</p>${!mode&&lang==='ko'?'<section><h2>추천 랜덤 뽑기</h2><ul>'+['배달 음식 메뉴 추천','과자 랜덤 뽑기','디저트 추천 룰렛','영화 랜덤 추천','애니 랜덤 추천','나라 랜덤 뽑기','로또 번호 추출기','롤 랜덤 챔피언 뽑기'].map(x=>'<li>'+x+'</li>').join('')+'</ul></section>':''}<nav>${Object.entries(PAGES).map(([slug,p])=>`<article><h2><a href="${origin}/${lang}/random-pick/${slug}">${escape((LABELS[lang]||LABELS.en)[p.index])}</a></h2></article>`).join('')}${MODES.map(m=>`<article><h2><a href="${origin}/${lang}/random-pick/${m}">${escape(copy.modes[m])}</a></h2><p>${escape(copy.modeDescriptions[m])}</p></article>`).join('')}</nav></main>`;
 const root=/<div\s+id=["']root["']>\s*(?:<div\s+class=["']loading-screen["']>\s*Loading\.\.\.\s*<\/div>\s*)?<\/div>/i;
 if(!root.test(html))throw Error('SEO root missing');return html.replace(root,`<div id="root">${preloadBody(body,lang)}</div>`).replace('</head>',head+preloadHead()+'</head>');
}
module.exports=function(app,origin){app.use(async(req,res,next)=>{if(req.query.seo!=='random-pick')return next();const lang=String(req.query.lang||DEFAULT_LANGUAGE),mode=String(req.query.mode||'');if(!COPY[lang]||mode&&!MODES.includes(mode)&&!PAGES[mode])return res.status(404).send('Not found');try{const html=renderRandomHtml(await loadSeoTemplate(origin),origin,lang,mode);res.setHeader('Cache-Control','public,s-maxage=300,stale-while-revalidate=3600');res.type('html').send(html);}catch(error){console.error('Random picker SEO',error);res.status(503).send('Please try again');}});};
module.exports.renderRandomHtml=renderRandomHtml;



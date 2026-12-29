const {isTopNineTemplateExcluded} = require('../utils/topNineSourceMedia.js');
const {candidatesOf}=require('./worldcupMetadata.js');
const {getDetailLinks, worldcupHubLink}=require('./detailLinks.js');
const {hasTemplateMedia}=require('../utils/worldcupCandidateMedia.js');
const DETAIL=require('./detailCopy.json');
const VIEW=require('./worldcupViewSeoCopy.json');
const CATEGORIES=require('./categoryLabels.json');
const TIER=require('../components/templates/sourceTierCopy.json');
const NINE=require('../components/templates/sourceNineCopy.json');
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function renderWorldcupCreationLinks(cup,language,origin){
 const lang=VIEW[language]?language:'en';
 const base=String(origin).replace(/\/$/,'')+'/'+lang;
 const id=encodeURIComponent(cup.id);
 const preset=cup.is_tier_preset===true;
 const tierLabel=preset ? require('../utils/contentTitle.js').templateTitle(cup,'tier',lang) : '';
 const links=[
  [base+'/tier-list/create/'+id+(preset?'':'?from=source-candidates'),tierLabel||TIER[lang]||TIER.en,!preset],
 ];
 if(!isTopNineTemplateExcluded(cup.id) && hasTemplateMedia(cup.data)){
  const topic=require('../utils/contentTitle.js').worldcupTitle(cup,lang);
  links.push([base+'/mytop9/templates/'+id,[topic, NINE[lang]||NINE.en].filter(Boolean).join(' · ')]);
 }
 return '<section class="worldcup-creation-links">'+links.map(([href,label,editor])=>'<p><a href="'+escape(href)+'"'+(editor?' rel="nofollow"':'')+'>'+escape(label)+'</a></p>').join('')+'</section>';
}
function renderLeaders(leaders,lang){
 if(!leaders.length)return '';
 const labels=require('../utils/worldcupRanking.js').rankingLabels(lang,leaders.length);
 const items=leaders.map(row=>`<li><bdi>${escape(row.name)}</bdi> · ${escape(labels.wins)} ${row.win_count.toLocaleString(lang)}</li>`);
 return `<section class="worldcup-top-three"><h2>${escape(labels.heading)}</h2><ol>${items.join('')}</ol></section>`;
}
function renderWorldcupEntryInfo(cup,language,origin,leaders=[]){
 const lang=VIEW[language]?language:'en',words=VIEW[lang],copy=DETAIL[lang]||DETAIL.en;
 const name=require('../utils/contentTitle.js').worldcupTitle(cup,lang);
 const count=new Intl.NumberFormat(lang).format(candidatesOf(cup).length);
 const root=String(origin).replace(/\/$/,'');
 const hub=worldcupHubLink(lang);
 const category=getDetailLinks(lang,cup.category).links[0];
 const categoryName=(CATEGORIES[lang]||CATEGORIES.en)[String(cup.category||'').replace(/-/g,'_')];
 const label=categoryName?categoryName+' · '+copy[1]:copy[1];
 return '<p class="worldcup-entry-count">'+escape(copy[7].replace('{n}',count))+'</p>'+ '<nav class="worldcup-entry-links" aria-label="'+escape(copy[0])+'"><ul>'+ '<li><a href="'+escape(root+'/'+lang+'/result/'+encodeURIComponent(cup.id))+'">'+escape(name+' · '+words.result)+'</a></li>'+ (category.href===hub.href?'':'<li><a href="'+escape(root+category.href)+'">'+escape(label)+'</a></li>')+
  '<li><a href="'+escape(root+hub.href)+'">'+escape(hub.label)+'</a></li></ul></nav>'+renderLeaders(leaders,lang);
}
module.exports={renderWorldcupEntryInfo,renderWorldcupCreationLinks};

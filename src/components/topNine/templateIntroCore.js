const {candidateName}=require('../../seo/worldcupMetadata.js');
const detailCopy=require('../../seo/detailCopy.json');
const tierCopy=require('./tierTemplateIntroCopy.json');
const copy=require('./templateIntroCopy.json');
const modeCopy=require('./copy.json');
const gameGuide=require('./gameTemplateGuide.json');
function templateChoiceGuide(cup,lang){
 if(cup?.id!=='a09ee96c-7bc8-42d6-aeaf-ba2014166eaf')return null;
 const words=modeCopy[lang]||modeCopy.en;
 const [direct,game]=gameGuide[lang]||gameGuide.en;
 return {
  direct:{label:lang==='ko'?'직접 고르기':words.direct,description:direct},
  game:{label:lang==='ko'?'게임으로 고르기':words.game,description:game}
 };
}
function templatePageTitle(cup,lang,kind='nine'){return require('../../utils/contentTitle.js').templateTitle(cup,kind,lang)||(kind==='tier'?'Tier List':'My Top 9');}
function introCandidates(cup,lang){
 const all=(Array.isArray(cup?.data)?cup.data:[]).map(c=>({name:candidateName(c,lang),src:c?.image||c?.image_url||c?.url||''})).filter(c=>c.name&&/^https?:\/\//i.test(c.src));
 const selected=(cup?.intro_sources||[]).map(src=>all.find(c=>c.src===src)).filter(Boolean);
 return (selected.length?selected:all).slice(0,3).map(c=>Object.assign({},c,{name:Array.from(c.name).slice(0,48).join('')}));
}
function templatePageIntro(cup,lang,kind='nine'){const words=kind==='tier'?tierCopy:copy;const names=introCandidates(cup,lang).map(c=>c.name).join(lang==='ja'||lang==='zh'?'、':', ')||templatePageTitle(cup,lang,kind);const count=Array.isArray(cup?.data)?cup.data.length:0;return [templatePageTitle(cup,lang,kind)+'.',(words[lang]||words.en).replace('{names}',()=>names),count?(detailCopy[lang]||detailCopy.en)[7].replace('{n}',String(count)):''].filter(Boolean).join(' ');}

module.exports={templatePageTitle,introCandidates,templatePageIntro,templateChoiceGuide};

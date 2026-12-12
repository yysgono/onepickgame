const {candidateMedia, hasCandidateMedia} = require('../../utils/worldcupCandidateMedia.js');
const {originalStorageImageUrl} = require('../../utils/originalStorageImageUrl.js');
const {boardImage} = require('./boardImage.js');
const {templateTitle, translationMap} = require('../../utils/contentTitle.js');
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

function templatePageTitle(cup, lang, kind = 'nine') {
  return templateTitle(cup, kind, lang) || (kind === 'tier' ? 'Tier List' : 'My Top 9');
}

function templateSearchTitle(cup, lang) {
  const title = templatePageTitle(cup, lang);
  const own = translationMap(cup?.top_nine_title_translations);
  if (String(own[lang] || '').trim()) return title;
  const label = (modeCopy[lang] || modeCopy.en).nav;
  if (lang === 'ko') return title.includes('구절판') ? title : title + ' · 구절판 만들기';
  return title.toLowerCase().includes(label.toLowerCase()) ? title : title + ' · ' + label;
}

function introCandidates(cup, lang) {
  const all = [];
  const distinct = new Set();
  const hasSelection = Array.isArray(cup?.intro_sources) && cup.intro_sources.length;
  for (const item of Array.isArray(cup?.data) ? cup.data : []) {
    const src = candidateMedia(item);
    const name = candidateName(item, lang);
    if (!name || !src) continue;
    const shortName = Array.from(name).slice(0,48).join('');
    all.push({src, name: shortName});
    distinct.add(shortName);
    if (!hasSelection && distinct.size === 3) break;
  }
  const selected = Array.isArray(cup?.intro_sources) ? cup.intro_sources
    .map(src => all.find(c => c.src === src || c.src === candidateMedia({image:src}))).filter(Boolean) : [];
  const unique = new Map();
  for (const candidate of selected.length ? selected : all) {
    if (!unique.has(candidate.name)) unique.set(candidate.name, candidate);
    if (unique.size === 3) break;
  }
  return [...unique.values()];
}

function templateImage(cup, lang) {
  return originalStorageImageUrl(boardImage(introCandidates(cup, lang))) || '/ogimg.png';
}

function templatePageIntro(cup, lang, kind = 'nine') {
  const title = templatePageTitle(cup, lang, kind);
  const data = Array.isArray(cup?.data) ? cup.data : [];
  // Match the maximum pool accepted by the collage editor.
  const count = kind === 'nine' ? data.slice(0, 2048).filter(hasCandidateMedia).length : data.length;
  const names = introCandidates(cup, lang).map(c => c.name).join(lang === 'ja' || lang === 'zh' ? '、' : ', ');
  const total = count ? (detailCopy[lang] || detailCopy.en)[7].replace('{n}', String(count)) : '';
  if (kind === 'nine') {
    const words = modeCopy[lang] || modeCopy.en;
    if (lang === 'ko') {
      const examples = names ? names + (count > 3 ? ' 등 ' : ' · ') : '';
      const pool = examples + '후보 ' + count.toLocaleString('ko-KR') + '개';
      if (count < 9) return title + '. ' + pool + '로 시작해 내 사진으로 빈칸을 채워 보세요. 가장 좋아하는 사진을 가운데에 놓으면 돼요.';
      const pick = count === 9 ? pool + '를 원하는 순서로 배치해 보세요.'
        : pool + ' 중에서 최애 9개를 직접 고르거나 게임으로 뽑아 보세요.';
      return title + '. ' + pick + ' 완성한 구절판은 기본형이나 카드형 이미지로 저장할 수 있어요.';
    }
    if (count <= 9 || !names) return [title + '.', total, names, words.center, words.swap].filter(Boolean).join(' ');
    if (lang === 'en') return title + '. Pick your top 9 from ' + count + ' choices including ' + names +
      '. Choose directly or play to narrow them down, then save your collage or card grid as an image.';
  }
  const words = kind === 'tier' ? tierCopy : copy;
  return [title + '.', (words[lang] || words.en).replace('{names}', () => names || title), total].filter(Boolean).join(' ');
}

function breadcrumbJson(origin, cup, lang) {
  const root = origin + '/' + lang + '/mytop9';
  return JSON.stringify({
    '@context':'https://schema.org', '@type':'BreadcrumbList',
    itemListElement: [
      {'@type':'ListItem', position:1, name:modeCopy[lang].title, item:root},
      {'@type':'ListItem', position:2, name:templatePageTitle(cup, lang), item:root + '/templates/' + cup.id}
    ]
  }).replace(/</g, '\\u003c');
}

module.exports = {templatePageTitle, introCandidates, templatePageIntro, templateChoiceGuide,
  templateImage, templateSearchTitle, breadcrumbJson};

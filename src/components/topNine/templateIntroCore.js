const {candidateMedia, hasCandidateMedia} = require('../../utils/worldcupCandidateMedia.js');
const {originalStorageImageUrl} = require('../../utils/originalStorageImageUrl.js');
const {boardImage} = require('./boardImage.js');
const {templateTitle, translationMap,templateFallback} = require('../../utils/contentTitle.js');
const {candidateName}=require('../../seo/worldcupMetadata.js');
const detailCopy=require('../../seo/detailCopy.json');
const tierCopy=require('./tierTemplateIntroCopy.json');
const copy=require('./templateIntroCopy.json');
const categoryLabels=require('./categoryLabels.json');
const {templateCategory,savedCategory} = require('./categoryGroups.js');
const modeCopy=require('./copy.json');
const discovery=require('./nineDiscovery');
const gameGuide=require('./gameTemplateGuide.json');
function templateCategoryLink(cup,lang){
 const key=savedCategory(cup?.template_category);
 const label=categoryLabels[lang]?.[key];
 if(!key||!label)return null;
 return {href:'/'+lang+'/mytop9?category='+key,
  name:lang==='ko'?label+' 구절판 템플릿':label+' · '+modeCopy[lang].nav};
}

function templateChoiceGuide(cup,lang){
 if(!cup)return null;
 const custom=cup.id==='a09ee96c-7bc8-42d6-aeaf-ba2014166eaf';
 if(!custom){
  let count=0;
  for(const item of (Array.isArray(cup.data)?cup.data.slice(0,2048):[])){
   if(hasCandidateMedia(item)&&++count>9)break;
  }
  if(count<=9)return null;
 }
 const words=modeCopy[lang]||modeCopy.en;
 const [direct,game]=custom?(gameGuide[lang]||gameGuide.en):[words.center,words.gameHelp];
 return {
  direct:{label:lang==='ko'?'직접 고르기':words.direct,description:direct},
  game:{label:lang==='ko'?'게임으로 고르기':words.game,description:game}
 };
}

function templatePageTitle(cup, lang, kind = 'nine') {
  return templateTitle(cup, kind, lang) || (kind === 'tier' ? 'Tier List' : 'My Top 9');
}

const {koreanPresetTitle}=require('../../seo/koreanPresetTitle.js');
const {idolAlias,recommendationTitle} = require('./templateCatalog.js');
function templateHeading(cup,lang) {
  const title=templatePageTitle(cup,lang);
  const alias=lang==='ko' && idolAlias(title);
  if (!alias) {
    if (lang!=='ko'||!cup?.top_nine_recommended) return title;
    const label=discovery.nineLabel(koreanPresetTitle(title));
    return label.includes('구절판') ? label : label+' · 구절판';
  }
  const topic=alias==='여돌'?'여자 아이돌':'남자 아이돌';
  const canPickNine=Array.isArray(cup.data) && cup.data.slice(0,2048).filter(hasCandidateMedia).length>=9;
  return '최애 '+alias+' 구절판 만들기 – '+topic+(canPickNine?' 9명 고르기':'');
}

function templateSearchTitle(cup, lang) {
  const title = templateHeading(cup, lang);
  const own = translationMap(cup?.top_nine_title_translations);
  if (String(own[lang] || '').trim() || templateFallback(cup,'nine',lang)) return title;
  const label = (modeCopy[lang] || modeCopy.en).nav;
  if (lang === 'ko') return title.includes('구절판') ? title : title + ' · 구절판 만들기';
  return title.toLowerCase().includes(label.toLowerCase()) ? title : title + ' · ' + label;
}

function introCandidates(cup, lang, kind = 'nine') {
  const data = Array.isArray(cup?.data) ? cup.data : [];
  const sources = Array.isArray(cup?.intro_sources) ? cup.intro_sources : [];
  const selected = sources.map(src => candidateMedia({image: src})).filter(Boolean);
  const wanted = new Set(selected);
  const matches = new Map();
  const defaults = new Map();
  for (const item of kind === 'nine' ? data.slice(0, 2048) : data) {
    const src = candidateMedia(item);
    if (!src || (defaults.size === 3 && !wanted.has(src))) continue;
    const name = Array.from(candidateName(item, lang)).slice(0, 48).join('');
    if (!name) continue;
    const entry = {src, name};
    if (defaults.size < 3 && !defaults.has(name)) defaults.set(name, entry);
    if (wanted.delete(src)) matches.set(src, entry);
    if (!wanted.size && (matches.size || defaults.size === 3)) break;
  }
  if (!matches.size) return [...defaults.values()];
  const unique = new Map();
  for (const src of selected) {
    const entry = matches.get(src);
    if (entry && !unique.has(entry.name)) unique.set(entry.name, entry);
    if (unique.size === (kind === 'nine' ? 4 : 3)) break;
  }
  return [...unique.values()];
}

function templateImage(cup, lang, kind = 'nine') {
  return originalStorageImageUrl(boardImage(introCandidates(cup, lang, kind))) || '/ogimg.png';
}

// A topic can be more specific than the source category (a game can be about
// villagers, a championship or a deck of cards). Use the displayed title.
const koreanTopics = [
  [/직캠/, '다시 보고 싶은 무대 아홉 개로 직캠 구절판을 만들어 보세요.'],
  [/치어리더/, '응원단의 센터로 어떤 치어리더를 고를까요?', '명'],
  [/아나운서/, '방송에서 가장 반가운 아나운서는 누구인가요?', '명'],
  [/기상캐스터/, '날씨 소식을 듣고 싶은 기상캐스터는 누구인가요?', '명'],
  [/성우/, '목소리만 들어도 캐릭터가 떠오르는 성우는 누구인가요?', '명'],
  [/프로게이머/, '가장 기억에 남는 경기를 보여 준 프로게이머는 누구인가요?', '명'],
  [/야구.*선수|선수.*KBO/i, '나만의 선발 라인업에 넣고 싶은 야구 선수는 누구인가요?', '명'],
  [/축구.*선수/, '내가 뽑은 축구 선수 아홉 명 중 주장은 누구인가요?', '명'],
  [/아이돌.*그룹|그룹.*아이돌/, '한 무대에서 보고 싶은 아이돌 그룹을 골라 보세요.'],
  [/여돌|여자\s*아이돌/, '여돌 구절판의 센터에 세우고 싶은 멤버는 누구인가요?', '명'],
  [/남돌|남자\s*아이돌/, '남돌 아홉 명으로 새 그룹을 만든다면 리더는 누구인가요?', '명'],
  [/아이돌/, '최애 아이돌 아홉 명을 모은다면 센터는 누구인가요?', '명'],
  [/가수|래퍼/, '한 무대에서 보고 싶은 아티스트를 골라 보세요.', '명'],
  [/동물의\s*숲|동숲/, '우리 섬에 초대하고 싶은 동물의 숲 주민은 누구인가요?', '명'],
  [/카드(?!형)/, '카드 컬렉션의 첫 장에 어떤 그림을 넣고 싶나요?', '장'],
  [/포켓몬/, '모험을 함께할 포켓몬 중 첫 파트너는 누구인가요?', '마리'],
  [/롤.*챔피언|리그\s*오브\s*레전드.*챔피언/, '다음 경기에서 가장 먼저 고를 롤 챔피언은 누구인가요?', '명'],
  [/쿠키런/, '쿠키런에서 가장 아끼는 쿠키를 가운데에 놓아 보세요.'],
  [/하이큐/, '하이큐에서 가장 응원하고 싶은 캐릭터는 누구인가요?', '명'],
  [/애니.*여캐/, '애니에서 가장 인상 깊었던 여성 캐릭터는 누구인가요?', '명'],
  [/애니.*남캐/, '애니 속 남자 캐릭터 중 내 이야기의 주인공은 누구인가요?', '명'],
  [/캐릭터|브롤러|히어로/, '가장 마음에 드는 캐릭터를 가운데 놓아 보세요.', '명'],
  [/스트리머|크리에이터/, '새 콘텐츠가 올라올 때마다 찾아보는 크리에이터는 누구인가요?', '명'],
  [/예능/, '다시 봐도 웃음이 나는 예능 프로그램은 무엇인가요?', '편'],
  [/주식/, '관심 종목 아홉 개를 한눈에 볼 수 있게 배치해 보세요.'],
  [/직업/, '새 캐릭터를 키운다면 어떤 직업을 고를까요?'],
  [/노래|플레이리스트/, '내 플레이리스트의 첫 곡으로 어떤 노래를 고를까요?', '곡'],
  [/배우/, '다음 작품에서도 꼭 보고 싶은 배우는 누구인가요?', '명'],
  [/강아지|반려견/, '산책을 함께하고 싶은 강아지는 어떤 모습인가요?'],
  [/고양이|묘종/, '어떤 고양이를 보면 자꾸 눈길이 가나요?'],
  [/예쁜 꽃|꽃다발/, '꽃다발을 직접 만든다면 어떤 꽃을 담을까요?'],
  [/게임/, '처음부터 다시 플레이하고 싶은 게임은 무엇인가요?']
];

function koreanIntro(title, category, count, names, words, recommended) {
  const examples = names.length ? names.join(', ') + (count > names.length ? ' 등 ' : ' · ') : '';
  const total = count.toLocaleString('ko-KR');
  if (count <= 9) {
    const pool = count ? examples + '후보 ' + total + '개. ' : '';
    return title + '. ' + pool + (count < 9 ? words.add : words.exact) + (recommended ? ' ' + discovery.layout.ko : '');
  }
  const specific = recommended && discovery.topics.find(([pattern]) => pattern.test(title));
  const topic = specific || koreanTopics.find(([pattern]) => pattern.test(title));
  const unit = topic?.[2] || (category === 'books' ? '권' : '개');
  const prompt = topic?.[1] || words[category] || words.other;
  const target = '9' + unit + (['개', '마리'].includes(unit) ? '를' : '을');
  if (recommended) {
    const subject = recommendationTitle(title,'ko').replace(/\s*(?:취향표 )?만들기$/, '');
    const heading = subject.includes('구절판') ? subject : subject + ' 구절판';
    return heading + ' · ' + prompt + ' ' + examples + '후보 ' + total + unit + ' 중 ' + target +
      ' 직접 고르거나 게임으로 뽑아 나만의 3×3 취향표를 만들어 보세요.';
  }
  const subject = topic && names.length && !/캐릭터|카드|게임|일본/.test(title) ? '' : title + ' · ';
  const finish = prompt.includes('구절판') ? '뽑아 보세요.' : '뽑아 구절판을 완성해 보세요.';
  return subject + prompt + ' ' + examples + '후보 ' + total + unit + ' 중 ' + target +
    ' 직접 고르거나 게임으로 ' + finish;
}

function templatePageIntro(cup, lang, kind = 'nine') {
  const title = templatePageTitle(cup, lang, kind);
  const data = Array.isArray(cup?.data) ? cup.data : [];
  const count = kind === 'nine' ? data.slice(0, 2048).filter(hasCandidateMedia).length : data.length;
  const names = introCandidates(cup, lang, kind).map(candidate => candidate.name);
  const total = count ? (detailCopy[lang] || detailCopy.en)[7].replace('{n}', String(count)) : '';
  const separator = lang === 'ja' || lang === 'zh' ? '、' : ', ';
  if (kind === 'tier') {
    const intro = (tierCopy[lang] || tierCopy.en).replace('{names}', () => names.join(separator) || title);
    return [title + '.', intro, total].filter(Boolean).join(' ');
  }

  const words = copy[lang] || copy.en;
  const category = templateCategory(cup);
  const heading = title.replace(/\s+/g, ' ').trim();
  // Long cast lists often repeat a show title after every name.
  const shorter = names.join(separator).length > 94
    ? names.map(name => name.replace(/\s+\([^()]+\)$/, '')) : names;
  const displayNames = new Set(shorter).size === names.length ? shorter : names;
  if (lang === 'ko') return koreanIntro(heading, category, count, displayNames, words, cup?.top_nine_recommended);
  const examples = displayNames.length ? ' (' + displayNames.join(separator) + (count > names.length ? '…' : '') + ')' : '';
  const end = ['ja','zh'].includes(lang) ? '。' : '.';
  if (count <= 9) {
    return [heading + examples + end, total, count < 9 ? words.add : words.exact, cup?.top_nine_recommended && discovery.layout[lang]].filter(Boolean).join(' ');
  }
  const topic = {celebrities:'people', kpop:'people', sports:'people', games:'games',
    books:'stories', anime:'stories', movies:'stories'}[category] || 'other';
  const pick = words.pick.replace('{n}', String(count)).replace('{examples}', () => examples);
  return [heading + end, words[topic], pick, cup?.top_nine_recommended && discovery.layout[lang]].filter(Boolean).join(' ');
}

function breadcrumbJson(origin, cup, lang) {
  const root = origin + '/' + lang + '/mytop9';
  const category = templateCategoryLink(cup,lang);
  const path = [{name:modeCopy[lang].title,item:root}];
  if (category) path.push({name:category.name,item:origin+category.href});
  path.push({name:templateHeading(cup,lang),item:root+'/templates/'+cup.id});
  return JSON.stringify({
    '@context':'https://schema.org', '@type':'BreadcrumbList',
    itemListElement:path.map((entry,i)=>({'@type':'ListItem',position:i+1,name:entry.name,item:entry.item}))
  }).replace(/</g, '\\u003c');
}

module.exports = {templateHeading, templateCategoryLink, templatePageTitle, introCandidates, templatePageIntro, templateChoiceGuide,
  templateImage, templateSearchTitle, breadcrumbJson};

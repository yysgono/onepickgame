const {QUIZ_CATEGORIES,quizCategoryLabels}=require('../utils/contentCategories');
const tierCopy = require('./tierListSeoData.json');
const quizCopy = require('./quizSeoData.json');
const CATEGORIES = ['all','game','entertainment','animation','food','sports','knowledge','other'];
function getListSeo(kind, lang, search = '') {
  const meta = baseListSeo(kind,lang,search);
  const params = search instanceof URLSearchParams ? search : new URLSearchParams(search);
  if (meta.indexable || params.has('mine') || !(params.has('search') || params.has('q'))) return meta;
  const labels = require('./searchResultLabels.json');
  const label = labels[String(lang).split(/[-_]/)[0]] || labels.en;
  return Object.assign({},meta,{title:label+' · '+meta.title,description:label+' · '+meta.description});
}
function baseListSeo(kind, lang, search = '') {
  const language = String(lang || 'en').toLowerCase().split(/[-_]/)[0];
  const params = search instanceof URLSearchParams ? search : new URLSearchParams(search);
  const allowed = kind === 'quiz' ? ['all',...QUIZ_CATEGORIES] : CATEGORIES.filter(c => c !== 'knowledge');
  const requested = params.get('category');
  const category = allowed.includes(requested) ? requested : 'all';
  const base = kind === 'quiz' ? quizCopy[language] || quizCopy.en : tierCopy[language] || tierCopy.en;
  const label = (kind === 'quiz' ? quizCategoryLabels(language)[category] : '') || (tierCopy[language]?.categories || {})[category] || (category === 'knowledge' ? ({ko:'상식',en:'Trivia',
"it":"Trivia",
"pl":"Ciekawostki",
"nl":"Trivia",
"cs":"Kvíz"
}[language] || 'Trivia') : category);
  const slug = (kind === 'quiz' ? 'quiz' : 'tier-list') + (category === 'all' ? '' : `?category=${category}`);
  const privateView = ['mine','source','preset','tag','search','creator','exclude','q'].some(key => params.has(key));
  if (kind==='tier-list') {
    const {slug:makeSlug}=require('../components/catalog/order');
    const valid=/^[1-9]\d{0,3}$/.test(params.get('page')||'1');
    const page=valid?Number(params.get('page')||1):1;
    const privateMode=privateView||['edit','clone'].some(k=>params.has(k));
    const ko={all:'티어표 만들기 · 무료 티어표 틀',game:'게임 티어표 만들기 · 캐릭터 등급표',
      animation:'애니 캐릭터 티어표 만들기',food:'음식 티어표 만들기 · 음식 취향 순위',sports:'스포츠 티어표 만들기',
      entertainment:'연예인 티어표 만들기 · 아이돌과 가수',other:'기타 주제 티어표 만들기'};
    const heading=language==='ko'?ko[category]:(category==='all'?'':label+' · ')+base.title.split('|')[0].trim();
    const suffix=page>1?' · '+page:'';
    const title=language==='ko' && category==='all' && page===1 && !privateMode
      ? '티어표 틀 만들기 | 원픽게임' : heading+suffix+' | '+(language==='ko'?'원픽게임':'OnePickGame');
    const description=language==='ko' && category==='all'
     ? '게임 캐릭터부터 아이돌, 음식까지 원하는 주제의 티어표 틀을 골라 후보를 S, A, B 등급에 배치해 보세요. 내 티어표를 이미지로 저장하고 다른 사람들이 만든 등급표와 비교할 수 있어요.'
     :language==='ko'&&category==='animation'?'애니 캐릭터와 작품별 티어표 틀에서 좋아하는 주제를 골라 보세요. 후보를 등급별로 끌어 놓고 완성한 순위표를 친구와 공유하거나 다른 팬들의 순위와 비교할 수 있어요.'
     :category==='all'?base.description:(base.categoryDescription||'{category} · '+base.description).replace('{category}',label);
    return {page,category,slug:makeSlug('tier',category,page),heading:heading+suffix,
     title:params.get('mine')==='1'&&base.mineTitle?base.mineTitle:title,
     description:params.get("mine")==="1" && base.mineTitle?base.mineTitle.split("|")[0].trim()+" · "+base.description:page>1?heading+suffix+' — '+description:description,
     indexable:!privateMode&&valid&&(!requested||allowed.includes(requested))};
  }
  const heading = kind === 'quiz' && category !== 'all'
    ? (language === 'ko' ? `${label} 퀴즈 맞히기` : `${label} · ${base.name}`)
    : base.heading || base.name;
  return { category, slug, heading, indexable: !privateView,
    title: params.get('mine') === '1' && base.mineTitle ? base.mineTitle :
      language === 'ko' && category === 'all' && !privateView ? '온라인 퀴즈 맞히기 | 원픽게임' :
      category === 'all' ? base.title : `${label} · ${base.title}`,
    description: kind === 'tier-list' && params.get('mine') === '1' && base.mineTitle
      ? base.mineTitle.split('|')[0].trim() + ' · ' + base.description
      : category === 'all' ? base.description : base.categoryIntros?.[category] || (base.categoryDescription ? base.categoryDescription.replace('{category}', label) : `${label}: ${base.description}`),
  };
}
module.exports = { getListSeo };


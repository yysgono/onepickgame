const {QUIZ_CATEGORIES,quizCategoryLabels}=require('../utils/contentCategories');
const tierCopy = require('./tierListSeoData.json');
const quizCopy = require('./quizSeoData.json');
const CATEGORIES = ['all','game','entertainment','animation','food','sports','knowledge','other'];
function getListSeo(kind, lang, search = '') {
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
  const privateView = ['mine','source','preset','tag','search','creator','exclude'].some(key => !!params.get(key));
  const heading = kind === 'quiz' && category !== 'all'
    ? (language === 'ko' ? `${label} 퀴즈 맞히기` : `${label} · ${base.name}`)
    : base.heading || base.name;
  return { category, slug, heading, indexable: !privateView,
    title: params.get('mine') === '1' && base.mineTitle ? base.mineTitle : category === 'all' ? base.title : `${label} · ${base.title}`,
    description: kind === 'tier-list' && params.get('mine') === '1' && base.mineTitle
      ? base.mineTitle.split('|')[0].trim() + ' · ' + base.description
      : category === 'all' ? base.description : base.categoryDescription ? base.categoryDescription.replace('{category}', label) : `${label}: ${base.description}`,
  };
}
module.exports = { getListSeo };


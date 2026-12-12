const CATEGORY_SEO_COPY = {
  ko: {
    title: "{category} 이상형 월드컵 모음 | 원픽게임",
    description: "{category} 카테고리의 이상형 월드컵을 인기순과 최신순으로 찾아보고 플레이하세요.",
  },
  en: {
    title: "{category} Bracket Games | OnePickGame",
    description: "Browse and play popular and latest {category} tournament bracket games on OnePickGame.",
  },
  ja: {
    title: "{category} 人気投票トーナメント | OnePickGame",
    description: "{category}カテゴリの人気投票トーナメントを人気順・最新順で探してプレイできます。",
  },
  zh: {
    title: "{category} 人气投票淘汰赛 | OnePickGame",
    description: "在OnePickGame按热门和最新浏览并游玩{category}人气投票淘汰赛。",
  },
  ru: {
    title: "{category}: турниры голосований | OnePickGame",
    description: "Играйте в популярные и новые турниры голосований категории {category} на OnePickGame.",
  },
  pt: {
    title: "Jogos de torneio {category} | OnePickGame",
    description: "Explore e jogue torneios de votação populares e recentes de {category} no OnePickGame.",
  },
  es: {
    title: "Torneos de {category} | OnePickGame",
    description: "Explora y juega torneos de votación populares y recientes de {category} en OnePickGame.",
  },
  fr: {
    title: "Tournois {category} | OnePickGame",
    description: "Parcourez et jouez aux tournois de vote {category} populaires et récents sur OnePickGame.",
  },
  id: {
    title: "Game Turnamen {category} | OnePickGame",
    description: "Jelajahi dan mainkan turnamen voting {category} populer dan terbaru di OnePickGame.",
  },
  hi: {
    title: "{category} वोटिंग टूर्नामेंट | OnePickGame",
    description: "OnePickGame पर {category} के लोकप्रिय और नए वोटिंग टूर्नामेंट खोजें और खेलें।",
  },
  de: {
    title: "{category} Abstimmungsturniere | OnePickGame",
    description: "Entdecke und spiele beliebte und neue {category}-Abstimmungsturniere auf OnePickGame.",
  },
  vi: {
    title: "Trò chơi bình chọn {category} | OnePickGame",
    description: "Khám phá và chơi các giải đấu bình chọn {category} phổ biến và mới nhất trên OnePickGame.",
  },
  ar: {
    title: "بطولات تصويت {category} | OnePickGame",
    description: "تصفح والعب بطولات التصويت الشائعة والأحدث في فئة {category} على OnePickGame.",
  },
  bn: {
    title: "{category} ভোটিং টুর্নামেন্ট | OnePickGame",
    description: "OnePickGame-এ {category} বিভাগের জনপ্রিয় ও নতুন ভোটিং টুর্নামেন্ট খুঁজুন এবং খেলুন।",
  },
  th: {
    title: "เกมโหวต {category} | OnePickGame",
    description: "ค้นหาและเล่นเกมโหวตแบบทัวร์นาเมนต์หมวด {category} ทั้งยอดนิยมและล่าสุดบน OnePickGame",
  },
  tr: {
    title: "{category} Oylama Turnuvaları | OnePickGame",
    description: "OnePickGame'de popüler ve en yeni {category} oylama turnuvalarını keşfet ve oyna.",
  },

"it":{"title":"Giochi del torneo {category} | OnePickGame","description":"Sfoglia e gioca popolari e più recenti giochi di torneo {category} su OnePickGame."},
"pl":{"title":"{category} turniej gry OnePickGame","description":"Przeglądaj i odtwarzaj popularne i najnowsze gry turniejowe {category} na OnePickGame."},
"nl":{"title":"{category} toernooi Spelletjes OnePickGame","description":"Blader en speel populaire en nieuwste {category} toernooispellen op OnePickGame."},
"cs":{"title":"{category} turnajové hry OnePickGame","description":"Procházet a hrát populární a nejnovější {category} turnajové hry na OnePickGame."}
};

const labels = require("./categoryLabels.json");
const CATEGORY_KEYS = {
  korea: 'korea', 'anime-manga': 'anime_manga', game: 'game', person: 'person',
  sports: 'sports', music: 'music', 'movie-drama': 'movie_drama', food: 'food',
  'animals-plants': 'animals_plants', travel: 'travel', brands: 'brands', etc: 'etc'
};
const navigation = require('./categoryNavigation.json');
const CATEGORY_PAGE_SIZE = 12;

function parseCategoryPage(value) {
 if (value == null) return 1;
 return typeof value === 'string' && /^[1-9]\d{0,8}$/.test(value) &&
   (Number(value) - 1) * CATEGORY_PAGE_SIZE < 2147483647 ? Number(value) : null;
}
function categorySlug(slug, page) {
 return 'category/' + slug + (page > 1 ? '?page=' + page : '');
}
function categoryLinks(lang) {
 return Object.entries(CATEGORY_KEYS).map(([slug, key]) => ({
  key, slug, href: '/' + lang + '/' + categorySlug(slug, 1), label: labels[lang][key]
 }));
}
function pageLinks(lang, slug, page, total) {
 return pagination(lang, page, Math.ceil(total / CATEGORY_PAGE_SIZE),
  number => '/' + lang + '/' + categorySlug(slug, number));
}
function pagination(lang, page, last, hrefFor) {
 if (last < 2) return [];
 const copy = navigation[lang];
 const links = [];
 function add(number, label, rel) {
  links.push({href:hrefFor(number), label, rel, current:number === page});
 }
 if (page > 1) add(page - 1, copy.previous, 'prev');
 const start = Math.max(1, Math.min(page - 2, last - 4));
 for (let n = start; n <= Math.min(start + 4, last); n++) add(n, String(n));
 if (page < last) add(page + 1, copy.next, 'next');
 return links;
}
function getCategorySeo(lang, slug, page = 1) {
 const key = CATEGORY_KEYS[slug];
 if (!Object.hasOwn(CATEGORY_KEYS,slug) || !Object.hasOwn(labels,lang)) return null;
 const label = labels[lang][key];
 const copy = CATEGORY_SEO_COPY[lang] || CATEGORY_SEO_COPY.en;
 const heading = page > 1 ? label+' · '+page : label;
 const title = copy.title.replace(/\{category\}/g,label);
 return {key,label:heading,title:page > 1 ? title.replace(/(\s*\|[^|]+)?$/, match => ' · '+page+match) : title,
  description:(page > 1 ? page+' · ' : '') + copy.description.replace(/\{category\}/g,label),
  slug:categorySlug(slug,page)};
}
module.exports = {CATEGORY_SEO_COPY, CATEGORY_KEYS, CATEGORY_PAGE_SIZE, getCategorySeo,
 parseCategoryPage, categoryLinks, pageLinks, pagination, navigation};


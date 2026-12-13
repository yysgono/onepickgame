const CATEGORY_SEO_COPY = {
  ko: {
    title: "{category} 이상형 월드컵 모음 | 원픽게임",
    description: "{category} 카테고리의 이상형 월드컵을 인기순과 최신순으로 찾아보고 플레이하세요.",
  },
  en: {
    title: "{category} Brackets · This or That | OnePickGame",
    description: "Explore the {category} collection. Pick a bracket, choose a winner in each matchup and see how your favorite ranks.",
  },
  ja: {
    title: "{category}の推しトーナメント | OnePickGame",
    description: "「{category}」のトーナメントを集めました。気になるテーマを選んで、二択であなたの一番を決めよう。",
  },
  zh: {
    title: "{category}二选一淘汰赛 | OnePickGame",
    description: "在“{category}”分类里找一组感兴趣的对决，每轮留下更喜欢的那一个，再看看大家选出了谁。",
  },
  es: {
    title: "{category} · ¿Con cuál te quedas? | OnePickGame",
    description: "Descubre los torneos de la categoría «{category}». Elige quién pasa de ronda en cada duelo y compara tu resultado con los demás.",
  },
  fr: {
    title: "{category} · Tournois « Tu préfères ? » | OnePickGame",
    description: "Explore la rubrique « {category} ». Choisis un tournoi, départage chaque duo et compare ton résultat à celui des autres.",
  },
  vi: {
    title: "{category} · Trò chơi chọn 1 trong 2 | OnePickGame",
    description: "Khám phá các giải đấu trong mục “{category}”. Chọn bên bạn thích hơn ở mỗi lượt rồi so sánh kết quả với mọi người.",
  },
  de: {
    title: "{category} · Entweder-oder-Spiele | OnePickGame",
    description: "Entdecke die Turniere in der Kategorie „{category}“. Entscheide bei jedem Duell, wer weiterkommt, und vergleiche dein Ergebnis mit dem der anderen.",
  },
  ru: {
    title: "{category} · Турниры на выбывание | OnePickGame",
    description: "Выбирай турнир в разделе «{category}». В каждой паре решай, кто пройдёт дальше, и сравни свой выбор с общим рейтингом.",
  },
  id: {
    title: "{category} · Game Pilih Satu | OnePickGame",
    description: "Cari turnamen di kategori “{category}”. Pilih satu di setiap duel sampai ketemu juaranya, lalu bandingkan hasilmu dengan pemain lain.",
  },
  pt: {
    title: "{category} · Torneios mata-mata | OnePickGame",
    description: "Explore os torneios da categoria “{category}”. Escolha quem passa de fase em cada duelo e compare sua escolha com a dos outros jogadores.",
  },
  hi: {
    title: "{category} · दो में से एक चुनें | OnePickGame",
    description: "“{category}” में अपनी पसंद का टूर्नामेंट खोजें। हर दौर में एक विकल्प चुनें और देखें कि दूसरे खिलाड़ियों ने किसे चुना।",
  },
  tr: {
    title: "{category} · Eleme turnuvaları | OnePickGame",
    description: "“{category}” kategorisinden bir turnuva seç. Her eşleşmede kimin tur atacağına karar ver ve sonucunu diğer oyuncularla karşılaştır.",
  },
  th: {
    title: "{category} · เกมเลือก 1 ใน 2 | OnePickGame",
    description: "เลือกเกมในหมวด “{category}” ตัดสินใจทีละคู่ว่าใครได้เข้ารอบ แล้วดูว่าคนอื่นเลือกเหมือนคุณไหม",
  },
  ar: {
    title: "{category} · ألعاب «أيهما تفضّل؟» | OnePickGame",
    description: "تصفّح البطولات في فئة «{category}». حدّد من يتأهّل في كل مواجهة ثم قارن اختيارك باختيارات اللاعبين الآخرين.",
  },
  bn: {
    title: "{category} · দুটোর মধ্যে একটি বেছে নিন | OnePickGame",
    description: "“{category}” বিভাগ থেকে একটি টুর্নামেন্ট বেছে নিন। প্রতি জোড়া থেকে একজনকে এগিয়ে দিন আর দেখুন অন্যরা কাকে বেছে নিয়েছেন।",
  },
  it: {
    title: "{category} · Tornei a eliminazione diretta | OnePickGame",
    description: "Esplora i tornei della categoria «{category}». Decidi chi passa il turno in ogni sfida e confronta la tua scelta con quella degli altri.",
  },
  pl: {
    title: "{category} · Turnieje „Co wolisz?” | OnePickGame",
    description: "Znajdź turniej w kategorii „{category}”. W każdej parze wybierz jedną opcję i porównaj swój wynik z wyborami innych graczy.",
  },
  nl: {
    title: "{category} · Dit of dat | OnePickGame",
    description: "Kies een toernooi uit de categorie ‘{category}’. Bepaal bij elk duel wie doorgaat en ontdek hoe anderen hebben gekozen.",
  },
  cs: {
    title: "{category} · Turnaje „Co máš radši?“ | OnePickGame",
    description: "Vyber si turnaj v kategorii „{category}“. V každé dvojici rozhodni, kdo postoupí, a porovnej svůj výběr s ostatními.",
  },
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


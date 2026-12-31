const {quickRound} = require('../utils/homeRound');
const quizCopy = require('./quizCardCopy.json');
const {MODES, COPY} = require('./platformModes');
const {showCup} = require('./homeExposure');

// Shared geometry and copy keep the public HTML and interactive header aligned.
const paths = {
  worldcup: 'M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v2a5 5 0 0 0 5 5m9-7h4v2a5 5 0 0 1-5 5m-4 2v5m-5 2h10m-8 0v-2h6v2',
  nine: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM9 3v18m6-18v18M3 9h18M3 15h18M11 11h2v2h-2z',
  tier: 'M3 4h18v4H3zM3 10h13v4H3zM3 16h8v4H3z',
  quiz: 'M21 11a9 9 0 0 1-9 9 11 11 0 0 1-4-.8L3 21l1.6-5A9 9 0 1 1 21 11ZM9.4 8.8a2.6 2.6 0 1 1 4 2.2q-1.4.8-1.4 2m0 2.7h.01',
  random: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM7.5 7.5h.35m8.3 0h.35M11.85 12h.3M7.5 16.5h.35m8.3 0h.35'
};
// On a phone all five games remain in reach. Keep the full translated
// labels in links, section headings and accessible names.
const compact = {
  ko:['월드컵','구절판','티어표','퀴즈','랜덤 뽑기'], en:['Duel','Top 9','Tiers','Quiz','Picker'],
  ja:['対決','推し9選','ティア表','クイズ','抽選'], zh:['世界杯','九宫格','排行','猜题','抽签'],
  es:['Torneo','Top 9','Tiers','Quiz','Sorteo'], fr:['Tournoi','Top 9','Tiers','Quiz','Tirage'],
  vi:['Chọn 1','Top 9','Xếp hạng','Đố vui','Bốc thăm'], de:['Turnier','Top 9','Tiers','Quiz','Zufall'],
  ru:['Турнир','Топ-9','Тиры','Квиз','Жребий'], id:['Duel','Top 9','Tier','Kuis','Undian'],
  pt:['Torneio','Top 9','Tiers','Quiz','Sorteio'], hi:['मुकाबला','टॉप 9','टियर','क्विज़','ड्रॉ'],
  tr:['Turnuva','İlk 9','Sınıfla','Test','Çekiliş'], th:['เลือก 1','ท็อป 9','จัดเทียร์','ควิซ','สุ่ม'],
  ar:['مواجهة','أفضل ٩','تصنيف','اختبار','قرعة'], bn:['বাছাই','সেরা ৯','টিয়ার','কুইজ','ড্র'],
  it:['Tornei','Top 9','Tiers','Quiz','Estrai'], pl:['Turniej','Top 9','Tiery','Quiz','Losuj'],
  nl:['Kies','Top 9','Tiers','Quiz','Loting'], cs:['Souboj','Top 9','Třídy','Kvíz','Losuj']
};
const actions = {
  ko:['바로 시작하기','9명 고르기'], en:['Jump right in','Pick your nine'],
  ja:['今すぐ遊ぶ','9人を選ぶ'], zh:['立即开始','选出九位最爱'],
  es:['Empieza a jugar','Elige tus 9'], fr:['Jouer maintenant','Choisir mes 9 favoris'],
  vi:['Chơi ngay','Chọn 9 mục'], de:['Direkt loslegen','9 Favoriten wählen'],
  ru:['Начать игру','Выбрать 9 фаворитов'], id:['Langsung main','Pilih 9 favorit'],
  pt:['Jogue agora','Escolher 9 favoritos'], hi:['अभी खेलें','अपने 9 पसंदीदा चुनें'],
  tr:['Hemen oyna','9 favorini seç'], th:['เริ่มเล่นเลย','เลือก 9 อันดับ'],
  ar:['العب الآن','اختر ٩ مفضّلين'], bn:['এখনই খেলুন','পছন্দের ৯টি বাছুন'],
  it:['Gioca subito','Scegli i tuoi 9'], pl:['Zagraj teraz','Wybierz ulubioną dziewiątkę'],
  nl:['Meteen spelen','Kies je top 9'], cs:['Začít hrát','Vybrat 9 oblíbených']
};
function launchCards(data, lang) {
  if (!Array.isArray(data?.groups) || !actions[lang]) return [];
  const valid = row => typeof row?.label === 'string' && row.label.trim() &&
    typeof row.href === 'string' && row.href.startsWith('/'+lang+'/') && showCup(row);
  const rows = kind => {
    const list = data.groups.find(group => group?.kind === kind)?.rows;
    return Array.isArray(list) ? list.filter(valid) : [];
  };
  const cards = [];
  const add = (kind, row, images, action, quick) => {
    if (!valid(row)) return;
    const index = MODES.findIndex(mode => mode.kind === kind);
    cards.push({kind, label:row.label, href:quick?.href || row.href, quick, images,
      title:COPY[lang].titles[index], action});
  };
  const photos = list => [...new Set((Array.isArray(list) ? list : []).filter(src => typeof src === 'string' && /^https:\/\//i.test(src) && !/\.(?:mp4|webm|mov)(?:[?#]|$)/i.test(src)))];
  // Feature a different duel from the first three on the desktop shelf.
  const cups = rows('worldcup').filter(row => quickRound(row,lang) && photos(row.images).length);
  const cup = cups[3] || cups[0];
  if (cup) {
    const quick = quickRound(cup, lang);
    add('worldcup', cup, photos(cup.images).slice(0,2), quick.start, quick);
  }
  const board = rows('nine').find(row => valid(row.template) && Array.isArray(row.slots) &&
    photos(row.slots.map(s => s?.src)).length >= 3);
  const pick = Array.isArray(data.ninePicks) && data.ninePicks.find(row => valid(row) && photos([row.image]).length);
  const template = board?.template || pick || null;
  if (template?.href?.startsWith('/'+lang+'/mytop9/templates/')) {
    // Reuse just three portraits from one example, never load a candidate pool.
    const images = board ? photos(board.slots.map(s => s?.src)).slice(0,3) : [pick.image];
    add('nine', template, images, actions[lang][1]);
  }
  const quiz = rows('quiz').find(row => row.questionCount > 0 && photos([row.image]).length);
  if (quiz) add('quiz', quiz, [quiz.image], quizCopy[lang].playNow);
  return cards;
}
module.exports = {paths, actions, compact, launchCards};

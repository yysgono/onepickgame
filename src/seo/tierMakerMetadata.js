// Both the server and Helmet use the source record, never an unsaved editor title.
const copy = require('./tierMakerSeoCopy.json');
const {templateFallback, templateTitle, worldcupTitle} = require('../utils/contentTitle');
const {introCandidates, templatePageIntro} = require('../components/topNine/templateIntroCore');

function tierMakerMetadata(cup, lang) {
  const base = copy[lang] || copy.en;
  if (!cup) return base;
  const raw = cup.is_tier_preset
    ? templateTitle(cup, 'tier', lang)
    : worldcupTitle(cup, lang);
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name) return base;
  if (lang === 'ko') {
    // Strip only trailing game labels. Preserve qualifiers such as "월드컵 우승팀".
    const topic = name.replace(/\s*[|｜–—-]\s*(?:원픽게임|one\s*pick\s*game)$/i, '')
      .replace(/(?:\s*(?:이상형\s*월드컵|티어\s*표(?:\s*만들기)?|티어\s*리스트(?:\s*만들기)?))+$/, '').trim() || name;
    const names = introCandidates(cup, lang, 'tier').map(item => Array.from(item.name).slice(0, 20).join(''));
    const count = Array.isArray(cup.data) ? cup.data.length : 0;
    const examples = names.length ? ' 대표 후보는 ' + names.join(', ') + (count > names.length ? ' 등' : '') + '입니다.' : '';
    const pool = count ? '후보 ' + count.toLocaleString('ko-KR') + '개를' : '후보를';
    const heading = /티어표 만들기$/.test(topic) ? topic : topic + ' 티어표 만들기';
    return {
      title: heading + ' | 원픽게임',
      description: topic + ' 티어표에서 ' + pool + ' 원하는 등급에 배치하고 나만의 순위를 공유해 보세요.' + examples,
    };
  }
  // Each curated localized caption already names the game in its own language.
  if (lang !== 'en' && cup.is_tier_preset && name === templateFallback(cup, 'tier', lang)) {
    return {title: name + ' | One Pick Game', description: templatePageIntro(cup, lang, 'tier')};
  }
  const maker = base.title.split('|')[0].trim();
  const topic = lang === 'en' ? name.replace(/\s+(?:ideal type world cup|tier list(?: maker)?)$/i, '') : name;
  const heading = name.toLowerCase().endsWith(maker.toLowerCase()) ? name :
    lang === 'en' ? topic + ' ' + maker : name + ' · ' + maker;
  return {
    title: heading + ' | One Pick Game',
    description: templatePageIntro(cup, lang, 'tier'),
  };
}
module.exports = {tierMakerMetadata};

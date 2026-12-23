// Both the server and Helmet use the source record, never an unsaved editor title.
const {koreanPresetTitle}=require('./koreanPresetTitle');
const copy = require('./tierMakerSeoCopy.json');
const {templateFallback, templateTitle, worldcupTitle} = require('../utils/contentTitle');
const {categoryGroups} = require('../utils/tierSourcePage');
const labels = require('../components/catalog/labels.json');
const categories = require('./tierListSeoData.json');
const {introCandidates, templateImage, templatePageIntro} = require('../components/topNine/templateIntroCore');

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
    const names = introCandidates(cup, lang, 'tier').map(item => item.name.replace(/\s*\([^)]*$/, '').trim() || item.name);
    const count = Array.isArray(cup.data) ? cup.data.length : 0;
    const examples = names.length ? ' 대표 후보는 ' + names.join(', ') + (count > names.length ? ' 등' : '') + '입니다.' : '';
    const unit = /^(?:최애\s*)?(?:여자|남자)?\s*아이돌$/.test(topic) ? '명을' : '개를';
    const pool = count ? '후보 ' + count.toLocaleString('ko-KR') + unit : '후보를';
    // A qualifier after the game label (a year or edition) belongs in the title.
    const qualified=cup.is_tier_preset && /티어표.+/.test(topic);
    const heading = qualified ? topic : topic + ' 티어표 만들기';
    const subject = qualified ? topic.split('티어표')[0].trim() : topic;
    return {
      title: (cup.is_tier_preset?koreanPresetTitle(heading):heading) + ' | 원픽게임',
      description: subject + ' 티어표에서 ' + pool + ' 원하는 등급에 배치하고 나만의 순위를 공유해 보세요.' + examples,
    };
  }
  // Localized maker phrases can be prefixes, not just suffixes.
  const maker = base.title.split('|')[0].trim();
  const namesGame = name.toLowerCase().includes(maker.toLowerCase()) ||
    /tier\s*(?:list|表|排行榜)|ティア表|टियर लिस्ट|เทียร์ลิสต์/i.test(name);
  if (lang !== 'en' && cup.is_tier_preset &&
      (namesGame || name === templateFallback(cup, 'tier', lang))) {
    return {title: name + ' | One Pick Game', description: templatePageIntro(cup, lang, 'tier')};
  }
  const topic = lang === 'en' ? name.replace(/\s+(?:ideal type world cup|tier list(?: maker)?)$/i, '') : name;
  const heading = name.toLowerCase().endsWith(maker.toLowerCase()) ? name :
    lang === 'en' ? topic + ' ' + maker : name + ' · ' + maker;
  return {
    title: heading + ' | One Pick Game',
    description: templatePageIntro(cup, lang, 'tier'),
  };
}
// Only called for public presets. Use the same category mapping as the directory.
function tierPresetNavigation(cup, lang, origin) {
  const root = '/' + lang + '/tier-list';
  const links = [{href:root,name:labels[lang].tier}];
  const category = Object.keys(categoryGroups).find(key=>categoryGroups[key].includes(cup.category));
  const label = category && categories[lang].categories[category];
  if (label) links.push({href:root+'?category='+category,name:label});
  const current = {href:root+'/create/'+cup.id,name:templateTitle(cup,'tier',lang)||copy[lang].listLabel};
  const json = JSON.stringify({
    '@context':'https://schema.org', '@type':'BreadcrumbList',
    itemListElement:links.concat(current).map((entry,i)=>({
      '@type':'ListItem',position:i+1,name:entry.name,item:origin+entry.href
    }))
  }).replace(/</g,'\\u003c');
  return {links,json,image:templateImage(cup,lang,'tier')};
}
module.exports = {tierMakerMetadata,tierPresetNavigation};

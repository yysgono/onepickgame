function candidatesOf(cup = {}) {
  for (let value of [cup.data, cup.candidates]) {
    if (typeof value === 'string') { try { value = JSON.parse(value); } catch { continue; } }
    if (Array.isArray(value) && value.length) return value;
  }
  return [];
}
function candidateDescription(cup, maxLength = 400) {
  const names = [...new Set(candidatesOf(cup).map(c => String(c?.name || '').trim()).filter(Boolean))];
  let text = '';
  for (const name of names) {
    const next = text ? `${text}, ${name}` : name;
    if (next.length > maxLength) break;
    text = next;
  }
  return text;
}
const introCopy = require('./worldcupIntroCopy.json');
const resultCopy = require('./resultDiscoveryCopy.json');
const viewCopy = require('./worldcupViewSeoCopy.json');
function cleanText(value) { return String(value || '').replace(/\s+/g, ' ').trim(); }
const descriptionScripts = {
 ko: /\p{Script=Hangul}/u,
 ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
 zh: /\p{Script=Han}/u,
 ru: /\p{Script=Cyrillic}/u,
 ar: /\p{Script=Arabic}/u,
 th: /\p{Script=Thai}/u,
 hi: /\p{Script=Devanagari}/u,
 bn: /\p{Script=Bengali}/u,
};
function resultSavedDescription(cup, lang, original, descriptions) {
 const script = descriptionScripts[lang];
 const values = [descriptions[lang]];
 if (lang === original || (!original && script)) values.push(cup.description, cup.desc);
 return values.map(value => typeof value === 'string'
  ? value.split(/\r\n?|\n/).map(cleanText).filter(Boolean).join('\n') : '')
  .find(value => value && (!script || script.test(value))) || '';
}
function translationMap(value) {
 if (typeof value === 'string') { try { value = JSON.parse(value); } catch { return {}; } }
 return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
function worldcupDescription(cup = {}, language = 'en', view = 'entry') {
 cup = cup || {};
 const lang = String(language || 'en').toLowerCase().split(/[-_]/)[0];
 const original = String(cup.original_language || '').toLowerCase().split(/[-_]/)[0];
 const descriptions = translationMap(cup.description_translations);
 const saved = view === 'result'
  ? resultSavedDescription(cup,lang,original,descriptions)
  : (lang === original ? [cup.description, descriptions[lang], cup.desc] : [descriptions[lang], cup.description, descriptions.en, cup.desc]).map(cleanText).find(Boolean) || '';
 // Old create/edit forms saved this exact candidate-list fallback as the description.
 // Recognize that format without overwriting the stored text.
 const legacyDescription = cleanText(candidateDescription(cup));
 const candidates = candidatesOf(cup);
 const originalNames = new Set(candidates.map(c => cleanText(c?.name || c?.title)).filter(Boolean));
 const listed = saved.split(/[;,\n]/).map(cleanText).filter(Boolean);
 const isCandidateList = view === 'result' && listed.length > 1 && listed.every(name => originalNames.has(name));
 if (saved && cleanText(saved) !== legacyDescription && !isCandidateList) return saved;
 const titles = translationMap(cup.title_translations);
 const title = cleanText((lang === original ? cup.title : titles[lang]) || cup.title || titles.en || 'OnePickGame');
 const names = [];
 const displayNames = view === 'result'
  ? candidates.map(c => cleanText(translationMap(c?.name_translations)[lang] || c?.name || c?.title))
  : [...originalNames];
 for (const name of new Set(displayNames.filter(Boolean))) {
  if (names.length >= 3) break;
  if ([...names, name].join(', ').length > 160) continue;
  names.push(name);
 }
 if (view === 'result') {
  return names.length
   ? (resultCopy[lang] || resultCopy.en).resultDescription
    .replace(/\{(title|names)\}/g, (_, field) => field === 'title' ? title : names.join(', '))
   : title + ' · ' + (viewCopy[lang] || viewCopy.en).result;
 }
 const copy = introCopy[lang] || introCopy.en;
 return [copy[0].replace('{title}', title), candidates.length ? copy[1].replace('{n}', String(candidates.length)) : '', names.length ? copy[2].replace('{names}', names.join(', ')) : ''].filter(Boolean).join(' ');
}
function imageOf(candidate) {
  const source = String(candidate?.image || candidate?.url || candidate?.videoUrl || candidate?.video_url || candidate?.youtubeUrl || candidate?.youtube_url || '').trim();
  const match = source.match(/youtu\.be\/([\w-]+)/i) || source.match(/[?&]v=([\w-]+)/i) || source.match(/youtube(?:-nocookie)?\.com\/(?:embed|shorts)\/([\w-]+)/i);
  return match ? `https://i.ytimg.com/vi/${match[1]}/hqdefault.jpg` : source;
}
function fallbackImage(cup) {
  for (const candidate of candidatesOf(cup)) { const image = imageOf(candidate); if (image) return image; }
  return imageOf({image: cup.image || cup.thumbnail}) || '/ogimg.png';
}
function winnerImage(cup, stats) {
  const byId = new Map(candidatesOf(cup).map(c => [String(c.id), c]));
  let winner = null, wins = 0;
  for (const row of stats || []) {
    const candidate = byId.get(String(row.candidate_id));
    if (candidate && Number(row.win_count || 0) > wins) { winner = candidate; wins = Number(row.win_count); }
  }
  return imageOf(winner) || fallbackImage(cup);
}
module.exports = { candidatesOf, candidateDescription, worldcupDescription, imageOf, fallbackImage, winnerImage };

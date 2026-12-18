const {detailTitle} = require('./siteBrand.js');
const contentTitle = require('../utils/contentTitle.js');
const {candidateMedia, publicCandidateMedia} = require('../utils/worldcupCandidateMedia.js');
const topicLabels = require('./worldcupTopicLabels.json');

// Match only within the saved category. A music cup can rank artists as well as songs.
const songTitle = /노래|명곡|수록곡|타이틀곡|최애곡|주제곡|애니송|推し曲|楽曲|名曲|主題歌|曲(?:選|ランキング|対決|$)|ソング|歌曲|歌单|歌單|เพลง|أغاني|أغنية|गान[ाेों]|গান|песн|\b(?:songs?|tracks?|ost|canción|canciones|músicas?|chansons?|lagu|lieder|canzon[ei]|piosenk\w*|liedjes?|bài hát)\b|şarkı|písn/i;
const characterTitle = /캐릭터|등장인물|キャラ|登場人物|角色|ตัวละคร|شخصي|किरदार|চরিত্র|персонаж|\b(?:characters?|karakter\w*|personaje[s]?|personnages?|personagen[s]?|figuren?|personaggi[oa]?|postac\w*|personages?|nhân vật|postav\w*)\b/i;
const idolTitle = /아이돌|アイドル|偶像|ไอดอล|\b(?:idols?|bias)\b/i;
function entryTopic(category, name, original) {
  const key = String(category || '').trim().toLowerCase().replace(/-/g, '_');
  const text = [name, cleanText(original)].filter(Boolean).join(' ');
  if (key === 'music' && songTitle.test(text)) return 'song';
  if (['anime_manga','game','movie_drama'].includes(key) && characterTitle.test(text)) return 'character';
  if (key === 'korea' && idolTitle.test(text) && !songTitle.test(text)) return 'idol';
  return ['music','anime_manga','game','food','movie_drama'].includes(key) ? key : 'default';
}

const formatWords = {
  ja: /ワールドカップ|トーナメント/,
  zh: /世界杯|世界盃|淘汰[赛賽]|二[选選]一/,
  id: /\b(?:piala dunia|turnamen|duel)\b/i,
  th: /เวิลด์คัพ|เกมเลือก 1 ใน 2|ทัวร์นาเมนต์/,
  es: /\b(?:torneos?|mundial)\b/i,
  pt: /\btorneios?\b|mata[- ]mata/i,
  fr: /\btournois?\b/i,
  de: /turnier|song-wm|duell/i,
  ru: /турнир/i,
  tr: /turnuva|düello/i,
  it: /\btorne[oi]\b/i,
  pl: /\bturniej/i,
  nl: /toernooi|dit of dat/i,
  vi: /giải đấu|chọn 1 trong 2/i,
  ar: /بطول[ةا]/,
  hi: /टूर्नामेंट|वर्ल्ड कप/,
  bn: /টুর্নামেন্ট|বিশ্বকাপ/,
  cs: /turnaj/i,
};
function entryName(cup, lang) {
  return contentTitle.worldcupTitle(cup, lang) ||
    (Object.hasOwn(topicLabels, lang) ? topicLabels[lang] : topicLabels.en).default;
}
function worldcupPageTitle(title, lang, category, original) {
  const name = cleanText(title);
  if (lang === 'ko') {
    return detailTitle(name, '원픽게임', /이상형\s*월드컵/.test(name) ? '' : '이상형 월드컵');
  }
  const copy = Object.hasOwn(topicLabels, lang) ? topicLabels[lang] : topicLabels.en;
  const subject = name.replace(/\s*[|｜]\s*one\s*pick\s*game$/i, '').trim();
  const label = copy[entryTopic(category, subject, original)] || copy.default;
  const formatted = /\b(?:tournaments?|brackets?|world[ -]?cups?)\b/i.test(subject)
    || (Object.hasOwn(formatWords, lang) && formatWords[lang].test(subject))
    || subject.toLowerCase().includes(label.toLowerCase());
  return detailTitle(subject, 'OnePickGame', formatted ? '' : label);
}

function candidateName(candidate, lang) {
  return cleanText(translationMap(candidate?.name_translations)[lang]) ||
    cleanText(candidate?.name || candidate?.title);
}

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
function resultHeading(cup, lang) {
  return entryName(cup, lang) + ' · ' + (viewCopy[lang] || viewCopy.en).result;
}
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
function worldcupDescription(cup = {}, language = 'en', view = 'entry', leaders = []) {
 cup = cup || {};
 const lang = String(language || 'en').toLowerCase().split(/[-_]/)[0];
 const original = String(cup.original_language || '').toLowerCase().split(/[-_]/)[0];
 const descriptions = translationMap(cup.description_translations);
 const entryDescriptions = lang === original ? [cup.description, descriptions[lang], cup.desc]
  : !original ? [descriptions[lang], cup.description, cup.desc] : [descriptions[lang]];
 const saved = view === 'result'
  ? resultSavedDescription(cup,lang,original,descriptions)
  : entryDescriptions.map(cleanText).find(Boolean) || '';
 // Old create/edit forms saved this exact candidate-list fallback as the description.
 // Recognize that format without overwriting the stored text.
 const legacyDescription = cleanText(candidateDescription(cup));
 const candidates = candidatesOf(cup);
 const originalNames = new Set(candidates.map(c => cleanText(c?.name || c?.title)).filter(Boolean));
 const listed = saved.split(/[;,\n]/).map(cleanText).filter(Boolean);
 const isCandidateList = view === 'result' && listed.length > 1 && listed.every(name => originalNames.has(name));
 if (saved && cleanText(saved) !== legacyDescription && !isCandidateList) return saved;
 const title = cleanText(contentTitle.worldcupTitle(cup, lang) || 'OnePickGame');
 const names = [];
 // A null podium means the result cards have not loaded yet.
 const displayNames = leaders === null ? [] : leaders.length
  ? leaders.map(leader => cleanText(leader.name))
  : candidates.map(candidate => candidateName(candidate, lang));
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
 const intro = /[.!?…。！？]$/u.test(title) ? copy[0].replace(/\{title\}\.$/, '{title}') : copy[0];
 return [intro.replace('{title}', () => title), candidates.length ? copy[1].replace('{n}', String(candidates.length)) : '', names.length ? copy[2].replace('{names}', () => names.join(', ')) : ''].filter(Boolean).join(' ');
}

function previewImage(value) {
  const url = value.trim();
  if (/\.(mp4|webm|mov|m4v|avi|mkv|m3u8)(?:[?#]|$)/i.test(url) ||
      /(?:^|\/)default-thumb\.png(?:[?#]|$)/i.test(url)) return '';
  if (/^\/(?!\/)/.test(url)) return url;
  return publicCandidateMedia(url);
}

function rankedImage(cup, leaders) {
  const candidates = candidatesOf(cup);
  for (const leader of leaders) {
    const candidate = candidates.find(item => String(item?.id) === leader.id);
    const image = candidateMedia(candidate, previewImage);
    if (image) return image;
  }
  for (const candidate of candidates) {
    const image = candidateMedia(candidate, previewImage);
    if (image) return image;
  }
  return candidateMedia({image: cup.image, url: cup.thumbnail}, previewImage) || '/ogimg.png';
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
module.exports = { entryName, resultHeading, worldcupPageTitle, candidateName, candidatesOf, candidateDescription, worldcupDescription, rankedImage, imageOf, fallbackImage, winnerImage };

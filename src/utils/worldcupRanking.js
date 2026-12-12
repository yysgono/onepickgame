const tableLabels = require('../locales/statsTableLabels.json');
const view = require('../seo/worldcupViewSeoCopy.json');
const popular = {
  "en": "Popular picks",
  "ko": "인기 후보",
  "ja": "人気候補",
  "zh": "热门候选",
  "es": "Favoritos",
  "fr": "Favoris",
  "vi": "Lựa chọn nổi bật",
  "de": "Favoriten",
  "ru": "Фавориты",
  "id": "Pilihan populer",
  "pt": "Favoritos",
  "hi": "लोकप्रिय विकल्प",
  "tr": "Favoriler",
  "th": "ตัวเลือกยอดนิยม",
  "ar": "الأكثر شعبية",
  "bn": "জনপ্রিয় পছন্দ",
  "it": "Preferiti",
  "pl": "Faworyci",
  "nl": "Favorieten",
  "cs": "Favorité"
};

function parseTranslations(value){
 if(typeof value==='string'){try{value=JSON.parse(value);}catch{return {};}}
 return value&&typeof value==='object'&&!Array.isArray(value)?value:{};
}
function rankPublicStats(cup,rows,lang){
 if(!Array.isArray(rows))throw Error('INVALID_PUBLIC_STATS');
 const candidates=new Map((Array.isArray(cup.data)?cup.data:[]).filter(c=>c?.id!=null).map(c=>[String(c.id),c]));
 const seen=new Set();
 return rows.filter(row=>row&&candidates.has(String(row.candidate_id))).map((row,index)=>{
  const id=String(row.candidate_id),candidate=candidates.get(id),translations=parseTranslations(candidate.name_translations);
  if(seen.has(id))throw Error('DUPLICATE_PUBLIC_STATS');seen.add(id);
  const result={id,index,name:translations[lang]||translations.en||candidate.name||candidate.title||row.name||''};
  for(const field of ['win_count','total_games','match_wins','match_count']){
   const value=Number(row[field]??0);
   if(!Number.isSafeInteger(value)||value<0)throw Error('INVALID_PUBLIC_STATS');
   result[field]=value;
  }
  result.winRate=result.total_games?result.win_count/result.total_games:0;
  result.matchRate=result.match_count?result.match_wins/result.match_count:0;
  return result;
 }).sort((a,b)=>b.win_count-a.win_count||b.winRate-a.winRate||b.match_wins-a.match_wins||b.matchRate-a.matchRate||a.index-b.index);
}

// Use the same lifetime ordering as the results, with only actual winners.
function topWinners(cup, rows, lang) {
  if (!Array.isArray(rows) || !rows.length) return [];
  try {
    return rankPublicStats(cup, rows, lang)
      .filter(row => row.win_count > 0 && typeof row.name === 'string' && row.name.trim())
      .slice(0, 3);
  } catch {
    return [];
  }
}

// Keep just the public fields needed by the round screen, including on first paint.
function entryRanking(cup, rows, lang) {
  const leaders = topWinners(cup, rows, lang).map(({id, name, win_count}) => ({
    id, name: name.replace(/\s+/g, ' ').trim(), win_count
  }));
  const totalPlays = Array.isArray(rows)
    ? rows.reduce((total, row) => total + (Number(row?.win_count) || 0), 0)
    : 0;
  return {leaders, totalPlays};
}

function rankingLabels(lang, count) {
  return {
    heading: (popular[lang] || popular.en) + (count === 3 ? ' TOP 3' : ''),
    wins: (tableLabels[lang] || tableLabels.en).win_count,
    result: (view[lang] || view.en).result
  };
}

module.exports = {rankPublicStats, topWinners, entryRanking, rankingLabels};

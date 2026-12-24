// Applies only to automatic placements. Never use for search results, access or indexing.
const preservedCup = 'f36ba254-140f-4153-b551-e0df5c90674d';
const adultSources = new Set([preservedCup, 'ee7c4798-90dd-48c9-8917-e4e07133c6b2']);
const phrases = /19\s*(?:금|배우)|야한|야함|야동|성인\s*(?:배우|용|물)|(?:^|\s)av\s*배우|アダルトビデオ|av女優|成人向け|成人视频|成人影片|色情|порно|إباحي|اباحي|سكس|पोर्न|পর্ন|หนังโป๊|ดาราหนังผู้ใหญ่|phim sex|phim người lớn|phim khiêu dâm/iu;
const words = /(?:^|[^a-z0-9])(?:porn(?:o|os|hub|star[s]?|ography|ographic|ograf[a-z]*)?|jav|xxx|hentai|nsfw|adult (?:film|video|star|actress|actor)s?|av (?:actress|actor)s?|seks dewasa|film dewasa|film per adulti|filmes? para adultos|películas? para adultos|films? pour adultes|erotikfilm|filmy dla dorosłych|filmy pro dospělé|yetişkin filmleri|seksfilms?)(?![a-z0-9])/i;
function adultText(value) {
  if (typeof value !== 'string') return false;
  const text = value.normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/[_\s-]+/g,' ');
  return phrases.test(text) || words.test(text);
}
function adultTitle(row) {
  if (!row) return false;
  if (adultText(row.title) || adultText(row.label)) return true;
  return [row.title_translations, row.tier_preset_title_translations, row.top_nine_title_translations]
    .some(map => typeof map === 'string' ? adultText(map) : map && Object.values(map).some(adultText));
}
function showCup(row) {
  const id = row.id || row.href?.split('/').pop();
  return id === preservedCup || (!adultSources.has(id) && !adultTitle(row));
}
function showWork(row, ids = [], sources) {
  return !adultTitle(row) && !ids.some(id => adultSources.has(id) || adultTitle(sources?.get(id)));
}
module.exports = {adultText, showCup, showWork};

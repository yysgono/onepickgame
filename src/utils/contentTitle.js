// Shared by Node metadata and React. A missing translation never implies English.
function translationMap(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return {}; }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}
function language(value) {
  return String(value || '').toLowerCase().split(/[-_]/)[0];
}
function originalLanguage(record) {
  return language(record?.original_language) || language(Object.entries(translationMap(record?.title_translations))
    .find(([, value]) => text(value) && text(value) === text(record?.title))?.[0]);
}
function originalTitle(record, translations = record?.title_translations) {
  const titles = translationMap(translations);
  return text(record?.title) || text(titles[originalLanguage(record)]) ||
    Object.values(titles).map(text).find(Boolean) || '';
}
function translatedTitle(record, lang) {
  const requested = language(lang);
  if (requested && requested === originalLanguage(record)) {
    return text(record?.title) || text(translationMap(record?.title_translations)[requested]);
  }
  return text(translationMap(record?.title_translations)[requested]);
}
function worldcupTitle(record, lang) {
  return translatedTitle(record, lang) || originalTitle(record);
}
function templateFallback(source,kind,lang){
  return require('./templateLocaleFallbacks.json')[kind]?.[source?.id]?.[language(lang)] || '';
}
function templateTitle(source, kind, lang) {
  if (source?.localizedFor===lang && source.title) return source.title;
  const own = translationMap(kind === 'tier'
    ? source?.tier_preset_title_translations : source?.top_nine_title_translations);
  const original = originalLanguage(source);
  // Legacy template maps have no separate original-language column. Prefer the
  // source's original language, then the first stored nonempty template title.
  const ownOriginal = text(own[original]) || Object.values(own).map(text).find(Boolean) || '';
  const code=language(lang);
  const configured=text(own[code]);
  // Do not modify custom work titles. Only correct a World Cup suffix in the template label.
  if(configured && code==='ko' && /이상형\s*월드컵$/.test(configured)){
    return configured.replace(/이상형\s*월드컵$/,kind==='tier'?'티어표':'구절판');
  }
  const label = configured || templateFallback(source,kind,lang) || translatedTitle(source, lang) ||
    ownOriginal || originalTitle(source);
  // This legacy Thai caption duplicated the Turkish translation. Prefer any later correction.
  if(kind==='tier' && code==='th' && label==='K-Pop Kadın İdolleri Tier List Oluşturucu'){
    return 'สร้างเทียร์ลิสต์ไอดอลหญิง K-Pop';
  }
  return label;
}
function workTitle(record, lang) {
  const own = text(translationMap(record?.title_translations)[language(lang)]) || translatedTitle(record, lang);
  if (own) return own;
  const source = (record?._titleSources || []).map(value => translatedTitle(value, lang)).find(Boolean);
  return source || originalTitle(record) || (record?._titleSources || []).map(value => originalTitle(value)).find(Boolean) || '';
}
async function enrichWorkTitles(client, records, lang) {
  const rows = Array.isArray(records) ? records : [];
  // A source can affect workTitle only if the work lacks its own title in
  // this language. Callers rendering several languages still load all sources.
  const missing = lang ? rows.filter(row => !translatedTitle(row, lang)) : rows;
  const ids = [...new Set(missing.flatMap(row => Array.isArray(row.source_worldcup_ids) ? row.source_worldcup_ids : []))]
    .filter(id => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(String(id)));
  if (!ids.length) return rows;
  const sources = [];
  try {
    for (let start = 0; start < ids.length; start += 100) {
      const {data, error} = await client.from('worldcups')
        .select('id,title,title_translations,original_language').is('deleted_at', null)
        .in('id', ids.slice(start, start + 100));
      if (error) return rows;
      sources.push(...(data || []));
    }
  } catch { return rows; }
  const byId = new Map(sources.map(source => [String(source.id), source]));
  return rows.map(row => Object.assign({}, row, {_titleSources:
    (Array.isArray(row.source_worldcup_ids) ? row.source_worldcup_ids : []).map(id => byId.get(String(id))).filter(Boolean)}));
}
module.exports = {templateFallback, translationMap, originalTitle, translatedTitle, worldcupTitle, templateTitle, workTitle, enrichWorkTitles};

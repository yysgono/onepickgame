// Shared metadata rules for Node server HTML and React. Never writes stored content.
const COPY = require('./tierDetailSeoCopy.json');
const DETAIL_COPY=require('./detailCopy.json');
const { tierDescriptionFields, isGeneratedList } = require('./contentDescription.js');
const TIERS = ['S', 'A+', 'A', 'B', 'C', 'D', 'F'];
const map = value => {
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { return {}; } }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
};
const list = value => {
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { return []; } }
  return Array.isArray(value) ? value : [];
};
const text = value => typeof value === 'string' || typeof value === 'number'
  ? String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
const short = (value, length) => {
  const chars = Array.from(text(value));
  return chars.length > length ? chars.slice(0, Math.max(0, length - 1)).join('') + '…' : chars.join('');
};
const normalizeLanguage = value => String(value || '').toLowerCase().split(/[-_]/)[0];
function metadata(tier) { return map(tier?.tier_labels); }
function getTierTitleTranslations(tier) {
  const filled = value => Object.fromEntries(
    Object.entries(map(value)).filter(([, title]) => typeof title === 'string' && title.trim())
  );
  return Object.assign({}, filled(metadata(tier)._titleTranslations), filled(tier?.title_translations));
}
function getTierPresetTitleTranslations(source) {
  const original = map(source?.title_translations);
  const preset = map(source?.tier_preset_title_translations);
  const hasEnglishFallback = Boolean(text(preset.en));
  return Object.fromEntries(Object.keys(COPY).flatMap(code => {
    const title = text(preset[code]) || (!hasEnglishFallback ? text(original[code]) : '');
    return title ? [[code, title]] : [];
  }));
}
function hasAutomaticPresetTitle(tier, source) {
  const meta = metadata(tier);
  if (text(meta._customPublicTitle) || (!tier?.source_worldcup_id && !text(meta._sourcePresetName))) return false;
  const saved = text(tier?.title);
  if (!saved) return false;
  const variants = Object.values(map(source?.tier_preset_title_translations)).concat(
    Object.values(map(source?.title_translations)), [source?.title, meta._sourcePresetName]
  ).map(text).filter(Boolean);
  return variants.some(value => saved === value || saved.startsWith(value + ' - '));
}
function recoverTierPresetTitleTranslations(tier, source) {
  const saved = getTierTitleTranslations(tier);
  const meta = metadata(tier);
  if (!source || meta._presetTitleTranslationsSaved || !hasAutomaticPresetTitle(tier, source)) return saved;
  const original = normalizeLanguage(meta._originalLanguage || tier?.original_language);
  const restored = getTierPresetTitleTranslations(source);
  if (original) delete restored[original];
  return Object.assign(restored, saved);
}
function getTierListTitle(tier, language, fallback = 'Tier List') {
  const lang = normalizeLanguage(language);
  const meta = metadata(tier);
  const original = normalizeLanguage(meta._originalLanguage || tier?.original_language);
  const translations = getTierTitleTranslations(tier);
  if (lang === original) return text(tier?.title) || text(translations[lang]) || fallback;
  return text(translations[lang]) || text(tier?.title) || text(translations.en) || fallback;
}
function getTierPresetName(tier, language) {
 const lang=normalizeLanguage(language),source=tier?._sourcePreset;
 const own=map(source?.tier_preset_title_translations),original=map(source?.title_translations);
 return text(own[lang]||own.en||original[lang]||original.en||source?.title||metadata(tier)._sourcePresetName);
}
function getTierPublicTitle(tier, language, nickname='', fallback='Tier List') {
 const copy=COPY[normalizeLanguage(language)]||COPY.en;
 const customTitle=text(metadata(tier)._customPublicTitle);
 // Keep the shared CommonJS module free of Babel's ESM object-spread helper.
 if(customTitle)return getTierListTitle(Object.assign({},tier,{title:customTitle}),language,fallback);
 if(!tier?.source_worldcup_id&&!text(metadata(tier)._sourcePresetName))return getTierListTitle(tier,language,fallback);
 const author=text(nickname)||text(tier?.guest_nickname)||(tier?.user_id?copy.unknownAuthor:copy.guestAuthor);
 const lang=normalizeLanguage(language),meta=metadata(tier),translations=getTierTitleTranslations(tier);
 const original=normalizeLanguage(meta._originalLanguage||tier?.original_language);
 let base=getTierListTitle(tier,language,fallback);
 // A saved title or its explicit translation belongs to this work, not the source preset.
 // Only legacy automatic names without a translation may use a localized source name.
 if(!meta._presetTitleTranslationsSaved&&!text(translations[lang])&&lang!==original&&hasAutomaticPresetTitle(tier,tier?._sourcePreset)){
  base=getTierPresetName(tier,language)||base;
 }
 if(base.endsWith(' - '+author))base=base.slice(0,-author.length-3);
 return base+' - '+author;
}
function getTierListDetailLanguages(tier, language) {
  const meta = metadata(tier);
  const fields = tierDescriptionFields(Object.assign({}, tier, { tier_labels: meta }));
  return [...new Set([normalizeLanguage(language), normalizeLanguage(meta._originalLanguage || tier?.original_language),
    ...Object.keys(getTierTitleTranslations(tier)).map(normalizeLanguage),
    ...Object.entries(map(fields.description_translations)).filter(([, value]) => text(value)).map(([key]) => normalizeLanguage(key))])]
    .filter(lang => Object.prototype.hasOwnProperty.call(COPY, lang));
}
function fill(template, values) { return template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? ''); }
function getTierListDetailSeo(tier, language, nickname = '') {
  const requested = normalizeLanguage(language);
  const lang = Object.prototype.hasOwnProperty.call(COPY, requested) ? requested : 'en';
  const copy = COPY[lang];
  const meta = metadata(tier);
  const name = getTierPublicTitle(tier, lang, nickname, copy.fallbackTitle);
  const author = short(text(nickname) || (!tier?.user_id ? text(tier?.guest_nickname) : '') ||
    (tier?.user_id ? copy.unknownAuthor : copy.guestAuthor), 40);
  const title = short(name, 200)+' | '+copy.brand;

  const candidates = list(tier?.candidates);
  const byId = new Map(candidates.filter(c => c?.id != null).map(c => [String(c.id), c]));
  const tiers = map(tier?.tiers);
  const sections = [];
  const used = new Set();
  let remaining = 5;
  const takeNames = (values, max) => {
    const names = [];
    for (const item of values) {
      const id = item && typeof item === 'object' ? item.id : item;
      if (id == null || used.has(String(id))) continue;
      const candidate = byId.get(String(id));
      const candidateName = text(candidate?.name || candidate?.title);
      if (!candidateName) continue; // Never invent a placement from an unknown/deleted ID.
      names.push(short(candidateName, 36)); used.add(String(id));
      if (names.length >= max) break;
    }
    remaining -= names.length;
    return names;
  };
  if (tiers.ONE_PICK != null) {
    const names = takeNames([tiers.ONE_PICK], 1);
    if (names.length) sections.push(`${copy.onePick}: ${names.join(', ')}`);
  }
  for (const key of TIERS) {
    if (remaining <= 0 || sections.length >= 3) break;
    const names = takeNames(list(tiers[key]), Math.min(3, remaining));
    if (names.length) sections.push(`${fill(copy.tier, { tier: key })}: ${names.join(', ')}`);
  }
  let summary = sections.join('; ');
  if (!summary) {
    const names = [...new Set(candidates.map(c => text(c?.name || c?.title)).filter(Boolean))].slice(0, 3);
    if (names.length) summary = `${copy.candidates}: ${names.map(n => short(n, 36)).join(', ')}`;
  }
  summary = short(summary, 170);
  const fields = tierDescriptionFields(Object.assign({}, tier, { tier_labels: meta }));
  const translations = map(fields.description_translations);
  const original = normalizeLanguage(meta._originalLanguage || tier?.original_language);
  let saved = lang === original ? text(fields.description) || text(translations[lang])
    : text(translations[lang]) || text(fields.description) || text(translations.en);
  if(isGeneratedList(saved,candidates.map(c=>c?.name||c?.title)))saved='';
  const introTitle=name.endsWith(' - '+author)?name.slice(0,-author.length-3):name;
  const intro = fill(copy.intro, { author, title: short(introTitle, 100) });
  const count=Number(tier?.candidate_count)||candidates.length;
  const countText=count?(DETAIL_COPY[lang]||DETAIL_COPY.en)[7].replace('{n}',String(count)):'';
  const parts = [saved ? short(saved, 140) : '', !saved?countText:'', short(intro, saved ? 100 : 160),
    summary ? `${short(summary, 150)}.` : ''].filter(Boolean);
  let description = parts.join(' ');
  if (Array.from(description + ' ' + copy.outro).length <= 400) description += ' ' + copy.outro;
  description = short(description, 400);
  return { lang, name, title, description, author, languages: getTierListDetailLanguages(tier, lang) };
}
module.exports = { getTierListDetailSeo, getTierListTitle, getTierListDetailLanguages, getTierPublicTitle, getTierPresetName, getTierTitleTranslations, getTierPresetTitleTranslations, recoverTierPresetTitleTranslations };

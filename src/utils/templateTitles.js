import contentTitle from './contentTitle';
export function templateTitle(cup, kind, language, fallback = '') {
  return contentTitle.templateTitle(cup, kind, language) || fallback;
}
export const TEMPLATE_LANGUAGES = [
 ['en','English'],['ko','한국어'],['ja','日本語'],['zh','简体中文'],['es','Español'],['fr','Français'],['vi','Tiếng Việt'],['de','Deutsch'],['ru','Русский'],['id','Bahasa Indonesia'],['pt','Português'],['hi','हिन्दी'],['tr','Türkçe'],['th','ภาษาไทย'],['ar','العربية'],['bn','বাংলা'],['it','Italiano'],['pl','Polski'],['nl','Nederlands'],['cs','Čeština']
];

import contentTitle from './contentTitle';
export function templateTitle(cup, kind, language, fallback = '') {
  return contentTitle.templateTitle(cup, kind, language) || fallback;
}
export {default as TEMPLATE_LANGUAGES} from './siteLanguages.json';

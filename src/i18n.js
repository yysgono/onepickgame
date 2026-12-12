import categoryLabels from "./seo/categoryLabels.json";
import homeCommentUi from "./locales/homeCommentUi.json";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import translationEN from "./locales/en/translation.json";
import { readInitialTranslations, installLazyTranslations } from "./utils/lazyTranslations";
import sitePaths from './seo/sitePaths';

const {DEFAULT_LANGUAGE, LANGUAGES} = sitePaths;
const loaders = {
  it: () => import("./locales/it/translation.json"),
  pl: () => import("./locales/pl/translation.json"),
  nl: () => import("./locales/nl/translation.json"),
  cs: () => import("./locales/cs/translation.json"),
  ko: () => import("./locales/ko/translation.json"),
  ja: () => import("./locales/ja/translation.json"),
  zh: () => import("./locales/zh/translation.json"),
  hi: () => import("./locales/hi/translation.json"),
  pt: () => import("./locales/pt/translation.json"),
  fr: () => import("./locales/fr/translation.json"),
  ru: () => import("./locales/ru/translation.json"),
  de: () => import("./locales/de/translation.json"),
  vi: () => import("./locales/vi/translation.json"),
  id: () => import("./locales/id/translation.json"),
  tr: () => import("./locales/tr/translation.json"),
  th: () => import("./locales/th/translation.json"),
  ar: () => import("./locales/ar/translation.json"),
  bn: () => import("./locales/bn/translation.json"),
  es: () => import("./locales/es/translation.json"),
};
function prepare(bundle, language) {
  const labels = categoryLabels[language] || {};
  const extra = homeCommentUi[language] || {};
  return { ...bundle,
    category_animals_plants: labels.animals_plants || bundle.category_animals_plants,
    category_travel: labels.travel || bundle.category_travel,
    category_brands: labels.brands || bundle.category_brands,
    show_more_categories: bundle.show_more_categories || extra.show_more_categories,
    comment: { ...bundle.comment,
      loginRequired: bundle.comment?.loginRequired || bundle.comment?.needLogin,
      unknownUser: bundle.comment?.unknownUser || extra.unknownUser,
    },
  };
}
// The static initial resource is selected by URL language, never user/cookie.
// It executes before this module; failed downloads use the existing lazy loader.
const pathname = typeof window === 'undefined' ? '/' : window.location.pathname;
let callbackLanguage;
if (/^\/auth\/callback\/?$/.test(pathname)) {
  try { callbackLanguage = window.sessionStorage.getItem('onepick.oauth.language'); } catch { /* Private mode */ }
}
const initialLanguage = sitePaths.languageInPath(pathname) || sitePaths.language(callbackLanguage);
const initial = readInitialTranslations(typeof document === "undefined" ? null : document, LANGUAGES);
const resources = { en: { translation: prepare(translationEN, "en") } };
if (initial?.language === initialLanguage && initial.language !== "en") {
  resources[initial.language] = { translation: prepare(initial.messages, initial.language) };
}

const initialization = i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    lng: initialLanguage,
    fallbackLng: 'en', // Existing fallback for an individual missing UI string.
    supportedLngs: LANGUAGES,
    load: "languageOnly",           // zh-CN -> zh 처럼 언어만 사용
    nonExplicitSupportedLngs: true, // zh-CN 같은 것도 zh로 매칭

    debug: false,
    interpolation: { escapeValue: false },

    detection: { caches: ['cookie'], cookieMinutes: 60 * 24 * 365 },

    react: { useSuspense: false },
  });


const lazyLanguages = installLazyTranslations(i18n, { loaders,
  loadedLanguages: Object.keys(resources), prepare,
});
function loadDetectedLanguage() {
  const language = i18n.language || DEFAULT_LANGUAGE;
  if (LANGUAGES.includes(language) && !lazyLanguages.isLoaded(language)) return i18n.changeLanguage(language);
}
// Keep server-rendered content visible until the detected language is ready.
export const translationsReady = Promise.resolve(initialization).then(loadDetectedLanguage);
export default i18n;


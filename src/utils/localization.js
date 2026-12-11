import contentTitle from "./contentTitle";
import worldcupMetadata from "../seo/worldcupMetadata";
export const SUPPORTED_LANGS = [
  "en",
  "ko",
  "ja",
  "zh",
  "ru",
  "pt",
  "es",
  "fr",
  "id",
  "hi",
  "de",
  "vi",
  "ar",
  "bn",
  "th",
  "tr",
 "it", "pl", "nl", "cs"];

export function normalizeLang(lang) {
  return String(lang || "en").toLowerCase().split("-")[0];
}

export function readTranslationMap(value) {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value !== "string") return {};

  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

export function getLocalizedField(
  item,
  lang,
  fieldName,
  translationFieldName = `${fieldName}_translations`
) {
  const normalizedLang = normalizeLang(lang);
  const originalLanguage = item?.original_language ? normalizeLang(item.original_language) : "";
  const originalValue = item?.[fieldName] || "";
  const translations = readTranslationMap(item?.[translationFieldName]);

  if (normalizedLang && originalLanguage && normalizedLang === originalLanguage) {
    return originalValue || translations[normalizedLang] || "";
  }

  return translations[normalizedLang] || originalValue || "";
}

export function getWorldcupTitle(cup, lang) {
  return contentTitle.worldcupTitle(cup, lang);
}

export function getWorldcupDescription(cup, lang) {
  return worldcupMetadata.worldcupDescription(cup, lang);
}

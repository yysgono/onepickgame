import sourceTierTitleRules from "../utils/sourceTierTitle";
import TemplateDiscovery from './templates/TemplateDiscovery';
import {isLocalCandidate,checkGuestPhotos,guestPhotoAllowed,guestPhotoBlob,beginGuestImageUpload,completeGuestImageUpload,cancelGuestImageUpload,guestUploadCopy} from '../utils/guestContentUpload';
import RecommendedImagePicker from './tierList/RecommendedImagePicker';
import recommendedImageCopy from './tierList/recommendedImageCopy.json';
import {additionsFromWorldcup,worldcupTitle} from '../utils/tierRecommendedCandidates';
import { TIERS, TIER_COLORS, TIER_ROW_FILLS, visibleTierRows } from "../utils/tierRows";
import editorCopy from "../locales/tierInlineEditor.json";
import { loadTierSourceCatalogue } from "../utils/tierSourceCatalogue";
import { templateTitle } from "../utils/templateTitles";
import { templatePageIntro } from "./topNine/templateIntro";
import { isDuplicateTitle } from "./topNine/publicTitle";
import { isMp4File, prepareMp4File, MP4_MAX_BYTES, MP4_SIZE_HELP } from "../utils/mp4Upload";
import { isGifFile, prepareGifFile, GIF_MAX_INPUT_BYTES, GIF_SIZE_HELP } from "../utils/gifUpload";
import {localizeExtraUi} from "../utils/newLanguageUi";
import { authoredTierTitle, localizeTierClone } from "../utils/localizeTierClone";
import tierSourceSearchLabels from "../locales/tierSourceSearchLabels.json";
import "./tierCandidateLabels.css";
import tierUiCopy from "../seo/tierUiCopy.json";
import NavigationLink from "./NavigationLink";
import { moveTierItem, tierDropPosition } from "../utils/tierItemOrder";
import contentDescription from "../seo/contentDescription";
import tierDetailSeo from "../seo/tierDetailSeo";
import descriptionEditorCopy from "../seo/tierDescriptionEditorCopy.json";
import { resolveOriginalContentLanguage, originalTitleLabel } from "../utils/originalContentLanguage";
import { TierTagEditor, normalizeTags } from "./TierTagTools";
import "../registerTierListMakerTranslations";
// TierListMaker.js — 전체코드 1/2

import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Link,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";

import { useTranslation } from "react-i18next";
import imageCompression from "browser-image-compression";

import MediaRenderer from "./MediaRenderer";
import Seo from "../seo/Seo";
import makerMetadata from "../seo/tierMakerMetadata";
import { getCreatorSafetyCopy, creatorWarningStyle } from "./creatorSafetyCopy";

import {
  fetchWinnerStatsFromDB,
  getUserOrGuestId,
  getOrCreateGuestId,
} from "../utils";

import { supabase } from "../utils/supabaseClient";


const MAX_UPLOAD = 50;
const MAX_CANDIDATES = 1024;
// First view: two rows of eight on desktop, three rows of three on mobile.
function candidateLimit(isMobile, pages) {
  return isMobile ? 9 + (pages - 1) * 12 : pages * 16;
}
const IMAGE_MAX_INPUT_BYTES =
  6 * 1024 * 1024;

const IMAGE_MAX_OUTPUT_BYTES =
  1 * 1024 * 1024;

const IMAGE_EXTENSIONS =
  /\.(jpe?g|png|gif|webp|avif|svg)$/i;

const IMAGE_MIME_TYPES =
  new Set([
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "image/avif",
    "image/svg+xml",
  ]);

function isSupportedImageFile(file) {
  if (!file) {
    return false;
  }

  return (
    isMp4File(file) || IMAGE_MIME_TYPES.has(file.type) ||
    IMAGE_EXTENSIONS.test(file.name || "")
  );
}

function isSvgFile(file) {
  return (
    file?.type === "image/svg+xml" ||
    /\.svg$/i.test(file?.name || "")
  );
}

async function convertSvgToWebp(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();

    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width || 1200;
        let height = img.naturalHeight || img.height || 1200;
        const scale = Math.min(1, 1200 / Math.max(width, height));
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          throw new Error("Canvas context unavailable");
        }
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size <= 0) {
              reject(new Error("SVG conversion failed"));
              return;
            }
            const baseName = String(file.name || "image")
              .replace(/\.[^/.]+$/, "")
              .trim() || "image";
            const result = new File([blob], `${baseName}.webp`, {
              type: "image/webp",
              lastModified: Date.now(),
            });
            if (result.size > IMAGE_MAX_OUTPUT_BYTES) {
              reject(new Error("Normalized image exceeds 1MB"));
              return;
            }
            resolve(result);
          },
          "image/webp",
          0.82
        );
      } catch (error) {
        URL.revokeObjectURL(objectUrl);
        reject(error);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("SVG conversion failed"));
    };

    img.src = objectUrl;
  });
}

async function compressImageToWebp(file) {
  const options = {
    maxSizeMB: 0.7,
    maxWidthOrHeight: 1200,
    fileType: "image/webp",
    initialQuality: 0.8,
    alwaysKeepResolution: false,
  };

  let compressedBlob;
  try {
    compressedBlob = await imageCompression(file, {
      ...options,
      useWebWorker: true,
    });
  } catch (workerError) {
    console.warn("Web Worker image compression failed; retrying without worker", workerError);
    compressedBlob = await imageCompression(file, {
      ...options,
      useWebWorker: false,
    });
  }

  if (!compressedBlob || compressedBlob.size <= 0) {
    throw new Error("Normalized image is empty");
  }

  const baseName = String(file.name || "image")
    .replace(/\.[^/.]+$/, "")
    .trim() || "image";

  const webpFile = new File([compressedBlob], `${baseName}.webp`, {
    type: "image/webp",
    lastModified: Date.now(),
  });

  if (webpFile.size > IMAGE_MAX_OUTPUT_BYTES) {
    throw new Error("Normalized image exceeds 1MB");
  }

  return webpFile;
}

async function normalizeImageFile(file) {
  if (isMp4File(file)) return prepareMp4File(file);
  if (!file) {
    throw new Error("Image file is missing");
  }
  if (isGifFile(file)) return prepareGifFile(file);
  if (isSvgFile(file)) {
    return convertSvgToWebp(file);
  }
  if (file.type === "image/webp" && file.size <= IMAGE_MAX_OUTPUT_BYTES) {
    return file;
  }
  return compressImageToWebp(file);
}


const DEFAULT_TIER_LABELS = {
  S: "S",
  "A+": "A+",
  A: "A",
  B: "B",
  C: "C",
  D: "D",
  F: "F",
};


const CATEGORY_OPTIONS = [
  "game",
  "entertainment",
  "animation",
  "food",
  "sports",
  "other",
].map((value) => ({ value }));

const TITLE_TRANSLATION_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ko", label: "한국어" },
  { code: "ja", label: "日本語" },
  { code: "zh", label: "简体中文" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "vi", label: "Tiếng Việt" },
  { code: "de", label: "Deutsch" },
  { code: "ru", label: "Русский" },
  { code: "id", label: "Bahasa Indonesia" },
  { code: "pt", label: "Português" },
  { code: "hi", label: "हिन्दी" },
  { code: "tr", label: "Türkçe" },
  { code: "th", label: "ภาษาไทย" },
  { code: "ar", label: "العربية" },
  { code: "bn", label: "বাংলা" },
  { code: "it", label: "Italiano" },
  { code: "pl", label: "Polski" },
  { code: "nl", label: "Nederlands" },
  { code: "cs", label: "Čeština" },
];

const TITLE_TRANSLATION_COPY = {
  ko: { add: "＋ 다른 언어 제목 추가", placeholder: "번역 제목", remove: "삭제" },
  en: { add: "＋ Add title in another language", placeholder: "Translated title", remove: "Remove" },
  ja: { add: "＋ 他の言語のタイトルを追加", placeholder: "翻訳タイトル", remove: "削除" },
  zh: { add: "＋ 添加其他语言标题", placeholder: "翻译标题", remove: "删除" },
  es: { add: "＋ Añadir título en otro idioma", placeholder: "Título traducido", remove: "Eliminar" },
  fr: { add: "＋ Ajouter un titre dans une autre langue", placeholder: "Titre traduit", remove: "Supprimer" },
  vi: { add: "＋ Thêm tiêu đề bằng ngôn ngữ khác", placeholder: "Tiêu đề đã dịch", remove: "Xóa" },
  de: { add: "＋ Titel in einer anderen Sprache hinzufügen", placeholder: "Übersetzter Titel", remove: "Entfernen" },
  ru: { add: "＋ Добавить название на другом языке", placeholder: "Переведённое название", remove: "Удалить" },
  id: { add: "＋ Tambahkan judul dalam bahasa lain", placeholder: "Judul terjemahan", remove: "Hapus" },
  pt: { add: "＋ Adicionar título em outro idioma", placeholder: "Título traduzido", remove: "Remover" },
  hi: { add: "＋ दूसरी भाषा में शीर्षक जोड़ें", placeholder: "अनुवादित शीर्षक", remove: "हटाएँ" },
  tr: { add: "＋ Başka dilde başlık ekle", placeholder: "Çevrilmiş başlık", remove: "Sil" },
  th: { add: "＋ เพิ่มชื่อเรื่องภาษาอื่น", placeholder: "ชื่อเรื่องที่แปลแล้ว", remove: "ลบ" },
  ar: { add: "＋ إضافة عنوان بلغة أخرى", placeholder: "العنوان المترجم", remove: "حذف" },
  bn: { add: "＋ অন্য ভাষায় শিরোনাম যোগ করুন", placeholder: "অনূদিত শিরোনাম", remove: "মুছুন" },

"it":{"add":"+ Aggiungi titolo in un'altra lingua","placeholder":"Titolo tradotto","remove":"Rimozione"},
"pl":{"add":"+ Dodaj tytuł w innym języku","placeholder":"Przetłumaczony tytuł","remove":"Usuń"},
"nl":{"add":"+ Titel toevoegen in een andere taal","placeholder":"Vertaalde titel","remove":"Verwijderen"},
"cs":{"add":"+ Přidat název v jiném jazyce","placeholder":"Přeložený titulek","remove":"Odstranit"}
};

// 월드컵 관리자 카테고리 -> 티어표 카테고리 변환
// worldcups: person/korea/music/game/sports/anime_manga/movie_drama/food/etc
// tier_lists: game/entertainment/animation/food/sports/other
const normalizeTierCategory = (category) => {
  const value = String(category || "").trim();

  if ([
    "game",
    "entertainment",
    "animation",
    "food",
    "sports",
    "other",
  ].includes(value)) {
    return value;
  }

  const categoryMap = {
    person: "entertainment",
    korea: "entertainment",
    music: "entertainment",
    movie_drama: "entertainment",
    anime_manga: "animation",
    etc: "other",
  };

  return categoryMap[value] || "other";
};

const readTranslationMap = (value) => {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
    } catch (_error) {
      return {};
    }
  }

  return {};
};


const WINNER_CACHE_KEY =
  "onepick_tier_winner_cache_v1";

const CLONE_STORAGE_KEY =
  "onepick_tier_clone_v1";

const EDIT_STORAGE_KEY =
  "onepick_tier_edit_v1";

const TIER_DRAFT_STORAGE_KEY =
  "onepick_tier_draft_v1";


const TIER_BUILDER_UI_STORAGE_KEY =
  "onepick_tier_builder_ui_v1";

// 임시저장용 직접 업로드 이미지는 localStorage가 아니라 IndexedDB에 보관합니다.
// File/Blob 객체를 그대로 저장할 수 있어 새로고침/다른 프리셋 이동 후에도 복원 가능합니다.
const TIER_DRAFT_DB_NAME = "onepick_tier_draft_assets_v1";
const TIER_DRAFT_DB_STORE = "draftAssets";
const TIER_DRAFT_DB_KEY = "currentDraftImages";

function openTierDraftDb() {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is unavailable"));
      return;
    }

    const request = window.indexedDB.open(TIER_DRAFT_DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TIER_DRAFT_DB_STORE)) {
        db.createObjectStore(TIER_DRAFT_DB_STORE);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB open failed"));
  });
}

async function saveTierDraftFiles(entries) {
  const db = await openTierDraftDb();

  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(TIER_DRAFT_DB_STORE, "readwrite");
      const store = tx.objectStore(TIER_DRAFT_DB_STORE);

      store.put(
        {
          version: 1,
          savedAt: Date.now(),
          entries,
        },
        TIER_DRAFT_DB_KEY
      );

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("IndexedDB write failed"));
      tx.onabort = () => reject(tx.error || new Error("IndexedDB write aborted"));
    });
  } finally {
    db.close();
  }
}

async function loadTierDraftFiles() {
  const db = await openTierDraftDb();

  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(TIER_DRAFT_DB_STORE, "readonly");
      const store = tx.objectStore(TIER_DRAFT_DB_STORE);
      const request = store.get(TIER_DRAFT_DB_KEY);

      request.onsuccess = () => {
        const entries = request.result?.entries;
        resolve(Array.isArray(entries) ? entries : []);
      };
      request.onerror = () => reject(request.error || new Error("IndexedDB read failed"));
    });
  } finally {
    db.close();
  }
}


const createEmptyTiers = () => Object.fromEntries(TIERS.map(tier => [tier, []]));

function removeCandidateFromTiers(tiers, key) {
  return Object.fromEntries(TIERS.map(tier => [tier,
    (Array.isArray(tiers[tier]) ? tiers[tier] : []).filter(item => item._tierKey !== key),
  ]));
}


function readWinnerCache() {
  if (
    typeof window ===
    "undefined"
  ) {
    return {};
  }


  try {
    return JSON.parse(
      sessionStorage.getItem(
        WINNER_CACHE_KEY
      ) || "{}"
    );
  } catch {
    return {};
  }
}


function writeWinnerCache(cache) {
  if (
    typeof window ===
    "undefined"
  ) {
    return;
  }


  try {
    sessionStorage.setItem(
      WINNER_CACHE_KEY,
      JSON.stringify(cache)
    );
  } catch {}
}


// Let unedited names follow the template, even after editing or cloning.
function sourceName(key, overrides, fallback) {
  const value = overrides?.[key];
  return typeof value === "string" && value.trim() ? value : fallback;
}

const CandidateCard = memo(
  function CandidateCard({
    item,
    compact = false,
    isMobile,
    text,
    onDragStartItem,
    onDragEndItem,
    onRemoveLocal,
    onSelectItem,
    onRename,
    editNameLabel,
    saving,
  }) {
    const [editingName, setEditingName] = useState(false);
    const name = item.name || "";
    const label = name || text.untitledCandidate;

    function finishRename(event) {
      const next = event.currentTarget.value.replace(/[\r\n]+/g, " ").trim();
      setEditingName(false);
      if (next && next !== name) onRename(item, next);
    }

    const width =
      compact
        ? isMobile
          ? 92
          : 128
        : "100%";


    return (
      <div
        draggable={!isMobile && !editingName}
  onDragStart={(e) => {
  e.dataTransfer.effectAllowed =
    "copyMove";

  e.dataTransfer.setData(
    "text/plain",
    String(
      item?._tierKey ||
      item?.id ||
      ""
    )
  );

  onDragStartItem(item);
}}
        onDragEnd={
          onDragEndItem
        }
        onClick={() => {
          onSelectItem?.(item);
        }}
        title={
          item?.name ||
          ""
        }
        style={{
          width,

          minWidth:
            compact
              ? width
              : 0,

          background:
            "#ffffff",

          border:
            "1px solid #dde2ea",

          borderRadius:
            8,

          overflow:
            "hidden",

          cursor:
            isMobile
              ? "pointer"
              : "grab",

          position:
            "relative",

          userSelect:
            "none",

          WebkitUserDrag:
            "element",

             }}
      >
        <div
     style={{
  position: "relative",
  width: "100%",
  aspectRatio: "1 / 1",
  overflow: "hidden",
  background: "#ffffff",
  pointerEvents: "none",
}}
        >
          {item?.image ? (
            item._source ===
            "local" ? (
              <MediaRenderer
                mediaType={isMp4File(item.file) ? "video/mp4" : ""}
                url={
                  item.image
                }
                alt={
                  item.name ||
                  ""
                }
                draggable={
                  false
                }
                loading="lazy"
                decoding="async"
                deferUntilVisible
                viewportMargin="100px"
style={{
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  objectFit: "contain",
  display: "block",
  pointerEvents: "none",
}}
              />
            ) : (
              <MediaRenderer
                url={
                  item.image
                }
                loading="lazy"
                decoding="async"
                deferUntilVisible
                viewportMargin="100px"
                alt={
                  item.name ||
                  ""
                }
                playable={
                  false
                }
                style={{
                  position: "absolute",
                  inset: 0,
                  width:
                    "100%",

                  height:
                    "100%",

                  objectFit: "contain",
                  objectPosition: "center",

                  display:
                    "block",

                  pointerEvents:
                    "none",
                }}
              />
            )
          ) : (
            <div
              style={{
                width:
                  "100%",

                height:
                  "100%",

                display:
                  "flex",

                alignItems:
                  "center",

                justifyContent:
                  "center",

                color:
                  "#607086",

                fontSize:
                  13,

                fontWeight:
                  800,
              }}
            >
              {text.noImage}
            </div>
          )}
        </div>


        <div
          className="tier-candidate-name tier-editable-name"
          style={{ padding: compact ? "5px 4px" : "7px 6px", fontSize: compact && !isMobile ? 16 : 14 }}
          onClick={event => event.stopPropagation()}
          onDoubleClick={event => event.stopPropagation()}
        >
          {editingName ? (
            <textarea
              autoFocus
              rows={2}
              maxLength={150}
              aria-label={editNameLabel}
              defaultValue={name}
              onFocus={event => event.currentTarget.select()}
              onBlur={finishRename}
              onKeyDown={event => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (event.key === "Enter" || event.key === "Escape") {
                  event.preventDefault();
                  if (event.key === "Escape") event.currentTarget.value = name;
                  event.currentTarget.blur();
                }
              }}
            />
          ) : (
            <button
              type="button"
              disabled={saving}
              title={label}
              aria-label={`${editNameLabel} – ${label}`}
              onClick={() => setEditingName(true)}
            >
              <span className="tier-candidate-name-text">{label}</span>
            </button>
          )}
        </div>

        {["local", "imported"].includes(
          item?._source
        ) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();

              onRemoveLocal(
                item
              );
            }}
            style={{
              position:
                "absolute",

              top:
                4,

              right:
                4,

              width:
                24,

              height:
                24,

              padding:
                0,

              borderRadius:
                "50%",

              border:
                "1px solid rgba(255,255,255,0.28)",

              background:
                "#ffffff",

              color:
                "#202534",

              cursor:
                "pointer",

              fontSize:
                16,

              fontWeight:
                900,

              zIndex:
                5,
            }}
          >
            ×
          </button>
        )}
      </div>
    );
  }
);


function TierListMaker({
  worldcupList = [],
  embedded = false,
}) {
  const navigate =
    useNavigate();


  const location =
    useLocation();


  const { id, lang: routeLanguage } =
    useParams();


  const queryParams = new URLSearchParams(location.search);
  const fromWorldcupSearch = !embedded && queryParams.get("from") === "worldcup-search";
  const fromSourceCandidates = !embedded && queryParams.get("from") === "source-candidates";
  const cloneTierListId = embedded ? null : queryParams.get("clone");
  const editTierListId = embedded ? null : queryParams.get("edit");

  const { t, i18n } =
    useTranslation();


  const lang =
    (
      i18n.language ||
      "en"
    ).split("-")[0];


  const editorText = editorCopy[lang] || editorCopy.en;
  const recommendedText = recommendedImageCopy[lang] || recommendedImageCopy.en;
  const [recommendedOpen,setRecommendedOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const text =
    useMemo(
      () => ({
        pageTitle: t("tierList.maker.pageTitle"),
        builderDesc: t("tierList.maker.builderDesc"),
        sourceDesc: t("tierList.maker.sourceDesc"),
        uploadTitle: t("tierList.maker.uploadTitle"),
        uploadDesc: t("tierList.maker.uploadDesc"),
        chooseImages: t("tierList.maker.chooseImages"),
        or: t("tierList.maker.or"),
        importWorldcupTitle: t("tierList.maker.importWorldcupTitle"),
        importWorldcupDesc: t("tierList.maker.importWorldcupDesc"),
        importGuide: t("tierList.maker.importGuide"),
        presetSearchPlaceholder: t("tierList.maker.presetSearchPlaceholder"),
        loadMore: t("tierList.maker.loadMore"),
        noImage: t("tierList.maker.noImage"),
        registerMiddle: t("tierList.maker.registerMiddle"),
        sourcePresetLabel: t("tierList.maker.sourcePresetLabel"),
        directTierList: t("tierList.maker.directTierList"),
        customPresetPlaceholder: t("tierList.maker.customPresetPlaceholder"),
        loadingWinners: t("tierList.maker.loadingWinners"),
        candidates: t("tierList.common.candidates"),
        categoryLabel: t("tierList.common.category"),
        tierNameLabel: t("tierList.maker.tierNameLabel"),
        onePickTitle: t("tierList.common.onePick"),
        loadingWorldcup: t("tierList.maker.loadingWorldcup"),
        backToList: t("tierList.common.backToList"),
        tierHome: t("tierList.result.tierHome"),
        titlePlaceholder: t("tierList.maker.titlePlaceholder"),
        changeSource: t("tierList.maker.changeSource"),
        reset: t("tierList.common.reset"),
        saving: t("tierList.common.saving"),
        publish: t("tierList.maker.publish"),
        updateSaving: t("tierList.maker.updateSaving"),
        saveChanges: t("tierList.maker.saveChanges"),
        dropHere: t("tierList.maker.dropHere"),
        unrankedCandidates: t("tierList.maker.unrankedCandidates"),
        addImages: t("tierList.maker.addImages"),
        searchPlaceholder: t("tierList.maker.searchPlaceholder"),
        searchResult: (count) => t("tierList.maker.searchResult", { count }),
        noSearchResult: t("tierList.maker.noSearchResult"),
        untitledCandidate: t("tierList.common.untitledCandidate"),
        newTierList: t("tierList.maker.newTierList"),
        enterTitle: t("tierList.maker.enterTitle"),
        addCandidateFirst: t("tierList.maker.addCandidateFirst"),
        placeCandidateFirst: t("tierList.maker.placeCandidateFirst"),
        saveFailed: t("tierList.maker.saveFailed"),
        unknownError: t("tierList.common.unknownError"),
        uploadMaxCount: (count) => t("tierList.maker.uploadMaxCount", { count }),
        candidateMaxCount: (count) => t("tierList.maker.candidateMaxCount", { count }),
        imageMaxSize: t("tierList.maker.imageMaxSize"),
        imageOnly: t("tierList.maker.imageOnly"),
        someFilesRejected: t("tierList.maker.someFilesRejected"),
        guestEditPasswordRequired: t("tierList.maker.guestEditPasswordRequired"),
        guestNicknameInvalid: t("tierList.maker.guestNicknameInvalid"),
        guestPasswordInvalid: t("tierList.maker.guestPasswordInvalid"),
        guestLocalImageBlocked: t("tierList.maker.guestLocalImageBlocked"),
        guestPublishTitle: t("tierList.maker.guestPublishTitle"),
        guestEditTitle: t("tierList.maker.guestEditTitle"),
        guestNicknamePlaceholder: t("tierList.maker.guestNicknamePlaceholder"),
        guestPasswordPlaceholder: t("tierList.maker.guestPasswordPlaceholder"),
        mobileSelectGuide: t("tierList.maker.mobileSelectGuide"),
        moveUnranked: t("tierList.maker.moveUnranked"),
        resetConfirm: t("tierList.maker.resetConfirm"),
        normalizedTooLarge: t("tierList.maker.normalizedTooLarge"),
        loadEditFailed: t("tierList.maker.loadEditFailed"),
      }),
      [t]
    );


  const [
    isMobile,
    setIsMobile,
  ] =
    useState(
      typeof window !==
        "undefined"
        ? window.innerWidth <
          600
        : false
    );


  useEffect(() => {
    const handleResize =
      () => {
        setIsMobile(
          window.innerWidth <
            600
        );
      };


    window.addEventListener(
      "resize",
      handleResize
    );


    return () => {
      window.removeEventListener(
        "resize",
        handleResize
      );
    };
  }, []);


  const [
    winnerMap,
    setWinnerMap,
  ] =
    useState(() =>
      readWinnerCache()
    );

    const [
  sourcePlayCountMap,
  setSourcePlayCountMap,
] =
  useState({});

  useEffect(() => {
  let cancelled = false;

  async function loadSourcePlayCounts() {
    try {
      const {
        data,
        error,
      } = await supabase.rpc(
        "get_worldcup_play_counts"
      );

      if (error) {
        throw error;
      }

      if (cancelled) {
        return;
      }

      const nextMap = {};

      (data || []).forEach(
        (row) => {
          nextMap[
            String(row.cup_id)
          ] =
            Number(
              row.play_count || 0
            );
        }
      );

      setSourcePlayCountMap(
        nextMap
      );
    } catch (error) {
      console.warn(
        "월드컵 참여 수 조회 실패:",
        error
      );
    }
  }

  loadSourcePlayCounts();

  return () => {
    cancelled = true;
  };
}, []);

  const [
    winnerLoading,
    setWinnerLoading,
  ] =
    useState(false);

    const [
  presetSearch,
  setPresetSearch,
] = useState("");

const [
  presetVisibleCount,
  setPresetVisibleCount,
] = useState(8);

  const [
    tierItems,
    setTierItems,
  ] =
    useState(
      createEmptyTiers
    );


  const [
    onePick,
    setOnePick,
  ] =
    useState(null);


  const [
    localCandidates,
    setLocalCandidates,
  ] =
    useState([]);


  const [
    localOnlyMode,
    setLocalOnlyMode,
  ] =
    useState(false);


  const [
    sourceWorldcupId,
    setSourceWorldcupId,
  ] = useState(null);


  const [
    customPresetName,
    setCustomPresetName,
  ] = useState("");


  const [
    draggedItem,
    setDraggedItem,
  ] =
    useState(null);


  const [
    fileDragOver,
    setFileDragOver,
  ] =
    useState(false);


  const [
    tierListTitle,
    setTierListTitle,
  ] =
    useState("");


  const sourceAutoTitleRef = useRef(null);
  const [presetTitleOverride, setPresetTitleOverride] = useState(null);
  const [editingPresetTitle, setEditingPresetTitle] = useState(null);
  const [tierListDescription, setTierListDescription] = useState("");
  const loadedDescriptionRef = useRef("");
  const descriptionTranslationsRef = useRef({});
  const descriptionCopy = descriptionEditorCopy[lang] || descriptionEditorCopy.en;
  const hydrateDescription = useCallback((payload) => {
    const fields = contentDescription.tierDescriptionFields(payload);
    loadedDescriptionRef.current = fields.description.trim();
    descriptionTranslationsRef.current = readTranslationMap(fields.description_translations);
    setTierListDescription(fields.description);
  }, []);

  const [titleTranslations, setTitleTranslations] = useState({});
  const [titleTranslationLanguages, setTitleTranslationLanguages] = useState([]);
  const [savedOriginalLanguage, setOriginalContentLanguage] = useState(null);
  const originalContentLanguage = savedOriginalLanguage || routeLanguage || lang;

  const titleTranslationCopy =
    TITLE_TRANSLATION_COPY[lang] || TITLE_TRANSLATION_COPY.en;

  const addTitleTranslation = useCallback(() => {
    const used = new Set(titleTranslationLanguages);
    const next = TITLE_TRANSLATION_LANGUAGES.find(
      (item) => item.code !== originalContentLanguage && !used.has(item.code)
    );

    if (!next) return;

    setTitleTranslationLanguages((prev) => [...prev, next.code]);
    setTitleTranslations((prev) => ({ ...prev, [next.code]: prev[next.code] || "" }));
  }, [titleTranslationLanguages, originalContentLanguage]);

  const changeTitleTranslationLanguage = useCallback((oldCode, newCode) => {
    if (!newCode || oldCode === newCode) return;
    if (titleTranslationLanguages.includes(newCode)) return;

    setTitleTranslationLanguages((prev) =>
      prev.map((code) => (code === oldCode ? newCode : code))
    );
    setTitleTranslations((prev) => {
      const next = { ...prev };
      const value = next[oldCode] || "";
      delete next[oldCode];
      next[newCode] = value;
      return next;
    });
  }, [titleTranslationLanguages]);

  const removeTitleTranslation = useCallback((code) => {
    setTitleTranslationLanguages((prev) => prev.filter((item) => item !== code));
    setTitleTranslations((prev) => {
      const next = { ...prev };
      delete next[code];
      return next;
    });
  }, []);


  const [
    selectedCategory,
    setSelectedCategory,
  ] =
    useState("other");


  const [
    tierLabels,
    setTierLabels,
  ] =
    useState(() => ({
      ...DEFAULT_TIER_LABELS,
    }));


  const builderUiHydratedRef =
    useRef(false);

  // 이 페이지에 처음 들어왔을 때의 언어.
  // 일반 페이지 이동이면 임시 입력값을 지우고,
  // 헤더 언어 변경으로 언어가 바뀐 뒤 unmount 되는 경우에만 보존합니다.
  const builderInitialLangRef =
    useRef(lang);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    try {
      const raw =
        sessionStorage.getItem(
          TIER_BUILDER_UI_STORAGE_KEY
        );

      if (raw) {
        const saved =
          JSON.parse(raw);

        if (
          typeof saved?.tierListTitle ===
          "string"
        ) {
          setTierListTitle(
            saved.tierListTitle
          );
        }

        sourceAutoTitleRef.current = saved?.sourceAutoTitle || null;
        setPresetTitleOverride(saved?.presetTitleOverride || null);

        if (typeof saved?.tierListDescription === "string") {
          hydrateDescription({ description: saved.tierListDescription, description_translations: saved.descriptionTranslations });
        }

        const savedTranslations =
          readTranslationMap(
            saved?.titleTranslations
          );

        setTitleTranslations(
          savedTranslations
        );

        if (
          Array.isArray(
            saved?.titleTranslationLanguages
          )
        ) {
          setTitleTranslationLanguages(
            saved.titleTranslationLanguages.filter(
              (code) =>
                TITLE_TRANSLATION_LANGUAGES.some(
                  (item) =>
                    item.code === code
                )
            )
          );
        } else {
          setTitleTranslationLanguages(
            Object.keys(
              savedTranslations
            ).filter((code) =>
              TITLE_TRANSLATION_LANGUAGES.some(
                (item) =>
                  item.code === code
              )
            )
          );
        }

        if (
          saved?.tierLabels &&
          typeof saved.tierLabels ===
            "object" &&
          !Array.isArray(
            saved.tierLabels
          )
        ) {
          setTierLabels((prev) => ({
            ...prev,
            ...saved.tierLabels,
          }));
        }

        if (
          typeof saved?.selectedCategory ===
          "string"
        ) {
          setSelectedCategory(
            normalizeTierCategory(
              saved.selectedCategory
            )
          );
        }

        if (
          saved?.tierListTitle?.trim() &&
          typeof saved?.originalContentLanguage ===
          "string" &&
          TITLE_TRANSLATION_LANGUAGES.some(
            (item) =>
              item.code ===
              saved.originalContentLanguage
          )
        ) {
          setOriginalContentLanguage(
            saved.originalContentLanguage
          );
        }
      }
    } catch (error) {
      console.warn(
        "티어표 입력값 복원 실패:",
        error
      );
    } finally {
      builderUiHydratedRef.current =
        true;
    }
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !builderUiHydratedRef.current
    ) {
      return;
    }

    try {
      sessionStorage.setItem(
        TIER_BUILDER_UI_STORAGE_KEY,
        JSON.stringify({
          tierListTitle,
          sourceAutoTitle: sourceAutoTitleRef.current,
          presetTitleOverride,
          tierListDescription,
          descriptionTranslations: tierListDescription.trim() === loadedDescriptionRef.current ? descriptionTranslationsRef.current : {},
          titleTranslations,
          titleTranslationLanguages,
          tierLabels,
          selectedCategory,
          originalContentLanguage,
        })
      );
    } catch (error) {
      console.warn(
        "티어표 입력값 임시 보존 실패:",
        error
      );
    }
  }, [
    tierListTitle,
    presetTitleOverride,
    tierListDescription,
    titleTranslations,
    titleTranslationLanguages,
    tierLabels,
    selectedCategory,
    originalContentLanguage,
  ]);


  useEffect(() => {
    return () => {
      if (typeof window === "undefined") {
        return;
      }

      const currentI18nLang =
        (
          i18n.language ||
          "en"
        ).split("-")[0];

      // 같은 언어에서 다른 페이지로 이동한 경우:
      // 이전 작성 제목/태그가 다음 새 티어표에 따라오지 않도록 삭제.
      //
      // 헤더 언어 변경 직후에는 i18n.language가 처음 들어온 언어와 달라지므로
      // 이 값을 남겨 두고, 다음 언어의 동일 작성 페이지에서 복원합니다.
      if (
        currentI18nLang ===
        builderInitialLangRef.current
      ) {
        try {
          sessionStorage.removeItem(
            TIER_BUILDER_UI_STORAGE_KEY
          );
        } catch {}
      }
    };
  }, [i18n]);


  const [
    searchKeyword,
    setSearchKeyword,
  ] =
    useState("");

  const [visibleCandidatePages, setVisibleCandidatePages] = useState(1);


  const [
    saving,
    setSaving,
  ] =
    useState(false);


  const [
    saveError,
    setSaveError,
  ] =
    useState("");

  const [
    draftMessage,
    setDraftMessage,
  ] = useState("");
const [
  currentUser,
  setCurrentUser,
] = useState(null);

const [
  authReady,
  setAuthReady,
] = useState(false);

const [
  guestNickname,
  setGuestNickname,
] = useState("");

const [
  guestPassword,
  setGuestPassword,
] = useState("");

const [
  selectedMobileItem,
  setSelectedMobileItem,
] = useState(null);

const [
  guestEditPassword,
  setGuestEditPassword,
] = useState(
  () =>
    location.state
      ?.guestEditPassword ||
    ""
);


useEffect(() => {
  let mounted = true;

  async function loadAuth() {
    const {
      data,
    } =
      await supabase.auth.getSession();

    if (!mounted) {
      return;
    }

    setCurrentUser(
      (data?.session?.user&&!data.session.user.is_anonymous?data.session.user:null)
    );

    setAuthReady(true);
  }

  loadAuth();


  const {
    data: authListener,
  } =
    supabase.auth.onAuthStateChange(
      (
        _event,
        session
      ) => {
        if (!mounted) {
          return;
        }

        setCurrentUser(
          (session?.user&&!session.user.is_anonymous?session.user:null)
        );

        setAuthReady(true);
      }
    );


  return () => {
    mounted = false;

    authListener
      ?.subscription
      ?.unsubscribe();
  };
}, []);

  const [
    editingTierListId,
    setEditingTierListId,
  ] =
    useState(null);


  const guestPublishDialogRef = useRef(null);

  const fileInputRef =
    useRef(null);


  const localUrlsRef =
    useRef(
      new Set()
    );

    const draggedItemRef =
  useRef(null);

  const isBuilderMode = embedded || Boolean(id) || localOnlyMode || Boolean(cloneTierListId) || Boolean(editTierListId);
  // Only the source selector uses the catalogue. The image picker loads its own
  // shared catalogue, and a direct template already reads its full source row.
  const [presetMetadata, setPresetMetadata] = useState([]);
  useEffect(() => {
    if (isBuilderMode) {
      setPresetMetadata(previous => previous.length ? [] : previous);
      return;
    }
    let live = true;
    loadTierSourceCatalogue()
      .then(data => { if (live) setPresetMetadata(data); })
      .catch(error => { console.warn("티어표 프리셋 목록 조회 실패:", error); });
    return () => { live = false; };
  }, [isBuilderMode]);
  const templateWorldcups = useMemo(() => {
    const map = new Map(worldcupList.map(cup => [String(cup.id), cup]));
    presetMetadata.forEach(cup => map.set(String(cup.id), {
      ...map.get(String(cup.id)), ...cup, _homeCardOnly: true, is_tier_preset: Boolean(cup.is_tier_preset)
    }));
    return [...map.values()];
  }, [worldcupList, presetMetadata]);
  const getTitle = useCallback(cup => {
    const metadata = presetMetadata.find(row => String(row.id) === String(cup?.id));
    return templateTitle(metadata ? { ...cup, ...metadata } : cup, "tier", lang);
  }, [lang, presetMetadata]);

    const sortedSourceWorldcups = useMemo(() => {
      return templateWorldcups.filter(cup => cup.is_tier_preset === true).sort((a, b) => {
        const order = Number(a.tier_preset_order ?? 2147483647) - Number(b.tier_preset_order ?? 2147483647);
        return order || String(a.id).localeCompare(String(b.id));
      });
    }, [templateWorldcups]);

    const filteredPresetWorldcups =
  useMemo(() => {
    const keyword =
      presetSearch
        .trim()
        .toLowerCase();

// An empty search keeps the curated recommendation order. Searching includes
// ordinary World Cups from the lightweight catalogue; no candidate refetch.
const list = keyword
  ? [...templateWorldcups].filter(cup => !cup.deleted_at).sort((a, b) => {
      const presetFirst = Number(b.is_tier_preset === true) - Number(a.is_tier_preset === true);
      if (presetFirst) return presetFirst;
      if (a.is_tier_preset === true && b.is_tier_preset === true) {
        return Number(a.tier_preset_order ?? 2147483647) - Number(b.tier_preset_order ?? 2147483647) || String(a.id).localeCompare(String(b.id));
      }
      return (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0) || String(a.id).localeCompare(String(b.id));
    })
  : [...sortedSourceWorldcups];

    if (!keyword) {
      return list;
    }

    return list.filter(
      (cup) => {
        const titleTranslations =
          readTranslationMap(
            cup?.title_translations
          );

        const legacyTitleTranslations =
          readTranslationMap(
            cup?.translations?.title
          );

        const languageFieldTitles =
          TITLE_TRANSLATION_LANGUAGES.map(
            (item) =>
              cup?.[`title_${item.code}`]
          );

        const searchableTitles = [
          cup?.title,
          cup?.title_en,
          getTitle(cup),
          ...Object.values(readTranslationMap(cup?.tier_preset_title_translations)),
          ...Object.values(
            titleTranslations
          ),
          ...Object.values(
            legacyTitleTranslations
          ),
          ...languageFieldTitles,
        ]
          .filter(Boolean)
          .map((value) =>
            String(value).toLowerCase()
          );

        return searchableTitles.some(
          (title) =>
            title.includes(keyword)
        );
      }
    );
}, [
  templateWorldcups,
  sortedSourceWorldcups,
  presetSearch,
  getTitle,
]);

  const getCandidateName =
    useCallback(
      (candidate) => {
        return (
          candidate
            ?.name_translations
            ?.[lang] ||
          candidate
            ?.name_translations
            ?.en ||
          candidate
            ?.name ||
          candidate
            ?.title ||
          ""
        )
          .toString()
          .trim();
      },
      [lang]
    );


  const [
    selectedCupFromDb,
    setSelectedCupFromDb,
  ] = useState(null);

  const [
    selectedCupLoading,
    setSelectedCupLoading,
  ] = useState(Boolean(id));

  const [
    selectedCupResolved,
    setSelectedCupResolved,
  ] = useState(!id);

  const [missingPresetId,setMissingPresetId]=useState(null);

  const [
    selectedCupError,
    setSelectedCupError,
  ] = useState("");

  const selectedCupFromList =
    useMemo(() => {
      if (!id) {
        return null;
      }

      return (
        worldcupList.find(
          (cup) =>
            String(cup?.id) ===
            String(id)
        ) || null
      );
    }, [
      id,
      worldcupList,
    ]);

  useEffect(() => {
    if (!id) {
      setSelectedCupFromDb(null);
      setSelectedCupLoading(false);
      setSelectedCupResolved(true);
      setSelectedCupError("");
      return;
    }

    if (selectedCupFromList && selectedCupFromList._homeCardOnly !== true && Array.isArray(selectedCupFromList.data) &&
        selectedCupFromList.is_tier_preset !== undefined && selectedCupFromList.tier_preset_title_translations !== undefined) {
      setSelectedCupFromDb(null);
      setSelectedCupLoading(false);
      setSelectedCupResolved(true);
      setSelectedCupError("");
      return;
    }

    let cancelled = false;
    setSelectedCupFromDb(null);
    setSelectedCupLoading(true);
    setSelectedCupResolved(false);
    setMissingPresetId(null);
    setSelectedCupError("");

    supabase
      .from("worldcups")
      .select("*").is("deleted_at", null)
      .eq("id", id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;

        if (error) {
          console.warn(
            "티어표 프리셋 원본 조회 실패:",
            error
          );
          setSelectedCupError(
            error?.message || t("error_no_data")
          );
          return;
        }

        if (data) {
          setSelectedCupFromDb(data);
        } else if (!selectedCupFromList) {
          setMissingPresetId(id);
          setSelectedCupError(t("not_found"));
        }
      })
      .catch((error) => {
        if (cancelled) return;
        console.warn(
          "티어표 프리셋 원본 조회 실패:",
          error
        );
        setSelectedCupError(
          error?.message || t("error_no_data")
        );
      })
      .finally(() => {
        if (!cancelled) {
          setSelectedCupLoading(false);
          setSelectedCupResolved(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id, selectedCupFromList, t]);

  const selectedCup =
    selectedCupFromDb ||
    selectedCupFromList;

  const isPresetEntry = Boolean(
    id && !cloneTierListId && !editTierListId &&
    String(selectedCup?.id) === String(id) &&
    String(sourceWorldcupId) === String(id) &&
    (selectedCup.is_tier_preset ??
      presetMetadata.some(row => String(row.id) === String(id) && row.is_tier_preset === true))
  );
  const visibleCandidateCount = candidateLimit(isMobile, visibleCandidatePages);
  const presetTitleTranslations = useMemo(() => {
    if (!isPresetEntry) return null;
    const metadata = presetMetadata.find(row => String(row.id) === String(id));
    return tierDetailSeo.getTierPresetTitleTranslations({ ...selectedCup, ...metadata });
  }, [isPresetEntry, id, selectedCup, presetMetadata]);
  const presetTitle = isPresetEntry ? getTitle(selectedCup) || text.pageTitle : "";
  const customPresetTitle = isPresetEntry && presetTitleOverride?.id === id ? presetTitleOverride.title : "";
  const editablePresetTitle = customPresetTitle || (fromSourceCandidates ? sourceTierTitleRules.sourceTierTitle(presetTitle, lang) : presetTitle);
  const sourceTitleInitializedRef = useRef("");
  useEffect(() => {
    if (!(fromSourceCandidates || (fromWorldcupSearch && !isPresetEntry)) || !id || cloneTierListId || editTierListId || !selectedCup || String(selectedCup.id) !== String(id)) return;
    const key = `${id}:${lang}`;
    if (sourceTitleInitializedRef.current === key) return;
    const metadata = presetMetadata.find(row => String(row.id) === String(id));
    const titleCup = metadata ? {...selectedCup, ...metadata} : selectedCup;
    const generatedTitles=sourceTierTitleRules.sourceTierTitleTranslations(titleCup,isPresetEntry);
    const configuredTitle = isPresetEntry ? getTitle(selectedCup) : (readTranslationMap(selectedCup.title_translations)[lang] || selectedCup.title);
    if (!configuredTitle) return;
    sourceTitleInitializedRef.current = key;
    const previousAuto = sourceAutoTitleRef.current;
    const previousLanguageTitle = sourceTierTitleRules.sourceTierTitle(templateTitle(metadata ? {...selectedCup, ...metadata} : selectedCup, "tier", originalContentLanguage), originalContentLanguage);
    const isAutomatic = !tierListTitle.trim() ||
      (String(previousAuto?.id) === String(id) && tierListTitle === previousAuto.title) ||
      (!previousAuto && tierListTitle === previousLanguageTitle);
    const translatedInput=String(titleTranslations[lang]||'').trim();
    const manualTranslation=translatedInput&&translatedInput!==previousAuto?.translations?.[lang]&&translatedInput!==generatedTitles[lang];
    const generatedTitle = manualTranslation?translatedInput:(generatedTitles[lang] || sourceTierTitleRules.sourceTierTitle(configuredTitle, lang));
    const primaryLanguage=isAutomatic?lang:originalContentLanguage;
    setTitleTranslations(previous=>sourceTierTitleRules.mergeSourceTierTitles(previous,generatedTitles,previousAuto?.translations||{},isAutomatic?'':primaryLanguage));
    setTitleTranslationLanguages(previous=>[...new Set([...previous,...Object.keys(generatedTitles)])].filter(code=>code!==primaryLanguage));
    if (!isAutomatic) return;
    sourceAutoTitleRef.current = {id, title:generatedTitle, lang, translations:generatedTitles};
    setTierListTitle(generatedTitle);
    setOriginalContentLanguage(lang);
  }, [fromSourceCandidates, fromWorldcupSearch, isPresetEntry, id, lang, cloneTierListId, editTierListId, selectedCup, getTitle, presetMetadata, originalContentLanguage, tierListTitle, titleTranslations]);

  function finishPresetTitleEdit() {
    const title = editingPresetTitle?.value.trim();
    setPresetTitleOverride(!title || title === presetTitle ? null : { id, title, lang });
    setEditingPresetTitle(null);
  }
  const [presetIntro, setPresetIntro] = useState(null);

  useEffect(() => {
    if (!isPresetEntry) return;
    let cancelled = false;
    supabase
      .from("tier_template_intros")
      .select("candidate_sources")
      .eq("source_worldcup_id", id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setPresetIntro({ id, sources: data?.candidate_sources || [] });
      });
    return () => { cancelled = true; };
  }, [id, isPresetEntry]);

  const presetDescription = useMemo(() => isPresetEntry ? templatePageIntro({
    ...selectedCup,
    intro_sources: presetIntro?.id === id ? presetIntro.sources : [],
  }, lang, "tier") : "", [id, isPresetEntry, lang, presetIntro, selectedCup]);

  const [
    sourcePresetCupFromDb,
    setSourcePresetCupFromDb,
  ] = useState(null);

  useEffect(() => {
    if (!sourceWorldcupId) {
      setSourcePresetCupFromDb(null);
      return;
    }

    if (
      selectedCup &&
      String(selectedCup.id) ===
        String(sourceWorldcupId)
    ) {
      setSourcePresetCupFromDb(selectedCup);
      return;
    }

    // The selected-preset request above already owns this ID.
    if (id && String(id) === String(sourceWorldcupId)) {
      setSourcePresetCupFromDb(null);
      return;
    }

    let cancelled = false;
    setSourcePresetCupFromDb(null);

    supabase
      .from("worldcups")
      .select("*").is("deleted_at", null)
      .eq("id", sourceWorldcupId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;

        if (error) {
          console.warn(
            "티어표 원본 프리셋 메타데이터 조회 실패:",
            error
          );
          return;
        }

        if (data) {
          setSourcePresetCupFromDb(data);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    id,
    sourceWorldcupId,
    selectedCup,
  ]);


  const sourcePresetCup =
    useMemo(() => {
      if (!sourceWorldcupId) {
        return null;
      }

      if (
        sourcePresetCupFromDb &&
        String(sourcePresetCupFromDb?.id) ===
          String(sourceWorldcupId)
      ) {
        return sourcePresetCupFromDb;
      }

      if (
        selectedCup &&
        String(selectedCup?.id) ===
          String(sourceWorldcupId)
      ) {
        return selectedCup;
      }

      return (
        worldcupList.find(
          (cup) =>
            String(cup?.id) ===
            String(sourceWorldcupId)
        ) || null
      );
    }, [
      sourceWorldcupId,
      sourcePresetCupFromDb,
      selectedCup,
      worldcupList,
    ]);


  const sourcePresetName =
    sourcePresetCup
      ? getTitle(sourcePresetCup)
      : customPresetName.trim() || text.directTierList;


  const nameOverrides = tierLabels._candidateNames;

  const renameCandidate = useCallback((item, name) => {
    const key = item._tierKey;
    const rename = current => current?._tierKey === key ? { ...current, name } : current;
    if (item._source === "worldcup") {
      setTierLabels(prev => ({
        ...prev,
        _candidateNames: { ...prev._candidateNames, [key]: name },
      }));
    } else {
      setLocalCandidates(prev => prev.map(rename));
    }
    setTierItems(prev => {
      const tier = TIERS.find(row => prev[row].some(candidate => candidate._tierKey === key));
      return tier ? { ...prev, [tier]: prev[tier].map(rename) } : prev;
    });
    setOnePick(rename);
    setSelectedMobileItem(rename);
  }, []);

  const sourceCandidates = useMemo(() => {
    const activeSourceCup = sourcePresetCup || selectedCup;
    if (!Array.isArray(activeSourceCup?.data)) return [];

    return activeSourceCup.data.map((candidate, index) => {
      const key = candidate?.id != null
        ? `worldcup-${candidate.id}`
        : `worldcup-index-${index}`;
      return {
        ...candidate,
        name: sourceName(key, nameOverrides, getCandidateName(candidate)),
        _source: "worldcup",
        _tierKey: key,
      };
    });
  }, [sourcePresetCup, selectedCup, getCandidateName, nameOverrides]);

  const allCandidates =
    useMemo(() => {
      return [
        ...sourceCandidates,
        ...localCandidates,
      ];
    }, [
      sourceCandidates,
      localCandidates,
    ]);


  function addRecommendedCandidates(items,source){
    const added=additionsFromWorldcup(allCandidates,items,MAX_CANDIDATES);
    if(added.length){
      setLocalCandidates(previous=>[...previous,...added]);
      setSearchKeyword('');setVisibleCandidatePages(1);
      if(!id)setLocalOnlyMode(true);
      setTierListTitle(previous=>previous||worldcupTitle(source,lang));
    }
    setDraftMessage(added.length?recommendedText.added.replace('{count}',String(added.length)):recommendedText.unchanged);
  }

  const sortedCandidates = useMemo(() => {
    const source = allCandidates.filter(item => item._source !== "local");
    const local = allCandidates.filter(item => item._source === "local");
    source.sort((a, b) => String(a?.name || "").trim().localeCompare(
      String(b?.name || "").trim(), lang === "ko" ? "ko" : undefined,
      { numeric: true, sensitivity: "base" }
    ));
    return [...source, ...local];
  }, [allCandidates, lang]);

  const placedKeys =
    useMemo(() => {
      const result =
        new Set();


      TIERS.forEach(
        (tier) => {
          tierItems[
            tier
          ].forEach(
            (item) => {
              result.add(
                item._tierKey
              );
            }
          );
        }
      );


      return result;
    }, [
      tierItems,
    ]);


  const unrankedCandidates =
    useMemo(() => {
      return sortedCandidates.filter(
        (item) =>
          !placedKeys.has(
            item._tierKey
          )
      );
    }, [
      sortedCandidates,
      placedKeys,
    ]);


  const visibleCandidates =
    useMemo(() => {
      const keyword =
        searchKeyword
          .trim()
          .toLocaleLowerCase();


      if (!keyword) {
        return unrankedCandidates;
      }


      return unrankedCandidates.filter(
        (item) => {
          const name =
            (
              item?.name ||
              ""
            )
              .toString()
              .toLocaleLowerCase();


          return name.includes(
            keyword
          );
        }
      );
    }, [
      unrankedCandidates,
      searchKeyword,
    ]);

  useEffect(() => {
    setVisibleCandidatePages(1);
  }, [isMobile, searchKeyword, selectedCup?.id]);





  const activeTierRows = useMemo(() => visibleTierRows(tierLabels, tierItems), [tierLabels, tierItems]);
  const hiddenTierRows = TIERS.filter(tier => !activeTierRows.includes(tier));

  function removeTierRow(tier) {
    if (activeTierRows.length <= 1) return;
    const removed = tierItems[tier];
    setTierItems(previous => ({ ...previous, [tier]: [] }));
    setTierLabels(previous => ({ ...previous, _hiddenTiers: [...hiddenTierRows, tier] }));
    if (removed.some(item => item._tierKey === onePick?._tierKey)) setOnePick(null);
    setSelectedMobileItem(null);
  }

  function restoreTierRow(tier) {
    setTierLabels(previous => ({ ...previous, _hiddenTiers: hiddenTierRows.filter(row => row !== tier) }));
  }

  const placedCount =
    useMemo(() => {
      return TIERS.reduce(
        (
          sum,
          tier
        ) =>
          sum +
          tierItems[tier]
            .length,
        0
      );
    }, [
      tierItems,
    ]);


  async function saveEditorImage() {
    if (exporting || !placedCount) return;
    setExporting(true);
    try {
      const { downloadTierListImage } = await import("../utils/downloadTierListImage");
      await downloadTierListImage({
        tiers: activeTierRows,
        labels: tierLabels,
        getTierCandidates: tier => tierItems[tier],
        onePickCandidate: onePick,
        onePickTitle: text.onePickTitle,
        untitled: text.untitledCandidate,
        exportTitle: (isPresetEntry ? editablePresetTitle : tierListTitle).trim() || text.newTierList,
      });
    } catch (error) {
      console.error("티어표 이미지 다운로드 실패:", error);
      alert(t("tierList.result.downloadFailed"));
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    // 프리셋/원본 월드컵을 바꿀 때 후보 배치만 초기화합니다.
    // 사용자가 이미 입력한 티어표 제목, 번역 제목, 태그/티어명은 유지합니다.
    setTierItems(
      createEmptyTiers()
    );

    setOnePick(null);
    setSearchKeyword("");
    setSaveError("");

    if (selectedCup) {
      setSourceWorldcupId(selectedCup.id);
      setCustomPresetName("");
    } else if (!cloneTierListId && !editTierListId) {
      setSourceWorldcupId(null);
      setCustomPresetName("");
    }

    // 실제 소스가 바뀔 때만 후보 배치를 초기화합니다.
    // 언어 변경(getTitle 변경)만으로 작업 중인 입력값이 리셋되지 않습니다.
  }, [
    id,
    selectedCup?.id,
  ]);

  useEffect(() => {
    if (
      !selectedCup ||
      cloneTierListId ||
      editTierListId
    ) {
      return;
    }

    setSelectedCategory(
      normalizeTierCategory(
        selectedCup?.category
      )
    );
  }, [
    selectedCup?.id,
    selectedCup?.category,
    cloneTierListId,
    editTierListId,
  ]);


  const hydratedPayloadKeyRef = useRef("");

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      (!cloneTierListId && !editTierListId)
    ) {
      hydratedPayloadKeyRef.current = "";
      return;
    }

    const targetId = cloneTierListId || editTierListId;
    const mode = cloneTierListId ? "clone" : "edit";
    const hydrationKey = `${mode}:${String(targetId)}`;

    if (hydratedPayloadKeyRef.current === hydrationKey) {
      return;
    }

    let cancelled = false;

    const makeImportedCandidates = (candidates = []) =>
      candidates.map((candidate, index) => {
        const isSourceCandidate =
          candidate?._fromSourceWorldcup === true;

        return {
          ...candidate,
          _source: isSourceCandidate
            ? "worldcup"
            : "imported",
          _tierKey:
            isSourceCandidate && candidate?.id != null
              ? `worldcup-${String(candidate.id)}`
              : `imported-${String(candidate?.id ?? index)}-${index}`,
        };
      });

      const mergeWithLatestPresetCandidates = async (payload) => {
  const tierLabelMeta =
    payload?.tier_labels && typeof payload.tier_labels === "object"
      ? payload.tier_labels
      : {};

  const hasStoredSourceId =
    Object.prototype.hasOwnProperty.call(
      tierLabelMeta,
      "_sourceWorldcupId"
    );

  // 게스트 수정 RPC는 source_worldcup_id를 직접 갱신하지 못할 수 있으므로
  // tier_labels에 함께 저장한 최신 source id를 우선 사용합니다.
  const effectiveSourceWorldcupId =
    hasStoredSourceId
      ? tierLabelMeta._sourceWorldcupId || null
      : payload?.source_worldcup_id || null;

  if (!effectiveSourceWorldcupId) {
    return {
      ...payload,
      source_worldcup_id: null,
    };
  }

  try {
    const { data: sourceCup, error } = await supabase
      .from("worldcups")
      .select("id, data, title, title_translations, tier_preset_title_translations").is("deleted_at", null)
      .eq("id", effectiveSourceWorldcupId)
      .maybeSingle();

    const restored = { ...payload, source_worldcup_id: effectiveSourceWorldcupId };
    if (error || !sourceCup) return restored;
    const savedTitles = tierDetailSeo.getTierTitleTranslations(restored);
    const recoveredTitles = tierDetailSeo.recoverTierPresetTitleTranslations(restored, sourceCup);
    if (Object.keys(recoveredTitles).some(code => !Object.hasOwn(savedTitles, code))) {
      restored.title_translations = recoveredTitles;
      // After this edit is saved, respect any translation the author intentionally removes.
      restored.tier_labels = { ...readTranslationMap(payload.tier_labels), _presetTitleTranslationsSaved: true };
    }
    if (!Array.isArray(sourceCup.data)) return restored;

    const savedCandidates = Array.isArray(payload.candidates)
      ? payload.candidates
      : [];

    const candidateMap = new Map();

    // 기존 티어표 후보는 무조건 보존
    savedCandidates.forEach((candidate) => {
      if (candidate?.id == null) return;

      candidateMap.set(
        String(candidate.id),
        {
          ...candidate,
        }
      );
    });

    // 현재 프리셋 후보를 병합
    sourceCup.data.forEach((candidate) => {
      if (candidate?.id == null) return;

      const key = String(candidate.id);
      const oldCandidate = candidateMap.get(key);

      if (oldCandidate) {
        // 기존 후보면 최신 이미지/이름 등 반영
        candidateMap.set(key, {
          ...oldCandidate,
          ...candidate,
          name: sourceName(`worldcup-${key}`, tierLabelMeta._candidateNames, candidate.name),
          id: oldCandidate.id,
          source: "worldcup",
          _fromSourceWorldcup: true,
        });
      } else {
        // 새로 생긴 후보
        candidateMap.set(key, {
          ...candidate,
          source: "worldcup",
          _fromSourceWorldcup: true,
        });
      }
    });

    return {
      ...restored,
      candidates: Array.from(candidateMap.values()),
    };
  } catch (error) {
    console.warn(
      "티어표 수정용 최신 프리셋 후보 병합 실패:",
      error
    );

    return {
      ...payload,
      source_worldcup_id: effectiveSourceWorldcupId,
    };
  }
};

    // A direct clone URL or a fast click can miss the result page's author lookup.
    const preparePayload = async (payload) => {
      if (mode !== "clone" || !payload.user_id || payload.sourceAuthor || payload.tier_labels?._titleAuthor) {
        return mergeWithLatestPresetCandidates(payload);
      }
      const [merged, profile] = await Promise.all([
        mergeWithLatestPresetCandidates(payload),
        supabase.from("public_member_names").select("nickname").eq("id", payload.user_id).maybeSingle(),
      ]);
      return { ...merged, sourceAuthor: profile.data?.nickname || "" };
    };

    const hydratePayload = (payload, mode) => {
      if (!payload || cancelled) {
        return false;
      }

      if (mode === "clone") {
        payload = localizeTierClone(payload, lang,
          resolveOriginalContentLanguage(payload),
          contentDescription.tierDescriptionFields(payload));
      }

      const imported = makeImportedCandidates(
        Array.isArray(payload.candidates) ? payload.candidates : []
      );
      const importedMap = new Map(
        imported.map((candidate) => [String(candidate.id), candidate])
      );

      // 수정/복제 모드에서 원본 월드컵 후보를 localCandidates에 또 넣으면
      // sourceCandidates와 중복되어 같은 후보가 2번씩 보이게 됩니다.
      // 원본 월드컵에 없는 저장 후보(직접 추가/과거 후보)만 별도로 유지합니다.
      setLocalCandidates(
        payload.source_worldcup_id
          ? imported.filter(
              (candidate) =>
                candidate?._fromSourceWorldcup !== true
            )
          : imported
      );
      setSourceWorldcupId(payload.source_worldcup_id || null);
      setCustomPresetName(
        payload?.tier_labels?._sourcePresetName || ""
      );
      setSelectedCategory(
        normalizeTierCategory(
          payload.category
        )
      );
      setGuestNickname(payload.guest_nickname || "");
      setTierLabels({
        ...DEFAULT_TIER_LABELS,
        ...(payload.tier_labels || {}),
      });
      hydrateDescription(payload);
      const loadedOriginalLanguage = resolveOriginalContentLanguage(payload);
      setOriginalContentLanguage(loadedOriginalLanguage);
      setTierListTitle(
        mode === "clone"
          ? `${payload.title || text.newTierList}`
          : payload.tier_labels?._customPublicTitle || payload.title || text.newTierList
      );
      const hydratedTitleTranslations = tierDetailSeo.getTierTitleTranslations(payload);
      setTitleTranslations(hydratedTitleTranslations);
      setTitleTranslationLanguages(
        Object.keys(hydratedTitleTranslations).filter((code) =>
          code !== loadedOriginalLanguage && TITLE_TRANSLATION_LANGUAGES.some((item) => item.code === code)
        )
      );
      setLocalOnlyMode(
        !payload.source_worldcup_id
      );
      setSearchKeyword("");
      setSaveError("");
      setSelectedMobileItem(null);

      if (mode === "clone") {
        setTierItems(createEmptyTiers());
        setOnePick(null);
        setEditingTierListId(null);
        return true;
      }

      const nextTiers = createEmptyTiers();
      TIERS.forEach((tier) => {
        const ids = Array.isArray(payload?.tiers?.[tier])
          ? payload.tiers[tier]
          : [];
        nextTiers[tier] = ids
          .map((candidateId) => importedMap.get(String(candidateId)))
          .filter(Boolean);
      });
      setTierItems(nextTiers);

      const onePickId = payload?.tiers?.ONE_PICK;
      setOnePick(
        onePickId
          ? importedMap.get(String(onePickId)) || null
          : null
      );
      setEditingTierListId(payload.id);
      return true;
    };

    async function loadPayload() {
      const storageKey = cloneTierListId
        ? CLONE_STORAGE_KEY
        : EDIT_STORAGE_KEY;

      try {
        const raw = sessionStorage.getItem(storageKey);
        if (raw) {
          const stored = JSON.parse(raw);
          const storedId = mode === "clone"
            ? stored?.sourceTierListId
            : stored?.id;
          if (String(storedId || "") === String(targetId)) {
            const hasSourceMeta =
              Object.prototype.hasOwnProperty.call(
                stored,
                "source_worldcup_id"
              ) &&
              Object.prototype.hasOwnProperty.call(
                stored,
                "tier_labels"
              );

            const hasAuthorInfo = mode !== "clone" || Object.hasOwn(stored, "sourceAuthor");
            const hasDescription = Object.hasOwn(stored, "description") ||
              Object.hasOwn(stored.tier_labels || {}, "_description");
            if (hasAuthorInfo && hasSourceMeta && hasDescription) {
              const mergedStored = await preparePayload(stored);
              if (!cancelled && hydratePayload(mergedStored, mode)) {
                hydratedPayloadKeyRef.current = hydrationKey;
              }
              return;
            }
          }
        }
      } catch (storageError) {
        console.warn("Tier list session payload read failed", storageError);
      }

      try {
        const { data, error } = await supabase
          .from("tier_lists")
          .select(
            "id, user_id, guest_nickname, title, title_translations, original_language, description, description_translations, source_worldcup_id, category, tier_labels, tiers, candidates"
          ).is("deleted_at", null)
          .eq("id", targetId)
          .single();

        if (error) {
          throw error;
        }

        if (
          mode === "edit" &&
          data?.user_id &&
          (!currentUser || String(currentUser.id) !== String(data.user_id))
        ) {
          throw new Error(text.loadEditFailed);
        }

        const mergedData = await preparePayload(data);
        if (!cancelled && hydratePayload(mergedData, mode)) {
          hydratedPayloadKeyRef.current = hydrationKey;
        }
      } catch (loadError) {
        console.error("Tier list edit/clone DB fallback failed", loadError);
        if (!cancelled) {
          setSaveError(
            `${text.loadEditFailed}: ${loadError?.message || text.unknownError}`
          );
        }
      }
    }

    if (authReady) {
      loadPayload();
    }

return () => {
  cancelled = true;
};
  }, [
    cloneTierListId,
    editTierListId,
    authReady,
    currentUser?.id,
  ]);

  useEffect(() => {
    return () => {
      localUrlsRef
        .current
        .forEach(
          (url) => {
            try {
              URL.revokeObjectURL(
                url
              );
            } catch {}
          }
        );


      localUrlsRef
        .current
        .clear();
    };
  }, []);


  useEffect(() => {
    setWinnerMap(readWinnerCache());
    setWinnerLoading(false);
  }, [id]);


const addLocalFiles =
  useCallback(
    (files, targetTier) => {
      if (!authReady || saving) {
        return;
      }


      const selectedFiles =

          Array.from(
            files ||
              []
          );


        if (
          selectedFiles.length ===
          0
        ) {
          return;
        }


        if (
          selectedFiles.length >
          MAX_UPLOAD
        ) {
          alert(
            text.uploadMaxCount(
              MAX_UPLOAD
            )
          );

          return;
        }


        if (
          allCandidates.length +
            selectedFiles.length >
          MAX_CANDIDATES
        ) {
          alert(
            text.candidateMaxCount(
              MAX_CANDIDATES
            )
          );

          return;
        }


        if(!currentUser&&allCandidates.filter(isLocalCandidate).length+selectedFiles.length>50){alert((guestUploadCopy[lang]||guestUploadCopy.en).tierHelp);return;}

        const validFiles = [];
        const rejectedFiles = [];


        selectedFiles.forEach(
          (file) => {
            if (
              !isSupportedImageFile(file)||(!currentUser&&!guestPhotoAllowed(file))
            ) {
              rejectedFiles.push(
                `${file.name}: ${!currentUser?(guestUploadCopy[lang]||guestUploadCopy.en).type:"Only supported images or MP4 videos can be uploaded."}`
              );

              return;
            }


            if (
              file.size >
              (isMp4File(file) ? MP4_MAX_BYTES : isGifFile(file) ? GIF_MAX_INPUT_BYTES : IMAGE_MAX_INPUT_BYTES)
            ) {
              rejectedFiles.push(
                `${file.name}: ${isMp4File(file) ? MP4_SIZE_HELP : isGifFile(file) ? GIF_SIZE_HELP : text.imageMaxSize}`
              );

              return;
            }


            validFiles.push(
              file
            );
          }
        );


        if (
          rejectedFiles.length >
          0
        ) {
          alert(
            `${text.someFilesRejected}\n\n${rejectedFiles.join(
              "\n"
            )}`
          );
        }


        if (
          validFiles.length ===
          0
        ) {
          return;
        }


        const stamp =
          Date.now();


        const created =
          validFiles.map(
            (
              file,
              index
            ) => {
              const random =
                Math.random()
                  .toString(36)
                  .slice(2);


              const url =
                URL.createObjectURL(
                  file
                );


              localUrlsRef
                .current
                .add(url);


              const key =
                `local-${stamp}-${index}-${random}`;


              return {
                id: key,

                name:
                  file.name.replace(
                    /\.[^/.]+$/,
                    ""
                  ),

                image:
                  url,

                file,

                _source:
                  "local",

                _tierKey:
                  key,
              };
            }
          );


        setLocalCandidates(
          (prev) => [
            ...prev,
            ...created,
          ]
        );


        if (targetTier) {
          setTierItems(previous => ({
            ...previous,
            [targetTier]: [...previous[targetTier], ...created],
          }));
        }

        if (!id) {
          setLocalOnlyMode(
            true
          );


          setTierListTitle(
            (prev) =>
              prev ||
              text.newTierList
          );
        }
      },
[
  id,
  text,
  allCandidates,
  currentUser,
  authReady,
  saving,
  lang,
]
    );


  const moveItemToTier =
    useCallback(
      (
        item,
        targetTier,
        position
      ) => {
        setTierItems(prev => moveTierItem(prev, item, targetTier, position));
      },
      []
    );


  const returnToUnranked =
    useCallback(
      (item) => {
        if (!item) {
          return;
        }

        setTierItems(prev => removeCandidateFromTiers(prev, item._tierKey));

        setOnePick((current) =>
          current?._tierKey === item._tierKey
            ? null
            : current
        );
      },
      []
    );

  const removeLocalCandidate =
    useCallback(
      (item) => {
        if (
          !item ||
          !["local", "imported"].includes(
            item._source
          )
        ) {
          return;
        }


        setTierItems(prev => removeCandidateFromTiers(prev, item._tierKey));

        setOnePick(
          (current) =>
            current
              ?._tierKey ===
            item._tierKey
              ? null
              : current
        );


        if (
          item.image
            ?.startsWith(
              "blob:"
            )
        ) {
          try {
            URL.revokeObjectURL(
              item.image
            );
          } catch {}


          localUrlsRef
            .current
            .delete(
              item.image
            );
        }


        setLocalCandidates(
          (prev) =>
            prev.filter(
              (candidate) =>
                candidate
                  ._tierKey !==
                item._tierKey
            )
        );
      },
      []
    );


const handleDragStartItem =
  useCallback(
    (item) => {
      draggedItemRef.current =
        item;

      setDraggedItem(
        item
      );
    },
    []
  );


const handleDragEndItem =
  useCallback(
    () => {
      draggedItemRef.current =
        null;

      setDraggedItem(
        null
      );
    },
    []
  );


  // PC 드래그 중 화면 가장자리에 가까워지면 자동 스크롤
  // dragover 이벤트 1회당 조금씩 움직이는 방식이 아니라,
  // 마지막 마우스 위치를 기억하고 requestAnimationFrame으로 계속 스크롤합니다.
  useEffect(() => {
    if (
      isMobile ||
      !draggedItem ||
      typeof window === "undefined" ||
      typeof document === "undefined"
    ) {
      return undefined;
    }

    const edgeSize = 170;
    const maxSpeed = 34;
    const minSpeed = 8;

    let lastClientY = null;
    let frameId = null;

    const updatePointer = (event) => {
      // HTML5 drag 이벤트 중 일부 브라우저는 clientY=0을 순간적으로 내보낼 수 있어 무시합니다.
      if (
        Number.isFinite(event.clientY) &&
        event.clientY > 0
      ) {
        lastClientY = event.clientY;
      }

      // drop 가능 상태를 유지해야 dragover가 안정적으로 계속 발생합니다.
      if (event.type === "dragover") {
        event.preventDefault();
      }
    };

    const scrollLoop = () => {
      const viewportHeight =
        window.innerHeight ||
        document.documentElement.clientHeight ||
        0;

      const scroller =
        document.scrollingElement ||
        document.documentElement ||
        document.body;

      if (
        viewportHeight > 0 &&
        scroller &&
        lastClientY !== null
      ) {
        let scrollAmount = 0;

        if (lastClientY < edgeSize) {
          const strength =
            Math.min(
              1,
              Math.max(0, edgeSize - lastClientY) /
                edgeSize
            );

          scrollAmount =
            -Math.max(
              minSpeed,
              Math.round(maxSpeed * strength)
            );
        } else if (
          lastClientY >
          viewportHeight - edgeSize
        ) {
          const strength =
            Math.min(
              1,
              Math.max(
                0,
                lastClientY -
                  (viewportHeight - edgeSize)
              ) / edgeSize
            );

          scrollAmount =
            Math.max(
              minSpeed,
              Math.round(maxSpeed * strength)
            );
        }

        if (scrollAmount !== 0) {
          // 브라우저별 scrollingElement 차이를 피하기 위해 window 자체를 스크롤합니다.
          window.scrollBy(0, scrollAmount);
        }
      }

      frameId =
        window.requestAnimationFrame(
          scrollLoop
        );
    };

    // capture=true: 후보 카드/티어 영역에서 dragover를 처리해도 먼저 좌표를 받습니다.
    window.addEventListener(
      "dragover",
      updatePointer,
      { capture: true, passive: false }
    );

    window.addEventListener(
      "drag",
      updatePointer,
      true
    );

    frameId =
      window.requestAnimationFrame(
        scrollLoop
      );

    return () => {
      window.removeEventListener(
        "dragover",
        updatePointer,
        true
      );

      window.removeEventListener(
        "drag",
        updatePointer,
        true
      );

      if (frameId !== null) {
        window.cancelAnimationFrame(
          frameId
        );
      }
    };
  }, [draggedItem, isMobile]);


  const handleTierDrop = useCallback((event, tier) => {
    event.preventDefault();
    event.stopPropagation();
    // The ref is set synchronously at dragstart, even before React commits state.
    const files = event.dataTransfer?.files;
    if (files?.length) {
      addLocalFiles(files, tier);
      return;
    }
    const item = draggedItemRef.current || draggedItem;
    if (!item) return;
    moveItemToTier(item, tier, tierDropPosition(event));
    handleDragEndItem();
  }, [addLocalFiles, draggedItem, moveItemToTier, handleDragEndItem]);


  const handleUnrankedDrop = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();
    const files = event.dataTransfer?.files;
    if (files?.length) {
      addLocalFiles(files);
      return;
    }
    const item = draggedItemRef.current || draggedItem;
    if (!item) return;
    returnToUnranked(item);
    handleDragEndItem();
  }, [addLocalFiles, draggedItem, returnToUnranked, handleDragEndItem]);


  const handleMobilePlacement =
    useCallback(
      (action) => {
        const item = selectedMobileItem;
        if (!item) {
          return;
        }

        if (TIERS.includes(action)) {
          moveItemToTier(item, action);
          setSelectedMobileItem(null);
          return;
        }

        if (action === "UNRANKED") {
          returnToUnranked(item);
          setSelectedMobileItem(null);
        }
      },
      [
        selectedMobileItem,
        moveItemToTier,
        returnToUnranked,
      ]
    );


  const renderMobilePlacementPanel =
    useCallback(
      (styleOverride = {}) => {
        if (!selectedMobileItem) {
          return null;
        }

        return (
          <div
            style={{
              padding: 12,
              border: "1px solid #dde2ea",
              borderRadius: 12,
              background: "#ffffff",
              textAlign: "center",
              ...styleOverride,
            }}
          >
            <div
              style={{
                marginBottom: 9,
                color: "#202534",
                fontSize: 19,
                fontWeight: 900,
              }}
            >
              {text.mobileSelectGuide}: {selectedMobileItem.name || text.untitledCandidate}
            </div>

            <div
              style={{
                display: "flex",
                gap: 10,
                justifyContent: "center",
                flexWrap: "wrap",
              }}
            >
              {activeTierRows.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => handleMobilePlacement(tier)}
                  style={{
                    minWidth: 60,
                    height: 50,
                    borderRadius: 8,
                    border: `1px solid ${TIER_COLORS[tier]}`,
                    background: "#ffffff",
                    color: "#202534",
                    fontWeight: 900,
                    fontSize: 19,
                  }}
                >
                  {tier}
                </button>
              ))}

              {placedKeys.has(selectedMobileItem._tierKey) && (
                <button
                  type="button"
                  onClick={() => handleMobilePlacement("UNRANKED")}
                  style={{
                    height: 50,
                    padding: "0 10px",
                    borderRadius: 8,
                    border: "1px solid #dde2ea",
                    background: "#ffffff",
                    color: "#202534",
                    fontWeight: 900,
                    fontSize: 19,
                  }}
                >
                  {text.moveUnranked}
                </button>
              )}
            </div>
          </div>
        );
      },
      [
        isMobile,
        selectedMobileItem,
        text,
        handleMobilePlacement,
        placedKeys,
        activeTierRows,
      ]
    );


  const saveDraft =
    useCallback(async () => {
      if (typeof window === "undefined") return;

      try {
        const draftFileMap = new Map();

        const collectLocalFile = (item) => {
          if (
            !item ||
            item?._source !== "local" ||
            !item?._tierKey ||
            !(item.file instanceof Blob)
          ) {
            return;
          }

          draftFileMap.set(String(item._tierKey), item.file);
        };

        (localCandidates || []).forEach(collectLocalFile);
        TIERS.forEach((tier) => {
          (tierItems[tier] || []).forEach(collectLocalFile);
        });
        collectLocalFile(onePick);

        // 직접 업로드한 File/Blob은 IndexedDB에 별도 저장합니다.
        await saveTierDraftFiles(
          Array.from(draftFileMap.entries()).map(([tierKey, file]) => ({
            tierKey,
            file,
          }))
        );

        const serializeItem = (item) => {
          if (!item) return null;

          const { file, ...safeItem } = item;
          void file;

          // blob: URL은 브라우저 세션용 주소라 저장하지 않습니다.
          // 대신 _tierKey를 남겨 IndexedDB의 실제 File과 다시 연결합니다.
          if (
            item?._source === "local" ||
            String(item?.image || "").startsWith("blob:")
          ) {
            return {
              ...safeItem,
              image: "",
              _source: "local",
              _draftLocal: true,
            };
          }

          return safeItem;
        };

        const draft = {
          version: 2,
          savedAt: Date.now(),
          title: tierListTitle,
          originalContentLanguage,
          presetTitleOverride,
          description: tierListDescription,
          descriptionTranslations: tierListDescription.trim() === loadedDescriptionRef.current ? descriptionTranslationsRef.current : {},
          titleTranslations,
          titleTranslationLanguages,
          category: selectedCategory,
          tierLabels: {
            ...tierLabels,
            _tags: normalizeTags(tierLabels?._tags),
          },
          sourceWorldcupId: sourceWorldcupId || null,
          customPresetName: customPresetName || "",
          localOnlyMode: Boolean(localOnlyMode),
          tierItems: Object.fromEntries(
            TIERS.map((tier) => [
              tier,
              (tierItems[tier] || []).map(serializeItem).filter(Boolean),
            ])
          ),
          onePick: serializeItem(onePick),
          localCandidates: (localCandidates || [])
            .map(serializeItem)
            .filter(Boolean),
        };

        localStorage.setItem(
          TIER_DRAFT_STORAGE_KEY,
          JSON.stringify(draft)
        );

        setDraftMessage(t("tierListMakerUi.draftSaved"));
        window.setTimeout(() => setDraftMessage(""), 2200);
      } catch (error) {
        console.error("티어표 임시저장 실패:", error);
        setDraftMessage(t("tierListMakerUi.draftSaveFailed"));
      }
    }, [
      tierListTitle,
      originalContentLanguage,
      presetTitleOverride,
      tierListDescription,
      titleTranslations,
      titleTranslationLanguages,
      selectedCategory,
      tierLabels,
      sourceWorldcupId,
      customPresetName,
      localOnlyMode,
      tierItems,
      onePick,
      localCandidates,
      t,
    ]);


  const loadDraft =
    useCallback(async () => {
      if (typeof window === "undefined") return;

      try {
        const raw = localStorage.getItem(TIER_DRAFT_STORAGE_KEY);

        if (!raw) {
          setDraftMessage(t("tierListMakerUi.draftMissing"));
          window.setTimeout(() => setDraftMessage(""), 2200);
          return;
        }

        const draft = JSON.parse(raw);
        const storedFiles = await loadTierDraftFiles().catch((error) => {
          console.warn("임시저장 이미지 IndexedDB 읽기 실패:", error);
          return [];
        });

        const fileMap = new Map(
          storedFiles
            .filter((entry) => entry?.tierKey && entry?.file instanceof Blob)
            .map((entry) => [String(entry.tierKey), entry.file])
        );

        const restoredItemMap = new Map();

        const restoreItem = (item) => {
          if (!item) return null;

          const key = String(item?._tierKey || "");
          const isLocalDraftItem =
            item?._source === "local" ||
            item?._draftLocal === true ||
            String(item?.image || "").startsWith("blob:");

          if (!isLocalDraftItem) {
            return item;
          }

          if (key && restoredItemMap.has(key)) {
            return restoredItemMap.get(key);
          }

          const file = key ? fileMap.get(key) : null;
          if (!file) {
            // 예전(version 1) 임시저장은 로컬 이미지를 저장하지 않았으므로
            // 파일이 없는 항목은 깨진 카드 대신 제외합니다.
            return null;
          }

          const url = URL.createObjectURL(file);
          localUrlsRef.current.add(url);

          const restored = {
            ...item,
            image: url,
            file,
            _source: "local",
          };
          delete restored._draftLocal;

          if (key) {
            restoredItemMap.set(key, restored);
          }

          return restored;
        };

        // localCandidates보다 티어/원픽에만 남은 로컬 후보가 있어도 복원되도록
        // 먼저 모든 저장 항목을 한 번 훑어 동일 _tierKey의 객체/URL을 재사용합니다.
        const allDraftItems = [
          ...(Array.isArray(draft?.localCandidates) ? draft.localCandidates : []),
          ...TIERS.flatMap((tier) =>
            Array.isArray(draft?.tierItems?.[tier]) ? draft.tierItems[tier] : []
          ),
          draft?.onePick || null,
        ].filter(Boolean);
        allDraftItems.forEach(restoreItem);

        setOriginalContentLanguage(draft?.title?.trim() ? resolveOriginalContentLanguage({
          title: draft?.title,
          title_translations: draft?.titleTranslations,
          tier_labels: draft?.tierLabels,
          original_language: draft?.originalContentLanguage,
        }) : null);
        setTierListTitle(draft?.title || "");
        setPresetTitleOverride(draft?.presetTitleOverride || null);
        hydrateDescription({ description: draft?.description || "", description_translations: draft?.descriptionTranslations || {} });
        const draftTitleTranslations = readTranslationMap(draft?.titleTranslations);
        setTitleTranslations(draftTitleTranslations);
        setTitleTranslationLanguages(
          Array.isArray(draft?.titleTranslationLanguages)
            ? draft.titleTranslationLanguages.filter((code) =>
                TITLE_TRANSLATION_LANGUAGES.some((item) => item.code === code)
              )
            : Object.keys(draftTitleTranslations)
        );
        setSelectedCategory(
          normalizeTierCategory(draft?.category)
        );
        setTierLabels({
          ...DEFAULT_TIER_LABELS,
          ...(draft?.tierLabels || {}),
          _tags: normalizeTags(draft?.tierLabels?._tags),
        });
        setSourceWorldcupId(draft?.sourceWorldcupId || null);
        setCustomPresetName(draft?.customPresetName || "");
        setLocalOnlyMode(Boolean(draft?.localOnlyMode));

        const nextTiers = createEmptyTiers();
        TIERS.forEach((tier) => {
          nextTiers[tier] = Array.isArray(draft?.tierItems?.[tier])
            ? draft.tierItems[tier].map(restoreItem).filter(Boolean)
            : [];
        });
        setTierItems(nextTiers);
        setOnePick(restoreItem(draft?.onePick || null));

        const restoredLocalCandidates = Array.isArray(draft?.localCandidates)
          ? draft.localCandidates.map(restoreItem).filter(Boolean)
          : [];

        // 혹시 로컬 후보가 티어에만 저장되어 있던 경우도 미분류로 돌아올 수 있게 보존합니다.
        const candidateMap = new Map(
          restoredLocalCandidates.map((item) => [String(item._tierKey), item])
        );
        restoredItemMap.forEach((item, key) => {
          if (!candidateMap.has(key)) {
            candidateMap.set(key, item);
          }
        });

        setLocalCandidates(Array.from(candidateMap.values()));
        setSelectedMobileItem(null);
        setSearchKeyword("");
        setSaveError("");

        setDraftMessage(t("tierListMakerUi.draftLoaded"));
        window.setTimeout(() => setDraftMessage(""), 2200);
      } catch (error) {
        console.error("티어표 임시저장 불러오기 실패:", error);
        setDraftMessage(t("tierListMakerUi.draftLoadFailed"));
      }
    }, [t]);


  const resetRanking =
    useCallback(
      () => {
        if (
          typeof window !== "undefined" &&
          !window.confirm(
            text.resetConfirm
          )
        ) {
          return;
        }

        setTierItems(
          createEmptyTiers()
        );

        setOnePick(null);
        setSelectedMobileItem(null);
      },
      [text.resetConfirm]
    );


  const backToSourceSelection =
    useCallback(
      () => {
        setTierItems(
          createEmptyTiers()
        );

        setSearchKeyword("");
        setLocalOnlyMode(false);
        setOnePick(null);
        setSelectedMobileItem(null);
        setVisibleCandidatePages(1);

        // 소스 변경 시 기존 월드컵 후보가 다음 월드컵과 섞이지 않게 제거합니다.
        // 사용자가 직접 올린 이미지만 유지합니다.
        setLocalCandidates((prev) =>
          prev.filter(
            (item) =>
              item?._source === "local" ||
              item?.source === "local"
          )
        );

        setSourceWorldcupId(null);
        setCustomPresetName("");
        setTierLabels(prev => ({ ...prev, _candidateNames: {} }));
        setSelectedCategory("other");

        // 제목/번역 제목/태그/티어명은 프리셋을 다시 고르는 동안 유지합니다.

        // 수정 중에는 ?edit=... 를 유지해야 editingTierListId가 끊기지 않습니다.
        if (editTierListId) {
          return;
        }

        navigate(
          `/${lang}/tier-list/create`
        );
      },
      [
        editTierListId,
        navigate,
        lang,
      ]
    );


  const selectSourceWorldcup =
    useCallback(
      (cup) => {
        if (!cup?.id) {
          return;
        }

        const nextId = String(cup.id);
        const currentId =
          sourceWorldcupId != null
            ? String(sourceWorldcupId)
            : "";

        if (currentId === nextId) {
          return;
        }

        // 원본 월드컵을 A -> B로 바꾸면 A의 티어 배치와
        // A에서 따라온 후보를 남기지 않습니다.
        setTierItems(createEmptyTiers());
        setOnePick(null);
        setSearchKeyword("");
        setSelectedMobileItem(null);
        setVisibleCandidatePages(1);

        // 저장된 직접 업로드 이미지만 유지합니다.
        // 이전 월드컵 후보/가져온 후보는 새 소스와 섞이지 않게 제거합니다.
        setLocalCandidates((prev) =>
          prev.filter(
            (item) =>
              item?._source === "local" ||
              item?.source === "local"
          )
        );

        setTierLabels(prev => ({ ...prev, _candidateNames: {} }));
        setSourceWorldcupId(cup.id);
        setCustomPresetName("");
        setLocalOnlyMode(false);
        setSelectedCategory(
          normalizeTierCategory(cup?.category)
        );

        // 수정 중에는 ?edit=... 를 없애면 안 됩니다.
        // URL은 유지하고 원본 월드컵 상태만 교체합니다.
        if (editTierListId) {
          return;
        }

        navigate(
          `/${lang}/tier-list/create/${cup.id}`
        );
      },
      [
        sourceWorldcupId,
        editTierListId,
        navigate,
        lang,
      ]
    );


  const uploadLocalCandidate =
    useCallback(
      async (item, tierListId) => {
        if (
          item._source !== "local" ||
          !item.file
        ) {
          return item;
        }

        const normalizedFile =
          await normalizeImageFile(
            item.file
          );

        const random =
          crypto.randomUUID?.() ||
          `${Date.now()}-${Math.random()
            .toString(36)
            .slice(2)}`;

        const filePath =
          `${tierListId}/${random}.${normalizedFile.type === "video/mp4" ? "mp4" : normalizedFile.type === "image/gif" ? "gif" : "webp"}`;

        const { error: uploadError } =
          await supabase.storage
            .from("tier-list-images")
            .upload(
              filePath,
              normalizedFile,
              {
                cacheControl: "31536000",
                upsert: false,
                contentType: normalizedFile.type,
              }
            );

        if (uploadError) {
          throw uploadError;
        }

        const { data: publicUrlData } =
          supabase.storage
            .from("tier-list-images")
            .getPublicUrl(filePath);

        const publicUrl =
          publicUrlData?.publicUrl;

        if (!publicUrl) {
          throw new Error(
            "Uploaded image URL is unavailable"
          );
        }

        return {
          ...item,
          image: publicUrl,
          file: normalizedFile,
          _uploadedPath: filePath,
        };
      },
      []
    );

  const saveTierList =
    useCallback(
      async () => {
        if (saving) {
          return;
        }


        setSaveError("");


        let cleanTitle = isPresetEntry ? editablePresetTitle : tierListTitle.trim();
        const titleLanguage = isPresetEntry
          ? (customPresetTitle ? presetTitleOverride.lang : lang)
          : originalContentLanguage;

        const cleanTitleTranslations = Object.fromEntries(
          Object.entries((isPresetEntry
            ? (customPresetTitle ? null : presetTitleTranslations)
            : titleTranslations) || {})
            .map(([code, value]) => [code, String(value || "").trim()])
            .filter(([, value]) => value)
        );


        cleanTitleTranslations[titleLanguage] = cleanTitle;

        if (!cleanTitle) {
          setSaveError(
            text.enterTitle
          );

          return;
        }


        if (
          allCandidates.length ===
          0
        ) {
          setSaveError(
            text.addCandidateFirst
          );

          return;
        }


        if (
          placedCount ===
          0
        ) {
          setSaveError(
            text.placeCandidateFirst
          );

          return;
        }


        setSaving(true);
        let guestUploadJob=null;
        try {
          const tierListId =
            editingTierListId ||
            crypto
              .randomUUID
              ?.();


          if (!tierListId) {
            throw new Error(
              t("tierList.maker.idCreateFailed")
            );
          }


          const identity=await getUserOrGuestId();
          const user_id=currentUser&&!currentUser.is_anonymous?identity.user_id:null;
          const guest_id=user_id?null:(identity.guest_id||getOrCreateGuestId());
          const localForSave=[...new Map([...allCandidates,...TIERS.flatMap(tier=>tierItems[tier]||[]),...(onePick?[onePick]:[])].filter(isLocalCandidate).map(item=>[item._tierKey,item])).values()];
          if(!user_id){
            checkGuestPhotos(localForSave);
            if(editingTierListId&&String(guestEditPassword||guestPassword).length<4)throw Error(text.guestPasswordInvalid);
          }

          // Reject incomplete guest details before preparing/uploading candidate data.
          if (!user_id && !editingTierListId) {
            const nickname = guestNickname.trim();
            if (nickname.length < 1 || nickname.length > 20) {
              throw new Error(text.guestNicknameInvalid);
            }
            if (guestPassword.length < 4 || guestPassword.length > 50) {
              throw new Error(text.guestPasswordInvalid);
            }
          }


          const isClone = Boolean(cloneTierListId && !editingTierListId);
          let titleAuthor = "";
          if (isPresetEntry || isClone) {
            let nickname = guestNickname.trim();
            if (user_id) {
              const { data: profile } = await supabase
                .from("public_member_names")
                .select("nickname")
                .eq("id", currentUser.id)
                .maybeSingle();
              nickname = profile?.nickname || currentUser.user_metadata?.nickname || `OnePick-${currentUser.id.slice(0, 6)}`;
            }
            titleAuthor = Array.from(nickname.trim()).slice(0, 30).join("");
          }

          const uploadedCandidateMap =
            new Map();
          if(!user_id){
            const files=localForSave.filter(item=>item.file);
            const blobs=[];for(const item of files)blobs.push(await guestPhotoBlob(item.file,IMAGE_MAX_OUTPUT_BYTES));
            guestUploadJob=await beginGuestImageUpload('tier',blobs);
            if(guestUploadJob)files.forEach((item,index)=>uploadedCandidateMap.set(item._tierKey,{...item,image:guestUploadJob.urls[index]}));
          }



          for (
            const item of
            allCandidates
          ) {
            if (
              item._source === "local" && user_id
            ) {
              const uploaded =
                await uploadLocalCandidate(
                  item,
                  tierListId
                );


              uploadedCandidateMap.set(
                item._tierKey,
                uploaded
              );
            } else if(!uploadedCandidateMap.has(item._tierKey)) {
              uploadedCandidateMap.set(
                item._tierKey,
                item
              );
            }
          }
const candidatesForSaveMap = new Map();

allCandidates.forEach((item) => {
  if (!item?._tierKey) return;

  candidatesForSaveMap.set(
    item._tierKey,
    item
  );
});

TIERS.forEach((tier) => {
  (tierItems[tier] || []).forEach((item) => {
    if (!item?._tierKey) return;

    candidatesForSaveMap.set(
      item._tierKey,
      item
    );
  });
});

if (onePick?._tierKey) {
  candidatesForSaveMap.set(
    onePick._tierKey,
    onePick
  );
}

const candidatesForSave =
  Array.from(
    candidatesForSaveMap.values()
  );

const finalCandidates =
  candidatesForSave.map(
              (item) => {
                const finalItem =
                  uploadedCandidateMap.get(
                    item._tierKey
                  ) ||
                  item;


                return {
                  id:
                    String(
                      finalItem.id
                    ),

                  name:
                    finalItem.name ||
                    "",

                  image:
                    finalItem.image ||
                    "",

                  source:
                    finalItem.source ||
                    finalItem._source ||
                    "worldcup",
                };
              }
            );


          const finalTiers =
            Object.fromEntries(
              TIERS.map(
                (tier) => [
                  tier,

                  tierItems[
                    tier
                  ].map(
                    (item) => {
                      const finalItem =
                        uploadedCandidateMap.get(
                          item._tierKey
                        ) ||
                        item;


                      return String(
                        finalItem.id
                      );
                    }
                  ),
                ]
              )
            );


          const finalOnePick =
            onePick
              ? uploadedCandidateMap.get(
                  onePick._tierKey
                ) ||
                onePick
              : null;


          finalTiers.ONE_PICK =
            finalOnePick
              ? String(
                  finalOnePick.id
                )
              : null;


          const cleanDescription = tierListDescription.trim();
          const cleanDescriptionTranslations = cleanDescription === loadedDescriptionRef.current
            ? descriptionTranslationsRef.current : {};

          const savedTierLabels = {
            ...tierLabels,
            ...(titleAuthor ? { _titleAuthor: titleAuthor } : {}),
            ...(isPresetEntry ? { _presetTitleTranslationsSaved: true } : {}),
            _description: cleanDescription,
            _descriptionTranslations: cleanDescriptionTranslations,
            _tags: normalizeTags(tierLabels._tags),
            _sourcePresetName: sourceWorldcupId
              ? String(sourcePresetName || "").trim()
              : customPresetName.trim(),
            // source_worldcup_id와 같은 값을 메타에도 보관합니다.
            // 게스트 수정 RPC가 DB 컬럼을 직접 갱신하지 못하는 경우에도
            // 다음 수정 진입에서 최신 소스를 정확히 복원할 수 있습니다.
            _sourceWorldcupId: sourceWorldcupId || null,
            // 게스트 RPC가 title_translations 컬럼을 직접 받지 않는 배포에서도
            // 수정 화면에서 번역 제목을 잃지 않도록 메타에 함께 보관합니다.
            _titleTranslations: cleanTitleTranslations,
            _customPublicTitle: customPresetTitle || (editingTierListId && tierLabels?._customPublicTitle) || (!isPresetEntry && (fromSourceCandidates || fromWorldcupSearch) && cleanTitle !== sourceAutoTitleRef.current?.title)
              ? cleanTitle
              : null,
            // 제목이 처음 작성된 언어를 별도 DB 컬럼 없이 tier_labels 메타에 보관합니다.
            // 헤더 언어를 바꿔도 이 값은 바뀌지 않습니다.
            _originalLanguage:
              isPresetEntry ? titleLanguage : (tierLabels?._originalLanguage || titleLanguage || lang),
          };


          let data;
          let error;


if (editingTierListId) {
  if (currentUser) {
    const result =
      await supabase
        .from("tier_lists")
        .update({
          title: cleanTitle,
          description: cleanDescription,
          description_translations: cleanDescriptionTranslations,
          title_translations: cleanTitleTranslations,
          source_worldcup_id:
            sourceWorldcupId || null,
          category: selectedCategory,
          tier_labels: savedTierLabels,
          tiers: finalTiers,
          candidates: finalCandidates,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingTierListId)
        .eq("user_id", currentUser.id)
        .select("id")
        .single();

    data = result.data;
    error = result.error;
  } else {
    const editPassword =
      guestEditPassword ||
      guestPassword;

    if (
      editPassword.length < 4 ||
      editPassword.length > 50
    ) {
      throw new Error(
        text.guestPasswordInvalid
      );
    }



    const result =
      await supabase.rpc(
        "update_guest_tier_list",
        {
          p_tier_list_id:
            editingTierListId,
          p_password:
            editPassword,
          p_title:
            cleanTitle,
          p_title_translations: cleanTitleTranslations,
          p_category:
            selectedCategory,
          p_tier_labels:
            savedTierLabels,
          p_tiers:
            finalTiers,
          p_candidates:
            finalCandidates,
        }
      );

    data = {
      id: editingTierListId,
    };
    error = result.error;
  }
} else {
  const baseTitles = { ...cleanTitleTranslations };
  const createTierList = async (disambiguator = "") => {
    if (titleAuthor) {
      // Start each retry from the editable bases, never from a previous attempt.
      for (const code of isClone ? Object.keys(baseTitles) : [titleLanguage]) {
        cleanTitleTranslations[code] = authoredTierTitle(baseTitles[code], titleAuthor, disambiguator);
      }
      cleanTitle = cleanTitleTranslations[titleLanguage];
      if (customPresetTitle) savedTierLabels._customPublicTitle = cleanTitle;
    }
    if (currentUser) {
      return supabase
        .from("tier_lists")
        .insert([
          {
            id: tierListId,
            user_id: currentUser.id,
            guest_id: null,
            guest_nickname: null,
            title: cleanTitle,
            description: cleanDescription,
            description_translations: cleanDescriptionTranslations,
            title_translations: cleanTitleTranslations,
            source_worldcup_id:
              sourceWorldcupId || null,
            category: selectedCategory,
            tier_labels: savedTierLabels,
            tiers: finalTiers,
            candidates: finalCandidates,
          },
        ])
        .select("id")
        .single();
    }

    const cleanNickname =
      guestNickname.trim();

    if (
      cleanNickname.length < 1 ||
      cleanNickname.length > 20
    ) {
      throw new Error(
        text.guestNicknameInvalid
      );
    }

    if (
      guestPassword.length < 4 ||
      guestPassword.length > 50
    ) {
      throw new Error(
        text.guestPasswordInvalid
      );
    }



    const {
      data: guestCreatedId,
      error: guestCreateError,
    } = await supabase.rpc(
      "create_guest_tier_list",
      {
        p_guest_id: guest_id || null,
        p_guest_nickname:
          cleanNickname,
        p_password: guestPassword,
        p_title: cleanTitle,
        p_title_translations: cleanTitleTranslations,
        p_source_worldcup_id:
          sourceWorldcupId || null,
        p_category:
          selectedCategory,
        p_tier_labels: savedTierLabels,
        p_tiers: finalTiers,
        p_candidates:
          finalCandidates,
      }
    );

    return { data: { id: guestCreatedId }, error: guestCreateError };
  };

  ({ data, error } = await createTierList());
  if (titleAuthor && isDuplicateTitle(error)) {
    // Only a real collision needs a discriminator. Keep the author last.
    ({ data, error } = await createTierList(" (2)"));
    if (isDuplicateTitle(error)) {
      ({ data, error } = await createTierList(` (${tierListId.slice(0, 8)})`));
    }
  }
}
          if (error) {
            throw error;
          }


          try {
            sessionStorage.removeItem(
              CLONE_STORAGE_KEY
            );

            sessionStorage.removeItem(
              EDIT_STORAGE_KEY
            );

            sessionStorage.removeItem(
              TIER_BUILDER_UI_STORAGE_KEY
            );
          } catch {}


          const savedId =
            data?.id ||
            tierListId;


          await completeGuestImageUpload(guestUploadJob);
          navigate(
            `/${lang}/tier-list/${savedId}`
          );
        } catch (error) {
          await cancelGuestImageUpload(guestUploadJob);
          const guestText=guestUploadCopy[lang]||guestUploadCopy.en;
          if(/^GUEST_/.test(error?.message||''))error=new Error(error.message==='GUEST_UPLOAD_RATE'?guestText.rate:/^GUEST_IMAGE/.test(error.message)?guestText.type:guestText.failed);
          console.error(
            "티어표 등록 실패:",
            error
          );


          setSaveError(
            `${text.saveFailed}: ${
              error?.message ||
              text.unknownError
            }`
          );
        } finally {
          setSaving(false);
        }
      },
[
  saving,
  tierListTitle,
  isPresetEntry,
  cloneTierListId,
  fromSourceCandidates,
  fromWorldcupSearch,
  editablePresetTitle,
  customPresetTitle,
  presetTitleOverride,
  presetTitleTranslations,
  originalContentLanguage,
  sourcePresetName,
  tierListDescription,
  titleTranslations,
  lang,
  text,
  allCandidates,
  placedCount,
  uploadLocalCandidate,
  tierItems,
  selectedCup,
  sourceWorldcupId,
  customPresetName,
  editingTierListId,
  onePick,
  selectedCategory,
  tierLabels,
  editorText.signInToPublish,
  navigate,
  currentUser,
  guestNickname,
  guestPassword,
  guestEditPassword,
  t,
]
    );



  const privateMode = queryParams.has("clone") || queryParams.has("edit");
  const sourceEntry = Boolean(id && !privateMode && selectedCup && String(selectedCup.id) === String(id));
  const seoLanguage = routeLanguage || lang;
  const publicPreset = !embedded && sourceEntry && isPresetEntry && !fromSourceCandidates;
  const {title: seoTitle, description: seoDescription, presetNav} = useMemo(() => {
    if (!sourceEntry) return makerMetadata.tierMakerMetadata(null, seoLanguage);
    const preset = presetMetadata.find(row => String(row.id) === String(id));
    const isPublic = selectedCup.is_tier_preset ?? preset?.is_tier_preset;
    const seoCup = {
      ...selectedCup,
      is_tier_preset: isPublic,
      tier_preset_title_translations: preset?.tier_preset_title_translations ?? selectedCup.tier_preset_title_translations,
      intro_sources: isPublic && presetIntro?.id === id ? presetIntro.sources : [],
    };
    return {
      ...makerMetadata.tierMakerMetadata(seoCup, seoLanguage),
      presetNav: publicPreset ? makerMetadata.tierPresetNavigation(seoCup, seoLanguage, "https://www.onepickgame.com") : null,
    };
  }, [id, sourceEntry, selectedCup, presetMetadata, presetIntro, seoLanguage, publicPreset]);

      /* =========================
     id 로딩
     ========================= */


  const importSeo = !embedded && id && fromSourceCandidates ? (
    <Seo lang={seoLanguage} slug={privateMode ? "tier-list/create" : `tier-list/create/${id}`}
      title={seoTitle} description={seoDescription} indexable={false} />
  ) : null;

  function requestPublish() {
    if (!authReady || saving) return;
    if (embedded && !currentUser) {
      setSaveError("");
      guestPublishDialogRef.current?.showModal();
      return;
    }
    saveTierList();
  }

 if (
  id &&
  !selectedCup &&
  (!selectedCupResolved || selectedCupLoading) &&
  !selectedCupError
) {
  return (
    <>
      {importSeo}

      <div
      style={{
        width: "100%",
        minHeight: "100vh",
        background: "transparent",
        color: "#202534",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: isMobile
            ? 430
            : 1480,

          margin: "0 auto",

          padding: isMobile
            ? "20px 10px"
            : "22px",

          boxSizing: "border-box",
        }}
      >



        <div
          style={{
            width: "fit-content",
            maxWidth: "calc(100% - 20px)",
            margin: isMobile
              ? "20px auto 0"
              : "24px auto 0",
            padding: isMobile
              ? "14px 18px"
              : "16px 22px",
            border:
              "1px solid #dde2ea",
            borderRadius: 12,
            background: "#ffffff",
            boxShadow: "0 4px 16px rgba(25,32,52,0.07)",
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            boxSizing: "border-box",
            textAlign: "center",
          }}
        >
          <div
            style={{
              fontSize: isMobile
                ? 19
                : 22,

              fontWeight: 900,

              color: "#202534",
            }}
          >
            {text.loadingWorldcup}
          </div>

          <div
            style={{
              width: 34,
              height: 34,

              borderRadius: "50%",

              border:
                "3px solid #dde2ea",

              borderTopColor:
                "#19bfff",

              animation:
                "tierLoadingSpin 0.8s linear infinite",
            }}
          />

          <style>
            {`
              @keyframes tierLoadingSpin {
                from {
                  transform: rotate(0deg);
                }

                to {
                  transform: rotate(360deg);
                }
              }
            `}
          </style>
        </div>
      </div>
    </div>
    </>
  );
}




  if (
    id &&
    !selectedCup &&
    selectedCupResolved &&
    !selectedCupLoading
  ) {
    return (
      <>
        {importSeo || (missingPresetId===id&&<Seo
          lang={lang}
          slug="tier-list/create"
          title={seoTitle}
          description={seoDescription}
          indexable={false}
        />)}
        <div
          style={{
            minHeight: "65vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            boxSizing: "border-box",
            color: "#202534",
          }}
        >
          <div
            style={{
              width: "min(520px, 100%)",
              padding: isMobile ? 22 : 30,
              borderRadius: 16,
              border: "1px solid #dde2ea",
              background: "#ffffff",
              textAlign: "center",
              boxShadow: "0 4px 16px rgba(25,32,52,0.07)",
            }}
          >
            <div style={{ fontSize: isMobile ? 22 : 26, fontWeight: 900 }}>
              {selectedCupError || t("not_found")}
            </div>
            <div
              style={{
                marginTop: 10,
                color: "#5542b8",
                fontSize: isMobile ? 15 : 17,
                lineHeight: 1.6,
              }}
            >
              {t("error_no_data")}
            </div>
            <div
              style={{
                marginTop: 20,
                display: "flex",
                justifyContent: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  padding: "10px 16px",
                  borderRadius: 9,
                  border: "1px solid #dde2ea",
                  background: "#ffffff",
                  color: "#202534",
                  fontWeight: 900,
                  cursor: "pointer",
                }}
              >
                {t("retry")}
              </button>
              <NavigationLink

                to={`/${lang}/tier-list/create`} appearance="button"
                style={{
                  padding: "10px 16px",
                  borderRadius: 9,
                  border: "1px solid #19bfff",
                  background: "#6650d8",
                  color: "#ffffff",
                  fontWeight: 900,
                  cursor: "pointer",
                }}
              >
                {text.changeSource}
              </NavigationLink>
            </div>
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      {!embedded && <Seo
        lang={seoLanguage}
        slug={sourceEntry ? `tier-list/create/${id}` : "tier-list/create"}
        title={seoTitle}
        description={seoDescription}
        image={presetNav?.image}
        indexable={!privateMode && (!id || (isPresetEntry && !fromSourceCandidates))}
      />}
    <div
      style={{
        width:
          "100%",

        minHeight:
          embedded ? undefined : "100vh",

        background:
          "transparent",

        color:
          "#202534",
      }}
    >
      <div
        style={{
          width:
            "100%",

          maxWidth:
            isMobile
              ? 430
              : 1480,

          margin:
            "0 auto",

          padding: embedded ? (isMobile ? "0 10px 12px" : "0 22px 16px") : (isMobile ? "20px 10px" : "22px"),

          boxSizing:
            "border-box",
        }}
      >



        {!embedded && (
        <div
          style={{
            width: "fit-content",
            maxWidth: isMobile ? "100%" : 820,
            margin: isMobile
              ? "16px auto 0"
              : "20px auto 0",
            padding: isMobile
              ? "14px 16px"
              : "16px 24px",
            boxSizing: "border-box",
            border: "1px solid #dde2ea",
            borderRadius: 14,
            background: "#ffffff",
            backdropFilter: "blur(3px)",
            textAlign: "center",
          }}
        >
          {presetNav && <>
            <nav style={{marginBottom:8,overflowWrap:"anywhere"}}>
              {presetNav.links.map((link,index)=><React.Fragment key={link.href}>
                {index>0 && <span aria-hidden="true"> · </span>}
                <Link to={link.href}>{link.name}</Link>
              </React.Fragment>)}
            </nav>
            <script type="application/ld+json" dangerouslySetInnerHTML={{__html:presetNav.json}}/>
          </>}
          <h1
            style={{
              margin:
                0,

              fontSize:
                isMobile
                  ? 29
                  : 40,

              fontWeight:
                900,
            }}
          >
            {isPresetEntry ? (
              editingPresetTitle?.id === id ? (
                <input
                  autoFocus
                  aria-label={text.titlePlaceholder}
                  maxLength={80}
                  value={editingPresetTitle.value}
                  onFocus={(event) => event.target.select()}
                  onChange={(event) => setEditingPresetTitle({ id, value: event.target.value })}
                  onBlur={finishPresetTitleEdit}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return;
                    if (event.key === "Enter") event.currentTarget.blur();
                    if (event.key === "Escape") setEditingPresetTitle(null);
                  }}
                  style={{ width: "min(100%, 740px)", boxSizing: "border-box", font: "inherit", textAlign: "center", border: "2px solid #6650d8", borderRadius: 8, padding: "4px 10px" }}
                />
              ) : (
                <button
                  type="button"
                  title={text.titlePlaceholder}
                  onClick={() => setEditingPresetTitle({ id, value: editablePresetTitle })}
                  style={{ font: "inherit", color: "inherit", background: "transparent", border: 0, padding: 0, cursor: "pointer", overflowWrap: "anywhere" }}
                >
                  {editablePresetTitle} <span aria-hidden="true" style={{ fontSize: "0.55em", verticalAlign: "middle" }}>✎</span>
                </button>
              )
            ) : <>📊 {text.pageTitle}</>}
          </h1>


          <div
            style={{
              marginTop:
                10,

              color:
                "#5542b8",

              fontSize:
                isMobile
                  ? 16
                  : 19,

              fontWeight:
                700,
            }}
          >
            {isPresetEntry ? (publicPreset ? seoDescription : presetDescription) : (isBuilderMode ? text.builderDesc : text.sourceDesc)}
          </div>
        </div>
        )}




        {/* =================================================
            소스 선택 화면
            ================================================= */}

        {!isBuilderMode ? (
          <>
            {/* 직접 이미지 업로드 */}

            <div
              onDragOver={(
                e
              ) => {
                e.preventDefault();

                setFileDragOver(
                  true
                );
              }}
              onDragLeave={() => {
                setFileDragOver(
                  false
                );
              }}
              onDrop={(
                e
              ) => {
                e.preventDefault();

                setFileDragOver(
                  false
                );


                addLocalFiles(
                  e.dataTransfer
                    .files
                );
              }}
              style={{
                marginTop:
                  28,

                padding:
                  isMobile
                    ? "26px 16px"
                    : "34px 24px",

                borderRadius:
                  14,

                border:
                  fileDragOver
                    ? "2px solid #19bfff"
                    : "1px dashed #dde2ea",

                background:
                  fileDragOver
                    ? "#6650d8"
                    : "#ffffff",

                textAlign:
                  "center",
              }}
            >
              <div
                style={{
                  fontSize:
                    isMobile
                      ? 38
                      : 50,
                }}
              >
                📁
              </div>


              <div
                style={{
                  marginTop:
                    8,

                  fontSize:
                    isMobile
                      ? 20
                      : 24,

                  fontWeight:
                    900,
                }}
              >
                {text.uploadTitle}
              </div>


              <div
                style={{
                  marginTop:
                    6,

                  color:
                    "#5542b8",

                  fontSize:
                    isMobile
                      ? 15
                      : 17,

                  fontWeight:
                    700,
                }}
              >
                {text.uploadDesc}
              </div>


              <button
                type="button"
                onClick={() =>
                  fileInputRef
                    .current
                    ?.click()
                }
                style={{
                  marginTop:
                    16,

                  padding:
                    "11px 22px",

                  borderRadius:
                    9,

                  border:
                    "1px solid #19bfff",

                  background:
                    "#6650d8",

                  color:
                    "#ffffff",

                  cursor:
                    "pointer",

                  fontWeight:
                    900,
                }}
              >
                ＋{" "}
                {text.chooseImages}
                <small style={{ display: "block", fontSize: 15, textAlign: "center" }}>GIF: Max 20MB → 8MB / MP4: Max 8MB</small>
              </button>


              <input
                ref={
                  fileInputRef
                }
                type="file"
                accept="image/*,.mp4,video/mp4"
                multiple
                onChange={(
                  e
                ) => {
                  addLocalFiles(
                    e.target.files
                  );

                  e.target.value =
                    "";
                }}
                style={{
                  display:
                    "none",
                }}
              />
            </div>


        <div style={{ ...creatorWarningStyle, maxWidth: isMobile ? "100%" : 820, margin: "14px auto 18px", boxSizing: "border-box", textAlign: "center" }}>
          ⚠️ {getCreatorSafetyCopy(lang).warning}
        </div>

            {/* OR */}

            <div
              style={{
                margin:
                  "32px 0 15px",

                display:
                  "flex",

                alignItems:
                  "center",

                gap:
                  12,

                color:
                  "#5542b8",
              }}
            >
              <div
                style={{
                  flex:
                    1,

                  height:
                    1,

                  background:
                    "#ffffff",
                }}
              />


              <span
                style={{
                  fontSize:
                    16,

                  fontWeight:
                    900,
                }}
              >
                {text.or}
              </span>


              <div
                style={{
                  flex:
                    1,

                  height:
                    1,

                  background:
                    "#ffffff",
                }}
              />
            </div>


            {/* 기존 이상형 월드컵 */}

            <div
              style={{
                padding:
                  isMobile
                    ? 14
                    : 18,

                border:
                  "1px solid rgba(25,191,255,0.32)",

                borderRadius:
                  14,

                background:
                  "#ffffff",
              }}
            >
              <div
                style={{
                  fontSize:
                    isMobile
                      ? 19
                      : 22,

                  fontWeight:
                    900,

                  color:
                    "#5542b8",

                  textAlign:
                    "center",
                }}
              >
                ⭐{" "}
                {(tierUiCopy[lang] || tierUiCopy.en)[2]}
              </div>


      <div
  style={{
    marginTop: 6,
    color: "#5542b8",
    fontSize: isMobile ? 15 : 17,
    fontWeight: 700,
    lineHeight: 1.5,
    textAlign: "center",
  }}
>
  {text.importWorldcupDesc}
</div>

<div
  style={{
    marginTop: 10,
    color: "#5542b8",
    fontSize: isMobile ? 16 : 18,
    fontWeight: 900,
    lineHeight: 1.5,
    textAlign: "center",
  }}
>
  {text.importGuide}
</div>

<div
  style={{
    marginTop: 2,
    textAlign: "center",
    color: "#5542b8",
    fontSize: isMobile
      ? 24
      : 30,
    lineHeight: 1,
    fontWeight: 900,
  }}
>
  ↓
</div>
            </div>

<div
  style={{
    width: isMobile
      ? "100%"
      : "min(1380px, calc(100vw - 56px))",
    margin: isMobile
      ? "16px auto 0"
      : "20px auto 0",
    padding: isMobile
      ? "16px 12px 20px"
      : "22px 28px 26px",
    boxSizing: "border-box",
    border: "1.5px solid #d9e3f0",
    borderRadius: 16,
    background: "#ffffff",
    boxShadow: "0 8px 24px rgba(32,37,52,0.06)",
  }}
>
<div
  style={{
    marginTop: 0,
    display: "flex",
    justifyContent: "center",
  }}
>
  <input
    type="text"
    value={presetSearch}
    onChange={(e) => {
      setPresetSearch(
        e.target.value
      );

      setPresetVisibleCount(8);
    }}
    placeholder={
      tierSourceSearchLabels[lang] || tierSourceSearchLabels.en
    }
    style={{
      width: isMobile
        ? "100%"
        : 820,

      height: isMobile ? 48 : 52,

      padding: "0 16px",

      boxSizing:
        "border-box",

      borderRadius: 10,

      border:
        "2px solid #ef4444",

      background:
        "#ffffff",

      color: "#202534",

      outline: "none",

      fontSize: isMobile ? 16 : 18,

      fontWeight: 800,

      boxShadow: "0 0 0 3px rgba(239,68,68,0.08)",
    }}
  />
</div>

            {winnerLoading && (
              <div
                style={{
                  marginTop:
                    15,

                  textAlign:
                    "center",

                  color:
                    "#5542b8",

                  fontWeight:
                    800,
                }}
              >
                {text.loadingWinners}
              </div>
            )}


            <div
              style={{
                marginTop: 18,
                display: "grid",
                gridTemplateColumns: isMobile
                  ? "1fr"
                  : "repeat(4, minmax(0, 1fr))",
                gap: isMobile ? 12 : 16,
                width: isMobile
                  ? "100%"
                  : "min(1320px, calc(100vw - 80px))",
                position: isMobile ? "static" : "relative",
                left: isMobile ? "auto" : "50%",
                transform: isMobile ? "none" : "translateX(-50%)",
              }}
            >
           {filteredPresetWorldcups
  .slice(
    0,
    presetVisibleCount
  )
  .map(
                (
                  cup
                ) => {
                  const winner =
                    winnerMap[
                      String(
                        cup.id
                      )
                    ] ||
                    null;


                  const fallback =
                    Array.isArray(
                      cup.data
                    )
                      ? (
                        cup.data.find(
                          (
                            candidate
                          ) =>
                            candidate
                              ?.image
                        ) ||
                        null
                      )
                      : null;


                  const thumbnail = cup.tier_preset_thumbnail_url
                    ? { image: cup.tier_preset_thumbnail_url }
                    : winner || fallback;


                  return (
                    <button
                      key={
                        cup.id
                      }
                      type="button"
                      onClick={() =>
                        selectSourceWorldcup(cup)
                      }
                      style={{
                        padding:
                          0,

                        borderRadius:
                          14,

                        overflow:
                          "hidden",

                        border:
                          "1px solid #dde2ea",

                        background:
                          "#ffffff",

                        color:
                          "#202534",

                        cursor:
                          "pointer",

                        textAlign:
                          "left",
                      }}
                    >
                      <div
                        style={{
                          width:
                            "100%",

                          height:
                            isMobile ? 145 : 180,

                          background:
                            "#ffffff",

                          overflow:
                            "hidden",
                        }}
                      >
                        {thumbnail?.image ? (
                          <MediaRenderer
                            url={
                              thumbnail.image
                            }
                            alt={
                              getTitle(
                                cup
                              )
                            }
                            playable={
                              false
                            }
                            loading="lazy"
                            decoding="async"
                            deferUntilVisible
                            viewportMargin="100px"
                            style={{
                              width:
                                "100%",

                              height:
                                "100%",

                              objectFit:
                                "cover",
                              objectPosition: "center 25%",

                              display:
                                "block",
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width:
                                "100%",

                              height:
                                "100%",

                              display:
                                "flex",

                              alignItems:
                                "center",

                              justifyContent:
                                "center",

                              color:
                                "#607086",

                              fontWeight:
                                800,
                            }}
                          >
                            {text.noImage}
                          </div>
                        )}
                      </div>


                      <div
                        style={{
                          padding:
                            "12px 14px 5px",

                          fontSize:
                            isMobile
                              ? 18
                              : 21,

                          fontWeight:
                            900,
                          lineHeight: 1.35,
                          minHeight: isMobile ? 44 : 52,
                          display: "-webkit-box",
                          WebkitBoxOrient: "vertical",
                          WebkitLineClamp: 2,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {getTitle(
                          cup
                        )}
                      </div>


                      <div
                        style={{
                          padding:
                            "0 14px 13px",

                          color:
                            "#5542b8",

                          fontSize:
                            15,

                          fontWeight:
                            700,
                        }}
                      >
                        {Array.isArray(
                          cup.data
                        )
                          ? cup
                              .data
                              .length
                          : Number(cup.candidate_count || 0)}{" "}

                        {text.candidates}
                      </div>
                    </button>
                  );
                }
              )}
            </div>

            {presetVisibleCount <
  filteredPresetWorldcups.length && (
  <div
    style={{
      marginTop: 18,
      textAlign: "center",
    }}
  >
    <button
      type="button"
      onClick={() =>
        setPresetVisibleCount(
          (prev) => prev + 8
        )
      }
      style={{
        padding: "12px 28px",
        borderRadius: 8,
        border:
          "1px solid #dde2ea",
        background: "#ffffff",
        color: "#202534",
        fontSize: 17,
        fontWeight: 900,
        cursor: "pointer",
      }}
    >
      {text.loadMore}
    </button>

    <div
      style={{
        marginTop: 7,
        color: "#5542b8",
        fontSize: 13,
        fontWeight: 700,
      }}
    >
      {Math.min(
        presetVisibleCount,
        filteredPresetWorldcups.length
      )}
      /
      {
        filteredPresetWorldcups.length
      }
    </div>
  </div>
)}

</div>
          </>
        ) : (
  /* =================================================
             티어 편집
             ================================================= */

          <div
            style={{
              marginTop:
                30,
            }}
          >
            {/* 상단 */}



            {renderMobilePlacementPanel({ marginBottom: 18 })}

            {/* ============================================
                제목 / 태그 / 프리셋 / 카테고리 / 저장 설정
                My One Pick 위에 표시
                ============================================ */}

            <div
              style={{
                width: "100%",
                maxWidth: 980,
                margin: embedded ? "8px auto 12px" : (isMobile ? "18px auto 18px" : "24px auto 20px"),
                padding: isPresetEntry ? 0 : (isMobile ? "16px 14px 12px" : "22px 22px 14px"),
                boxSizing: "border-box",
                borderRadius: 18,
                background: isPresetEntry ? "transparent" : "#f3f4f6",
                border: isPresetEntry ? "none" : "1px solid #d7dce4",
                boxShadow: isPresetEntry ? "none" : "0 4px 16px rgba(25,32,52,0.07)",
                color: "#111827",
              }}
            >
              {!isPresetEntry && <>
              <label htmlFor="tier-original-title" style={{ display: "block", fontWeight: 800, marginBottom: 8 }}>
                {originalTitleLabel(lang, originalContentLanguage)}
              </label>
              <input
                id="tier-original-title"
                value={tierListTitle}
                onChange={(e) => setTierListTitle(e.target.value)}
                placeholder={text.titlePlaceholder}
                maxLength={80}
                style={{
                  width: "100%",
                  height: isMobile ? 48 : 52,
                  marginTop: 0,
                  marginBottom: 14,
                  boxSizing: "border-box",
                  padding: "0 14px",
                  borderRadius: 10,
                  border: "2px solid #7c6bb8",
                  background: "#fff",
                  color: "#111827",
                  fontSize: isMobile ? 18 : 20,
                  fontWeight: 700,
                  outline: "none",
                }}
              />
<details key={`${routeLanguage || lang}:${cloneTierListId || editTierListId || "title-translations"}`} className="tier-other-languages">
                <summary style={{ cursor: "pointer", padding: "12px 14px", border: "2px solid #2563EB", borderRadius: 9, color: "#1D4ED8", background: "#fff", fontWeight: 800 }}>
                  {(tierUiCopy[lang] || tierUiCopy.en)[0]}
                </summary>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  marginTop: -4,
                  marginBottom: 14,
                }}
              >
                {titleTranslationLanguages.filter((code) => code !== originalContentLanguage).map((translationLang) => (
                  <div
                    key={translationLang}
                    style={{
                      display: "grid",
                      gridTemplateColumns: isMobile
                        ? "112px minmax(0,1fr) 42px"
                        : "150px minmax(0,1fr) 52px",
                      gap: 8,
                      alignItems: "center",
                    }}
                  >
                    <select
                      value={translationLang}
                      onChange={(e) =>
                        changeTitleTranslationLanguage(translationLang, e.target.value)
                      }
                      style={{
                        width: "100%",
                        height: 42,
                        borderRadius: 8,
                        border: "1px solid #cbd5e1",
                        background: "#fff",
                        color: "#111827",
                        padding: "0 8px",
                        fontWeight: 800,
                      }}
                    >
                      {TITLE_TRANSLATION_LANGUAGES.map((item) => (
                        <option
                          key={item.code}
                          value={item.code}
                          disabled={
                            item.code === originalContentLanguage ||
                            item.code !== translationLang &&
                            titleTranslationLanguages.includes(item.code)
                          }
                        >
                          {item.label}
                        </option>
                      ))}
                    </select>

                    <input
                      value={titleTranslations[translationLang] || ""}
                      onChange={(e) =>
                        setTitleTranslations((prev) => ({
                          ...prev,
                          [translationLang]: e.target.value,
                        }))
                      }
                      placeholder={titleTranslationCopy.placeholder}
                      maxLength={80}
                      style={{
                        width: "100%",
                        height: 42,
                        boxSizing: "border-box",
                        padding: "0 12px",
                        borderRadius: 8,
                        border: "1px solid #cbd5e1",
                        background: "#fff",
                        color: "#111827",
                        fontSize: isMobile ? 15 : 16,
                        fontWeight: 700,
                        outline: "none",
                      }}
                    />

                    <button
                      type="button"
                      onClick={() => removeTitleTranslation(translationLang)}
                      title={titleTranslationCopy.remove}
                      aria-label={titleTranslationCopy.remove}
                      style={{
                        height: 42,
                        borderRadius: 8,
                        border: "1px solid #d7dce4",
                        background: "#fff",
                        color: "#6b7280",
                        cursor: "pointer",
                        fontSize: 20,
                        fontWeight: 900,
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}

                {titleTranslationLanguages.length < TITLE_TRANSLATION_LANGUAGES.length - 1 && (
                  <button
                    type="button"
                    onClick={addTitleTranslation}
                    style={{
                      alignSelf: "flex-start",
                      minHeight: 40,
                      padding: "0 12px",
                      borderRadius: 8,
                      border: "1px solid #2563EB",
                      background: "#fff",
                      color: "#1D4ED8",
                      cursor: "pointer",
                      fontSize: isMobile ? 14 : 15,
                      fontWeight: 900,
                    }}
                  >
                    {titleTranslationCopy.add}
                  </button>
                )}
              </div>

              </details>
              </>}

              {!embedded && authReady && !currentUser && (
                <div
                  style={{
                    width: "100%",
                    marginTop: 16,
                    padding: 14,
                    boxSizing: "border-box",
                    border: "1px solid #d7dce4",
                    borderRadius: 12,
                    background: "#fff",
                  }}
                >
                  <div
                    style={{
                      fontSize: 17,
                      fontWeight: 900,
                      color: "#2563eb",
                      marginBottom: 10,
                    }}
                  >
                    {editingTierListId ? text.guestEditTitle : text.guestPublishTitle}
                  </div>

                  <input
                    type="text"
                    value={guestNickname}
                    onChange={(e) => setGuestNickname(e.target.value.slice(0, 20))}
                    placeholder={text.guestNicknamePlaceholder}
                    autoComplete="nickname"
                    style={{
                      width: "100%",
                      height: 42,
                      boxSizing: "border-box",
                      padding: "0 12px",
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      background: "#f9fafb",
                      color: "#111827",
                      outline: "none",
                      fontSize: 16,
                      fontWeight: 600,
                    }}
                  />

                  <input
                    type="password"
                    value={editingTierListId ? guestEditPassword : guestPassword}
                    onChange={(e) => {
                      const value = e.target.value.slice(0, 50);
                      setGuestPassword(value);
                      if (editingTierListId) {
                        setGuestEditPassword(value);
                      }
                    }}
                    placeholder={text.guestPasswordPlaceholder}
                    autoComplete="new-password"
                    style={{
                      width: "100%",
                      height: 42,
                      marginTop: 8,
                      boxSizing: "border-box",
                      padding: "0 12px",
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      background: "#f9fafb",
                      color: "#111827",
                      outline: "none",
                      fontSize: 16,
                      fontWeight: 600,
                    }}
                  />

                  <div
                    style={{
                      marginTop: 9,
                      color: "#6b7280",
                      fontSize: 14,
                      fontWeight: 600,
                      lineHeight: 1.6,
                    }}
                  >
                    {editorText.guestGuide}
                  </div>
                </div>
              )}

            </div>


            {/* ============================================
                S / A / B / C / D
                ============================================ */}

            {hiddenTierRows.length > 0 && (
              <div className="tier-editor-restore-rows">
                {hiddenTierRows.map(tier => (
                  <button className="tier-editor-secondary tier-editor-restore-button" style={{ "--tier-row-color": TIER_COLORS[tier] }} type="button" key={tier} disabled={saving} onClick={() => restoreTierRow(tier)}>
                    ＋ {editorText.restoreTier}: {tierLabels[tier] || tier}
                  </button>
                ))}
              </div>
            )}
            <p className="tier-name-help">{editorText.candidateNameHelp}</p>
            <div className="tier-editor-board">
            {activeTierRows.map(
              (
                tier
              ) => (
                <div
                  className="tier-editor-row"
                  key={
                    tier
                  }
                  onDragOver={(
                    e
                  ) => {
                    e.preventDefault();

                    e.dataTransfer.dropEffect = Array.from(e.dataTransfer.types || []).includes("Files") ? "copy" : "move";
                  }}
                  onDrop={(
                    e
                  ) =>
                    handleTierDrop(
                      e,
                      tier
                    )
                  }
                  style={{
                    minHeight:
                      isMobile
                        ? 110
                        : 144,

                    display:
                      "flex",

                    "--tier-row-color": TIER_COLORS[tier],
                    "--tier-row-fill": TIER_ROW_FILLS[tier],

                    overflow:
                      "hidden",

                    transform:
                      "translateZ(0)",
                  }}
                >
                  {/* 티어 이름 */}

                  <div
                    style={{
                      position: "relative",
                      width:
                        isMobile
                          ? 66
                          : 100,

                      minWidth:
                        isMobile
                          ? 66
                          : 100,

                      display:
                        "flex",

                      alignItems:
                        "center",

                      justifyContent:
                        "center",

                      background:
                        TIER_COLORS[
                          tier
                        ],

                      color:
                        "#111",
                    }}
                  >
                    <button
                      className="tier-editor-remove-row"
                      type="button"
                      aria-label={`${editorText.removeTier}: ${tierLabels[tier] || tier}`}
                      title={editorText.removeTier}
                      disabled={saving || activeTierRows.length <= 1}
                      onClick={() => removeTierRow(tier)}
                    >×</button>
                    <input
                      value={
                        tierLabels[
                          tier
                        ] ||
                        ""
                      }
                      onChange={(
                        e
                      ) => {
                        const value =
                          e.target.value.slice(
                            0,
                            20
                          );


                        setTierLabels(
                          (
                            prev
                          ) => ({
                            ...prev,

                            [tier]:
                              value,
                          })
                        );
                      }}
                      disabled={
                        saving
                      }
                      aria-label={`${text.tierNameLabel} ${tier}`}
                      title={`${text.tierNameLabel}: ${tier}`}
                      style={{
                        width:
                          "100%",

                        maxWidth:
                          isMobile
                            ? 58
                            : 92,

                        padding:
                          "0 4px",

                        border:
                          "none",

                        outline:
                          "none",

                        background:
                          "transparent",

                        color:
                          "#111",

                        textAlign:
                          "center",

                        fontSize:
                          isMobile
                            ? 22
                            : 29,

                        fontWeight:
                          900,

                        boxSizing:
                          "border-box",
                      }}
                    />
                  </div>


                  {/* 티어 후보 */}

                  <div className="tier-editor-row-candidates"
                    style={{
                      flex:
                        1,

                      minWidth:
                        0,

                      display:
                        "flex",

                      alignItems:
                        "flex-start",

                      gap:
                        8,

                      flexWrap:
                        "wrap",

                      padding:
                        10,
                    }}
                  >
                    {tierItems[
                      tier
                    ].map(
                      (
                        item
                      ) => (
                        <div
                          key={
                            item._tierKey
                          }
                          data-tier-candidate-key={item._tierKey}
                          onDoubleClick={() =>
                            returnToUnranked(
                              item
                            )
                          }
                        >
                          <CandidateCard
                            onRename={renameCandidate}
                            editNameLabel={editorText.editCandidateName}
                            saving={saving}
                            item={
                              item
                            }
                            compact
                            isMobile={
                              isMobile
                            }
                            text={
                              text
                            }
                            onDragStartItem={
                              handleDragStartItem
                            }
                            onDragEndItem={
                              handleDragEndItem
                            }
                            onRemoveLocal={
                              removeLocalCandidate
                            }
                            onSelectItem={
                              setSelectedMobileItem
                            }
                          />
                        </div>
                      )
                    )}


                    {tierItems[
                      tier
                    ].length ===
                      0 && (
                      <div
                        style={{
                          alignSelf:
                            "center",

                          color:
                            "#607086",

                          fontSize:
                            15,

                          fontWeight:
                            700,
                        }}
                      >
                        {text.dropHere}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
            </div>

            {/* 티어 배치 후 바로 제출 */}
            <div
              style={{
                width: "100%",
                marginTop: 8,
                marginBottom: 12,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 9,
              }}
            >
              <details><summary style={{cursor:'pointer',fontWeight:800,padding:6}}>{lang==='ko'?'추가 설정 · 설명·태그':localizeExtraUi('Description & tags (optional)')}</summary>
              

              <label htmlFor="tier-description" style={{ display: "block", fontWeight: 800, marginBottom: 8 }}>
                {descriptionCopy[0]}
              </label>
              <textarea
                id="tier-description"
                value={tierListDescription}
                onChange={event => setTierListDescription(event.target.value)}
                placeholder={descriptionCopy[1]}
                rows={4}
                maxLength={2000}
                style={{ width: "100%", minHeight: 110, boxSizing: "border-box", padding: "12px 14px", borderRadius: 10, border: "1px solid #cbd5e1", background: "#fff", color: "#111827", font: "inherit", fontSize: 16, lineHeight: 1.6, resize: "vertical" }}
              />
              <p style={{ margin: "6px 0 18px", color: "#596579", fontSize: 13, lineHeight: 1.5 }}>{descriptionCopy[2]}</p>


              

              <div
                style={{
                  width: "100%",
                  display: "grid",
                  gridTemplateColumns: isMobile ? "1fr" : "1.25fr 0.85fr",
                  gap: isMobile ? 12 : 14,
                  alignItems: "stretch",
                }}
              >
                <TierTagEditor
                  value={tierLabels._tags}
                  onChange={(tags) =>
                    setTierLabels((prev) => ({
                      ...prev,
                      _tags: tags,
                    }))
                  }
                />

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    padding: "12px 14px 14px",
                    boxSizing: "border-box",
                    border: "1px solid #d7dce4",
                    borderRadius: 12,
                    background: "#f8fafc",
                  }}
                >
                  <div>
                    <div
                      style={{
                        color: "#374151",
                        fontSize: 16,
                        fontWeight: 800,
                        marginBottom: 6,
                      }}
                    >
                      {text.sourcePresetLabel}
                    </div>

                    {sourceWorldcupId ? (
                      <div
                        style={{
                          minHeight: 42,
                          padding: "10px 12px",
                          boxSizing: "border-box",
                          border: "1px solid #cbd5e1",
                          borderRadius: 8,
                          background: "#fff",
                          color: "#111827",
                          fontSize: 16,
                          fontWeight: 700,
                          lineHeight: 1.35,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          textAlign: "center",
                        }}
                      >
                        {sourcePresetName}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={customPresetName}
                        onChange={(e) => setCustomPresetName(e.target.value)}
                        placeholder={text.customPresetPlaceholder}
                        maxLength={60}
                        style={{
                          width: "100%",
                          height: 42,
                          padding: "0 12px",
                          boxSizing: "border-box",
                          border: "1px solid #cbd5e1",
                          borderRadius: 8,
                          background: "#fff",
                          color: "#111827",
                          fontSize: 16,
                          fontWeight: 700,
                          textAlign: "center",
                          outline: "none",
                        }}
                      />
                    )}
                  </div>

                  <div>
                    <div
                      style={{
                        color: "#374151",
                        fontSize: 16,
                        fontWeight: 800,
                        marginBottom: 6,
                      }}
                    >
                      {text.categoryLabel}
                    </div>

                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      disabled={saving}
                      style={{
                        width: "100%",
                        height: 42,
                        padding: "0 12px",
                        borderRadius: 8,
                        border: "1px solid #cbd5e1",
                        background: "#fff",
                        color: "#111827",
                        fontSize: 16,
                        fontWeight: 700,
                        outline: "none",
                      }}
                    >
                      {CATEGORY_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {t(`tierList.categories.${option.value}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>



              </details>
              <div className="tier-editor-toolbar">
                {!embedded && (
                <button
                  type="button"
                  onClick={backToSourceSelection}
                  disabled={saving}
                  style={{
                    padding: isMobile ? "11px 14px" : "12px 18px",
                    borderRadius: 9,
                    border: "1px solid #cbd5e1",
                    background: "#fff",
                    color: "#1f2937",
                    fontSize: isMobile ? 15 : 18,
                    fontWeight: 800,
                    cursor: saving ? "default" : "pointer",
                    opacity: saving ? 0.5 : 1,
                    boxShadow: "0 4px 16px rgba(25,32,52,0.07)",
                  }}
                >
                  {text.changeSource}
                </button>
                )}

                <button
                  type="button"
                  onClick={resetRanking}
                  disabled={saving}
                  style={{
                    padding: isMobile ? "11px 14px" : "12px 18px",
                    borderRadius: 9,
                    border: "1px solid #fecaca",
                    background: "#fff1f2",
                    color: "#c51f29",
                    fontSize: isMobile ? 15 : 18,
                    fontWeight: 800,
                    cursor: saving ? "default" : "pointer",
                    opacity: saving ? 0.5 : 1,
                  }}
                >
                  {text.reset}
                </button>

                <button
                  type="button"
                  onClick={saveDraft}
                  disabled={saving}
                  style={{
                    padding: isMobile ? "11px 14px" : "12px 18px",
                    borderRadius: 9,
                    border: "1px solid #bfdbfe",
                    background: "#eff6ff",
                    color: "#2563eb",
                    fontSize: isMobile ? 15 : 18,
                    fontWeight: 800,
                    cursor: saving ? "default" : "pointer",
                  }}
                >
                  {t("tierListMakerUi.draftSave")}
                </button>

                <button
                  type="button"
                  onClick={loadDraft}
                  disabled={saving}
                  style={{
                    padding: isMobile ? "11px 14px" : "12px 18px",
                    borderRadius: 9,
                    border: "1px solid #bfdbfe",
                    background: "#fff",
                    color: "#2563eb",
                    fontSize: isMobile ? 15 : 18,
                    fontWeight: 800,
                    cursor: saving ? "default" : "pointer",
                  }}
                >
                  {t("tierListMakerUi.draftLoad")}
                </button>


              </div>
              <div className="tier-editor-primary-actions">
                <button className="tier-editor-secondary tier-editor-download" type="button" onClick={saveEditorImage} disabled={saving || exporting || !placedCount}>
                  {t(exporting ? "tierList.result.downloading" : "tierList.result.download")}
                </button>
                <button
                type="button"
                className="tier-editor-publish"
                onClick={requestPublish}
                disabled={saving || !authReady}
                style={{
                  padding: "9px 14px",
                  borderRadius: 10,
                  border: "none",
                  background: "#6650d8",
                  color: "#ffffff",
                  fontSize: isMobile ? 17 : 20,
                  fontWeight: 900,
                  cursor: saving ? "default" : "pointer",
                  boxShadow: "0 5px 16px rgba(102,80,216,0.18)",
                  opacity: saving ? 0.7 : 1,
                }}
              >
                {saving
                  ? editingTierListId
                    ? text.updateSaving
                    : text.saving
                  : editingTierListId
                    ? text.saveChanges
                    : (lang==='ko'?'내 티어표 완성하기':localizeExtraUi('Finish my tier list'))}
              </button>
              <label className="tier-editor-upload-button">
                <span>＋ {text.addImages}</span>
                <small>GIF: Max 20MB → 8MB / MP4: Max 8MB</small>
                <input
                  type="file"
                  accept="image/*,.mp4,video/mp4"
                  multiple
                  disabled={!authReady || saving}
                  onChange={event => {
                    addLocalFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
              </label>
              <button type="button" className="tier-editor-recommended" disabled={!authReady || saving} onClick={()=>setRecommendedOpen(true)}>{recommendedText.title}</button>
              </div>
              {recommendedOpen&&<RecommendedImagePicker lang={lang} onAdd={addRecommendedCandidates} onClose={()=>setRecommendedOpen(false)}/>}
              {draftMessage && (
                <div
                  style={{
                    marginTop: 10,
                    color: "#2563eb",
                    fontSize: 16,
                    fontWeight: 900,
                    textAlign: "center",
                  }}
                >
                  {draftMessage}
                </div>
              )}

        <div style={{ ...creatorWarningStyle, maxWidth: isMobile ? "100%" : 820, margin: "14px auto 18px", boxSizing: "border-box", textAlign: "center" }}>
          ⚠️ {getCreatorSafetyCopy(lang).warning}
        </div>


              {embedded && !currentUser && (
                <dialog ref={guestPublishDialogRef} className="tier-editor-guest-dialog"
                  aria-labelledby="tier-editor-guest-title"
                  onCancel={event => { if (saving) event.preventDefault(); }}>
                  <form onSubmit={event => {
                    event.preventDefault();
                    saveTierList();
                  }}>
                    <h2 id="tier-editor-guest-title">{text.guestPublishTitle}</h2>
                    <p>{editorText.guestGuide}</p>
                    <div className="tier-editor-guest-inputs">
                      <input type="text" aria-label={text.guestNicknamePlaceholder} placeholder={text.guestNicknamePlaceholder}
                        autoComplete="nickname" maxLength={20} value={guestNickname} required disabled={saving}
                        onChange={event => setGuestNickname(event.target.value)} />
                      <input type="password" aria-label={text.guestPasswordPlaceholder} placeholder={text.guestPasswordPlaceholder}
                        autoComplete="new-password" minLength={4} maxLength={50} value={guestPassword} required disabled={saving}
                        onChange={event => setGuestPassword(event.target.value)} />
                    </div>
                    {saveError && <p className="tier-editor-guest-error" role="alert">{saveError}</p>}
                    <div className="tier-editor-toolbar">
                      <NavigationLink to={`/${lang}/login`} target="_blank" rel="noopener noreferrer" appearance="button" className="tier-editor-secondary">{t("login")}</NavigationLink>
                      <button className="tier-editor-secondary" type="submit" disabled={saving}>{saving ? text.saving : t("confirm", { defaultValue: lang === "ko" ? "확인" : "Confirm" })}</button>
                      <button className="tier-editor-secondary" type="button" disabled={saving} onClick={() => {
                        guestPublishDialogRef.current?.close();
                        setSaveError("");
                      }}>{t("cancel")}</button>
                    </div>
                  </form>
                </dialog>
              )}

              {saveError && (
                <div role="alert" aria-live="assertive" style={{ width: "100%", boxSizing: "border-box", margin: "12px auto 0", padding: "12px 16px", border: "1px solid #fda4af", borderRadius: 9, background: "#fff1f2", color: "#b42346", fontSize: 16, fontWeight: 800, lineHeight: 1.6, textAlign: "center", overflowWrap: "anywhere" }}>
                  {saveError}
                </div>
              )}

            </div>

            {/* ============================================
                미분류 후보
                ============================================ */}

            <div
              className="tier-editor-candidate-pool"
              onDragOver={(
                e
              ) => {
                e.preventDefault();

                e.dataTransfer.dropEffect = Array.from(e.dataTransfer.types || []).includes("Files") ? "copy" : "move";
              }}
              onDrop={
                handleUnrankedDrop
              }
              style={{
                marginTop: 10,

                padding:
                  16,

                borderRadius:
                  12,

                background:
                  "#ffffff",

              }}
            >
              <div
                style={{
                  display:
                    "flex",

                  justifyContent:
                    "space-between",

                  gap:
                    12,

                  alignItems:
                    "center",

                  flexWrap:
                    "wrap",

                  marginBottom:
                    12,
                }}
              >
                <div
                  style={{
                    fontSize:
                      20,

                    fontWeight:
                      900,
                  }}
                >
                  {text.unrankedCandidates}

                  {" · "}

                  {unrankedCandidates.length}
                </div>



              </div>


              <p className="tier-name-help">{editorText.candidateNameHelp}</p>
              {/* 검색 */}

              <div
                style={{
                  position:
                    "relative",

                  marginBottom:
                    14,
                }}
              >
                <input
                  type="text"
                  value={
                    searchKeyword
                  }
                  onChange={(
                    e
                  ) =>
                    setSearchKeyword(
                      e.target.value
                    )
                  }
                  placeholder={
                    text.searchPlaceholder
                  }
                  style={{
                    width:
                      "100%",

                    height:
                      42,

                    boxSizing:
                      "border-box",

                    padding:
                      "0 42px 0 13px",

                    borderRadius:
                      8,

                    border:
                      "1px solid #dde2ea",

                    background:
                      "#ffffff",

                    color:
                      "#202534",

                    outline:
                      "none",

                    fontSize:
                      16,

                    fontWeight:
                      700,
                  }}
                />


                {searchKeyword && (
                  <button
                    type="button"
                    onClick={() =>
                      setSearchKeyword(
                        ""
                      )
                    }
                    style={{
                      position:
                        "absolute",

                      right:
                        8,

                      top:
                        "50%",

                      transform:
                        "translateY(-50%)",

                      width:
                        28,

                      height:
                        28,

                      border:
                        "none",

                      borderRadius:
                        "50%",

                      background:
                        "#ffffff",

                      color:
                        "#5542b8",

                      cursor:
                        "pointer",

                      fontSize:
                        18,

                      fontWeight:
                        900,
                    }}
                  >
                    ×
                  </button>
                )}
              </div>


              {searchKeyword && (
                <div
                  style={{
                    marginBottom:
                      10,

                    color:
                      "#5542b8",

                    fontSize:
                      14,

                    fontWeight:
                      800,
                  }}
                >
                  {text.searchResult(
                    visibleCandidates.length
                  )}
                </div>
              )}


              {renderMobilePlacementPanel({
                margin: "12px 0 14px",
                position: "sticky",
                top: 8,
                zIndex: 5,
                boxShadow: "0 10px 22px rgba(25,32,52,0.12)",
              })}


              {/* 후보 그리드 */}

              <div
                style={{
                  display: "grid",

                  gridTemplateColumns:
                    isMobile
                      ? "repeat(3, minmax(0, 1fr))"
                      : "repeat(8, minmax(0, 1fr))",

                  gap: 8,

                  // 후보가 많아져도 페이지 전체가 끝없이 길어지지 않도록
                  // 이 후보 영역 자체에 스크롤바를 만듭니다.
                  maxHeight: isMobile ? 520 : 650,
                  overflowY: "auto",
                  overflowX: "hidden",
                  paddingRight: 4,
                  overscrollBehavior: "contain",
                  scrollbarGutter: "stable",
                }}
              >
            {visibleCandidates
  .slice(0, visibleCandidateCount)
  .map(
                  (
                    item
                  ) => (
                    <CandidateCard
                      onRename={renameCandidate}
                      editNameLabel={editorText.editCandidateName}
                      saving={saving}
                      key={
                        item._tierKey
                      }
                      item={
                        item
                      }
                      isMobile={
                        isMobile
                      }
                      text={
                        text
                      }
                      onDragStartItem={
                        handleDragStartItem
                      }
                      onDragEndItem={
                        handleDragEndItem
                      }
                      onRemoveLocal={
                        removeLocalCandidate
                      }
                      onSelectItem={
                        setSelectedMobileItem
                      }
                    />
                  )
                )}
              </div>

{visibleCandidates.length > visibleCandidateCount && (
  <div
    style={{
      display: "flex",
      justifyContent: "center",
      marginTop: 16,
    }}
  >
    <button
      type="button"
      onClick={() => setVisibleCandidatePages((pages) => pages + 1)}
      style={{
        width: "100%",
        minHeight: 54,
        padding: "12px 20px",
        borderRadius: 8,
        border: "2px solid #2563EB",
        background: "#eff6ff",
        color: "#202534",
        fontSize: 16,
        fontWeight: 900,
        cursor: "pointer",
      }}
    >
      {text.loadMore}
    </button>
  </div>
)}

              {visibleCandidates.length ===
                0 && (
                <div
                  style={{
                    padding:
                      "24px 10px",

                    textAlign:
                      "center",

                    color:
                      "#607086",

                    fontWeight:
                      800,
                  }}
                >
                  {text.noSearchResult}
                </div>
              )}
            </div>


          </div>
        )}
        {isPresetEntry&&!editTierListId&&!cloneTierListId&&<TemplateDiscovery cup={selectedCup} kind="tier" lang={lang}/>}
      </div>
    </div>
    </>
  );
}


export default TierListMaker;





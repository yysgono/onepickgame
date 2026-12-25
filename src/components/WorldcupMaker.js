import { isMp4File, prepareMp4File, MP4_MAX_BYTES, MP4_SIZE_HELP } from "../utils/mp4Upload";
import { isGifFile, prepareGifFile, GIF_MAX_INPUT_BYTES, GIF_MAX_BYTES, GIF_SIZE_HELP } from "../utils/gifUpload";
import {localizeExtraUi} from "../utils/newLanguageUi";
import WorldcupCandidateImporter from "./WorldcupCandidateImporter";
import { mergeImportedCandidates } from "../utils/worldcupCandidateImport";
import { originalTitleLabel } from "../utils/originalContentLanguage";
// src/components/WorldcupMaker.js



import React, {

  useEffect,

  useRef,

  useState,

} from "react";



import {

  useLocation,

  useNavigate,

} from "react-router-dom";

import { v4 as uuidv4 } from "uuid";

import imageCompression from "browser-image-compression";



import { sourceError, videoSourceProps } from "./VideoSourceField";
import CandidateInput from "./CandidateInput";

import COLORS from "../styles/theme";



import {

  mainButtonStyle,

  grayButtonStyle,

} from "../styles/common";



import { addWorldcupGame } from "../utils/supabaseWorldcupApi";

import { uploadCandidateImage } from "../utils/supabaseImageUpload";

import { supabase } from "../utils/supabaseClient";



import useBanCheck from "../hooks/useBanCheck";

import { useTranslation } from "react-i18next";

import { getCreatorSafetyCopy, creatorWarningStyle } from "./creatorSafetyCopy";



const DEFAULT_THUMB_URL =

  "/default-thumb.png";



const MAX_UPLOAD = 3000;

const MAX_CANDIDATES = 3000;

const WORLDCUP_TITLE_MAX_LENGTH = 120;

const WORLDCUP_DESCRIPTION_MAX_LENGTH = 400;

const CATEGORY_OPTIONS = [

  { value: "person", label: "People" },

  { value: "korea", label: "Korea" },

  { value: "music", label: "Music" },

  { value: "game", label: "Games" },

  { value: "sports", label: "Sports" },

  { value: "anime_manga", label: "Anime / Manga" },

  { value: "movie_drama", label: "Movies / TV" },

  { value: "food", label: "Food" },

  { value: "animals_plants", label: "Animals / Plants" },
  { value: "travel", label: "Travel / Places" },
  { value: "brands", label: "Brands / Products" },

  { value: "etc", label: "Other" },

];



const CONTENT_LANGUAGE_OPTIONS = [

  { value: "en", label: "English" },

  { value: "ko", label: "한국어" },

  { value: "ja", label: "日本語" },

  { value: "zh", label: "简体中文" },

  { value: "es", label: "Español" },

  { value: "fr", label: "Français" },

  { value: "vi", label: "Tiếng Việt" },

  { value: "de", label: "Deutsch" },

  { value: "ru", label: "Русский" },

  { value: "id", label: "Bahasa Indonesia" },

  { value: "pt", label: "Português" },

  { value: "hi", label: "हिन्दी" },

  { value: "tr", label: "Türkçe" },

  { value: "th", label: "ภาษาไทย" },

  { value: "ar", label: "العربية" },

  { value: "bn", label: "বাংলা" },

  { value: "it", label: "Italiano" },
  { value: "pl", label: "Polski" },
  { value: "nl", label: "Nederlands" },
  { value: "cs", label: "Čeština" },
];



const OTHER_LANGUAGE_TITLE_COPY = {
  ko: { add: "＋ 다른 언어 제목 추가", title: "번역 제목", description: "번역 설명 (선택)", remove: "삭제" },
  en: { add: "＋ Add title in another language", title: "Translated title", description: "Translated description (optional)", remove: "Remove" },
  ja: { add: "＋ 他の言語のタイトルを追加", title: "翻訳タイトル", description: "翻訳説明（任意）", remove: "削除" },
  zh: { add: "＋ 添加其他语言标题", title: "翻译标题", description: "翻译说明（可选）", remove: "删除" },
  es: { add: "＋ Añadir título en otro idioma", title: "Título traducido", description: "Descripción traducida (opcional)", remove: "Eliminar" },
  fr: { add: "＋ Ajouter un titre dans une autre langue", title: "Titre traduit", description: "Description traduite (facultatif)", remove: "Supprimer" },
  vi: { add: "＋ Thêm tiêu đề bằng ngôn ngữ khác", title: "Tiêu đề đã dịch", description: "Mô tả đã dịch (không bắt buộc)", remove: "Xóa" },
  de: { add: "＋ Titel in einer anderen Sprache hinzufügen", title: "Übersetzter Titel", description: "Übersetzte Beschreibung (optional)", remove: "Entfernen" },
  ru: { add: "＋ Добавить название на другом языке", title: "Переведённое название", description: "Переведённое описание (необязательно)", remove: "Удалить" },
  id: { add: "＋ Tambahkan judul dalam bahasa lain", title: "Judul terjemahan", description: "Deskripsi terjemahan (opsional)", remove: "Hapus" },
  pt: { add: "＋ Adicionar título em outro idioma", title: "Título traduzido", description: "Descrição traduzida (opcional)", remove: "Remover" },
  hi: { add: "＋ दूसरी भाषा में शीर्षक जोड़ें", title: "अनुवादित शीर्षक", description: "अनुवादित विवरण (वैकल्पिक)", remove: "हटाएँ" },
  tr: { add: "＋ Başka dilde başlık ekle", title: "Çevrilmiş başlık", description: "Çevrilmiş açıklama (isteğe bağlı)", remove: "Sil" },
  th: { add: "＋ เพิ่มชื่อเรื่องภาษาอื่น", title: "ชื่อเรื่องที่แปลแล้ว", description: "คำอธิบายที่แปลแล้ว (ไม่บังคับ)", remove: "ลบ" },
  ar: { add: "＋ إضافة عنوان بلغة أخرى", title: "العنوان المترجم", description: "الوصف المترجم (اختياري)", remove: "حذف" },
  bn: { add: "＋ অন্য ভাষায় শিরোনাম যোগ করুন", title: "অনূদিত শিরোনাম", description: "অনূদিত বিবরণ (ঐচ্ছিক)", remove: "মুছুন" },

"it":{"add":"+ Aggiungi titolo in un'altra lingua","title":"Titolo tradotto","description":"Descrizione tradotta (facoltativo)","remove":"Rimozione"},
"pl":{"add":"+ Dodaj tytuł w innym języku","title":"Przetłumaczony tytuł","description":"Przetłumaczony opis (opcjonalnie)","remove":"Usuń"},
"nl":{"add":"+ Titel toevoegen in een andere taal","title":"Vertaalde titel","description":"Vertaalde beschrijving (facultatief)","remove":"Verwijderen"},
"cs":{"add":"+ Přidat název v jiném jazyce","title":"Přeložený titulek","description":"Přeložený popis (nepovinné)","remove":"Odstranit"}
};


const WORLDCUP_FROM_TIER_STORAGE_KEY =

  "onepick_worldcup_from_tier_v1";

const WORLDCUP_MAKER_DRAFT_KEY =

  "onepick_worldcup_maker_draft_v2";



const normalizeWorldcupCategoryFromTier = (value) => {

  const category = String(value || "").trim();



  if (CATEGORY_OPTIONS.some((item) => item.value === category)) {

    return category;

  }



  const categoryMap = {

    animation: "anime_manga",

    entertainment: "etc",

    food: "food",

    game: "game",

    sports: "sports",

    other: "etc",

  };



  return categoryMap[category] || "etc";

};



const getCurrentPageLanguage = () => {

  if (typeof window === "undefined") {

    return "en";

  }



  const lang =

    window.location.pathname

      .split("/")[1]

      ?.toLowerCase() || "en";



  const supported =

    CONTENT_LANGUAGE_OPTIONS.some(

      (item) => item.value === lang

    );



  return supported ? lang : "en";

};



// 업로드 전 원본 이미지 최대 크기

const IMAGE_MAX_INPUT_BYTES =

  6 * 1024 * 1024;



// 실제 Supabase에 저장될 이미지 최대 크기

const IMAGE_MAX_OUTPUT_BYTES =

  1 * 1024 * 1024;





/*

 * 지원 이미지

 *

 * 일반 이미지:

 * jpg / jpeg / png / webp / avif

 *

 * SVG:

 * 업로드할 때 그대로 저장하지 않고

 * WebP로 변환한 후 저장

 */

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





function isMobile() {

  return (

    typeof window !==

      "undefined" &&

    window.innerWidth <= 700

  );

}



function isBlobUrl(value) {

  return (

    typeof value ===

      "string" &&

    value.startsWith("blob:")

  );

}



function revokeBlobUrl(value) {

  if (isBlobUrl(value)) {

    URL.revokeObjectURL(

      value

    );

  }

}



// 후보명은 파일명에서 확장자 제거

function cleanCandidateName(

  filename

) {

  return String(filename || "")

    .replace(/\.[^/.]+$/, "")

    .replace(/[_-]+/g, " ")

    .trim();

}



function isImageFile(file) {

  if (!file) {

    return false;

  }



  return (

    IMAGE_MIME_TYPES.has(

      file.type

    ) ||

    IMAGE_EXTENSIONS.test(

      file.name || ""

    )

  );

}



function isSvgFile(file) {

  if (!file) {

    return false;

  }



  return (

    file.type ===

      "image/svg+xml" ||

    /\.svg$/i.test(

      file.name || ""

    )

  );

}



/*

 * =====================================================

 * SVG → WebP 변환

 * =====================================================

 *

 * SVG 원본을 Supabase에 그대로 저장하지 않고

 * 브라우저에서 먼저 렌더링한 뒤 WebP 파일로 변환한다.

 *

 * 장점:

 * - SVG 스크립트/외부 동작 제거

 * - 기존 이미지 처리 방식과 통일

 * - Storage에는 WebP만 저장

 * - 최대 1200px

 * - 최대 1MB

 */

async function convertSvgToWebp(

  file

) {

  return new Promise(

    (resolve, reject) => {

      const objectUrl =

        URL.createObjectURL(file);



      const img =

        new window.Image();



      img.onload = () => {

        try {

          let width =

            img.naturalWidth ||

            img.width ||

            1200;



          let height =

            img.naturalHeight ||

            img.height ||

            1200;



          /*

           * width / height가 없는 SVG도 있을 수 있으므로

           * 비정상 값 방어

           */

          if (

            !Number.isFinite(

              width

            ) ||

            width <= 0

          ) {

            width = 1200;

          }



          if (

            !Number.isFinite(

              height

            ) ||

            height <= 0

          ) {

            height = 1200;

          }



          const MAX_SIZE = 1200;



          if (

            width > MAX_SIZE ||

            height > MAX_SIZE

          ) {

            const ratio =

              Math.min(

                MAX_SIZE /

                  width,

                MAX_SIZE /

                  height

              );



            width =

              Math.max(

                1,

                Math.round(

                  width * ratio

                )

              );



            height =

              Math.max(

                1,

                Math.round(

                  height * ratio

                )

              );

          }



          const canvas =

            document.createElement(

              "canvas"

            );



          canvas.width =

            width;



          canvas.height =

            height;



          const ctx =

            canvas.getContext(

              "2d"

            );



          if (!ctx) {

            URL.revokeObjectURL(

              objectUrl

            );



            reject(

              new Error(

                "Canvas를 생성할 수 없습니다."

              )

            );



            return;

          }



          /*

           * 투명 배경 유지

           */

          ctx.clearRect(

            0,

            0,

            width,

            height

          );



          ctx.drawImage(

            img,

            0,

            0,

            width,

            height

          );



          canvas.toBlob(

            (blob) => {

              URL.revokeObjectURL(

                objectUrl

              );



              if (!blob) {

                reject(

                  new Error(

                    "SVG → WebP 변환에 실패했습니다."

                  )

                );



                return;

              }



              const baseName =

                String(

                  file.name ||

                    "image"

                )

                  .replace(

                    /\.[^/.]+$/,

                    ""

                  )

                  .trim() ||

                "image";



              const webpFile =

                new File(

                  [blob],

                  `${baseName}.webp`,

                  {

                    type:

                      "image/webp",



                    lastModified:

                      Date.now(),

                  }

                );



              if (

                webpFile.size >

                IMAGE_MAX_OUTPUT_BYTES

              ) {

                const sizeMB =

                  (

                    webpFile.size /

                    1024 /

                    1024

                  ).toFixed(2);



                reject(

                  new Error(

                    `SVG 변환 후 이미지가 1MB를 초과합니다: ${sizeMB}MB`

                  )

                );



                return;

              }



              resolve(

                webpFile

              );

            },



            "image/webp",



            0.8

          );

        } catch (

          error

        ) {

          URL.revokeObjectURL(

            objectUrl

          );



          reject(error);

        }

      };



      img.onerror = () => {

        URL.revokeObjectURL(

          objectUrl

        );



        reject(

          new Error(

            "SVG 파일을 불러올 수 없습니다."

          )

        );

      };



      img.src =

        objectUrl;

    }

  );

}



/*

 * =====================================================

 * 일반 이미지 → WebP 압축

 * =====================================================

 *

 * 기존 방식 유지.

 *

 * 1차 Web Worker

 * 2차 일반 방식

 * 최종 WebP 1MB 이하

 */

async function compressImageToWebp(

  file

) {

  const compressionOptions =

    {

      maxSizeMB: 0.7,



      maxWidthOrHeight:

        1200,



      fileType:

        "image/webp",



      initialQuality:

        0.8,



      alwaysKeepResolution:

        false,

    };



  let compressedBlob;



  try {

    compressedBlob =

      await imageCompression(

        file,

        {

          ...compressionOptions,



          useWebWorker:

            true,

        }

      );

  } catch (

    workerError

  ) {

    console.warn(

      "Web Worker 압축 실패. 일반 방식으로 재시도합니다:",

      file.name,

      workerError

    );



    compressedBlob =

      await imageCompression(

        file,

        {

          ...compressionOptions,



          useWebWorker:

            false,

        }

      );

  }



  if (

    !compressedBlob ||

    compressedBlob.size <= 0

  ) {

    throw new Error(

      "압축된 이미지가 비어 있습니다."

    );

  }



  const baseName =

    String(

      file.name || "image"

    )

      .replace(

        /\.[^/.]+$/,

        ""

      )

      .trim() ||

    "image";



  const webpFile =

    new File(

      [compressedBlob],

      `${baseName}.webp`,

      {

        type:

          "image/webp",



        lastModified:

          Date.now(),

      }

    );



  if (

    webpFile.type !==

    "image/webp"

  ) {

    throw new Error(

      "WebP 변환에 실패했습니다."

    );

  }



  if (

    webpFile.size >

    IMAGE_MAX_OUTPUT_BYTES

  ) {

    const sizeMB =

      (

        webpFile.size /

        1024 /

        1024

      ).toFixed(2);



    throw new Error(

      `압축 후 이미지가 1MB를 초과합니다: ${sizeMB}MB`

    );

  }



  return webpFile;

}



/*

 * =====================================================

 * 모든 이미지 최종 정규화

 * =====================================================

 *

 * SVG

 *   → SVG 전용 canvas 변환

 *   → WebP

 *

 * 기존 WebP

 *   → 이미 1MB 이하라면 그대로 사용

 *

 * JPG / PNG / AVIF 등

 *   → browser-image-compression

 *   → WebP

 */

async function normalizeImageFile(

  file

) {

  if (!file) {

    throw new Error(

      "이미지 파일이 없습니다."

    );

  }



  if (isGifFile(file)) {
    return prepareGifFile(file);
  }

  if (isSvgFile(file)) {

    return (

      await convertSvgToWebp(

        file

      )

    );

  }



  /*

   * 이미 WebP이고

   * 최종 제한인 1MB 이하면

   * 다시 압축하지 않는다.

   */

  if (

    file.type ===

      "image/webp" &&

    file.size <=

      IMAGE_MAX_OUTPUT_BYTES

  ) {

    return file;

  }



  return (

    await compressImageToWebp(

      file

    )

  );

}



function WorldcupMaker({

  onCreate,

  onCancel,

}) {

  const { t, i18n } =

    useTranslation();



  const navigate =

    useNavigate();



  const location =

    useLocation();



  const changeContentLanguageAndPage = (nextLanguage) => {

    if (!nextLanguage || nextLanguage === contentLanguage) {

      return;

    }



    // 현재 언어의 입력값을 먼저 보관한 뒤, 선택한 언어의 번역값을 불러옵니다.

    const nextTitleTranslations = {

      ...titleTranslations,

      [contentLanguage]: title,

    };

    const nextDescriptionTranslations = {

      ...descriptionTranslations,

      [contentLanguage]: desc,

    };



    setTitleTranslations(nextTitleTranslations);

    setDescriptionTranslations(nextDescriptionTranslations);

    setTitleTranslationLanguages((current) =>
      current.filter((code) => code !== nextLanguage)
    );

    setContentLanguage(nextLanguage);

    setTitle(nextTitleTranslations[nextLanguage] || "");

    setDesc(nextDescriptionTranslations[nextLanguage] || "");



    try {

      i18n.changeLanguage(nextLanguage);

      localStorage.setItem("onepickgame_lang", nextLanguage);



      const parts = location.pathname.split("/").filter(Boolean);

      if (parts.length > 0 && /^[a-z]{2}$/i.test(parts[0])) {

        parts[0] = nextLanguage;

      } else {

        parts.unshift(nextLanguage);

      }



      navigate(`/${parts.join("/")}${location.search || ""}${location.hash || ""}`, {

        replace: true,

      });

    } catch (error) {

      console.error("Content language sync failed:", error);

    }

  };



  const [

    contentLanguage,

    setContentLanguage,

  ] = useState(

    getCurrentPageLanguage

  );



  // 생성 페이지에서도 언어별 제목/설명을 임시 보관합니다.

  // originalLanguage는 최초로 실제 내용을 작성한 언어를 유지합니다.

  const [originalLanguage, setOriginalLanguage] = useState(null);

  const [titleTranslations, setTitleTranslations] = useState({});

  const [descriptionTranslations, setDescriptionTranslations] = useState({});

  const [titleTranslationLanguages, setTitleTranslationLanguages] = useState([]);

  const otherLanguageCopy =
    OTHER_LANGUAGE_TITLE_COPY[contentLanguage] ||
    OTHER_LANGUAGE_TITLE_COPY.en;

  const getAvailableTranslationLanguage = (rows = titleTranslationLanguages) => {
    const used = new Set([contentLanguage, ...rows]);
    return CONTENT_LANGUAGE_OPTIONS.find((item) => !used.has(item.value))?.value || "";
  };

  const addTitleTranslation = () => {
    const nextLanguage = getAvailableTranslationLanguage();
    if (!nextLanguage) return;

    setTitleTranslationLanguages((current) => [...current, nextLanguage]);
    setTitleTranslations((current) => ({
      ...current,
      [nextLanguage]: current[nextLanguage] || "",
    }));
    setDescriptionTranslations((current) => ({
      ...current,
      [nextLanguage]: current[nextLanguage] || "",
    }));
  };

  const changeTitleTranslationLanguage = (previousLanguage, nextLanguage) => {
    if (
      !nextLanguage ||
      previousLanguage === nextLanguage ||
      nextLanguage === contentLanguage ||
      titleTranslationLanguages.includes(nextLanguage)
    ) {
      return;
    }

    setTitleTranslationLanguages((current) =>
      current.map((code) => (code === previousLanguage ? nextLanguage : code))
    );

    setTitleTranslations((current) => {
      const next = { ...current };
      const value = next[previousLanguage] || "";
      delete next[previousLanguage];
      next[nextLanguage] = value;
      return next;
    });

    setDescriptionTranslations((current) => {
      const next = { ...current };
      const value = next[previousLanguage] || "";
      delete next[previousLanguage];
      next[nextLanguage] = value;
      return next;
    });
  };

  const removeTitleTranslation = (languageCode) => {
    setTitleTranslationLanguages((current) =>
      current.filter((code) => code !== languageCode)
    );

    setTitleTranslations((current) => {
      const next = { ...current };
      delete next[languageCode];
      return next;
    });

    setDescriptionTranslations((current) => {
      const next = { ...current };
      delete next[languageCode];
      return next;
    });
  };



const [

  title,

  setTitle,

] = useState("");



const [

  desc,

  setDesc,

] = useState("");



const handleTitleChange = (value) => {

  setTitle(value);

  setTitleTranslations((current) => ({

    ...current,

    [contentLanguage]: value,

  }));



  if (!originalLanguage && value.trim()) {

    setOriginalLanguage(contentLanguage);

  }

};



const handleDescriptionChange = (value) => {

  setDesc(value);

  setDescriptionTranslations((current) => ({

    ...current,

    [contentLanguage]: value,

  }));



  if (!originalLanguage && value.trim()) {

    setOriginalLanguage(contentLanguage);

  }

};



const [

  category,

  setCategory,

] = useState("etc");

const [tags, setTags] = useState(["", "", ""]);



const normalizeTag = (value) =>

  String(value || "")

    .replace(/^#+/, "")

    .trim()

    .slice(0, 20);



const getCleanTags = () =>

  Array.from(

    new Set(

      tags

        .map(normalizeTag)

        .filter(Boolean)

    )

  ).slice(0, 3);



const [

  candidates,

    setCandidates,

  ] = useState([

    {

      id: uuidv4(),

      name: "",

      image: "",

      file: null,

    },

    {

      id: uuidv4(),

      name: "",

      image: "",

      file: null,

    },

  ]);





  // 티어표 결과에서 넘어온 후보들을 이상형 월드컵 만들기에 미리 채운다.

  // 기존 이미지 URL을 그대로 재사용하므로 동일 이미지를 다시 업로드하지 않는다.

  useEffect(() => {

    let payload = null;



    try {

      const raw = sessionStorage.getItem(

        WORLDCUP_FROM_TIER_STORAGE_KEY

      );



      if (!raw) {

        return;

      }



      payload = JSON.parse(raw);

      sessionStorage.removeItem(

        WORLDCUP_FROM_TIER_STORAGE_KEY

      );

    } catch (readError) {

      console.error(

        "Tier → Worldcup payload read failed",

        readError

      );

      return;

    }



    if (!payload) {

      return;

    }



    if (payload.title) {

      const importedTitle = String(payload.title).trim().slice(0, WORLDCUP_TITLE_MAX_LENGTH);

      setTitle(importedTitle);

      setTitleTranslations((current) => ({

        ...current,

        [contentLanguage]: importedTitle,

      }));

      setOriginalLanguage((current) => current || contentLanguage);

    }



    const categoryMap = {

      game: "game",

      entertainment: "person",

      animation: "anime_manga",

      food: "food",

      sports: "sports",

      other: "etc",

    };



    setCategory(

      categoryMap[payload.category] || "etc"

    );



    if (

      Array.isArray(payload.candidates) &&

      payload.candidates.length > 0

    ) {

      const imported = payload.candidates

        .filter(

          (candidate) =>

            candidate &&

            (candidate.image || candidate.name)

        )

        .map((candidate) => ({

          id: candidate.id || uuidv4(),

          name: candidate.name || "",

          image: candidate.image || "",

          file: null,

        }));



      if (imported.length >= 2) {

        setCandidates(imported);

      }

    }

  }, []);



  const [

    error,

    setError,

  ] = useState("");



  const [

    loading,

    setLoading,

  ] = useState(false);



  const [

    user,

    setUser,

  ] = useState(null);



  const [

    nickname,

    setNickname,

  ] = useState("");



  const [

    authChecked,

    setAuthChecked,

  ] = useState(false);



  const [

    dragActive,

    setDragActive,

  ] = useState(false);



  const mobile =

    isMobile();



  const fileInputRef =

    useRef(null);



  const prefillAppliedRef =

    useRef(false);

  const draftReadyRef =

    useRef(false);



  const candidatesRef =

    useRef(candidates);

      useEffect(() => {

    candidatesRef.current =

      candidates;

  }, [candidates]);



  useEffect(() => {

    try {

      if (

        sessionStorage.getItem(

          WORLDCUP_FROM_TIER_STORAGE_KEY

        ) ||

        location.state?.prefillFromTier

      ) {

        draftReadyRef.current =

          true;

        return;

      }



      const raw =

        sessionStorage.getItem(

          WORLDCUP_MAKER_DRAFT_KEY

        );



      if (!raw) {

        draftReadyRef.current =

          true;

        return;

      }



      const draft =

        JSON.parse(raw);



      if (!draft || typeof draft !== "object") {

        draftReadyRef.current =

          true;

        return;

      }



      const draftLanguage =

        draft.contentLanguage ||

        contentLanguage;



      if (draftLanguage) {

        setContentLanguage(draftLanguage);

      }



      setTitle(

        String(draft.title || "")

      );

      setDesc(

        String(draft.desc || "")

      );

      setTitleTranslations(

        draft.titleTranslations &&

          typeof draft.titleTranslations === "object"

          ? draft.titleTranslations

          : {}

      );

      setDescriptionTranslations(

        draft.descriptionTranslations &&

          typeof draft.descriptionTranslations === "object"

          ? draft.descriptionTranslations

          : {}

      );

      setTitleTranslationLanguages(

        Array.isArray(

          draft.titleTranslationLanguages

        )

          ? draft.titleTranslationLanguages

          : []

      );

      setOriginalLanguage(

        draft.originalLanguage || null

      );

      setCategory(

        draft.category || "etc"

      );

      setTags(

        Array.isArray(draft.tags)

          ? draft.tags.slice(0, 3)

          : ["", "", ""]

      );



      const restoredCandidates =

        Array.isArray(draft.candidates)

          ? draft.candidates

              .map((candidate) => ({
                videoSourceUrl: candidate?.videoSourceUrl || "",

                id:

                  candidate?.id ||

                  uuidv4(),

                name:

                  String(

                    candidate?.name || ""

                  ),

                image:

                  String(

                    candidate?.image || ""

                  ),

                file: null,

              }))

              .filter(

                (candidate) =>

                  candidate.name || candidate.videoSourceUrl ||

                  candidate.image

              )

          : [];



      if (restoredCandidates.length >= 2) {

        setCandidates(

          restoredCandidates

        );

      }

    } catch (draftError) {

      console.error(

        "월드컵 임시저장 복구 실패:",

        draftError

      );

    } finally {

      draftReadyRef.current =

        true;

    }

  }, []);



  useEffect(() => {

    if (

      prefillAppliedRef.current ||

      !location.state?.prefillFromTier

    ) {

      return;

    }



    try {

      const savedPayload =

        sessionStorage.getItem(

          WORLDCUP_FROM_TIER_STORAGE_KEY

        );



      if (!savedPayload) {

        prefillAppliedRef.current = true;

        return;

      }



      const payload =

        JSON.parse(savedPayload);



      const nextCandidates =

        Array.isArray(payload?.candidates)

          ? payload.candidates

              .map((candidate, index) => ({

                id:

                  candidate?.id ||

                  "tier-candidate-" + index,

                name:

                  String(candidate?.name || ""),

                image:

                  String(candidate?.image || ""),

                file: null,

              }))

              .filter(

                (candidate) =>

                  candidate.name || candidate.videoSourceUrl ||

                  candidate.image

              )

          : [];



      if (nextCandidates.length >= 2) {

        setCandidates(nextCandidates);

      }



      if (payload?.title) {

        setTitle(

          String(payload.title)

        );

      }



      if (payload?.category) {

        setCategory(

          normalizeWorldcupCategoryFromTier(

            payload.category

          )

        );

      }



      prefillAppliedRef.current = true;

      sessionStorage.removeItem(

        WORLDCUP_FROM_TIER_STORAGE_KEY

      );

    } catch (prefillError) {

      console.error(

        "월드컵 프리필 로드 실패:",

        prefillError

      );

      prefillAppliedRef.current = true;

    }

  }, [location.state]);



  useEffect(() => {

    if (!draftReadyRef.current) {

      return undefined;

    }



    const hasMeaningfulInput =

      Boolean(String(title || "").trim()) ||

      Boolean(String(desc || "").trim()) ||

      getCleanTags().length > 0 ||

      category !== "etc" ||

      candidates.some(

        (candidate) =>

          String(

            candidate?.name || ""

          ).trim() ||

          String(

            candidate?.image || ""

          ).trim() ||

          candidate?.file instanceof File || Boolean(candidate?.videoSourceUrl)

      );



    const timer =

      window.setTimeout(() => {

        try {

          if (!hasMeaningfulInput) {

            sessionStorage.removeItem(

              WORLDCUP_MAKER_DRAFT_KEY

            );

            return;

          }



          const draft = {

            contentLanguage,

            title,

            desc,

            titleTranslations,

            descriptionTranslations,

            titleTranslationLanguages,

            originalLanguage,

            category,

            tags,

            candidates:

              candidates.map((candidate) => ({
                videoSourceUrl: candidate?.videoSourceUrl || "",

                id:

                  candidate?.id ||

                  uuidv4(),

                name:

                  String(

                    candidate?.name || ""

                  ),

                image:

                  String(

                    candidate?.image || ""

                  ),

              })),

            savedAt:

              Date.now(),

          };



          sessionStorage.setItem(

            WORLDCUP_MAKER_DRAFT_KEY,

            JSON.stringify(draft)

          );

        } catch (draftError) {

          console.error(

            "월드컵 임시저장 실패:",

            draftError

          );

        }

      }, 250);



    return () => {

      window.clearTimeout(timer);

    };

  }, [

    contentLanguage,

    title,

    desc,

    titleTranslations,

    descriptionTranslations,

    titleTranslationLanguages,

    originalLanguage,

    category,

    tags,

    candidates,

  ]);



  useEffect(() => {

    let mounted = true;



    async function fetchUser() {

      try {

        const {

          data: {

            user: currentUser,

          },

          error: userError,

        } =

          await supabase.auth.getUser();



        if (userError) {

          throw userError;

        }



        if (!mounted) {

          return;

        }



        // 비회원

        if (!currentUser) {

          setUser(null);

          return;

        }



        // 회원이면 프로필까지 가져오기

        const {

          data: profile,

          error: profileError,

        } = await supabase

          .from("public_member_names")

          .select("nickname")

          .eq(

            "id",

            currentUser.id

          )

          .single();



        if (profileError) {

          console.error(

            "프로필 조회 실패:",

            profileError

          );

        }



        if (!mounted) {

          return;

        }



        setNickname(

          profile?.nickname ||

            ""

        );



        setUser(

          currentUser

        );

      } catch (

        fetchError

      ) {

        console.error(

          "사용자 정보 조회 실패:",

          fetchError

        );



        if (mounted) {

          setUser(null);

        }

      } finally {

        if (mounted) {

          setAuthChecked(

            true

          );

        }

      }

    }



    fetchUser();



    return () => {

      mounted = false;

    };

  }, []);



  useEffect(() => {

    return () => {

      candidatesRef.current.forEach(

        (candidate) => {

          revokeBlobUrl(

            candidate.image

          );

        }

      );

    };

  }, []);



  const {

    isBanned,

    banInfo,

  } = useBanCheck(user);



function addCandidate() {

  setCandidates((current) => {

    // 앞으로 추가할 수 있는 남은 개수

    const remaining =

      MAX_CANDIDATES - current.length;



    if (remaining <= 0) {

      alert(

        t("max_candidates", {

          count: MAX_CANDIDATES,

        }) ||

          `You can add up to ${MAX_CANDIDATES} candidates.`

      );



      return current;

    }



    // 기본 10개 추가

    // 최대 개수에 가까우면 남은 개수만 추가

    const addCount = Math.min(10, remaining);



    const newCandidates = Array.from(

      { length: addCount },

      () => ({

        id: uuidv4(),

        name: "",

        image: "",

        file: null,

      })

    );



    return [

      ...current,

      ...newCandidates,

    ];

  });

}



  function updateCandidate(

    index,

    value

  ) {

    setCandidates(

      (current) =>

        current.map(

          (

            candidate,

            candidateIndex

          ) => {

            if (

              candidateIndex !==

              index

            ) {

              return candidate;

            }



            if (

              candidate.image !==

                value.image &&

              isBlobUrl(

                candidate.image

              )

            ) {

              revokeBlobUrl(

                candidate.image

              );

            }



            return value;

          }

        )

    );

  }



  function clearAllCandidates() {
    if (loading || !window.confirm(t("clear_all_candidates_confirm"))) return;
    candidates.forEach(candidate => revokeBlobUrl(candidate.image));
    setCandidates([]);
  }

  function removeCandidate(

    index

  ) {

    if (

      candidates.length <= 2

    ) {

      return;

    }



    setCandidates(

      (current) => {

        const candidateToRemove =

          current[index];



        revokeBlobUrl(

          candidateToRemove?.image

        );



        return current.filter(

          (

            _,

            candidateIndex

          ) =>

            candidateIndex !==

            index

        );

      }

    );

  }



  /*

   * =====================================================

   * 다중 파일 업로드

   * =====================================================

   *

   * 이미지:

   *   JPG / PNG / AVIF / WebP / SVG

   *   → normalizeImageFile()

   *   → 최종 WebP

   *

   */

  async function handleFiles(

    fileList

  ) {

    const selectedFiles =

      Array.from(

        fileList || []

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

        t(

          "max_upload_files",

          {

            count:

              MAX_UPLOAD,

          }

        ) ||

          `You can upload up to ${MAX_UPLOAD} files at once.`

      );



      return;

    }



const filledCandidateCount =

  candidates.filter(

    (candidate) =>

      candidate.name ||

      candidate.image ||

      candidate.file

  ).length;



if (

  filledCandidateCount +

    selectedFiles.length >

  MAX_CANDIDATES

) {

      alert(

        t(

          "max_candidates",

          {

            count:

              MAX_CANDIDATES,

          }

        ) ||

          `You can add up to ${MAX_CANDIDATES} candidates.`

      );



      return;

    }



    const processedCandidates =

      [];



    const rejectedFiles =

      [];



    for (

      const file of

      selectedFiles

    ) {

const video = isMp4File(file);
const image = !video && isImageFile(file);



if (!image && !video) {

  rejectedFiles.push(

    `${file.name}: ${

      "Only supported images or MP4 videos can be uploaded."

    }`

  );



  continue;

} 



      // 원본 이미지 최대 6MB

      if (

        image &&

        file.size >

          (isGifFile(file) ? GIF_MAX_INPUT_BYTES : IMAGE_MAX_INPUT_BYTES)

      ) {

        rejectedFiles.push(

          `${file.name}: ${

            isGifFile(file) ? GIF_SIZE_HELP : t(

              "only_images_under_6mb"

            ) ||

            "Image exceeds 6MB"

          }`

        );



        continue;

      }



      let finalFile = video ? await prepareMp4File(file).catch(error => {
        rejectedFiles.push(`${file.name}: ${error.message}`); return null;
      }) : file;
      if (!finalFile) continue;



      // 이미지면 무조건 최종 WebP 정규화

      if (image) {

        try {

          finalFile =

            await normalizeImageFile(

              file

            );

        } catch (

          compressionError

        ) {

          console.error(

            "이미지 변환/압축 최종 실패:",

            file.name,

            compressionError

          );



          rejectedFiles.push(

            `${file.name}: ${

              compressionError?.message ||

              t(

                "image_compression_failed"

              ) ||

              "Image compression failed"

            }`

          );



          continue;

        }

      }



      processedCandidates.push(

        {

          id: uuidv4(),



          name:

            cleanCandidateName(

              file.name

            ),



          image:

            URL.createObjectURL(

              finalFile

            ),



          file:

            finalFile,

        }

      );

    }



    if (

      rejectedFiles.length >

      0

    ) {

      alert(

        `${

          t(

            "some_files_not_added",
            { defaultValue: "Some files could not be added." }
          ) ||

          "Some files could not be added."

        }\n\n${rejectedFiles.join(

          "\n"

        )}`

      );

    }



    if (

      processedCandidates.length ===

      0

    ) {

      return;

    }



    setCandidates(

      (current) => {

        const updated = [

          ...current,

        ];



        let processedIndex =

          0;



        /*

         * 비어 있는 기존 후보 슬롯부터 채움

         */

        for (

          let index = 0;

          index <

            updated.length &&

          processedIndex <

            processedCandidates.length;

          index += 1

        ) {

          if (

            !updated[index]

              .image &&

            !updated[index]

              .name

          ) {

            revokeBlobUrl(

              updated[index]

                .image

            );



            updated[index] =

              processedCandidates[

                processedIndex

              ];



            processedIndex +=

              1;

          }

        }



        /*

         * 남은 파일은 후보 배열 뒤에 추가

         */

        while (

          processedIndex <

          processedCandidates.length

        ) {

          updated.push(

            processedCandidates[

              processedIndex

            ]

          );



          processedIndex +=

            1;

        }



        return updated;

      }

    );

  }



  function handleDrag(

    event

  ) {

    event.preventDefault();

    event.stopPropagation();



    if (

      event.type ===

        "dragenter" ||

      event.type ===

        "dragover"

    ) {

      setDragActive(true);

    } else if (

      event.type ===

      "dragleave"

    ) {

      setDragActive(false);

    }

  }

    async function handleSubmit(

    event

  ) {

    event.preventDefault();

    setError("");



    if (loading) {

      return;

    }



  const videoError = sourceError(candidates, i18n.language);
if (videoError) {
  setError(videoError);
  return;
}
const list = candidates

  .map((candidate) => ({

    ...candidate,



    name: String(

      candidate.name || ""

    ).trim(),



    image: String(

      candidate.image || ""

    ).trim(),



    id:

      candidate.id ||

      uuidv4(),

  }))



  // 이름 / 이미지 / 파일이 전부 없는 완전 빈칸은 자동 제외

  .filter((candidate) => {

    const hasName =

      Boolean(candidate.name);



    const hasImage =

      Boolean(candidate.image);



    const hasFile =

      candidate.file instanceof File;



    return (

      hasName ||

      hasImage ||

      hasFile || Boolean(candidate.videoSourceUrl?.trim())

    );

  });





// 뭔가 입력한 후보인데 이름만 없는 경우만 차단

const candidateWithoutName =

  list.find(

    (candidate) =>

      !candidate.name

  );



if (candidateWithoutName) {

  setError(

    t("candidate_name_required") ||

      "Please enter a name for each candidate you use."

  );



  return;

}



// 제목 필수

if (!title.trim()) {

  setError(

    t("enter_title") ||

      "Please enter a title."

  );



  return;

}





// 후보 최소 2명

    if (

      list.length < 2

    ) {

      setError(

        t(

          "add_at_least_two_candidates"

        ) ||

          "Please add at least two candidates."

      );



      return;

    }



    // 후보 이름 중복 검사

    const nameMap = {};



    list.forEach(

      (candidate) => {

        const normalizedName =

          candidate.name.toLowerCase();



        if (

          !nameMap[

            normalizedName

          ]

        ) {

          nameMap[

            normalizedName

          ] = [];

        }



        nameMap[

          normalizedName

        ].push(

          candidate.name

        );

      }

    );



    const duplicates =

      Object.values(

        nameMap

      ).filter(

        (names) =>

          names.length > 1

      );



    if (

      duplicates.length > 0

    ) {

      const duplicateNames =

        duplicates

          .map(

            (names) =>

              names[0]

          )

          .join(", ");



      setError(

        t(

          "duplicate_candidate_names",

          {

            names:

              duplicateNames,

          }

        ) ||

          `Duplicate candidate names: ${duplicateNames}`

      );



      return;

    }



    setLoading(true);



    try {

      // 로그인 사용자 확인

      const {

        data: {

          user:

            currentUser,

        },

        error:

          userError,

      } =

        await supabase.auth.getUser();



      if (userError) {

        throw userError;

      }



      if (

        !currentUser?.id

      ) {

        throw new Error(

          "No login info."

        );

      }



      /*

       * =====================================================

             * =====================================================

       *

       * CandidateInput에서 개별 선택한 이미지도

       * 여기서 최종적으로 normalizeImageFile()을 거친다.

       *

       * 결과:

       * - SVG → WebP

       * - JPG → WebP

       * - PNG → WebP

       * - AVIF → WebP

       * - WebP ≤1MB → 그대로

          */

     const BATCH_SIZE = 10;



const updatedList = [];



for (

  let start = 0;

  start < list.length;

  start += BATCH_SIZE

) {

  const batch = list.slice(

    start,

    start + BATCH_SIZE

  );



  const batchResults =

    await Promise.all(

      batch.map(

        async (candidate) => {

          let imageUrl =

            candidate.image;



          if (candidate.file) {

            let uploadFile =

              candidate.file;



            const fileIsImage =

              isImageFile(

                uploadFile

              );



            if (!fileIsImage && !isMp4File(uploadFile)) {

              throw new Error(

                `${uploadFile.name}: Only supported images or MP4 videos can be uploaded.`

              );

            }



            /*

             * 이미지 원본 6MB 제한

             */

            if (

              uploadFile.size >

              (isMp4File(uploadFile) ? MP4_MAX_BYTES : isGifFile(uploadFile) ? GIF_MAX_INPUT_BYTES : IMAGE_MAX_INPUT_BYTES)

            ) {

              const sizeMB =

                (

                  uploadFile.size /

                  1024 /

                  1024

                ).toFixed(2);



              throw new Error(

                `${uploadFile.name}: ${isMp4File(uploadFile) ? MP4_SIZE_HELP : isGifFile(uploadFile) ? GIF_SIZE_HELP : "Image exceeds 6MB."} (${sizeMB}MB)`

              );

            }



            /*

             * 최종 WebP 정규화

             */

            try {

              uploadFile =

                isMp4File(uploadFile) ? await prepareMp4File(uploadFile) : await normalizeImageFile(uploadFile);

            } catch (

              normalizeError

            ) {

              console.error(

                "최종 이미지 변환 실패:",

                candidate.file?.name,

                normalizeError

              );



              throw new Error(

                `${

                  candidate.file

                    ?.name ||

                  "image"

                }: ${

                  normalizeError

                    ?.message ||

                  "이미지 변환에 실패했습니다."

                }`

              );

            }



            /*

             * 최종 파일은 WebP 또는 검증된 원본 GIF

             */

            if (

              !["image/webp", "image/gif", "video/mp4"].includes(uploadFile.type)

            ) {

              throw new Error(

                `${uploadFile.name}: WebP 변환에 실패했습니다.`

              );

            }



            /*

             * 최종 이미지 1MB 제한

             */

            if (

              uploadFile.size >

              (isMp4File(uploadFile) ? MP4_MAX_BYTES : isGifFile(uploadFile) ? GIF_MAX_BYTES : IMAGE_MAX_OUTPUT_BYTES)

            ) {

              const sizeMB =

                (

                  uploadFile.size /

                  1024 /

                  1024

                ).toFixed(2);



              throw new Error(

                `${uploadFile.name}: ${isMp4File(uploadFile) ? MP4_SIZE_HELP : isGifFile(uploadFile) ? GIF_SIZE_HELP : "Compressed image exceeds 1MB."} (${sizeMB}MB)`

              );

            }



            /*

             * Supabase Storage 업로드

             */

            imageUrl =

              await uploadCandidateImage(

                uploadFile,

                nickname ||

                  currentUser.id

              );

          }



          /*

           * 이미지 URL도 파일도 없으면 기본 썸네일

           */

          if (!imageUrl) {

            imageUrl =

              DEFAULT_THUMB_URL;

          }



          return {

            id: candidate.id,

            name: candidate.name,

            image: imageUrl,
            ...videoSourceProps(candidate),

            image_reused: !candidate.file && Boolean(candidate.image),

          };

        }

      )

    );



  updatedList.push(

    ...batchResults

  );

}



      /*

       * =====================================================

       * 새 월드컵 저장

       * =====================================================

       */

const finalTitleTranslations = {

  ...titleTranslations,

  [contentLanguage]: title,

};

const finalDescriptionTranslations = {

  ...descriptionTranslations,

  [contentLanguage]:
    String(desc || "").trim(),

};

const resolvedOriginalLanguage = originalLanguage || contentLanguage;

const originalTitle = String(

  finalTitleTranslations[resolvedOriginalLanguage] || title || ""

).trim();

const originalDescription = String(

  finalDescriptionTranslations[resolvedOriginalLanguage] ||
    finalDescriptionTranslations[contentLanguage] ||
    ""

).trim();



const cleanTitleTranslations = Object.fromEntries(

  Object.entries(finalTitleTranslations)

    .map(([code, value]) => [code, String(value || "").trim()])

    .filter(([, value]) => value)

);

const cleanDescriptionTranslations = Object.fromEntries(

  Object.entries(finalDescriptionTranslations)

    .map(([code, value]) => [code, String(value || "").trim()])

    .filter(([, value]) => value)

);



const newCup = {

  title: originalTitle,



  description: originalDescription,



  title_translations: cleanTitleTranslations,

  description_translations: cleanDescriptionTranslations,



  original_language:

    resolvedOriginalLanguage,



  category:

    category,



  tags:

    getCleanTags(),



data:

  updatedList,



  created_at:

    new Date().toISOString(),



  owner:

    currentUser.id,



  creator:

    currentUser.id,

};



      const id =

        await addWorldcupGame(

          newCup

        );

      try {

        sessionStorage.removeItem(

          WORLDCUP_MAKER_DRAFT_KEY

        );

      } catch (draftClearError) {

        console.error(

          "월드컵 임시저장 삭제 실패:",

          draftClearError

        );

      }



      alert(

        t(

          "worldcup_saved_id",

          {

            id,

          }

        ) ||

          `Worldcup saved!\nID: ${id}`

      );



      if (onCreate) {

        onCreate({

          ...newCup,

          id,

        });

      }



      /*

       * 기존 blob URL 정리

       */

      candidates.forEach(

        (

          candidate

        ) => {

          revokeBlobUrl(

            candidate.image

          );

        }

      );



      /*

       * 폼 초기화

       */

setTitle("");

setDesc("");

setTitleTranslations({});

setDescriptionTranslations({});

setTitleTranslationLanguages([]);

setOriginalLanguage(null);

setCategory("etc");

setTags(["", "", ""]);



setCandidates([

        {

          id: uuidv4(),

          name: "",

          image: "",

          file: null,

        },

        {

          id: uuidv4(),

          name: "",

          image: "",

          file: null,

        },

      ]);

      navigate(

  `/${contentLanguage}/select-round/${id}`

);

    } catch (

      submitError

    ) {

      console.error(

        "월드컵 저장 실패:",

        submitError

      );



      setError(

        submitError

          ?.message ||

          t(

            "save_failed_try_again"

          ) ||

          "Failed to save. Please try again."

      );

    } finally {

      setLoading(false);

    }

  }

    if (!authChecked) {

    return (

      <div

        style={{

          minHeight: 500,

          display: "flex",

          alignItems: "center",

          justifyContent: "center",

          color: "#202534",

        }}

      >

        Loading...

      </div>

    );

  }



  if (!user) {

    const currentLang =

      (

        window.location.pathname.split(

          "/"

        )[1] || "en"

      ).toLowerCase();



    const guideUrl =

      currentLang === "ko"

        ? "/ko/blog/how-to-create-ideal-type-world-cup"

        : `/${currentLang}/blog/how-to-create-ideal-type-world-cup`;



    const loginUrl =

      `/${currentLang}/login`;



    return (

      <div

        style={{

          padding: mobile

            ? "40px 18px"

            : "60px 20px",



          textAlign: "center",



          maxWidth: 700,



          margin: "0 auto",

        }}

      >

        {/* 만드는 방법 글 보기 */}

        <div

          style={{

            background: "#fff",



            borderRadius: 16,



            padding: mobile

              ? "24px 18px"

              : "30px",



            marginBottom: 28,



            boxShadow:

              "0 4px 16px rgba(25,32,52,0.07)",

          }}

        >

          <h2

            style={{

              color: "#111827",



              marginTop: 0,



              marginBottom: 12,



              fontSize: mobile

                ? 24

                : 29,

            }}

          >

            {currentLang ===

            "ko"

              ? "이상형 월드컵 만드는 방법"

              : localizeExtraUi("How to Create a Worldcup")}

          </h2>



          <p

            style={{

              color: "#5542b8",



              lineHeight: 1.7,



              marginBottom: 22,

            }}

          >

            {currentLang ===

            "ko"

              ? "처음 만드는 분들을 위한 이상형 월드컵 만들기 가이드를 확인해보세요."

              : localizeExtraUi("Check out our guide to learn how to create your own Worldcup.")}

          </p>



          <button

            type="button"

            onClick={() => {

              window.location.href =

                guideUrl;

            }}

            style={{

              ...mainButtonStyle(

                mobile

              ),



              padding: mobile

                ? "11px 20px"

                : "12px 28px",



              fontSize: mobile

                ? 17

                : 19,



              borderRadius: 10,



              cursor: "pointer",

            }}

          >

            {currentLang ===

            "ko"

              ? "만드는 방법 보기"

              : localizeExtraUi("View Creation Guide")}

          </button>

        </div>



        {/* 로그인 안내 */}

        <h2

          style={{

            color: "#202534",



            fontSize: mobile

              ? 22

              : 26,



            marginBottom: 20,

          }}

        >

          {t(

            "login_required_create_worldcup"

          ) ||

            "Please log in to create a Worldcup."}

        </h2>



        {/* 로그인 버튼 */}

        <button

          type="button"

          onClick={() => {

            window.location.href =

              loginUrl;

          }}

          style={{

            ...mainButtonStyle(

              mobile

            ),



            padding: mobile

              ? "11px 30px"

              : "13px 38px",



            fontSize: mobile

              ? 18

              : 20,



            borderRadius: 10,



            cursor: "pointer",

          }}

        >

          {t("login") ||

            "Login"}

        </button>

      </div>

    );

  }



  if (isBanned) {

    return (

      <div

        style={{

          padding: 60,



          textAlign: "center",



          color: "#b42346",



          fontWeight: 700,

        }}

      >

        🚫{" "}

        {t(

          "banned_from_creating_worldcups"

        ) ||

          "You are banned from creating Worldcups."}



        <br />



        {banInfo?.expires_at && (

          <div>

            {t(

              "ban_expires_at"

            ) ||

              "Ban expires at"}

            :{" "}

            {banInfo.expires_at

              .replace(

                "T",

                " "

              )

              .slice(

                0,

                16

              )}

          </div>

        )}



        {banInfo?.reason && (

          <div>

            {t(

              "ban_reason"

            ) ||

              "Reason"}

            :{" "}

            {banInfo.reason}

          </div>

        )}

      </div>

    );

  }



  return (

    <div

style={{

  maxWidth: 700,



  margin: "40px auto",



  background: "#fff",



  color: "#000",



  borderRadius: 18,



  boxShadow:

    "0 4px 16px rgba(25,32,52,0.07)",



  padding: mobile

    ? 18

    : 30,



  position: "relative",

}}

    >

      <h2

        style={{

          textAlign: "center",



          fontWeight: 800,



          marginBottom: 20,



          fontSize: mobile

            ? 24

            : 29,



          letterSpacing: "-1px",



          color: COLORS.main,

        }}

      >

        {t(

          "create_worldcup"

        ) ||

          "Create Worldcup"}

      </h2>



      {/* 월드컵 만들기 가이드 */}

      <div

        style={{

          background: "#f3f9ff",



          border:

            "1.5px solid #d3eafd",



          borderRadius: 12,



          padding: mobile

            ? "14px 14px"

            : "16px 18px",



          marginBottom: 20,



          textAlign: "center",

        }}

      >

        <div

          style={{

            fontSize: mobile

              ? 17

              : 18,



            fontWeight: 800,



            color: "#222",



            marginBottom: 6,

          }}

        >

          📘{" "}

          {t(

            "worldcup_guide_title"

          ) ||

            "How to Create an Ideal Type World Cup"}

        </div>



        <div

          style={{

            fontSize: mobile

              ? 15

              : 16,



            color: "#666",



            lineHeight: 1.5,



            marginBottom: 11,

          }}

        >

          {t(

            "worldcup_guide_description"

          ) ||

            "Check out our guide to learn how to create your own World Cup."}

        </div>



        <button

          type="button"

          onClick={() => {

            const lang =

              window.location.pathname.split(

                "/"

              )[1] || "en";



            window.location.href =

              `/${lang}/blog/how-to-create-ideal-type-world-cup`;

          }}

          style={{

            background: "#fff",



            color: "#5542b8",



            border:

              "1.5px solid #dde2ea",



            borderRadius: 8,



            padding: mobile

              ? "8px 15px"

              : "9px 18px",



            fontSize: mobile

              ? 15

              : 16,



            fontWeight: 800,



            cursor: "pointer",

          }}

        >

          {t(

            "view_creation_guide"

          ) ||

            "View Guide"}{" "}

          →

        </button>

      </div>



      <form

        onSubmit={

          handleSubmit

        }

        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            event.target?.tagName !== "TEXTAREA"
          ) {
            event.preventDefault();
          }
        }}

      >

        <div style={{ ...creatorWarningStyle, marginBottom: 20 }}>

          ⚠️ {getCreatorSafetyCopy(i18n.language).warning}

        </div>

        {/* 콘텐츠 원본 언어 */}

<div

  style={{

    marginBottom: 22,

  }}

>

  <label

    style={{

      fontWeight: 700,

      fontSize: 19,

      color: "#223",

      display: "block",

    }}

  >

    🌐 {t("content_language")}



    <select

      value={contentLanguage}

      onChange={(event) =>

        changeContentLanguageAndPage(event.target.value)

      }

      disabled={loading}

      style={{

        width: "100%",

        marginTop: 6,

        padding: 10,

        borderRadius: 8,

        border: "1.5px solid #bbb",

        fontSize: mobile ? 16 : 18,

        boxSizing: "border-box",

        background: "#fff",

        color: "#000",

        cursor: loading ? "default" : "pointer",

      }}

    >

      {CONTENT_LANGUAGE_OPTIONS.map((item) => (

        <option

          key={item.value}

          value={item.value}

        >

          {item.label}

        </option>

      ))}

    </select>

  </label>

</div>

        <WorldcupCandidateImporter disabled={loading} onImport={(selected) => {
          const result = mergeImportedCandidates(candidates, selected, uuidv4, MAX_CANDIDATES);
          setCandidates(result.rows);
          return result;
        }} />

        {/* 드래그 앤 드롭 업로드 */}

        <div

          onDrop={(

            event

          ) => {

            event.preventDefault();



            setDragActive(

              false

            );



            handleFiles(

              event

                .dataTransfer

                .files

            );

          }}

          onDragOver={

            handleDrag

          }

          onDragEnter={

            handleDrag

          }

          onDragLeave={

            handleDrag

          }

          onClick={() =>

            fileInputRef.current?.click()

          }

          style={{

            border:

              "2.5px dashed #3caeff",



            borderRadius: 18,



            padding: mobile

              ? "38px 12px"

              : "46px 32px",



            marginBottom: 24,



            textAlign: "center",



            background:

              dragActive

                ? "#d3eafdcc"

                : "#f3f9ff",



            cursor: "pointer",



            fontSize: mobile

              ? 20

              : 24,



            fontWeight: 700,



            color: "#5542b8",



            letterSpacing:

              "-0.5px",



            minHeight: mobile

              ? 90

              : 120,



            display: "flex",



            alignItems:

              "center",



            justifyContent:

              "center",



            transition:

              "background 0.18s, border-color 0.18s",

          }}

        >

          <input

            ref={

              fileInputRef

            }

            type="file"



           accept=".jpg,.jpeg,.png,.gif,.webp,.avif,.svg,.mp4,image/jpeg,image/png,image/gif,image/webp,image/avif,image/svg+xml,video/mp4"



            multiple



            style={{

              display: "none",

            }}



            onChange={async (

              event

            ) => {

              await handleFiles(

                event.target

                  .files

              );



              // 같은 파일 재선택 가능

              event.target.value =

                "";

            }}



            disabled={

              loading

            }

          />



         <span>

  <span

    style={{

      fontSize: mobile ? 22 : 28,

    }}

  >

    📁

  </span>



  <br />



  <span

    style={{

      display: "block",

      marginTop: 8,

      fontSize: mobile ? 18 : 21,

      fontWeight: 800,

    }}

  >

    {t("drag_upload_images") ||

      "Drag and drop images here, or click to upload."}

  </span>



  <span

    style={{

      display: "block",

      marginTop: 6,

      fontSize: mobile ? 14 : 16,

      fontWeight: 600,

      opacity: 0.72,

    }}

  >

    JPG · PNG · WebP · AVIF · SVG: Max 6MB / GIF: Max 20MB → 8MB / MP4: Max 8MB

  </span>

  <div

  style={{

    marginTop: 10,

    fontSize: mobile ? 16 : 18,

    fontWeight: 700,

    lineHeight: 1.55,

  color: "#5542b8",

    wordBreak: "keep-all",

  }}

>

  ⚠️ {t("game_guide_upload")}

</div>



  <span

    style={{

      display: "block",

      marginTop: 3,

      fontSize: mobile ? 13 : 15,

      fontWeight: 500,

      opacity: 0.58,

    }}

  >

    MP4: Max 8MB. Muted playback. YouTube links are also supported.

  </span>

</span>

        </div>



        {/* 제목 */}

        <div style={{ fontWeight: 800, marginBottom: 8 }}>
          {originalTitleLabel(i18n.language, contentLanguage)}
        </div>
        <input

          value={title}

          onChange={(

            event

          ) =>

            handleTitleChange(

              event.target

                .value

            )

          }

          placeholder={

            t(

              "worldcup_title"

            ) ||

            "Worldcup Title"

          }

          maxLength={WORLDCUP_TITLE_MAX_LENGTH}

          style={{

            width: "100%",



            padding: 10,



            borderRadius: 8,



            border:

              "1.5px solid #bbb",



            fontSize: mobile

              ? 17

              : 20,



            marginBottom: 16,



            boxSizing:

              "border-box",

          }}

          disabled={

            loading

          }

        />

        {/* 다른 언어 제목/설명 */}
        <div
          style={{
            marginTop: -6,
            marginBottom: 16,
          }}
        >
          <button
            type="button"
            onClick={addTitleTranslation}
            disabled={loading || !getAvailableTranslationLanguage()}
            style={{
              padding: "9px 14px",
              borderRadius: 8,
              border: `1.5px solid ${COLORS.main}66`,
              background: "#ffffff",
              color: COLORS.main,
              fontSize: mobile ? 14 : 16,
              fontWeight: 800,
              cursor:
                loading || !getAvailableTranslationLanguage()
                  ? "default"
                  : "pointer",
              opacity: !getAvailableTranslationLanguage() ? 0.55 : 1,
            }}
          >
            {otherLanguageCopy.add}
          </button>

          {titleTranslationLanguages.length > 0 && (
            <div
              style={{
                marginTop: 10,
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              {titleTranslationLanguages.map((languageCode) => {
                const otherUsed = new Set(
                  titleTranslationLanguages.filter((code) => code !== languageCode)
                );

                return (
                  <div
                    key={languageCode}
                    style={{
                      padding: 10,
                      border: "1px solid #d8dfeb",
                      borderRadius: 10,
                      background: "#f8fafc",
                    }}
                  >
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: mobile
                          ? "1fr"
                          : "180px 1fr auto",
                        gap: 8,
                        alignItems: "center",
                      }}
                    >
                      <select
                        value={languageCode}
                        onChange={(event) =>
                          changeTitleTranslationLanguage(
                            languageCode,
                            event.target.value
                          )
                        }
                        disabled={loading}
                        style={{
                          height: 42,
                          padding: "0 10px",
                          borderRadius: 8,
                          border: "1px solid #bfcbe0",
                          background: "#fff",
                          fontSize: 15,
                          fontWeight: 700,
                        }}
                      >
                        {CONTENT_LANGUAGE_OPTIONS.map((item) => (
                          <option
                            key={item.value}
                            value={item.value}
                            disabled={
                              item.value === contentLanguage ||
                              otherUsed.has(item.value)
                            }
                          >
                            {item.label}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        value={titleTranslations[languageCode] || ""}
                        onChange={(event) =>
                          setTitleTranslations((current) => ({
                            ...current,
                            [languageCode]: event.target.value,
                          }))
                        }
                        placeholder={otherLanguageCopy.title}
                        maxLength={WORLDCUP_TITLE_MAX_LENGTH}
                        disabled={loading}
                        style={{
                          width: "100%",
                          height: 42,
                          padding: "0 11px",
                          borderRadius: 8,
                          border: "1px solid #bfcbe0",
                          boxSizing: "border-box",
                          fontSize: mobile ? 14 : 16,
                        }}
                      />

                      <button
                        type="button"
                        onClick={() => removeTitleTranslation(languageCode)}
                        disabled={loading}
                        style={{
                          minHeight: 42,
                          padding: "0 12px",
                          borderRadius: 8,
                          border: "1px solid #d8dfeb",
                          background: "#ffffff",
                          color: "#b42346",
                          fontWeight: 800,
                          cursor: loading ? "default" : "pointer",
                        }}
                      >
                        {otherLanguageCopy.remove}
                      </button>
                    </div>

                    <textarea
                      value={descriptionTranslations[languageCode] || ""}
                      onChange={(event) =>
                        setDescriptionTranslations((current) => ({
                          ...current,
                          [languageCode]: event.target.value,
                        }))
                      }
                      placeholder={otherLanguageCopy.description}
                      maxLength={400}
                      rows={2}
                      disabled={loading}
                      style={{
                        width: "100%",
                        marginTop: 8,
                        padding: 10,
                        borderRadius: 8,
                        border: "1px solid #bfcbe0",
                        boxSizing: "border-box",
                        fontSize: mobile ? 14 : 15,
                        resize: "vertical",
                      }}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>



        {/* 설명 */}

        <textarea

          value={desc}

          onChange={(

            event

          ) =>

            handleDescriptionChange(

              event.target

                .value

            )

          }

          placeholder={

            t(

              "description_optional"

            ) ||

            "Description (optional)"

          }

          maxLength={400}

          rows={2}

          style={{

            width: "100%",



            padding: 10,



            borderRadius: 8,



            border:

              "1.5px solid #bbb",



            fontSize: mobile

              ? 15

              : 17,



            marginBottom: 18,



            boxSizing:

              "border-box",

          }}

          disabled={

            loading



          }

        />

{/* 태그 */}

<div

  style={{

    marginBottom: 18,

  }}

>

  <div

    style={{

      fontWeight: 700,

      fontSize: mobile ? 16 : 18,

      marginBottom: 7,

      color: "#000",

    }}

  >

    {t("tags") || "Tags"}

  </div>



  <div

    style={{

      display: "grid",

      gridTemplateColumns: mobile

        ? "1fr"

        : "repeat(3, 1fr)",

      gap: 8,

    }}

  >

    {tags.map((tag, index) => (

      <input

        key={index}

        type="text"

        value={tag}

        maxLength={21}

        disabled={loading}

        placeholder={`#${t("tag") || "Tag"} ${index + 1}`}

        onChange={(event) => {

          const value = event.target.value

            .replace(/^#+/, "")

            .slice(0, 20);



          setTags((prev) =>

            prev.map((item, itemIndex) =>

              itemIndex === index ? value : item

            )

          );

        }}

        style={{

          width: "100%",

          padding: 10,

          borderRadius: 8,

          border: "1.5px solid #bbb",

          fontSize: mobile ? 15 : 17,

          boxSizing: "border-box",

          background: "#fff",

          color: "#000",

        }}

      />

    ))}

  </div>



  <div

    style={{

      marginTop: 6,

      fontSize: mobile ? 13 : 14,

      color: "#596579",

    }}

  >

    {t("tags_help") ||

      "Up to 3 tags · 20 characters each"}

  </div>

</div>

        {/* 카테고리 */}

        <div

          style={{

            marginBottom: 18,

          }}

        >

<div

  style={{

    fontWeight: 700,

    fontSize: mobile ? 16 : 18,

    marginBottom: 7,

    color: "#000",

  }}

>

  {t("category") || "Category"}{" "}

  <span style={{ color: "#b42346" }}>*</span>

</div>



          <select

            value={category}

            onChange={(event) =>

              setCategory(event.target.value)

            }

            disabled={loading}

            style={{

              width: "100%",

              padding: 10,

              borderRadius: 8,

border: "1.5px solid #bbb",

              fontSize: mobile ? 16 : 18,

              boxSizing: "border-box",

       background: "#fff",

color: "#000",

              cursor: loading ? "default" : "pointer",

            }}

          >



{CATEGORY_OPTIONS.map((item) => (

  <option

    key={item.value}

    value={item.value}

    style={{

      background: "#fff",

      color: "#000",

    }}

  >

    {t(`category_${item.value}`, {

      defaultValue: item.label,

    })}

  </option>

))}

          </select>

        </div>



        {/* 후보 */}

        <div

          style={{

            marginBottom: 18,

          }}

        >

          <div

            style={{

              fontWeight: 700,



              marginBottom: 7,

            }}

          >

            {t(

              "candidates"

            ) ||

              "Candidates"}{" "}



            <span

              style={{

                color: "#596579",



                fontWeight: 400,



                fontSize: mobile

                  ? 15

                  : 17,

              }}

            >

              (

              {

                candidates.length

              }{" "}

              /{" "}

              {

                MAX_CANDIDATES

              }

              )

            </span>

          </div>



          <button type="button" disabled={loading || !candidates.length}
            onClick={clearAllCandidates}
            style={{marginBottom:14,padding:"10px 16px",border:"1px solid #ef9aaa",borderRadius:8,background:"#fff0f2",color:"#b42346",fontWeight:700}}>
            {t("clear_all_candidates")}
          </button>

          {candidates.map(

            (

              candidate,

              index

            ) => (

              <CandidateInput

                key={

                  candidate.id

                }



                value={

                  candidate

                }



                onChange={(

                  value

                ) =>

                  updateCandidate(

                    index,

                    value

                  )

                }



                onRemove={() =>

                  removeCandidate(

                    index

                  )

                }



                disabled={

                  loading

                }



                minCandidates={

                  candidates.length <=

                  2

                }

              />

            )

          )}



          {/* 후보 추가 */}

          <button

            type="button"

            onClick={

              addCandidate

            }

            style={{

              ...mainButtonStyle(

                mobile

              ),



              fontSize: 17,



              padding: mobile

                ? "8px 16px"

                : "10px 22px",



              borderRadius: 8,



              marginTop: 6,



              width: mobile

                ? "100%"

                : undefined,

            }}

            disabled={

              loading ||

              candidates.length >=

                MAX_CANDIDATES

            }

          >

            +{" "}

            {t(

              "add_candidate"

            ) ||

              "Add Candidate"}

          </button>

        </div>



        {/* 오류 */}

        {error && (

          <div

            style={{

              color:

                COLORS.danger ||

                "#b42346",



              marginBottom: 10,



              textAlign:

                "center",

            }}

          >

            {error}

          </div>

        )}



        {/* 저장 / 취소 */}

        <div

          style={{

            display: "flex",



            gap: 12,



            marginTop: 8,

          }}

        >

          <button

            type="submit"

            style={{

              ...mainButtonStyle(

                mobile

              ),



              fontSize: mobile

                ? 17

                : 19,



              borderRadius: 10,



              padding: mobile

                ? "11px 0"

                : "13px 0",

            }}

            disabled={

              loading

            }

          >

            {loading

              ? t(

                  "saving"

                ) ||

                "Saving..."

              : t(

                  "save"

                ) ||

                "Save"}

          </button>



          <button

            type="button"

            onClick={

              onCancel

            }

            style={{

              ...grayButtonStyle(

                mobile

              ),



              fontSize: mobile

                ? 17

                : 19,



              borderRadius: 10,



              padding: mobile

                ? "11px 0"

                : "13px 0",

            }}

            disabled={

              loading

            }

          >

            {t(

              "cancel"

            ) ||

              "Cancel"}

          </button>

        </div>

      </form>

    </div>

  );

}



export default WorldcupMaker;



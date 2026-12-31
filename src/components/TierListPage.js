import {TemplateDirectory, Highlights, useDirectory} from './catalog/TemplateDirectory';
import labels from './catalog/labels.json';
import {searchLabel} from '../seo/homeSearchTerms';
import GameSearchTerms, {useTypedSearch} from './GameSearchTerms';
import PublicListLinks from './PublicListLinks';
import tierSourcePages from '../utils/tierSourcePage';
import TierCardPreview from './tierList/TierCardPreview';
import {tierAliasSource} from '../utils/tierSearchAliases';
import {tierPresetSearchFilter, normalizeTierSearch} from '../utils/tierSearchFilter';
import updatedLabels from '../locales/tierCardUpdatedLabels.json';
import {withTierCardDates} from '../utils/tierCardDates';
import "./tierPresetCards.css";
import tierDetailSeo from "../seo/tierDetailSeo";
import PageIntro from "./PageIntro";
import ContentLanguageSelect from "./ContentLanguageSelect";
import { templateTitle } from "../utils/templateTitles";
import {localizeExtraUi} from "../utils/newLanguageUi";
import {contentRevision} from "../utils/contentTrashApi";
import listSeo from "../seo/listSeo";
import ContentNav from "./ContentNav";
import { normalizeTags } from "./TierTagTools";
import React, {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";


import MediaRenderer from "./MediaRenderer";
import Seo from "../seo/Seo";
import { supabase as sessionClient } from "../utils/supabaseClient";
import { createClient } from "@supabase/supabase-js";
import publicConfig from "../utils/publicSupabaseConfig";
import "../styles/presetCardSizes.css";


const TierListMaker = lazy(() => import("./TierListMaker"));

// Only anonymous reads may use the shared card, date and author caches.
const publicTierClient = createClient(publicConfig.url, publicConfig.key, {
  auth: {persistSession:false, autoRefreshToken:false, detectSessionInUrl:false, storageKey:"onepickgame-public-tier"},
});
const PAGE_SIZE = 8;
const PRESET_PAGE_SIZE = 12;
const TIER_LIST_CACHE_TTL = 60000;
const tierListPageCache = new Map();
const tierListPageInflight = new Map();

async function getCachedTierListRows(key, loader) {
  key = `${contentRevision("tier-list")}:${key}`;
  const now = Date.now();
  const cached = tierListPageCache.get(key);

  if (cached && now - cached.at < TIER_LIST_CACHE_TTL) {
    return cached.data;
  }

  if (tierListPageInflight.has(key)) {
    return tierListPageInflight.get(key);
  }

  const request = Promise.resolve()
    .then(loader)
    .then((data) => {
      if (tierListPageCache.size >= 40 && !tierListPageCache.has(key)) tierListPageCache.delete(tierListPageCache.keys().next().value);
      tierListPageCache.set(key, {
        at: Date.now(),
        data,
      });
      return data;
    })
    .finally(() => {
      tierListPageInflight.delete(key);
    });

  tierListPageInflight.set(key, request);
  return request;
}

const CATEGORY_VALUES = [
  "all",
  "game",
  "entertainment",
  "animation",
  "food",
  "sports",
  "other",
];

const SORT_VALUES = [
  "latest",
  "popular",
  "mostCreated",
];

function getAllowedParam(search, key, allowed, fallback) {
  const value = new URLSearchParams(search || "").get(key);
  return allowed.includes(value) ? value : fallback;
}

function buildFilterSlug(base, filters) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

const LANGUAGES = [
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

const RECOMMENDED_PRESET_TITLE = {
  ko: "⭐ 추천 티어표 만들기",
  en: "⭐ Recommended Tier List Presets",
  ja: "⭐ おすすめTier表を作る",
  zh: "⭐ 推荐排行榜模板",
  es: "⭐ Plantillas de Tier List recomendadas",
  fr: "⭐ Modèles de Tier List recommandés",
  vi: "⭐ Mẫu Tier List đề xuất",
  de: "⭐ Empfohlene Tier-List-Vorlagen",
  ru: "⭐ Рекомендуемые шаблоны тир-листа",
  id: "⭐ Preset Tier List Rekomendasi",
  pt: "⭐ Modelos de Tier List recomendados",
  hi: "⭐ सुझाए गए Tier List प्रीसेट",
  tr: "⭐ Önerilen Tier List Şablonları",
  th: "⭐ เทมเพลต Tier List แนะนำ",
  ar: "⭐ قوالب Tier List مقترحة",
  bn: "⭐ প্রস্তাবিত Tier List প্রিসেট",

"it":"⭐ Modelli di classifica consigliati",
"pl":"⭐ Polecane szablony rankingów",
"nl":"⭐ Aanbevolen tierlijstsjablonen",
"cs":"⭐ Doporučené šablony žebříčků"
};

function readTranslationMap(value) {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
    } catch {
      return {};
    }
  }
  return {};
}

function getLocalizedWorldcupTitle(cup, lang) {
  const translations = readTranslationMap(cup?.title_translations);
  const legacyTranslations = readTranslationMap(cup?.translations?.title);

  return (
    translations?.[lang] ||
    translations?.en ||
    legacyTranslations?.[lang] ||
    legacyTranslations?.en ||
    cup?.[`title_${lang}`] ||
    cup?.title_en ||
    cup?.title ||
    ""
  );
}

function TierSearchBar({value, onChange, onSubmit, label, startRef}) {
  const {t} = useTranslation();
  return (
    <div className="home-search-language-row tier-query" ref={startRef} tabIndex={startRef ? -1 : undefined}>
      <form className="tier-search-form" role="search" aria-label={label} onSubmit={onSubmit}>
        <input
          type="search"
          value={value}
          aria-label={label}
          onChange={event => onChange(event.target.value)}
          placeholder={t("tierList.page.searchPlaceholder")}
        />
        <button type="submit" aria-label={t("tierList.common.search")} title={t("tierList.common.search")}>
          🔍
        </button>
      </form>
    </div>
  );
}

function TierListPage(props) {
  const {search} = useLocation();
  return new URLSearchParams(search).get("mine") === "1"
    ? <PersonalTierList {...props}/>
    : <TierListView {...props} mineOnly={false} authChecked currentUserId={null}/>;
}

function PersonalTierList(props) {
  const [currentUserId, setCurrentUserId] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    let mounted = true, sessionReported = false;

    sessionClient.auth.getUser().then(({ data }) => {
      if (!mounted || sessionReported) return;
      setCurrentUserId(data?.user?.id || null);
      setAuthChecked(true);
    });

    const { data: authListener } = sessionClient.auth.onAuthStateChange(
      (_event, session) => {
        if (!mounted) return;
        sessionReported = true;
        setCurrentUserId(session?.user?.id || null);
        setAuthChecked(true);
      }
    );

    return () => {
      mounted = false;
      authListener?.subscription?.unsubscribe?.();
    };
  }, []);

  // A different owner gets new local state, including profiles and sources.
  return <TierListView {...props} key={currentUserId || "guest"} mineOnly
    authChecked={authChecked} currentUserId={currentUserId}/>;
}

function TierListView({
  mineOnly, authChecked, currentUserId,
  worldcupList = [],
  listingAd = null,
}) {
  const supabase = mineOnly ? sessionClient : publicTierClient;
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const lang = (
    i18n.language || "en"
  ).split("-")[0];

  const changeTierLanguage = async (newLang) => {
  try {
    await i18n.changeLanguage(newLang);
    if ((i18n.language || "en").split(/[-_]/)[0] !== newLang) return;

    localStorage.setItem(
      "onepickgame_lang",
      newLang
    );

    const parts = location.pathname
      .split("/")
      .filter(Boolean);

    if (
      parts.length > 0 &&
      LANGUAGES.some(
        (item) => item.code === parts[0]
      )
    ) {
      parts[0] = newLang;
    } else {
      parts.unshift(newLang);
    }

    const newPath =
      "/" + parts.join("/");

    navigate(
      newPath +
        (location.search || "") +
        (location.hash || ""),
      {
        replace: true,
      }
    );
  } catch (error) {
    console.error(
      "언어 변경 실패:",
      error
    );
  }
};

  const sourceWorldcupFilter = useMemo(() => {
    const params = new URLSearchParams(location.search || "");
    return String(params.get("source") || "").trim();
  }, [location.search]);

  const presetNameFilter = useMemo(() => {
    const params = new URLSearchParams(location.search || "");
    return String(params.get("preset") || "").trim();
  }, [location.search]);

  const excludedTierId = useMemo(() => new URLSearchParams(location.search).get("exclude") || "", [location.search]);

  const tagFilter = useMemo(() => normalizeTags([new URLSearchParams(location.search).get("tag") || ""])[0] || "", [location.search]);
  const initialCategory = getAllowedParam(
    location.search,
    "category",
    CATEGORY_VALUES,
    "all"
  );
  const initialSort = getAllowedParam(
    location.search,
    "sort",
    SORT_VALUES,
    "latest"
  );
  const [isMobile, setIsMobile] =
    useState(
      typeof window !== "undefined"
        ? window.innerWidth < 600
        : false
    );

  const [
    tierLists,
    setTierLists,
  ] = useState([]);

  const [
    profileMap,
    setProfileMap,
  ] = useState({});

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    loadingMore,
    setLoadingMore,
  ] = useState(false);

  const [
    loadError,
    setLoadError,
  ] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [collectionInput, setCollectionInput] = useState("");
  const [collectionKeyword, setCollectionKeyword] = useState("");

  const [
    category,
    setCategory,
  ] = useState(initialCategory);

  const [
    sort,
    setSort,
  ] = useState(initialSort);

  const [
    page,
    setPage,
  ] = useState(0);

  const [
    hasMore,
    setHasMore,
  ] = useState(false);

  const [
    managedTierPresets,
    setManagedTierPresets,
  ] = useState([]);

  const [
    tierPresetLoaded,
    setTierPresetLoaded,
  ] = useState(false);

  const [presetPage, setPresetPage] = useState(0);
  const presetLookup = searchLabel(searchKeyword, lang);
  const collectionLookup = searchLabel(collectionKeyword, lang);
  const presetSearchFilter = tierPresetSearchFilter(presetLookup);
  const [presetHasMore, setPresetHasMore] = useState(false);
  const [presetError, setPresetError] = useState("");
  const [presetRetry, setPresetRetry] = useState(0);

  const updateTierFilterUrl = (nextCategory, nextSort) => {
    const params = new URLSearchParams(location.search || "");

    if (nextCategory && nextCategory !== "all") {
      params.set("category", nextCategory);
    } else {
      params.delete("category");
    }

    if (nextSort && nextSort !== "latest") {
      params.set("sort", nextSort);
    } else {
      params.delete("sort");
    }

    const query = params.toString();
    navigate(
      `${location.pathname}${query ? `?${query}` : ""}${location.hash || ""}`,
      { replace: false, state: { preserveScroll: true } }
    );
  };

  const changeSort = (nextSort) => {
    setSort(nextSort);
    updateTierFilterUrl(category, nextSort);
  };

  useEffect(() => {
    const nextCategory = getAllowedParam(
      location.search,
      "category",
      CATEGORY_VALUES,
      "all"
    );
    const nextSort = getAllowedParam(
      location.search,
      "sort",
      SORT_VALUES,
      "latest"
    );

    if (nextCategory !== category) {
      setPresetPage(0);
      setCategory(nextCategory);
    }

    if (nextSort !== sort) {
      setSort(nextSort);
    }
  }, [location.search]);

  useEffect(() => {
    if (mineOnly || !presetSearchFilter) return undefined;
    let live = true;
    setTierPresetLoaded(false);
    setPresetError("");
    if (presetPage === 0) setManagedTierPresets([]);
    getCachedTierListRows(`sources-v2:${PRESET_PAGE_SIZE}:${category}:${presetPage}:${presetSearchFilter}`, () =>
      tierSourcePages.loadTierSourcePage(publicTierClient,{filter:presetSearchFilter,term:normalizeTierSearch(presetLookup),category,offset:presetPage*PRESET_PAGE_SIZE,pageSize:PRESET_PAGE_SIZE})
    ).then(rows => {
      if (!live) return;
      // One extra metadata row tells us whether the next page exists, without a count query.
      const pageRows = rows.slice(0, PRESET_PAGE_SIZE);
      setManagedTierPresets(previous => presetPage ? [...previous, ...pageRows] : pageRows);
      setPresetHasMore(rows.length > PRESET_PAGE_SIZE);
    }).catch(error => {
      if (live) { setPresetError(error.message); setPresetHasMore(false); }
    }).finally(() => { if (live) setTierPresetLoaded(true); });
    return () => { live = false; };
  }, [category, presetPage, mineOnly, presetLookup, presetSearchFilter, presetRetry]);

  const listMetadata = listSeo.getListSeo('tier-list',lang,location.search);
  const pageNumber = listMetadata.page || 1;
  const searchingTemplates = Boolean(presetSearchFilter);
  const directory = useDirectory('tier',lang,category,pageNumber,!mineOnly && !presetSearchFilter);
  const recommendedPresets = presetSearchFilter ? managedTierPresets : directory.templates;

  /* =====================================================
     모바일 체크
  ===================================================== */

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(
        window.innerWidth < 600
      );
    };

    window.addEventListener(
      "resize",
      handleResize
    );

    return () =>
      window.removeEventListener(
        "resize",
        handleResize
      );
  }, []);

  /* =====================================================
     티어표 작성자 닉네임
  ===================================================== */

  const loadProfiles =
    useCallback(async (rows) => {
      const ids =
        Array.from(
          new Set(
            rows
              .map(
                (row) =>
                  row?.user_id
              )
              .filter(Boolean)
          )
        );

      if (
        ids.length === 0
      ) {
        return;
      }

      const {
        data,
        error,
      } = await supabase
        .from("public_member_names")
        .select(
          "id, nickname"
        )
        .in(
          "id",
          ids
        );

      if (error) {
        console.warn(
          "Tier list profile lookup failed",
          error
        );
        return;
      }

      setProfileMap(
        (prev) => {
          const next = {
            ...prev,
          };

          (data || []).forEach(
            (profile) => {
              next[
                String(
                  profile.id
                )
              ] =
                profile.nickname ||
                "";
            }
          );

          return next;
        }
      );
    }, [supabase]);

  /* =====================================================
     티어표 목록 조회
  ===================================================== */

  const tierListRequestSeqRef = useRef(0);
  const lastListKey = useRef(null);

  const loadTierLists =
    useCallback(
      async ({
        nextPage = 0,
        append = false,
      } = {}) => {
        const requestSeq = ++tierListRequestSeqRef.current;
        const listKey = JSON.stringify({
          category,
          collectionKeyword: collectionLookup,
          sort,
          mineOnly,
          currentUserId: currentUserId || "",
          tagFilter: tagFilter || "",
          sourceWorldcupFilter: sourceWorldcupFilter || "",
          presetNameFilter: presetNameFilter || "",
        });

        if (lastListKey.current !== listKey) {
          lastListKey.current = listKey;
          setTierLists([]);
          setHasMore(false);
          setPage(0);
        }

        append
          ? setLoadingMore(true)
          : setLoading(true);

        setLoadError("");

        if (mineOnly && !authChecked) {
          append ? setLoadingMore(false) : setLoading(false);
          return;
        }

        if (mineOnly && !currentUserId) {
          setTierLists([]);
          setHasMore(false);
          append ? setLoadingMore(false) : setLoading(false);
          return;
        }

        try {
          const from =
            nextPage *
            PAGE_SIZE;

          const to =
            from +
            PAGE_SIZE;

          const term = normalizeTierSearch(normalizeTags([collectionLookup])[0]);
          const aliasSource = tierAliasSource(term);
          const cleanSearch = aliasSource ? '' : term;
          const fields = "id, user_id, guest_nickname, title, title_translations, source_worldcup_id, category, thumbnail_url, candidate_count, has_one_pick, view_count, like_count, comment_count, clone_count, created_at, tier_labels, tiers, candidates, tier_preview_counts";
          let query;
          if (cleanSearch) {
            // The RPC filters and ranks IDs first, then builds only PAGE_SIZE + 1 previews.
            // POST keeps absent UUID filters as SQL null rather than the string "null".
            query = supabase.rpc('tier_search_page_v1', {
              p_term: cleanSearch,
              p_sort: sort,
              p_start: from,
              p_category: category === "all" ? null : category,
              p_owner: mineOnly ? currentUserId : null,
              p_source: sourceWorldcupFilter || null,
              p_preset: sourceWorldcupFilter ? null : presetNameFilter || null,
              p_tag: tagFilter || null,
            }).select(fields);
          } else if (tagFilter) {
            // Apply every filter before building the eight previews + next-page probe.
            query = supabase.rpc('tier_tag_page_v1', {
              p_tag: tagFilter,
              p_sort: sort,
              p_start: from,
              p_category: category === "all" ? null : category,
              p_owner: mineOnly ? currentUserId : null,
              p_source: sourceWorldcupFilter || null,
              p_preset: sourceWorldcupFilter ? null : presetNameFilter || null,
              p_alias: aliasSource || null,
            }).select(fields);
          } else {
            query = supabase.from("tier_list_home_cards").select(fields);
            if (aliasSource) query = query.eq("source_worldcup_id", aliasSource);
            if (mineOnly && currentUserId) query = query.eq("user_id", currentUserId);
            if (sourceWorldcupFilter) {
              query = query.eq("source_worldcup_id", sourceWorldcupFilter);
            } else if (presetNameFilter) {
              query = query.eq("tier_labels->>_sourcePresetName", presetNameFilter);
            }
            if (category !== "all") query = query.eq("category", category);
            if (sort === "popular") {
              query = query.order("like_count", {ascending:false}).order("view_count", {ascending:false});
            } else if (sort === "mostCreated") {
              query = query.order("clone_count", {ascending:false});
            }
            query = query.order("created_at", {ascending:false}).order("id", {ascending:true}).range(from, to);
          }

          const requestKey = JSON.stringify([listKey, nextPage]);
          const readRows = async () => {
            const {data, error} = await query;
            if (error) throw error;
            return Array.isArray(data) ? data : [];
          };
          const rows = await (mineOnly ? readRows() : getCachedTierListRows(requestKey, readRows));

          if (requestSeq !== tierListRequestSeqRef.current) {
            return;
          }

          const visibleRows =
            rows.slice(
              0,
              PAGE_SIZE
            );

          setTierLists(
            (prev) =>
              append
                ? [
                    ...prev,
                    ...visibleRows,
                  ]
                : visibleRows
          );

          setHasMore(
            rows.length >
              PAGE_SIZE
          );

          setPage(
            nextPage
          );

          loadProfiles(
            visibleRows
          );
        } catch (
          error
        ) {
          if (requestSeq !== tierListRequestSeqRef.current) {
            return;
          }

          console.error(
            "Tier list page load failed",
            error
          );

          setLoadError(
            t(
              "tierList.page.loadFailed"
            )
          );
        } finally {
          if (requestSeq === tierListRequestSeqRef.current) {
            setLoading(false);
            setLoadingMore(false);
          }
        }
      },
      [
        category,
        collectionLookup,
        sort,
        mineOnly,
        authChecked,
        currentUserId,
        excludedTierId,
        tagFilter,
        sourceWorldcupFilter,
        presetNameFilter,
        loadProfiles,
        supabase,
        t,
      ]
    );

  useEffect(() => {
    if(pageNumber>1&&!searchingTemplates)return;
    loadTierLists({
      nextPage: 0,
      append: false,
    });
  }, [loadTierLists,pageNumber,searchingTemplates]);

  // The main field searches both sections. Editing the lower field scopes
  // subsequent changes to the collection without reloading the preset carousel.
  function searchBoth(value) {
    setSearchInput(value);
    setCollectionInput(value);
  }

  const applySearch = useCallback(() => {
    if (searchInput.trim() !== searchKeyword) {
      setPresetPage(0);
      setSearchKeyword(searchInput.trim());
    }
    setCollectionKeyword(collectionInput.trim());
  }, [searchInput, searchKeyword, collectionInput]);

  useEffect(() => {
    if (searchInput.trim() === searchKeyword && collectionInput.trim() === collectionKeyword) return;
    const timer = setTimeout(applySearch, 300);
    return () => clearTimeout(timer);
  }, [applySearch, searchInput, searchKeyword, collectionInput, collectionKeyword]);

  function submitSearch(event) {
    event.preventDefault();
    applySearch();
  }

 // Render search results as soon as their previews arrive. Look up timestamps
 // alongside names and sources, only for visible cards, never for the lookahead.
 useEffect(()=>{
   const pending=tierLists.filter(row=>!row.updated_at&&row.created_at);
   if(!pending.length)return;
   let live=true;
   const ids=pending.map(({id,created_at})=>({id,created_at}));
   const readDates = () => withTierCardDates(supabase,ids);
   (mineOnly ? readDates() : getCachedTierListRows('dates:'+JSON.stringify(ids.map(row=>row.id)),readDates))
    .then(dates=>{
      if(!live)return;
      const values=new Map(dates.filter(row=>row.updated_at).map(row=>[row.id,row.updated_at]));
      if(!values.size)return;
      setTierLists(current=>current.map(row=>
        !row.updated_at&&values.get(row.id)?{...row,updated_at:values.get(row.id)}:row
      ));
    }).catch(()=>{ /* A missing timestamp must not hide usable cards. */ });
   return()=>{live=false;};
 },[tierLists,mineOnly,supabase]);
 const [sourceTitleMap,setSourceTitleMap]=useState({});
 const sourceTitleIds=JSON.stringify([...new Set(tierLists.map(item=>item.source_worldcup_id).filter(Boolean))].sort());
 useEffect(()=>{
  let live=true;const ids=JSON.parse(sourceTitleIds);
  if(!ids.length){setSourceTitleMap({});return;}
  supabase.from('worldcups').select('id,title,title_translations,tier_preset_title_translations').in('id',ids).is('deleted_at',null)
   .then(({data,error})=>{if(live&&!error)setSourceTitleMap(Object.fromEntries((data||[]).map(cup=>[String(cup.id),cup])));}).catch(()=>{});
  return()=>{live=false;};
 },[sourceTitleIds,supabase]);
 const cards = useMemo(() => {
  return tierLists.map((item) => {
    const titleTranslations =
  readTranslationMap(item?.title_translations);

const displayTitle =
  titleTranslations?.[lang] ||
  titleTranslations?.en ||
  item?.title ||
  "Tier List";
    const candidates = Array.isArray(item?.candidates)
      ? item.candidates
      : [];

    const candidateById = new Map(
      candidates.map((candidate) => [
        String(candidate?.id),
        candidate,
      ])
    );

    const firstRankedCandidate =
      ["S", "A+", "A", "B", "C", "D", "F"]
        .flatMap((tier) =>
          Array.isArray(item?.tiers?.[tier]) ? item.tiers[tier] : []
        )
        .map((candidateId) => candidateById.get(String(candidateId)))
        .find((candidate) => candidate?.image);

    const firstImageCandidate =
      candidates.find((candidate) => candidate?.image);

    const previewImage =
      item?.thumbnail_url ||
      firstRankedCandidate?.image ||
      firstImageCandidate?.image ||
      "";

    /* =========================================
       사용한 원본 월드컵 / 프리셋 찾기
    ========================================= */

    const sourceCup =
      item?.source_worldcup_id
        ? sourceTitleMap[String(item.source_worldcup_id)] || worldcupList.find(
            (cup) =>
              String(cup?.id) ===
              String(
                item.source_worldcup_id
              )
          )
        : null;

    const presetName =
      sourceCup
        ? templateTitle(sourceCup,"tier",lang)
        : String(
            item?.tier_labels?._sourcePresetName || ""
          ).trim();

    const tierPreview = ["S", "A+", "A", "B"].map((tier) => {
      const ids = Array.isArray(item?.tiers?.[tier])
        ? item.tiers[tier]
        : [];

      const previewCandidates = ids
        .map((candidateId) => candidateById.get(String(candidateId)))
        .filter(Boolean)
        .slice(0, 5);

      return {
        tier,
        candidates: previewCandidates,
        remaining: Math.max(0, Number(item?.tier_preview_counts?.[tier] ?? ids.length) - previewCandidates.length),
      };
    });

    const hasTierPreview = tierPreview.some(
      (row) => row.candidates.length > 0 || row.remaining > 0
    );

    /* =========================================
       최종 카드 데이터
    ========================================= */

  return {
  ...item,

  displayTitle: tierDetailSeo.getTierPublicTitle({...item,_sourcePreset:sourceCup},lang,item.user_id?profileMap[String(item.user_id)]:(item.guest_nickname||t("tierList.common.guestAuthor")),displayTitle),

  previewImage,
  presetName,
  tierPreview,
  hasTierPreview,

      author:
        item.user_id
          ? profileMap[
              String(item.user_id)
            ] ||
            t(
              "tierList.common.unknownAuthor"
            )
          : item.guest_nickname ||
            t(
              "tierList.common.guestAuthor"
            ),
    };
  });
}, [
  tierLists,
  profileMap,
  sourceTitleMap,
  worldcupList,
  lang,
  t,
]);

  const renderPresetCard = (cup) => {
      const title = templateTitle(cup, "tier", lang, "Tier List");
      return <Link className="tier-recommendation-card" key={cup.id} to={`/${lang}/tier-list/create/${cup.id}${presetSearchFilter ? "?from=worldcup-search" : ""}`} style={{ minWidth: 0, border: "1px solid #bfdbfe", borderRadius: 12, overflow: "hidden", background: "#fff", color: "#202534", textDecoration: "none", boxShadow: "0 8px 22px #0f172a15" }}>
        <div className="tier-recommendation-image" style={{ width: "100%", background: "#eff6ff" }}>
          {cup.tier_preset_thumbnail_url ? <MediaRenderer url={cup.tier_preset_thumbnail_url} alt={title} playable={false} loading="lazy" deferUntilVisible viewportMargin="0px" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 25%", display: "block" }} /> : <div aria-hidden="true" style={{ height: "100%", display: "grid", placeItems: "center", fontSize: 44 }}>📊</div>}
        </div>
        <div style={{ padding: "12px 10px", minHeight: 65, boxSizing: "border-box", textAlign: "center", display: "grid", placeItems: "center", fontWeight: 900, fontSize: isMobile ? 14 : 16 }}><span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{title}</span></div>
      </Link>;
  };
  const seoSlug = listMetadata.slug;
  const seoTitle = listMetadata.title;
  const seoDescription = listMetadata.description;
  const seoIndexable = !searchInput.trim() && !collectionInput.trim() && listMetadata.indexable && !mineOnly && !sourceWorldcupFilter && !presetNameFilter && !tagFilter;
  const showPublicLinks = pageNumber===1 && seoIndexable && !searchKeyword && !searchInput.trim() && !collectionKeyword && !collectionInput.trim();
  const makerStart = useRef(null);
  const templateStart = useRef(null);
  const collectionStart = useRef(null);
  const jumpToSection = ref => {
    ref.current?.focus({preventScroll:true});
    ref.current?.scrollIntoView({block:'start'});
  };
  const collectionTitle = lang === "ko" ? "만들어진 티어표 모음" : t("tierList.page.allTitle");
  const foundPreset = searchKeyword === collectionKeyword && tierPresetLoaded && !presetError && recommendedPresets.length;
  const foundList = !loading && !loadError && tierLists.length;
  const noteSearch = useTypedSearch(lang, 'tier',
    !mineOnly && collectionInput.trim() === collectionKeyword && (foundList || foundPreset) ? collectionKeyword : ''
  );
  const retryLabel = t('retry', {defaultValue: lang === 'ko' ? '다시 시도' : localizeExtraUi('Retry')});

  return (
    <>
      <Seo
        lang={lang}
        slug={seoSlug}
        title={seoTitle}
        description={seoDescription}
        indexable={seoIndexable}
      />

    {mineOnly && <ContentNav active="tier-list" user={currentUserId} authChecked={authChecked} />}
    <div className={`tier-page${mineOnly ? " is-personal" : ""}`}
      style={{
        minHeight: "100vh",
        background: "linear-gradient(180deg, #eff6ff 0%, #ffffff 230px, #f8fafc 100%)",
        color: "#202534",
      }}
    >
<div className="tier-page-container"
  style={{
    width: "100%",
maxWidth: isMobile ? 430 : 1780,
    margin: "0 auto",
    padding: isMobile
      ? "20px 10px"
      : "22px 22px",
    boxSizing: "border-box",
    position: "relative",
  }}
>
<div className="tier-home-intro">
  <PageIntro icon="📊" title={listMetadata.heading || t("tierList.page.title")} description={seoDescription} />
  <ContentLanguageSelect />
  {!mineOnly && pageNumber===1 && !searchInput.trim() && !searchKeyword &&
    <div className="opg-start opg-start-tier">
      <button type="button" onClick={()=>jumpToSection(templateStart)}>{(labels[lang]||labels.en).tier} <span aria-hidden="true">↓</span></button>
      <button type="button" onClick={()=>jumpToSection(makerStart)}>{lang==="ko"?"직접 만들기":t("tierList.maker.pageTitle")} <span aria-hidden="true">↓</span></button>
      <button type="button" onClick={()=>jumpToSection(collectionStart)}>{collectionTitle} <span aria-hidden="true">↓</span></button>
    </div>}
</div>
   {!mineOnly && !presetSearchFilter && !sourceWorldcupFilter && !tagFilter && !presetNameFilter && <Highlights d={directory}/>}
{!mineOnly && pageNumber===1 && (
  <section ref={makerStart} tabIndex={-1} className="tier-maker-anchor" aria-label={t("tierList.maker.pageTitle")}>
  <Suspense fallback={<div className="tier-list-loading route-data-pending" role="status" aria-label={t("tierList.common.loading")} />}>
    <TierListMaker worldcupList={worldcupList} embedded />
  </Suspense>
  </section>
)}
<TierSearchBar
  startRef={templateStart}
  label={t("tierList.page.searchPlaceholder")}
  value={searchInput}
  onChange={value => { noteSearch(value); searchBoth(value); }}
  onSubmit={submitSearch}
/>
{!mineOnly && (
  <GameSearchTerms lang={lang} game="tier" value={searchInput} onSelect={searchBoth}/>
)}
{!mineOnly && searchInput.trim() === searchKeyword && (!searchKeyword || presetSearchFilter) && <section id="tier-presets" className="tier-recommendations" style={{ width: "100%", maxWidth: "none", boxSizing: "border-box" }}>
  <h2 style={{textAlign:'center',color:'#1d4ed8',fontSize:isMobile?24:32}}>{(labels[lang]||labels.en).tier}</h2>
  <nav className="tier-recommendation-filters" style={{display:'flex',flexWrap:'wrap',gap:7,justifyContent:'center'}}>
   {CATEGORY_VALUES.map(value=><Link key={value} className="tier-filter" aria-current={category===value?'page':undefined}
     state={{preserveScroll:true}} to={'/'+lang+'/tier-list'+(value==='all'?'':'?category='+value)}
     style={{padding:'7px 11px',borderRadius:999,border:'1px solid #d1dded',background:category===value?'#2563eb':'#fff',
     color:category===value?'white':'#202534',fontSize:isMobile?15:16,fontWeight:900}}>{t('tierList.categories.'+value)}</Link>)}
  </nav>
  {!presetSearchFilter?<TemplateDirectory d={directory}/>:<>
  <div className="tier-recommendation-grid">
    {recommendedPresets.map(renderPresetCard)}
  {!recommendedPresets.length && tierPresetLoaded && !presetError && <p role="status">{t("tierList.common.noResults",{defaultValue:lang==="ko"?"검색 결과가 없습니다.":"No results"})}</p>}
  </div>
  {!tierPresetLoaded && <div className="tier-list-loading" role="status" aria-label={t("tierList.common.loading")}><span aria-hidden="true" /></div>}
  {showPublicLinks && !recommendedPresets.length && (!tierPresetLoaded || presetError) &&
    <PublicListLinks kind="presets" lang={lang} category={category} sort={sort}/>}
  {presetError && <p role="alert" style={{ textAlign: "center", color: "#b42346" }}>
    {t("tierList.page.loadFailed")} <button type="button" onClick={() => setPresetRetry(value => value + 1)}>{retryLabel}</button>
  </p>}
  {presetHasMore && tierPresetLoaded && <div className="tier-load-more-wrap" style={{ textAlign: "center", margin: 20 }}><button className="tier-presets-more tier-load-more" type="button" onClick={() => setPresetPage(previous => previous + 1)} style={{ border: "2px solid #2563eb", borderRadius: 8, padding: "12px 24px", color: "#1d4ed8", background: "#fff", fontWeight: 800 }}>{t("tierList.common.loadMore", { defaultValue: lang === "ko" ? "더 보기" : localizeExtraUi("Load more") })}</button></div>}
</>}
</section>}

{(pageNumber===1||!!presetSearchFilter)&&<>
{listingAd}
<section ref={collectionStart} tabIndex={-1} className="tier-community-filters" aria-label={t("tierList.page.title")}>
<h2
  style={{
    margin: "24px 0 4px",
    textAlign: "center",
    fontSize: isMobile ? 24 : 30,
    fontWeight: 950,
    color: "#202534",
  }}
>
  {collectionTitle}
</h2>
{!mineOnly && (
  <TierSearchBar
    label={collectionTitle}
    value={collectionInput}
    onChange={value => { noteSearch(value); setCollectionInput(value); }}
    onSubmit={submitSearch}
  />
)}
<div
            style={{
              display:
                "flex",

              gap: 7,

              justifyContent:
                "center",

              flexWrap:
                "wrap",

              marginTop:
                10,
            }}
          >
            {SORT_VALUES.map(
              (value) => (
                <button
                  key={
                    value
                  }
                  type="button"
                  aria-pressed={sort === value}
                  className="tier-filter"
                  onClick={() =>
                    changeSort(
                      value
                    )
                  }
                  style={{
                    padding:
                      "7px 11px",

                    borderRadius:
                      8,

                    border:
                      sort ===
                      value
                        ? "1px solid #55d6ff"
                        : "1px solid #dde2ea",

                    background: sort === value ? "#2563EB" : "#ffffff",

                    color: sort === value ? "#ffffff" : "#1D4ED8",

                    fontSize:
                      isMobile ? 15 : 16,

                    fontWeight:
                      900,

                    cursor:
                      "pointer",
                  }}
                >
                  {t(
                    `tierList.sort.${value}`
                  )}
                </button>
              )
            )}
          </div>

</section>
        {loadError && (
          <div
            style={{
              marginTop: 18,

              padding: 12,

              borderRadius:
                8,

              background:
                "#ffffff",

              border:
                "1px solid #dde2ea",

              color:
                "#b42346",

              textAlign:
                "center",

              fontWeight:
                800,
            }}
          >
            {loadError}
            {!cards.length && <button type="button" onClick={() => loadTierLists()}>{retryLabel}</button>}
          </div>
        )}

        {tagFilter && <div style={{textAlign:"center",color:"#1D4ED8",margin:12}}><button type="button" onClick={() => navigate(`/${lang}/tier-list`)} style={{color:"inherit",background:"#ffffff",border:"1px solid #19bfff",borderRadius:20,padding:"6px 12px",cursor:"pointer"}}>#{tagFilter} ×</button></div>}
        {showPublicLinks && !cards.length && (loading || loadError) &&
          <PublicListLinks kind="tiers" lang={lang} category={category} sort={sort}/>}
        {loading ? (
          <div className="tier-list-loading" role="status" aria-label={t("tierList.common.loading")}><span aria-hidden="true" /></div>
        ) : loadError && !cards.length ? null : cards.length ===
          0 ? (
          <div
            style={{
              padding:
                "54px 10px",

              textAlign:
                "center",

              color:
                "#1D4ED8",

              fontWeight:
                800,
            }}
          >
            {t(
              "tierList.page.empty"
            )}
          </div>
        ) : (
          <>
            <div className="tier-cards-grid">
              {cards.map(
                (item) => (
                  <Link
                    className="tier-list-card"
                    key={item.id}
                    to={`/${lang}/tier-list/${item.id}`}
                    style={{
                      display: "block",
                      textDecoration: "none",
                      padding:
                        0,

                      border:
                        "1px solid #bfdbfe",

                      borderRadius:
                        12,

                      overflow:
                        "hidden",

                      background:
                        "#ffffff",

                      color:
                        "#202534",

                      cursor:
                        "pointer",

	                      textAlign:
	                        "left",

	                      boxShadow:
	                        "0 14px 32px rgba(15,23,42,0.10)",

	                      transition:
	                        "transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease",
	                    }}
	                  >
                    <TierCardPreview item={item} isMobile={isMobile}/>

                    <div
                      style={{
	                          padding:
	                            isMobile ? 9 : 10,
                      }}
                    >
                      <div
                   className="tier-card-title" title={item.displayTitle || ""}
                        style={{
                          marginTop: 0,
	                          fontSize: isMobile ? 18 : 21,
                          fontWeight: 900,
                          lineHeight: 1.35,
                          minHeight: 0,
                          maxHeight: 49,
                          display: "-webkit-box",
                          WebkitBoxOrient: "vertical",
                          WebkitLineClamp: 2,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          overflowWrap: "anywhere",
                          wordBreak: "break-word",
                        }}
                      >
                  {item.displayTitle}
                      </div>

                      <div className="tier-card-meta">
                        <span>
                          👤{" "}
                          {item.candidate_count ||
                            0}
                        </span>

                        <span>
                          👁{" "}
                          {item.view_count ||
                            0}
                        </span>

                        <span>
                          ♥{" "}
                          {item.like_count ||
                            0}
                        </span>

                        <span>
                          💬{" "}
                          {item.comment_count ||
                            0}
                        </span>

                        <span>
                          ↻{" "}
                          {item.clone_count ||
                            0}
                        </span>
                        {item.updated_at&&<span className="tier-card-updated">{updatedLabels[lang]||updatedLabels.en}: {new Intl.DateTimeFormat(lang,{year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(item.updated_at))}</span>}
                      </div>
                    </div>
                  </Link>
                )
              )}
            </div>

            {hasMore && (
              <div className="tier-load-more-wrap"
                style={{
                  textAlign:
                    "center",

                  marginTop:
                    20,
                }}
              >
                <button className="tier-list-more tier-load-more"
                  type="button"
                  disabled={
                    loadingMore
                  }
                  onClick={() =>
                    loadTierLists({
                      nextPage:
                        page + 1,

                      append:
                        true,
                    })
                  }
                  style={{
                    padding:
                      "16px 36px",

                    minWidth: 240,
                    maxWidth: "100%",
                    minHeight: 58,
                    fontSize: 18,

                    borderRadius:
                      12,

                    border:
                      "2px solid #667085",

                    background:
                      "#ffffff",

                    color:
                      "#202534",

                    fontWeight:
                      900,

                    cursor:
                      loadingMore
                        ? "default"
                        : "pointer",

                    opacity:
                      loadingMore
                        ? 0.6
                        : 1,
                  }}
                >
                  {loadingMore
                    ? t(
                        "tierList.common.loading"
                      )
                    : t(
                        "tierList.page.loadMore"
                      )}
                </button>
              </div>
            )}
          </>
        )}
      </>}
      </div>
    </div>
    </>
  );
}

export default TierListPage;





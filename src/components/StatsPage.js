import ImageSource from "./worldcup/ImageSource";
import WorldcupCreationCards from './templates/WorldcupCreationCards';
import WorldcupReportButton from './sharing/WorldcupReportButton';
import SocialShareButtons from './sharing/SocialShareButtons';
import worldcupFlowCopy from "./worldcup/worldcupFlowCopy.json";
import voteCopy from "../locales/verifiedVotes.json";
import statsTableLabels from "../locales/statsTableLabels.json";
import { statsPageWithSelected } from "../utils/statsPageWithSelected";
import StatsCandidateName from "./StatsCandidateName";
import { filterCurrentCandidateStats } from "../utils/worldcupCandidateChanges";
import { readStatsCache, writeStatsCache } from "../utils/statsCache";
import React, {

  useState,

  useEffect,


  useMemo,

  lazy,

  Suspense,

  useRef,

} from "react";

import { useParams } from "react-router-dom";

import { fetchWinnerStatsFromDB } from "../utils";

import { useTranslation } from "react-i18next";

import { supabase } from "../utils/supabaseClient";
import { getWorldcupTitle } from "../utils/localization";



// 무거운 컴포넌트는 지연 로딩

const MediaRenderer = lazy(() => import("./MediaRenderer"));

const CommentBox = lazy(() => import("./CommentBox"));



/* ========================= 상수/유틸 ========================= */

const PERIODS = [

  { labelKey: "all", value: null },

  { labelKey: "month_1", value: 30 },

  { labelKey: "month_3", value: 90 },

  { labelKey: "month_6", value: 180 },

  { labelKey: "year_1", value: 365 },

];







function percent(n, d, digits = 0) {

  if (!d) return "-";

  return ((n / d) * 100).toFixed(digits) + "%";

}



function getSinceDate(days) {

  if (!days) return null;

  const date = new Date();

  date.setDate(date.getDate() - days);

  return date.toISOString();

}



function getCustomSinceDate(from, to) {

  if (!from || !to) return null;

  const fromIso = new Date(from).toISOString();

  const toIso = new Date(to).toISOString();

  return { from: fromIso, to: toIso };

}



function rangeKeyFrom(period, customMode, customFrom, customTo) {

  if (customMode && customFrom && customTo) {

    const r = getCustomSinceDate(customFrom, customTo);

    return `from:${r.from}|to:${r.to}`;

  }

  const since = getRangeForAllOrPeriod(period);

  return since ? `since:${since}` : "all";

}



// created_at 범위를 항상 명시 (단 All 은 조건 제거 → null 반환)

function getRangeForAllOrPeriod(period) {

  if (period) return getSinceDate(period); // ISO string

  return null; // ALL: created_at 조건 자체를 주지 않음

}



// 표시/검색/정렬용 필드 사전 계산 (가볍게)

function normalizeStats(arr) {

  const out = (arr || []).map((r) => {

    const win_count = Number(r.win_count || 0);

    const match_wins = Number(r.match_wins || 0);

    const match_count = Number(r.match_count || 0);

    const total_games = Number(r.total_games || 0);



    return {

      ...r,

      win_count,

      match_wins,

      match_count,

      total_games,

      _name_lc: (r.name || "").toLowerCase(),

      _display: {

        winRateAll: percent(win_count, total_games, 1),

        matchRateAll: percent(match_wins, match_count),

      },

      win_rate_num: total_games ? win_count / total_games : 0,

      match_win_rate_num: match_count ? match_wins / match_count : 0,

    };

  });

  return out;

}



/* ========================= 세션 캐시 ========================= */

const readCache = readStatsCache;
const writeCache = writeStatsCache;

/* ========================= 신고 버튼 ========================= */

/* ========================= 카드 ========================= */

const RankCard = React.memo(function RankCard(props) {

  const { t } = useTranslation();

  const {

    rank,

    name,

    image,

    win_count,

    win_rate,

    match_wins,

    match_count,

    match_win_rate,

    isMobile,

    pending,

  } = props;

  const medals = [

    { emoji: "🥇", color: "#f8c800", shadow: "#ecd95d44", text: "#bb9800" },

    { emoji: "🥈", color: "#ff9700", shadow: "#faad4433", text: "#a9812e" },

    { emoji: "🥉", color: "#ef5b7b", shadow: "#f77e8b19", text: "#e26464" },

  ];

  const medal = medals[rank - 1] || medals[2];

  const bgColors = ["#fcf5cd", "#eef3fa", "#fff3f3"];

  const cardWidth = isMobile ? "min(100%, 360px)" : 390;

  const cardHeight = isMobile ? "auto" : 550;

  const thumbSize = isMobile ? 94 : 240;
  const cardBox = {
    width: cardWidth, height: cardHeight, minHeight: 220, borderRadius: 26,
    margin: isMobile ? "14px 0 6px" : "32px 5px 18px 5px",
  };

  // Reserve the same card box while the result and thumbnails are loading.
  if (pending) return (
    <div aria-hidden="true" style={{
      ...cardBox,
      display: "grid", justifyItems: "center", alignContent: "center", gap: 14,
      background: "#f6f7fa",
    }}>
      <div style={{width: thumbSize, height: thumbSize, borderRadius: "50%", background: "#e5e9f0"}} />
      <div style={{width: "45%", height: 18, borderRadius: 6, background: "#e5e9f0"}} />
      <div style={{width: "68%", height: 14, borderRadius: 6, background: "#e5e9f0"}} />
    </div>
  );


  return (

    <div

      style={{

        background: bgColors[rank - 1] || bgColors[2],

        ...cardBox,

        boxShadow: "0 8px 36px #1114, 0 2px 12px #eee4",

        padding: isMobile ? "18px 10px 12px" : 30,

        display: "flex",

        flexDirection: "column",

        alignItems: "center",

        position: "relative",

        border: `2.5px solid ${["#d6a400", "#94a3b8", "#c77b49"][rank - 1] || "#c77b49"}`,

        boxSizing: "border-box",

        textAlign: "center",

        justifyContent: "center",

      }}

    >

      <div

        style={{

          position: "absolute",

          left: "50%",

          top: isMobile ? -14 : -45,

          transform: "translateX(-50%)",

          fontSize: isMobile ? 25 : 56,

          fontWeight: 900,

          textShadow: `0 2px 24px ${medal.shadow}`,

          color: medal.color,

          background: "#fffde8",

          borderRadius: "50%",

          width: isMobile ? 34 : 70,

          height: isMobile ? 34 : 70,

          border: `${isMobile ? 2 : 5}px solid ${medal.color}`,

          display: "flex",

          alignItems: "center",

          justifyContent: "center",

          zIndex: 5,

        }}

      >

        {medal.emoji}

      </div>

      <div

        style={{

          width: thumbSize,

          height: thumbSize,

          borderRadius: "50%",

          overflow: "hidden",

          margin: isMobile ? "2px auto 8px" : "60px auto 20px auto",

          boxShadow: "0 2px 16px #8883, 0 0px 0px #fff8",

          background: "#fff",

          flexShrink: 0,

        }}

      >

        <Suspense fallback={<div style={{ width: "100%", height: "100%", background: "#f3f4f9" }} />}>

          <MediaRenderer url={image} alt={name} loading="lazy" decoding="async" previewCrop style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center" }} />

        </Suspense>

      </div>
      <ImageSource row={props.candidate} lang={props.lang} />

      <div

        style={{

          fontWeight: 900,

          fontSize: isMobile ? 17 : 24,

          color: medal.text,

          marginBottom: 8,

          lineHeight: 1.2,

          wordBreak: "break-word",

          whiteSpace: "normal",

          maxWidth: "90%",

        }}

        title={name}

      >

        {name}

      </div>

      <div

        style={{

          fontWeight: 900,

          fontSize: isMobile ? 14 : 16,
            whiteSpace: isMobile ? "normal" : "nowrap",

          color: "#716500",

          marginBottom: 4,

        }}

      >

        {t("win_count")} {win_count} | {t("win_rate")} {win_rate}

      </div>

      <div

        style={{

          fontSize: isMobile ? 13 : 15,

          color: "#9098a6",

          fontWeight: 600,

          letterSpacing: "-0.2px",

          marginTop: 0,

        }}

      >

        {t("match_wins")} {match_wins} | {t("duel_count")} {match_count} | {t("match_win_rate")} {match_win_rate}

      </div>

    </div>

  );

});



/* ========================= 스켈레톤 ========================= */

const SkeletonTableRow = React.memo(function SkeletonTableRow({ colCount = 7 }) {

  return (

    <tr>

      {Array.from({ length: colCount }).map((_, i) => (

        <td key={i}>

          <div

            style={{

              height: 28,

              background: "#f3f4f9",

              borderRadius: 6,

              margin: "3px 0",

              width: "90%",

              marginLeft: "auto",

              marginRight: "auto",

              animation: "skeleton-blink 1.2s infinite alternate",

            }}

          />

        </td>

      ))}

      <style>

        {`

          @keyframes skeleton-blink {

            0% { opacity: 0.6; }

            100% { opacity: 1; }

          }

        `}

      </style>

    </tr>

  );

});



/* ========================= 메인 컴포넌트 ========================= */

export default function StatsPage({

  selectedCup,
  resultHeading,
  resultDescription,
  onPodiumChange,

  showCommentBox = false,

  highlightCandidateId,
  onWinnerStatsChange,

}) {

  const { t } = useTranslation();

  const { lang } = useParams();




  const normalizedLang = String(lang || "en")

  .toLowerCase()

  .split("-")[0];



const Heading = resultHeading ? "h1" : "div";
const displayCupTitle = resultHeading ||
  getWorldcupTitle(selectedCup, normalizedLang) ||
  "";



  const [stats, setStats] = useState([]);

  const [sortKey, setSortKey] = useState("win_count");

  const [sortDesc, setSortDesc] = useState(true);

  const [search, setSearch] = useState("");

  const [userOnly, setUserOnly] = useState(false);

  const [itemsPerPage, setItemsPerPage] = useState(10);

  const [period, setPeriod] = useState(null);

  const [customMode, setCustomMode] = useState(false);

  const [customFrom, setCustomFrom] = useState("");

  const [customTo, setCustomTo] = useState("");

  const [loading, setLoading] = useState(true);
  const [statsLoadError, setStatsLoadError] = useState(false);
  const [statsLoadedCupId, setStatsLoadedCupId] = useState(null);

  const [currentPage, setCurrentPage] = useState(1);

  const [refreshKey, setRefreshKey] = useState(0);

  const [isMobile, setIsMobile] = useState(

    typeof window !== "undefined" ? window.innerWidth < 800 : false

  );



  // 레이아웃 리사이즈

  useEffect(() => {

    if (typeof window === "undefined") return;

    const onResize = () => setIsMobile(window.innerWidth < 800);

    window.addEventListener("resize", onResize);

    return () => window.removeEventListener("resize", onResize);

  }, []);



  // 데이터 로딩 (+캐시)

  const fetchSeqRef = useRef(0);

  useEffect(() => {

    let alive = true;

    const seq = ++fetchSeqRef.current;



    async function run() {

      if (!selectedCup?.id) {

        if (!alive) return;

        setStats([]);

        setLoading(false);

        return;

      }

      setLoading(true);
      setStatsLoadError(false);



      try {

        let rows;

        if (customMode && customFrom && customTo) {

          const range = getCustomSinceDate(customFrom, customTo);

          rows = await fetchWinnerStatsFromDB(selectedCup.id, range);

        } else {

          const since = getRangeForAllOrPeriod(period);

          rows = await fetchWinnerStatsFromDB(selectedCup.id, since);

        }



        if (!alive || seq !== fetchSeqRef.current) return;

const currentCandidates = Array.isArray(selectedCup?.data)

  ? selectedCup.data

  : [];



const rowsWithCurrentNames = (rows || []).map((row) => {

  const currentCandidate = currentCandidates.find(

    (candidate) =>

      String(candidate?.id) ===

      String(row?.candidate_id)

  );



  if (!currentCandidate) {

    return row;

  }



  const currentName =

    currentCandidate?.name_translations?.[normalizedLang] ||

    currentCandidate?.name_translations?.en ||

    currentCandidate?.name ||

    row?.name ||

    "";



  return {

    ...row,

    name: currentName,
    imageSourceUrl: currentCandidate.imageSourceUrl,
    imageSourceAuthor: currentCandidate.imageSourceAuthor,
    videoSourceUrl: currentCandidate.videoSourceUrl,

    image:

      currentCandidate?.image ||

      row?.image ||

      "",

  };

});



const normalized =

  normalizeStats(filterCurrentCandidateStats(rowsWithCurrentNames, selectedCup?.data));



setStats(normalized);
setStatsLoadedCupId(String(selectedCup.id));

        setLoading(false);

      } catch (e) {

        if (!alive || seq !== fetchSeqRef.current) return;

        console.error("stats fetch error:", e);
        setStatsLoadError(true);

        setLoading(false);

      }

    }



    run();

    return () => {

      alive = false;

    };

}, [

  selectedCup?.id,
  normalizedLang,

  period,

  customMode,

  customFrom,

  customTo,

  refreshKey,

]);



  /* ===== 스타일 메모화 ===== */

  const ivoryCell = useMemo(

    () => ({

      background: "#fff0b3",

      fontWeight: 800,

      color: "#785800",

      fontSize: isMobile ? 15 : 18,

      border: 0,

    }),

    [isMobile]

  );

  const matchCell = useMemo(() => ({
    background: "#dcecff", color: "#174c87", fontWeight: 700,
    padding: "9px 0", border: 0,
  }), []);

  const normalCell = useMemo(

    () => ({

      background: "#fff",

      color: "#333",

      padding: "7px 0",

    }),

    []

  );

const rankedStats = useMemo(() => {

  // Use the same ballot set for the podium, selected candidate and table.
  const source = userOnly ? normalizeStats(stats.map(row => ({
    ...row,
    win_count: row.user_win_count,
    match_wins: row.user_match_wins,
    match_count: row.user_match_count,
    total_games: row.user_total_games,
  }))) : stats;
  return source

    .map((row, i) => ({

      ...row,

      _originIdx: i,

    }))

    .sort((a, b) => {

      if (a.win_count !== b.win_count) {

        return b.win_count - a.win_count;

      }



      if (a.win_rate_num !== b.win_rate_num) {

        return b.win_rate_num - a.win_rate_num;

      }



      if (a.match_wins !== b.match_wins) {

        return b.match_wins - a.match_wins;

      }



      if (a.match_win_rate_num !== b.match_win_rate_num) {

        return b.match_win_rate_num - a.match_win_rate_num;

      }



      return a._originIdx - b._originIdx;

    })

    .map((row, i) => ({

      ...row,

      rank: i + 1,

    }));

}, [stats, userOnly]);

  /* ===== 검색/정렬/멤버 필터 ===== */

  const filteredStats = useMemo(() => {

    const q = (search || "").toLowerCase();

  let result = q

  ? rankedStats.filter((row) =>

      row._name_lc.includes(q)

    )

  : rankedStats.slice();



    result = result

      .map((row, i) => ({ ...row, _originIdx: i }))

      .sort((a, b) => {

if (sortKey === "win_count") {

  if (a.win_count !== b.win_count) {

    return sortDesc

      ? b.win_count - a.win_count

      : a.win_count - b.win_count;

  }



  if (a.win_rate_num !== b.win_rate_num) {

    return sortDesc

      ? b.win_rate_num - a.win_rate_num

      : a.win_rate_num - b.win_rate_num;

  }



  if (a.match_wins !== b.match_wins) {

    return sortDesc

      ? b.match_wins - a.match_wins

      : a.match_wins - b.match_wins;

  }



  if (a.match_win_rate_num !== b.match_win_rate_num) {

    return sortDesc

      ? b.match_win_rate_num - a.match_win_rate_num

      : a.match_win_rate_num - b.match_win_rate_num;

  }



  return a._originIdx - b._originIdx;

}

        if (sortKey === "win_rate") {

          const av = a.win_rate_num || 0;

          const bv = b.win_rate_num || 0;

          if (av < bv) return sortDesc ? 1 : -1;

          if (av > bv) return sortDesc ? -1 : 1;

          return a._originIdx - b._originIdx;

        }

        if (sortKey === "match_win_rate") {

          const av = a.match_win_rate_num || 0;

          const bv = b.match_win_rate_num || 0;

          if (av < bv) return sortDesc ? 1 : -1;

          if (av > bv) return sortDesc ? -1 : 1;

          return a._originIdx - b._originIdx;

        }

        let av = a[sortKey];

        let bv = b[sortKey];

        if (typeof av === "string") av = av.toLowerCase();

        if (typeof bv === "string") bv = bv.toLowerCase();

        if (av < bv) return sortDesc ? 1 : -1;

        if (av > bv) return sortDesc ? -1 : 1;

        return a._originIdx - b._originIdx;

      });



    result.forEach((row, i) => (row.rank = i + 1));

    return result;

}, [

  rankedStats,

  search,

  sortKey,

  sortDesc,

]);



  /* ===== 페이지네이션 ===== */

  const totalStats = filteredStats.length;

  const totalPages = Math.max(1, Math.ceil(totalStats / itemsPerPage));

  const pagedStats = useMemo(
    () => statsPageWithSelected(filteredStats, currentPage, itemsPerPage, highlightCandidateId),
    [filteredStats, currentPage, itemsPerPage, highlightCandidateId]
  );



  useEffect(() => {

    setCurrentPage(1);

  }, [search, itemsPerPage, stats, userOnly]);



  /* ===== Top3 카드 ===== */

const top3 = useMemo(() => {

  return (userOnly && !rankedStats.some(r => r.total_games) ? [] : rankedStats.slice(0, 3)).map((r) => ({

    ...r,

    _card: {

      win_count: r.win_count,

      match_wins: r.match_wins,

      match_count: r.match_count,

      win_rate: r._display?.winRateAll ?? "-",

      match_win_rate:

        r._display?.matchRateAll ?? "-",

    },

  }));

}, [rankedStats, userOnly]);

const podiumPending = loading && selectedCup?.id && statsLoadedCupId !== String(selectedCup.id);
const podiumSlots = Math.min(3, selectedCup?.data?.length || 3);



  useEffect(() => {
    if (!onPodiumChange || loading || !selectedCup?.id) return;
    if (!statsLoadError && statsLoadedCupId !== String(selectedCup.id)) return;
    onPodiumChange({
      cupId: String(selectedCup.id),
      lang: normalizedLang,
      leaders: statsLoadError ? [] : top3.map(({name}) => ({name})),
    });
  }, [onPodiumChange, loading, selectedCup?.id, statsLoadedCupId, statsLoadError, normalizedLang, top3]);

  const selectedCandidate = highlightCandidateId == null ? null : rankedStats.find(
    (row) => String(row.candidate_id) === String(highlightCandidateId)
  );

  useEffect(() => {
    if (!onWinnerStatsChange) return;
    if (!selectedCup?.id || highlightCandidateId == null) {
      onWinnerStatsChange(null);
      return;
    }
    const identity = { cupId: String(selectedCup.id), candidateId: String(highlightCandidateId) };
    if (loading) onWinnerStatsChange({ ...identity, status: "loading" });
    else if (statsLoadError) onWinnerStatsChange({ ...identity, status: "error" });
    else if (statsLoadedCupId !== String(selectedCup.id)) onWinnerStatsChange({ ...identity, status: "loading" });
    else if (!selectedCandidate) onWinnerStatsChange({ ...identity, status: "empty" });
    else onWinnerStatsChange({ ...identity, status: "ready", rank: selectedCandidate.rank,
      winCount: selectedCandidate.win_count, winRate: selectedCandidate._display.winRateAll,
      matchRate: selectedCandidate._display.matchRateAll });
  }, [onWinnerStatsChange, selectedCup?.id, highlightCandidateId, loading, statsLoadError, statsLoadedCupId, selectedCandidate]);

  /* ===== 페이지네이션 UI ===== */

  function Pagination() {

    if (totalPages <= 1) return null;

    let pages = [];

    let start = Math.max(1, currentPage - 2);

    let end = Math.min(totalPages, currentPage + 2);

    for (let i = start; i <= end; i++) pages.push(i);

    if (start > 2) pages = [1, "...", ...pages];

    else if (start === 2) pages = [1, ...pages];

    if (end < totalPages - 1) pages = [...pages, "...", totalPages];

    else if (end === totalPages - 1) pages = [...pages, totalPages];

    return (

      <div style={{ textAlign: "center", margin: "16px 0 4px 0" }}>

        <button

          disabled={currentPage === 1}

          aria-label={t("prev_page")}

          style={{

            margin: "0 4px",

            padding: "4px 10px",

            borderRadius: 6,

            border: "1.5px solid #bbb",

            background: currentPage === 1 ? "#f7f7f7" : "#fff",

            cursor: currentPage === 1 ? "default" : "pointer",

          }}

          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}

        >

          &lt;

        </button>

        {pages.map((p, i) =>

          p === "..." ? (

            <span key={i} style={{ margin: "0 4px" }}>...</span>

          ) : (

            <button

              key={p}

              aria-label={t("goto_page", { page: p })}

              onClick={() => setCurrentPage(p)}

              style={{

                margin: "0 4px",

                padding: "4px 12px",

                borderRadius: 6,

                border: "1.5px solid #1976ed",

                background: currentPage === p ? "#1976ed" : "#fff",

                color: currentPage === p ? "#fff" : "#1976ed",

                fontWeight: 700,

                cursor: "pointer",

              }}

            >

              {p}

            </button>

          )

        )}

        <button

          disabled={currentPage === totalPages}

          aria-label={t("next_page")}

          style={{

            margin: "0 4px",

            padding: "4px 10px",

            borderRadius: 6,

            border: "1.5px solid #bbb",

            background: currentPage === totalPages ? "#f7f7f7" : "#fff",

            cursor: currentPage === totalPages ? "default" : "pointer",

          }}

          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}

        >

          &gt;

        </button>

      </div>

    );

  }



  /* ===== 공유/신고 바 ===== */

  function renderShareAndReportBar() {

    if (!selectedCup?.id) return null;

    const shareUrl = `${window.location.origin}/${normalizedLang}/result/${selectedCup.id}`;
    const startUrl = `${window.location.origin}/${normalizedLang}/select-round/${selectedCup.id}`;
    return (
      <SocialShareButtons key={selectedCup.id} lang={normalizedLang} title={getWorldcupTitle(selectedCup,normalizedLang)} url={shareUrl} startUrl={startUrl}>
        <WorldcupReportButton cupId={selectedCup.id} cupTitle={getWorldcupTitle(selectedCup,normalizedLang)} lang={normalizedLang}/>
      </SocialShareButtons>

    );

  }



  const tableLabels = statsTableLabels[normalizedLang] || statsTableLabels.en;

  /* ===== 테이블 컬럼 ===== */

  const sortableCols = [

    { key: "rank", label: t("rank"), isIvory: true },

    { key: "name", label: t("name") },

    { key: "win_count", label: tableLabels.win_count },

    { key: "win_rate", label: tableLabels.win_rate, isIvory: true },

    { key: "match_wins", label: tableLabels.match_wins },

    { key: "match_count", label: tableLabels.match_count },

    { key: "match_win_rate", label: tableLabels.match_win_rate, isIvory: true },

  ];



  return (

    <div

      style={{

        width: "100%",

        maxWidth: 1200,

        margin: "0 auto",

        padding: "0 0 32px 0",

        boxSizing: "border-box",

      }}

    >

 {/* 상단 결과 타이틀 - 미니멀 */}

<div

  style={{

    width: isMobile ? "min(760px, 94vw)" : "min(960px, 94vw, 100%)",

    margin: isMobile ? "18px auto 14px" : "24px auto 16px",

    padding: isMobile ? "22px 18px 20px" : "28px 34px 26px",

    background: "#ffffff",

    border: "1px solid #e5e7eb",

    borderRadius: isMobile ? 14 : 16,

    textAlign: "center",

    boxSizing: "border-box",

    boxShadow: "0 8px 24px rgba(15,23,42,0.06)",

  }}

>

  <div aria-hidden="true" style={{fontSize:isMobile?23:26,lineHeight:1,marginBottom:9}}>🏆</div>
  <div style={{marginBottom:8,color:"#8a94a6",fontSize:isMobile?11:12,fontWeight:900,letterSpacing:isMobile?"0.08em":"0.11em",textTransform:"uppercase"}}>{t("gameModeNav.worldcup")}</div>
  <Heading
    title={displayCupTitle}
    style={{
      margin: 0,

      color: "#171b26",

      fontSize: isMobile ? 24 : 32,

      fontWeight: 950,

      lineHeight: 1.28,

      letterSpacing: "-0.7px",

      wordBreak: "keep-all",

      overflowWrap: "anywhere",

    }}

  >

    {displayCupTitle}
  </Heading>
  {resultDescription && <p className="worldcup-result-description" style={{
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 4,
    overflow: "hidden",
    whiteSpace: "pre-line",
    overflowWrap: "anywhere",
    margin: "12px 0 0",
    color: "#526077",
    lineHeight: 1.55,
  }}>{resultDescription}</p>}

  <button

    type="button"

    onClick={() => {

      window.location.href =

        `/${normalizedLang}/select-round/${selectedCup.id}`;

    }}

    style={{

      minWidth: isMobile ? 200 : 220,
      minHeight: isMobile ? 54 : 58,

      marginTop: isMobile ? 18 : 21,

      padding: isMobile ? "13px 24px" : "14px 30px",

      border: "1px solid #e85f0d",

      borderRadius: 10,

      background: "#ff6b12",

      color: "#ffffff",

      fontSize: isMobile ? 18 : 19,

      fontWeight: 900,

      cursor: "pointer",

      boxShadow: "0 5px 14px rgba(255,107,18,0.18)",

    }}

  >

    ▶ {(worldcupFlowCopy[normalizedLang] || worldcupFlowCopy.en).playAgain}

  </button>

</div>



{renderShareAndReportBar()}



      {/* Top3 카드 */}

      <div
        aria-busy={loading}

        style={{

          display: "flex",

          flexDirection: isMobile ? "column" : "row",

          justifyContent: "center",

          alignItems: "center",

          margin: "0 auto 18px auto",

          width: "100%",

          gap: 0,

          overflowX: isMobile ? "visible" : "auto",

        }}

      >

        {podiumPending ? Array.from({length: podiumSlots}, (_, i) => (
          <RankCard key={i} isMobile={isMobile} pending />
        )) : top3.map((row, i) => (

          <RankCard

            key={row.candidate_id}

            rank={i + 1}

            name={row.name}

            image={row.image}
            candidate={row}
            lang={normalizedLang}

            win_count={row._card.win_count}

            win_rate={row._card.win_rate}

            match_wins={row._card.match_wins}

            match_count={row._card.match_count}

            match_win_rate={row._card.match_win_rate}

            isMobile={isMobile}

          />

        ))}

      </div>







     {selectedCandidate && (
       <div role="status" style={{ width: "fit-content", maxWidth: "94%", margin: "0 auto 16px", padding: "10px 18px", border: "1.5px solid #86cfa5", borderRadius: 10, background: "#e8f5ee", color: "#166534", fontWeight: 800 }}>
         ✓ {selectedCandidate.name} · #{selectedCandidate.rank}
       </div>
     )}

      {/* 회원/전체 탭 */}

      <div

        style={{

          display: "flex",

          justifyContent: "center",

          gap: 8,

          marginBottom: 10,

          marginTop: 4,

        }}

      >

        <button style={tabBtnStyle(!userOnly)} onClick={() => setUserOnly(false)}>

          {t("all")}

        </button>

        <button

          style={{ ...tabBtnStyle(userOnly), marginRight: 0 }}

          onClick={() => setUserOnly(true)}

        >

          {t("members_only")}

        </button>

      </div>



      {userOnly && <p role="status" style={{margin:"0 auto 14px",maxWidth:600,textAlign:"center",fontSize:14,lineHeight:1.5,overflowWrap:"anywhere"}}>
        {(voteCopy[normalizedLang] || voteCopy.en).rule}
      </p>}

      {/* 기간 필터 */}

      <div

        style={{

          display: "flex",

          flexWrap: "wrap",

          gap: 0,

          justifyContent: "center",

          marginBottom: 10,

        }}

      >

        {PERIODS.map((p) => (

          <button

            key={p.value === null ? "all" : p.value}

onClick={() => {

  setCustomMode(false);

  setPeriod(p.value);

  setRefreshKey((value) => value + 1);

}}

            style={periodBtnStyle(!customMode && period === p.value)}

          >

            {t(p.labelKey)}

          </button>

        ))}

        <button

          style={{

            ...periodBtnStyle(customMode),

            marginRight: 0,

            background: customMode ? "#e7f7f6" : "#fff",

          }}

          onClick={() => {

            setCustomMode(true);

            setPeriod(undefined);

          }}

        >

          {t("custom_period")}

        </button>

        {customMode && (

          <>

            <input

              type="date"

              value={customFrom}

              max={customTo}

              onChange={(e) => setCustomFrom(e.target.value)}

              style={{ padding: "6px 11px", borderRadius: 8, border: "1.3px solid #bbb" }}

              aria-label={t("start")}

            />

            <span style={{ lineHeight: "33px", fontWeight: 700 }}>\~</span>

            <input

              type="date"

              value={customTo}

              min={customFrom}

              onChange={(e) => setCustomTo(e.target.value)}

              style={{ padding: "6px 11px", borderRadius: 8, border: "1.3px solid #bbb" }}

              aria-label={t("apply")}

            />

            <button

              style={{

                padding: "7px 13px",

                borderRadius: 8,

                border: "1.8px solid #1976ed",

                background: "#1976ed",

                color: "#fff",

                fontWeight: 700,

                fontSize: 15,

                cursor: "pointer",

                marginRight: 0,

              }}

              onClick={() => {

                if (customFrom && customTo) setCustomMode(true);

              }}

              disabled={!customFrom || !customTo}

            >

              {t("apply")}

            </button>

            <button

              style={{

                padding: "7px 13px",

                borderRadius: 8,

                border: "1.5px solid #aaa",

                background: "#fff",

                color: "#666",

                fontWeight: 700,

                fontSize: 15,

                cursor: "pointer",

              }}

              onClick={() => {

                setCustomMode(false);

                setCustomFrom("");

                setCustomTo("");

                setPeriod(null);

              }}

            >

              {t("cancel")}

            </button>

          </>

        )}

      </div>



      {/* 보기 개수 버튼들 */}

      <div

        style={{

          display: "flex",

          justifyContent: "center",

          marginBottom: 8,

          gap: 8,

        }}

      >

        {[10, 20, 25, 50, 100].map((num) => (

          <button

            key={num}

            style={{

              padding: "7px 13px",

              borderRadius: 8,

              border: itemsPerPage === num ? "2.5px solid #1976ed" : "1.5px solid #ccc",

              background: itemsPerPage === num ? "#e8f2fe" : "#fff",

              color: itemsPerPage === num ? "#1976ed" : "#555",

              fontWeight: 700,

              fontSize: 15,

              cursor: "pointer",

            }}

            onClick={() => setItemsPerPage(num)}

          >

            {normalizedLang === "ko" ? `${num}개씩 보기` : t("view_" + num)}

          </button>

        ))}

      </div>



      {/* 검색창 */}

      <div style={{ display: "flex", justifyContent: "center", marginBottom: 10 }}>

        <input

          type="text"

          placeholder={t("search") || "Search"}

          value={search}

          onChange={(e) => setSearch(e.target.value)}

          style={{

            width: isMobile ? 180 : 320,

            fontSize: isMobile ? 14 : 16,

            padding: "7px 15px",

            border: "1.5px solid #bbb",

            borderRadius: 8,

            marginRight: 6,

            outline: "none",

            fontWeight: 500,

            background: "#fafbfc",

            color: "#222",

            transition: "all 0.15s",

            boxShadow: "0 1px 6px #1976ed11",

          }}

          aria-label={t("search") || "Search"}

        />

      </div>



      {/* 통계 테이블 */}

      <div

        style={{

          width: "100%",

          overflowX: "auto",

          marginBottom: 12,

          contentVisibility: "auto",

          containIntrinsicSize: "1000px",

        }}

      >

        <table

          style={{

            width: "100%",
            minWidth: isMobile ? 840 : 1040,

            borderCollapse: "collapse",

            background: "#fff",

            borderRadius: "12px",

            textAlign: "center",

            fontSize: isMobile ? 13 : 16,

            tableLayout: "fixed",

            wordBreak: "break-word",

            overflowWrap: "break-word",

            margin: "0 auto",

            boxShadow: "0 2px 22px #21374a13",

          }}

        >

          <colgroup>
            <col style={{ width: "6%" }} />
            <col style={{ width: "34%" }} />
            {Array.from({ length: 5 }, (_, index) => <col key={index} style={{ width: "12%" }} />)}
          </colgroup>

          <thead>

            <tr>

              {[

                { key: "rank", label: t("rank"), isIvory: true },

                { key: "name", label: t("name") },

                { key: "win_count", label: tableLabels.win_count },

                { key: "win_rate", label: tableLabels.win_rate, isIvory: true },

                { key: "match_wins", label: tableLabels.match_wins },

                { key: "match_count", label: tableLabels.match_count },

                { key: "match_win_rate", label: tableLabels.match_win_rate, isIvory: true },

              ].map((col) => (

                <th

                  key={col.key}

                  style={{

                    padding: "8px 0",

                    cursor: col.key === "rank" ? undefined : "pointer",

                    ...(["win_count", "win_rate"].includes(col.key) ? ivoryCell : ["match_wins", "match_count", "match_win_rate"].includes(col.key) ? matchCell : { background: "#fff", fontWeight: 700, color: "#333" }),

                    borderBottom: "2px solid #bdcce0",
                    userSelect: "none",

                  }}

                  onClick={

                    col.key === "rank"

                      ? undefined

                      : () => {

                          if (sortKey === col.key) setSortDesc((desc) => !desc);

                          else {

                            setSortKey(col.key);

                            setSortDesc(true);

                          }

                        }

                  }

                >

                  <span>

                    {col.label}

                    {sortKey === col.key && col.key !== "rank" && (sortDesc ? " ▼" : " ▲")}

                  </span>

                </th>

              ))}

            </tr>

          </thead>

          <tbody>

            {loading

              ? Array.from({ length: 5 }).map((_, i) => (

                  <SkeletonTableRow key={i} colCount={7} />

                ))

              : pagedStats.length === 0

              ? (

                <tr>

                  <td colSpan={7} style={{ padding: 22, color: "#888" }}>

                    {t("cannot_show_results")}

                  </td>

                </tr>

                )

              : (

                pagedStats.map((row, idx) => {

                  const isHighlighted =

                    highlightCandidateId != null && String(row.candidate_id) === String(highlightCandidateId);

                  const selectedCell = isHighlighted ? { background: "#e8f5ee", color: "#166534", fontWeight: 800, boxShadow: "inset 0 1px #86cfa5, inset 0 -1px #86cfa5" } : {};

                  const highlightStyle = isHighlighted

                    ? {

                        background: "linear-gradient(90deg,#f9e7ff 0%,#f3fbff 80%)",

                        boxShadow: "0 2px 12px #d489ec15",

                        fontWeight: 800,

                        borderLeft: "6px solid #d489ec",

                        color: "#7114b5",

                        fontSize: isMobile ? 15 : 17,

                        transition: "all 0.12s",

                      }

                    : { background: idx % 2 === 0 ? "#fafdff" : "#fff", color: "#333" };



                  const winRateStr = row._display?.winRateAll;

                  const matchWinRateStr = row._display?.matchRateAll;



                  return (

                    <tr key={row.candidate_id} style={highlightStyle}>

                      <td style={{ ...normalCell, background: "#f1f5f9", color: "#475569", fontWeight: 700, borderBottom: "1px solid #e2e8f0", ...selectedCell }}>{row.rank}</td>

                      <td style={{ ...normalCell, ...selectedCell, fontWeight: 700, fontSize: isMobile ? 13 : 15, padding: "8px 10px", borderBottom: "1px solid #e2e8f0", verticalAlign: "middle" }} title={row.name}>
                        <StatsCandidateName key={row.image || row.candidate_id} image={row.image} name={row.name} selected={isHighlighted} isMobile={isMobile} />
                        <ImageSource row={row} lang={normalizedLang} />
                      </td>

                      <td style={{ ...ivoryCell, borderBottom: "1px solid #e8d99e", ...selectedCell }}>{row.win_count}</td>

                      <td style={{ ...ivoryCell, borderBottom: "1px solid #e8d99e", ...selectedCell }}>{winRateStr ?? "-"}</td>

                      <td style={{ ...matchCell, borderBottom: "1px solid #bdd4ef", ...selectedCell }}>{row.match_wins}</td>

                      <td style={{ ...matchCell, borderBottom: "1px solid #bdd4ef", ...selectedCell }}>{row.match_count}</td>

                      <td style={{ ...matchCell, borderBottom: "1px solid #bdd4ef", ...selectedCell }}>{matchWinRateStr ?? "-"}</td>

                    </tr>

                  );

                })

                )}

          </tbody>

        </table>

      </div>



      <Pagination />

      <WorldcupCreationCards cup={selectedCup} lang={normalizedLang}/>



      {/* 댓글 */}

      {showCommentBox && (

        <Suspense fallback={<div style={{ padding: 12, color: "#888", textAlign: "center" }}>Loading…</div>}>

          <CommentBox cupId={selectedCup.id} />

        </Suspense>

      )}

    </div>

  );

}



/* ========================= 버튼 스타일 ========================= */

function tabBtnStyle(selected) {

  return {

    padding: "8px 19px",

    marginRight: 8,

    borderRadius: 8,

    border: selected ? "2.5px solid #1976ed" : "1.5px solid #ccc",

    background: selected ? "#e8f2fe" : "#fff",

    color: selected ? "#1976ed" : "#555",

    fontWeight: 700,

    fontSize: 15,

    cursor: "pointer",

    transition: "all 0.15s",

    boxShadow: selected ? "0 2px 7px #1976ed22" : undefined,

    marginBottom: 7,

  };

}

function periodBtnStyle(selected) {

  return {

    padding: "7px 15px",

    marginRight: 7,

    marginBottom: 6,

    borderRadius: 8,

    border: selected ? "2.5px solid #1976ed" : "1.5px solid #ccc",

    background: selected ? "#e8f2fe" : "#fff",

    color: selected ? "#1976ed" : "#555",

    fontWeight: 700,

    fontSize: 15,

    cursor: "pointer",

    transition: "all 0.15s",

  };

}








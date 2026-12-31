import ImageSource from "./worldcup/ImageSource";
import trashCopy from "../utils/contentTrashCopy.json";
import {resetRoundSession} from "../utils/homeRound";
import CreatorBanButton from "./CreatorBanButton";
import { entryRanking, rankingLabels } from '../utils/worldcupRanking';
import worldcupMetadata from '../seo/worldcupMetadata';
import WorldcupDetailSeo from '../seo/WorldcupDetailSeo';
import { countAction } from '../utils/gameMetrics';
import {worldcupRounds} from '../utils/worldcupRounds';
import { uniqueCandidates } from '../utils/candidateIdentity';
import RoundSelection from './worldcup/RoundSelection';
import { RecentWorldcupLinks } from './ContentDiscoveryLinks';
import WorldcupCreationCards from './templates/WorldcupCreationCards';
import { worldcupCategoryPath, worldcupHubLink } from '../seo/detailLinks';
import NavigationLink from "./NavigationLink";
// src/components/SelectRoundPage.js

import React, { useState, useEffect, useMemo } from "react";

import { useTranslation } from "react-i18next";

import { Link, useNavigate, useParams } from "react-router-dom";

import MediaRenderer from "./MediaRenderer";

import AdsenseSide from "./AdsenseSide";

import { fetchWinnerStatsFromDB, pushRecentWorldcup } from "../utils.js"; // ✅ 통계/최근본

import { supabase } from "../utils/supabaseClient";
import { hasFreshWorldcupTags } from "../utils/supabaseWorldcupApi";

import { getWorldcupTitle } from "../utils/localization";

function useIsMobile() {

  const [isMobile, setIsMobile] = React.useState(

    typeof window !== "undefined" ? window.innerWidth < 700 : false

  );

  React.useEffect(() => {

    if (typeof window === "undefined") return;

    const onResize = () => setIsMobile(window.innerWidth < 700);

    window.addEventListener("resize", onResize);

    return () => window.removeEventListener("resize", onResize);

  }, []);

  return isMobile;

}

function useViewportWidth() {

  const [vw, setVw] = React.useState(

    typeof window !== "undefined" ? window.innerWidth : 1024

  );

  React.useEffect(() => {

    if (typeof window === "undefined") return;

    const onResize = () => setVw(window.innerWidth);

    window.addEventListener("resize", onResize);

    return () => window.removeEventListener("resize", onResize);

  }, []);

  return vw;

}

function initialRanking(id, lang) {
  if (typeof document === 'undefined') return null;
  const node = document.getElementById('worldcup-entry-ranking');
  if (!node) return null;
  try {
    const ranking = JSON.parse(node.textContent);
    if (ranking.id === id && ranking.lang === lang && Number.isFinite(ranking.totalPlays)
        && Array.isArray(ranking.leaders) && ranking.leaders.every(row => row?.id && Number.isFinite(row.win_count))) {
      return ranking;
    }
  } catch {
    // A previously cached page may not have a usable ranking snapshot.
  }
  return null;
}

export default function SelectRoundPage({

  cup,

  candidates: sourceCandidates,

  onSelect,

  onDelete,

  user,

  isAdmin = false,

  worldcupList = [],

}) {

  const { t, i18n } = useTranslation();

  const [chosenRound, setSelectedRound] = useState(null);
  const candidates = useMemo(() => uniqueCandidates(cup.id, sourceCandidates), [cup.id, sourceCandidates]);

  // null while waiting, undefined on failure, [] for a confirmed empty ranking.
  const [winStats, setWinStats] = useState(null);

    const [creatorNickname, setCreatorNickname] =

  useState("");

  const [detailTags, setDetailTags] = useState(

  { id: cup?.id, tags: Array.isArray(cup?.tags) ? cup.tags : [] }

);

  const [deletingWorldcup, setDeletingWorldcup] = useState(false);

useEffect(() => {

  let mounted = true;

  async function loadLatestTags() {

    if (!cup?.id) return;

    if (hasFreshWorldcupTags(cup)) {
      setDetailTags({ id: cup.id, tags: cup.tags });
      return;
    }

    try {

      const { data, error } = await supabase

        .from("worldcups")

        .select("tags").is("deleted_at", null)

        .eq("id", cup.id)

        .single();

      if (error) throw error;

      if (mounted) {

        setDetailTags(

          { id: cup.id, tags: Array.isArray(data?.tags) ? data.tags : [] }

        );

      }

    } catch (error) {

      console.error("태그 조회 실패:", error);

    }

  }

  loadLatestTags();

  return () => {

    mounted = false;

  };

}, [cup]);

const visibleDetailTags = detailTags.id === cup?.id ? detailTags.tags : (Array.isArray(cup?.tags) ? cup.tags : []);

    const [showAllCandidates, setShowAllCandidates] =

  useState(false);

  const isMobile = useIsMobile();

  const vw = useViewportWidth();

  const isWideForSideAds = vw >= 1300;

  const navigate = useNavigate();

  const { lang: langParam } = useParams();

  const currentUserId = user?.id || "";

  const currentUserEmail = user?.email || "";

  useEffect(() => {
    if (!cup?.id) return;
    let mounted = true;
    // A slow stats request must never block the candidate names indefinitely.
    const timer = setTimeout(() => setWinStats(undefined), 2000);
    fetchWinnerStatsFromDB(cup.id).then(rows => {
      if (mounted) setWinStats(Array.isArray(rows) ? rows : undefined);
    }).catch(() => {
      // Keep the server's ranking when a live update fails.
      if (mounted) setWinStats(undefined);
    }).finally(() => clearTimeout(timer));
    return () => { mounted = false; clearTimeout(timer); };
  }, [cup?.id]);

  // ✅ 이 페이지로 바로 들어와도 최근본 기록

  useEffect(() => {

    if (cup?.id) {

      pushRecentWorldcup(cup.id);

    }

  }, [cup?.id]);

useEffect(() => {

  let mounted = true;

  async function loadCreator() {

    const creatorId =

      cup?.owner || cup?.creator;

    if (!creatorId) {

      if (mounted) {

        setCreatorNickname("");

      }

      return;

    }

    try {

      const { data, error } =

        await supabase

          .from("public_member_names")

          .select("nickname")

          .eq("id", creatorId)

          .maybeSingle();

      if (error) {

        throw error;

      }

      if (mounted) {

        setCreatorNickname(

          data?.nickname || ""

        );

      }

    } catch (error) {

      console.error(

        "제작자 조회 실패:",

        error

      );

      if (mounted) {

        setCreatorNickname("");

      }

    }

  }

  loadCreator();

  return () => {

    mounted = false;

  };

}, [cup?.owner, cup?.creator]);

  // ======================================================

  // 현재 언어

  // ======================================================

  let lang =

    langParam ||

    (i18n.language || "en").split("-")[0] ||

    "en";

  const normalizedLang =

    String(lang || "en")

      .toLowerCase()

      .split("-")[0];

  // ======================================================

  // 언어별 제목

  // ======================================================

  const hub = worldcupHubLink(normalizedLang);
  const categoryPath = worldcupCategoryPath(normalizedLang, cup?.category || "etc");
  const translatedTitle = cup ? worldcupMetadata.entryName(cup, normalizedLang) : "";

  // ======================================================

  // 언어별 설명

  // ======================================================

  const snapshot = useMemo(() => initialRanking(cup.id, normalizedLang), [cup.id, normalizedLang]);
  const rankingPending = winStats === null && !snapshot;
  const {leaders, totalPlays} = useMemo(() =>
    !Array.isArray(winStats) && snapshot ? snapshot : entryRanking(cup, winStats, normalizedLang),
    [cup, winStats, normalizedLang, snapshot]
  );
  const translatedDescription = useMemo(() =>
    worldcupMetadata.worldcupDescription(
      candidates === sourceCandidates ? cup : { ...cup, data: candidates },
      normalizedLang, 'entry', leaders
    ),
    [cup, candidates, sourceCandidates, normalizedLang, leaders]
  );
  const previewImage = useMemo(() => worldcupMetadata.rankedImage(cup, leaders), [cup, leaders]);

  const possibleRounds = useMemo(() => worldcupRounds(candidates.length), [candidates.length]);

  const recommendedRound = possibleRounds.includes(16)
    ? 16
    : possibleRounds[possibleRounds.length - 1] || 2;
  const selectedRound = possibleRounds.includes(chosenRound) ? chosenRound : recommendedRound;

  const hasBye =

    candidates.length <

    selectedRound;

  // ======================================================

  // 버튼 스타일

  // ======================================================









  const resultBtn = {

    position: "absolute",

    top: isMobile ? 11 : 23,

    right: isMobile ? 11 : 26,

    zIndex: 20,

background: "#13e67e",

color: "#062414",

fontWeight: 1000,

textShadow: "none",

    border: "none",

    borderRadius: 11,

    fontSize: isMobile ? 17 : 19,

    padding: isMobile ? "8px 19px" : "10px 30px",

    minWidth: isMobile ? 72 : 110,

    cursor: "pointer",

    boxShadow: "0 4px 16px rgba(25,32,52,0.07)",

    outline: "none",

    height: isMobile ? 38 : 44,

    display: "flex",

    alignItems: "center",

    justifyContent: "center",

  };

  // ======================================================

  // 공유 버튼 스타일

  // ======================================================

  const shareBtn = {

    position: "absolute",

    top: isMobile ? 11 : 23,

    left: isMobile ? 11 : 26,

    zIndex: 20,

background: "#13e67e",

color: "#062414",

fontWeight: 1000,

textShadow: "none",

    border: "none",

    borderRadius: 11,

    fontSize: isMobile ? 17 : 19,

    padding: isMobile ? "8px 19px" : "10px 30px",

    minWidth: isMobile ? 72 : 110,

    cursor: "pointer",

    boxShadow: "0 4px 16px rgba(25,32,52,0.07)",

    outline: "none",

    height: isMobile ? 38 : 44,

    display: "flex",

    alignItems: "center",

    justifyContent: "center",

  };

  const ownerActionBtn = {

    minWidth: isMobile ? 72 : 84,

    height: isMobile ? 36 : 40,

    padding: isMobile ? "7px 14px" : "8px 18px",

    borderRadius: 10,

    border: "1px solid #d7dce8",

    background: "#ffffff",

    color: "#202534",

    fontSize: isMobile ? 14 : 15,

    fontWeight: 900,

    cursor: "pointer",

    boxShadow: "0 4px 14px rgba(25,32,52,0.08)",

  };

  // ======================================================

  // 공유 URL

  // ======================================================

  const shareUrl =

    cup?.id &&

    typeof window !== "undefined"

      ? `${window.location.origin}/${normalizedLang}/select-round/${cup.id}`

      : "";

  function handleShare() {
    countAction('share_copy');

    if (

      typeof navigator?.clipboard?.writeText === "function" &&

      shareUrl

    ) {

      navigator.clipboard

        .writeText(shareUrl)

        .then(() =>

          window?.toast?.success

            ? window.toast.success(t("share_link_copied"))

            : alert(t("share_link_copied"))

        )

        .catch(() => alert(shareUrl));

    } else if (shareUrl) {

      alert(shareUrl);

    }

  }

  // ======================================================

  // 결과 페이지

  // ======================================================

  function handleShowStats() {

    if (cup?.id && normalizedLang) {

      navigate(`/${normalizedLang}/result/${cup.id}`);

    }

  }

  const isOwner =

    Boolean(isAdmin) ||

    Boolean(

      cup &&

        (

          cup.owner === currentUserId ||

          cup.creator === currentUserId ||

          cup.creator_id === currentUserId ||

          cup.user_id === currentUserId ||

          cup.owner === currentUserEmail ||

          cup.creator === currentUserEmail ||

          cup.creator_id === currentUserEmail ||

          cup.user_id === currentUserEmail

        )

    );

  function handleEditWorldcup() {

    if (!cup?.id || !normalizedLang) return;

    navigate(`/${normalizedLang}/edit-worldcup/${cup.id}`);

  }

  async function handleDeleteWorldcup() {

    if (!cup?.id || deletingWorldcup) return;

    const confirmed = window.confirm(

      trashCopy[normalizedLang] || trashCopy.en

    );

    if (!confirmed) return;

    try {

      setDeletingWorldcup(true);

      if (onDelete) {

        await onDelete(cup.id);

      }

      navigate(`/${normalizedLang || "en"}`);

    } catch (error) {

      console.error("월드컵 삭제 실패:", error);

      alert(

        t("delete_failed", { defaultValue: "Delete failed." })

      );

    } finally {

      setDeletingWorldcup(false);

    }

  }

  // ======================================================

  // 게임 시작

  // ======================================================

  function handleStart(round) {
    if (cup?.id) resetRoundSession(cup.id, round);


    if (cup?.id) {

      pushRecentWorldcup(cup.id);

    }

    if (onSelect) {

      onSelect(round);

    } else if (cup?.id && normalizedLang) {

      navigate(

        `/${normalizedLang}/match/${cup.id}/${round}`

      );

    }

  }

  // ======================================================

  // 후보 이름만 unique

  // ======================================================

  const uniqueNames = Array.from(

    new Set(

      (candidates || []).map(

        (c) => c.name || c.title || c

      )

    )

  );

const visibleCandidateNames = showAllCandidates

  ? uniqueNames

  : uniqueNames.slice(0, 20);

const remainingCandidateCount = Math.max(

  uniqueNames.length - 20,

  0

);

  // ======================================================

  // 버튼과 썸네일 겹침 방지용 여백

  // ======================================================

 const topSpacerH = isMobile ? 58 : 25;


  // ======================================================

  // 누적 우승 순위와 썸네일에 사용할 두 후보

  // ======================================================

const rankLabels = rankingLabels(normalizedLang, leaders.length);
const preview = leaders.map(leader => sourceCandidates.find(c => String(c?.id) === leader.id));
const first = preview[0] || candidates[0];
const second = preview[1] || candidates.find(candidate => candidate !== first);

// ======================================================

// 관련 월드컵

// 같은 카테고리 + 현재 월드컵 제외 + 최대 4개

// ======================================================

const relatedWorldcups = (worldcupList || [])

  .filter((item) => {

    if (!item?.id) return false;

    if (String(item.id) === String(cup?.id)) {

      return false;

    }

    return (

      (item.category || "etc") ===

      (cup?.category || "etc")

    );

  })

  .slice(0, 4);

  const creatorId =

  cup?.owner || cup?.creator;

const creatorOtherWorldcups =

  (worldcupList || []).filter((item) => {

    if (!item?.id) return false;

    // 현재 보고 있는 월드컵 제외

    if (

      String(item.id) ===

      String(cup?.id)

    ) {

      return false;

    }

    const itemCreator =

      item?.owner || item?.creator;

    return (

      creatorId &&

      String(itemCreator) ===

        String(creatorId)

    );

  });

  return (

    <div

      style={{

        width: "100%",

        position: "relative",

      }}

    >

      <WorldcupDetailSeo
        cup={cup}
        lang={normalizedLang}
        slug={`select-round/${cup.id}`}
        title={worldcupMetadata.worldcupPageTitle(translatedTitle, normalizedLang, cup.category, cup.title)}
        description={translatedDescription}
        image={previewImage}
      />

      {/* 가운데 콘텐츠 */}

      <div

        style={{

          display: "flex",

          justifyContent: "center",

        }}

      >

        {/* 왼쪽 사이드 광고 */}

        {!isMobile && isWideForSideAds && (

          <div

            style={{

              width: 160,

              marginRight: 20,

            }}

          >

            <AdsenseSide />

          </div>

        )}

        {/* 메인 컨텐츠 패널 */}

        <div className="round-detail-panel"

          style={{

            minWidth: 0,

            position: "relative",

            textAlign: "center",

            padding: isMobile ? 12 : 38,

            paddingTop:

              (isMobile ? 12 : 38) +

              topSpacerH,

            width: "100%",

            maxWidth: isMobile

              ? "100%"

              : 1060,

              boxSizing: "border-box",

background: "#ffffff",

border: isMobile

  ? "none"

  : "1.5px solid #c9c1ff",

borderRadius: isMobile ? 0 : 23,

boxShadow:

  isMobile

    ? "none"

    : "0 6px 22px rgba(72,56,170,0.12)",

            minHeight:

              isMobile ? 520 : 580,

          }}

        >

          {/* 왼쪽 상단 공유 버튼 */}

          {cup && (

            <button

              style={shareBtn}

              onClick={handleShare}

              aria-label={t("share_worldcup")}

            >

              {t("share_worldcup")}

            </button>

          )}

{/* 오른쪽 상단 결과 보기 */}

<button

  style={resultBtn}

  onClick={handleShowStats}

  aria-label={t("show_result")}

>

  {t("show_result")}

</button>

          {isOwner && (

            <div

              style={{

                position: "absolute",

                top: isMobile ? 12 : 24,

                left: "50%",

                transform: "translateX(-50%)",

                zIndex: 22,

                display: "flex",

                justifyContent: "center",

                alignItems: "center",

                gap: isMobile ? 6 : 8,

              }}

            >

              <button

                type="button"

                onClick={handleEditWorldcup}

                style={ownerActionBtn}

              >

                {t("edit", { defaultValue: "Edit" })}

              </button>

              <button

                type="button"

                onClick={handleDeleteWorldcup}

                disabled={deletingWorldcup}

                style={{

                  ...ownerActionBtn,

                  color: "#b42346",

                  borderColor: "#efb8c2",

                  background: "#fff7f8",

                  opacity: deletingWorldcup ? 0.65 : 1,

                  cursor: deletingWorldcup ? "default" : "pointer",

                }}

              >

                {deletingWorldcup

                  ? t("deleting", { defaultValue: "Deleting..." })

                  : t("delete", { defaultValue: "Delete" })}

              </button>

            </div>

          )}


          {cup && (

            <>

              {/* 제목 */}

              <h1
                className="onepick-brand-game-title"

                style={{

                  fontWeight: 900,

                  fontSize: isMobile

                    ? 25

                    : 33,

                  color: "#202534",

                  marginBottom:

                    isMobile

                      ? 20

                      : 27,

                  letterSpacing:

                    "-1.2px",

                  lineHeight: 1.18,

                  textAlign: "center",

                  background:

                    "#ffffff",

                  borderRadius: 14,

                  padding: isMobile

                    ? "12px 0 8px 0"

                    : "18px 0 9px 0",

                  marginLeft: "auto",

                  marginRight: "auto",

                  whiteSpace:

                    "pre-line",

                  wordBreak:

                    "break-all",

                  maxWidth: isMobile

                    ? "98vw"

                    : 850,

                  boxShadow:

                    "0 4px 16px rgba(25,32,52,0.07)",

                  marginTop: isMobile

                    ? 12

                    : 16,

                }}

                title={translatedTitle}

              >

                {translatedTitle}

              </h1>

      <RoundSelection lang={normalizedLang} rounds={possibleRounds} selected={selectedRound} onChange={setSelectedRound} onStart={handleStart} roundLabel={round=>t('round_of',{count:round})} candidateCount={candidates.length} recommended={recommendedRound}/>

              {/* 대표 썸네일 */}

              <div className="worldcup-selection-thumbnail"

                style={{

                  width: "100%",

                  maxWidth: isMobile

                    ? "98vw"

                    : 850,

                  height: isMobile ? 220 : undefined,

                  aspectRatio: isMobile ? undefined : "710 / 300",

                  margin: isMobile

                    ? "4px auto 12px"

                    : "6px auto 16px",

                  borderRadius: 14,

                  overflow: "hidden",

                  position: "relative",

                  display: "flex",

                  boxShadow:

                    "0 4px 16px rgba(25,32,52,0.07)",

                  background:

                    "#f5f6fa",

                  zIndex: 1,

                }}

              >

                {/* 왼쪽 1등 */}

                <div

                  style={{

                    width: "50%",
                    minWidth: 0,

                    height: "100%",

                    background: "#ffffff",

                  }}

                >

                  {first?.image ? (

                    <MediaRenderer

                      url={first.image}
                      previewCrop

                      alt={worldcupMetadata.candidateName(first, normalizedLang) || t("first_place", "1st")}

                      playable={false}

                      style={{

                        width: "100%",

                        height: "100%",

                        objectFit: "cover",

                        objectPosition:

                          "center",

                        background: "#ffffff",

                      }}

                    />

                  ) : (

                    <div

                      style={{

                        width: "100%",

                        height: "100%",

                        background: "#ffffff",

                      }}

                    />

                  )}

                </div>

                {/* 오른쪽 2등 */}

                <div

                  style={{

                    width: "50%",
                    minWidth: 0,

                    height: "100%",

                    background: "#ffffff",

                  }}

                >

                  {second?.image ? (

                    <MediaRenderer

                      url={second.image}
                      previewCrop

                      alt={worldcupMetadata.candidateName(second, normalizedLang) || t("second_place", "2nd")}

                      playable={false}

                      style={{

                        width: "100%",

                        height: "100%",

                        objectFit: "cover",

                        objectPosition:

                          "center",

                        background: "#ffffff",

                      }}

                    />

                  ) : (

                    <div

                      style={{

                        width: "100%",

                        height: "100%",

                        background:

                          "#ffffff",

                      }}

                    />

                  )}

                </div>

                {/* VS */}

                <div

                  style={{

                    position: "absolute",

                    top: "50%",

                    left: "50%",

                    transform:

                      "translate(-50%, -56%)",

                    width: isMobile

                      ? 56

                      : 74,

                    height: isMobile

                      ? 56

                      : 74,

                    pointerEvents:

                      "none",

                    zIndex: 5,

                  }}

                >

                  <img

                    src="/ui/vs-badge-v78.webp"

                    alt={t("vs")}

                    style={{

                      width: "100%",

                      height: "100%",

                      objectFit:

                        "contain",

                      userSelect:

                        "none",

                    }}

                    draggable={false}

                  />

                </div>

              </div>
              {(first?.imageSourceUrl || second?.imageSourceUrl) && (
                <div className="cup-source-pair">
                  <div><ImageSource row={first} lang={normalizedLang} /></div>
                  <div><ImageSource row={second} lang={normalizedLang} /></div>
                </div>
              )}

              {/* 설명 */}

              {translatedDescription && (

                <div

                  style={{

                    fontWeight: 400,

                    fontSize:

                      isMobile

                        ? 18

                        : 22,

                    color: "#5542b8",

                    textAlign:

                      "center",

                    background:

                      "#ffffff",

                    borderRadius: 9,

                    padding: isMobile

                      ? "7px 6px 4px 6px"

                      : "11px 18px 6px 18px",

                    marginBottom:

                      isMobile

                        ? 18

                        : 24,

                    marginLeft:

                      "auto",

                    marginRight:

                      "auto",

                    maxWidth: isMobile

                      ? "95vw"

                      : 710,

                    lineHeight: 1.45,

                    minHeight: 24,

                    whiteSpace:

                      "pre-line",

                    wordBreak:

                      "break-word",

                  }}

                >

                  {

                    translatedDescription

                  }

                </div>

              )}


            </>

          )}



          {/* 부전승 안내 */}

          {hasBye && (

            <div

              style={{

                margin: "6px auto 8px auto",

                padding: isMobile

                  ? "7px 11px"

                  : "10px 17px",

                color: "#a85c07",

                background: "#fffbe5",

                borderRadius: 7,

                fontSize: isMobile ? 15 : 17,

                fontWeight: 900,

                boxShadow: "0 4px 16px rgba(25,32,52,0.07)",

                display: "inline-block",

                maxWidth: 400,

                border: "1.1px solid #ffd452",

              }}

            >

              ⚠️{" "}

              {t("auto_bye_message", {

                selectedRound,

              })}

            </div>

          )}

          {/* Without an initial ranking the podium can have zero to three rows.
              Resolve it and the candidate list together, below the playable controls. */}
          {rankingPending ? (
            <div className="round-summary-loading round-detail-section" role="status">
              {t("loading")}
            </div>
          ) : <>
          {leaders.length > 0 && (
            <section className="round-leaders round-detail-section">
              <div className="round-leaders-head">
                <h2>{rankLabels.heading}</h2>
                <Link to={`/${normalizedLang}/result/${cup.id}`}>{rankLabels.result} ›</Link>
              </div>
              <ol>
                {leaders.map((leader, index) => (
                  <li key={leader.id}>
                    <span className="round-leader-place">{index+1}</span>
                    <strong dir="auto">{leader.name}</strong>
                    <span>{rankLabels.wins} <b>{leader.win_count.toLocaleString(normalizedLang)}</b></span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* 후보 이름 나열 */}

  <div

  className="round-candidates round-detail-section"

  style={{

    margin: "40px auto 0 auto",

    background: "#ffffff",

    border: "1.5px solid #8d7cff",

    borderRadius: 18,

    padding: isMobile

      ? "15px 9px 20px 9px"

      : "23px 26px 27px 26px",

    maxWidth: isMobile ? 670 : 810,

    boxShadow:

      "0 5px 18px rgba(84,66,184,0.10)",

  }}

>

<h2

  style={{

    fontWeight: 700,

    color: "#202534",

    fontSize: isMobile ? 19 : 23,

    marginTop: 0,

    marginBottom: 10,

    letterSpacing: "-0.5px",

  }}

>

  {t("candidates") || "Candidates"}

</h2>

            <div

              style={{

                display: "flex",

                flexWrap: "wrap",

                gap: isMobile

                  ? "7px 11px"

                  : "11px 20px",

                justifyContent: "center",

              }}

            >

         {visibleCandidateNames.map((name, idx) => (

  <span

    key={idx}

    style={{

      background: "#ffffff",

      color: "#202534",

      border: "1px solid #d2d6e3",

      borderRadius: 8,

      padding: isMobile

        ? "5px 11px"

        : "7px 17px",

      fontWeight: 600,

      fontSize: isMobile ? 16 : 18,

      marginBottom: "5px",

      boxShadow: "0 4px 16px rgba(25,32,52,0.07)",

    }}

  >

    {name}

  </span>

))}

{remainingCandidateCount > 0 && !showAllCandidates && (

  <button

    type="button"

    onClick={() => setShowAllCandidates(true)}

    style={{

      background: "transparent",

      border: "none",

      color: "#5542b8",

      fontWeight: 700,

      fontSize: isMobile ? 16 : 18,

      padding: isMobile

        ? "5px 11px"

        : "7px 17px",

      marginBottom: "5px",

      cursor: "pointer",

    }}

  >

    {t("candidates_remaining", {

      count: remainingCandidateCount,

    })}

  </button>

)}

            </div>

          </div>

          </>}
      <RecentWorldcupLinks />
      <WorldcupCreationCards cup={cup} lang={normalizedLang} />

{/* 게임 이용 안내 */}

<div className="round-detail-section"

  style={{

    margin: "20px auto 0",

    maxWidth: isMobile ? 670 : 810,

    background: "#ffffff",

    borderRadius: 14,

    padding: isMobile ? "14px 16px" : "18px 22px",

    color: "#202534",

    boxSizing: "border-box",

    border: "1.5px solid #8d7cff",

boxShadow: "0 5px 18px rgba(84,66,184,0.08)",

  }}

>

  <h2

    style={{

      fontWeight: 800,

     fontSize: isMobile ? 20 : 22,

      marginTop: 0,

      marginBottom: 12,

      color: "#202534",

    }}

  >

    {t("game_guide")}

  </h2>

  <div

    style={{

fontSize: isMobile ? 17 : 19,

lineHeight: 1.8,

      color: "#202534",

      textAlign: "left",

      whiteSpace: "pre-line",

      wordBreak: "keep-all",

    }}

  >

{`• ${t("game_guide_reset")}

• ${t("game_guide_random")}

• ${t("game_guide_revive")}`}

  </div>

</div>

{/* 게임 정보 */}

<div className="round-detail-section"

  style={{

    margin: "20px auto 0",

    maxWidth: isMobile ? 670 : 810,

    background: "#ffffff",

    borderRadius: 14,

    padding: 18,

    color: "#202534",

    border: "1.5px solid #8d7cff",

boxShadow: "0 5px 18px rgba(84,66,184,0.08)",

  }}

>

<h2

  style={{

    fontWeight: 800,

    fontSize: 20,

    marginTop: 0,

    marginBottom: 12,

    color: "#202534",

  }}

>

   {t("game_info")}

  </h2>

  {creatorNickname && (

  <div>

    {t("creator") || "Creator"} :{" "}

    {isAdmin && creatorId && currentUserId && creatorId !== currentUserId ? (
      <CreatorBanButton key={JSON.stringify([cup.id, creatorId, creatorNickname])}
        cupId={cup.id} creatorId={creatorId} nickname={creatorNickname} lang={normalizedLang} />
    ) : (
      <span style={{ fontWeight: 800, color: "#5542b8" }}>{creatorNickname}</span>
    )}

  </div>

)}

  <div>

    {t("category")} :{" "}

    <Link to={hub.href}>{hub.label}</Link>
    {categoryPath !== hub.href && <>
      <span aria-hidden="true"> › </span>
      <Link to={categoryPath}>
        {t(`category_${cup?.category || "etc"}`, { defaultValue: cup?.category || "etc" })}
      </Link>
    </>}

  </div>

  <div>{t("candidate_count")} : {candidates.length}</div>

  <div>

{t("play_count")} : {totalPlays.toLocaleString()}

  </div>

  <div>

 {t("created_date")} :{" "}

    {cup?.created_at

      ? new Date(cup.created_at).toLocaleDateString()

      : "-"}

  </div>

  <div>

    {t("updated_date")} :{" "}

    {cup?.updated_at

      ? new Date(cup.updated_at).toLocaleDateString()

      : "-"}

  </div>

  {Array.isArray(visibleDetailTags) &&

visibleDetailTags.length > 0 && (

    <div

      style={{

        marginTop: 13,

        display: "flex",

        justifyContent: "center",

        flexWrap: "wrap",

        gap: 8,

      }}

    >

   {visibleDetailTags.slice(0, 3).map((tag) => (

        <NavigationLink

          key={tag}



          rel="nofollow" to={`/${normalizedLang}/ideal-type-world-cup?search=${encodeURIComponent(

                tag

              )}`} appearance="button"

          style={{

            border: "1px solid #dde2ea",

            background: "#ffffff",

            color: "#5542b8",

            borderRadius: 20,

            padding: "5px 10px",

            fontSize: isMobile ? 14 : 15,

            fontWeight: 700,

            cursor: "pointer",

          }}

        >

          #{tag}

        </NavigationLink>

      ))}

    </div>

  )}

</div>

{creatorNickname &&

  creatorOtherWorldcups.length > 0 && (

    <NavigationLink



      rel="nofollow" to={`/${normalizedLang}/ideal-type-world-cup?creator=${encodeURIComponent(

            creatorId

          )}`} appearance="button"

      style={{

        marginTop: 14,

        border: "none",

        background: "transparent",

        color: "#5542b8",

        fontSize: isMobile ? 18 : 20,

        fontWeight: 800,

        cursor: "pointer",

        textDecoration: "underline",

      }}

    >

      {creatorNickname}

      {t("creator_other_worldcups") ||

        "'s other brackets"} →

    </NavigationLink>

  )}



{/* 관련 월드컵 */}

{relatedWorldcups.length > 0 && (

  <div

style={{

  margin: "20px auto 0",

  maxWidth: isMobile ? 670 : 810,

  background: "#ffffff",

  border: "1.5px solid #8d7cff",

  borderRadius: 14,

  padding: isMobile ? 14 : 18,

  color: "#202534",

  boxShadow:

    "0 5px 18px rgba(84,66,184,0.08)",

}}

  >

    <h2

      style={{

        fontWeight: 800,

        fontSize: isMobile ? 19 : 20,

        marginTop: 0,

        marginBottom: 14,

        color: "#202534",

      }}

>

  {t("recommended_worldcups")}

</h2>

    <div

      style={{

        display: "grid",

        gridTemplateColumns: isMobile

          ? "1fr 1fr"

          : "repeat(4, 1fr)",

        gap: 10,

      }}

    >

      {relatedWorldcups.map((item) => {

        const relatedTitle =

          getWorldcupTitle(item, normalizedLang) ||

          "";

        const relatedImage =

          item?.thumbnail ||

          item?.image ||

          item?.data?.[0]?.image ||

          "";

        return (

          <Link

            key={item.id}

            to={`/${normalizedLang}/select-round/${item.id}`}

            style={{

              textDecoration: "none",

              color: "inherit",

              display: "block",

              background: "#ffffff",

              borderRadius: 10,

              overflow: "hidden",

              cursor: "pointer",

              border: "1px solid #dde2ea",

            }}

          >

            <div

              style={{

                width: "100%",

                height: isMobile ? 80 : 95,

                background: "#ffffff",

                overflow: "hidden",

              }}

            >

              {relatedImage && (

                <MediaRenderer

                  url={relatedImage}

                  alt={relatedTitle}

                  playable={false}

                  style={{

                    width: "100%",

                    height: "100%",

                    objectFit: "cover",

                  }}

                />

              )}

            </div>

            <div

              style={{

                padding: "8px 7px",

                fontSize: isMobile ? 14 : 15,

                fontWeight: 700,

                lineHeight: 1.3,

                color: "#202534",

                minHeight: isMobile ? 46 : 50,

                display: "-webkit-box",

                WebkitLineClamp: 2,

                WebkitBoxOrient: "vertical",

                overflow: "hidden",

              }}

            >

              {relatedTitle}

            </div>

          </Link>

        );

      })}

    </div>

  </div>

)}

        </div>

        {/* 오른쪽 사이드 광고 */}

        {!isMobile && isWideForSideAds && (

          <div

            style={{

              width: 160,

              marginLeft: 20,

            }}

          >

            <AdsenseSide />

          </div>

        )}

      </div>

    </div>

  );

}




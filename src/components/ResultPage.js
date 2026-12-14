import PublicRoutePreview from './PublicRoutePreview';
import ResultRecommendations from './recommendations/ResultRecommendations';
import WinnerStatsSummary from "./WinnerStatsSummary";
// src/components/ResultPage.js

import React, { useEffect, useState, lazy, Suspense, useRef } from "react";

import { useParams, useLocation, useNavigate } from "react-router-dom";

import { useTranslation } from "react-i18next";

import AdsenseSide from "./AdsenseSide";

import AdsenseTop from "./AdsenseTop";

import { supabase } from "../utils/supabaseClient";

import { pushRecentWorldcup } from "../utils";

import Seo from "../seo/Seo";
import worldcupMetadata from "../seo/worldcupMetadata";
import {
  getWorldcupTitle,
} from "../utils/localization";



const StatsPage = React.lazy(() => import(/* webpackPrefetch: true */ "./StatsPage"));

const MediaRenderer = lazy(() => import("./MediaRenderer"));



function truncateToTwoLinesByByte(str, maxBytePerLine = 24) {

  if (!str) return [];

  let lines = [], line = "", byteCount = 0, totalByte = 0;

  for (let i = 0; i < str.length; i++) {

    const ch = str[i];

    const b = ch.charCodeAt(0) > 127 ? 2 : 1;

    if (byteCount + b > maxBytePerLine) {

      lines.push(line); line = ""; byteCount = 0;

      if (lines.length === 2) break;

    }

    line += ch; byteCount += b; totalByte += b;

  }

  if (lines.length < 2 && line) lines.push(line);

  if (totalByte > maxBytePerLine * 2) {

    let last = lines[1] || "";

    if (last.length > 0 && !last.endsWith("...")) {

      let lastByte = 0, j = 0;

      for (; j < last.length; j++) {

        lastByte += last.charCodeAt(j) > 127 ? 2 : 1;

        if (lastByte + 3 > maxBytePerLine) break;

      }

      last = last.slice(0, j) + "...";

      lines[1] = last;

    }

  }

  return lines;

}



function useIsMobile(breakpoint = 800) {

  const [isMobile, setIsMobile] = React.useState(

    typeof window !== "undefined" ? window.innerWidth < breakpoint : false

  );

  React.useEffect(() => {

    if (typeof window === "undefined") return;

    let raf = 0;

    const onResize = () => {

      cancelAnimationFrame(raf);

      raf = requestAnimationFrame(() =>

        setIsMobile(window.innerWidth < breakpoint)

      );

    };

    window.addEventListener("resize", onResize);

    return () => {

      cancelAnimationFrame(raf);

      window.removeEventListener("resize", onResize);

    };

  }, [breakpoint]);

  return isMobile;

}



function useOnScreen(options) {

  const ref = React.useRef(null);

  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {

    const el = ref.current;

    if (!el) return;

    const obs = new IntersectionObserver(([entry]) => {

      if (entry.isIntersecting) {

        setVisible(true);

        obs.disconnect();

      }

    }, options);

    obs.observe(el);

    return () => obs.disconnect();

  }, [options]);

  return [ref, visible];

}



export default function ResultPage({ worldcupList }) {

  const { id } = useParams();

  const location = useLocation();

  const navigate = useNavigate();

  const { t, i18n } = useTranslation();



  const MAIN = 1200;



const langMatch = location.pathname.match(/^\/([a-z]{2})(\/|$)/);



const lang = langMatch

  ? langMatch[1]

  : i18n.language?.split("-")[0] || "ko";



const isStatsOnly = /\/stats\/\d+/.test(location.pathname);



const bracketTitleMap = {

  en: "Bracket Game",

  ko: "이상형 월드컵",

  ja: "人気投票トーナメント",

  zh: "淘汰赛游戏",

  es: "Torneo de Votación",

  fr: "Tournoi de Vote",

  vi: "Giải đấu bình chọn",

  de: "Abstimmungsturnier",

  ru: "Турнир голосований",

  id: "Turnamen Voting",

  pt: "Torneio de Votação",

  hi: "वोटिंग टूर्नामेंट",

  tr: "Turnuva Oyunu",

  th: "เกมโหวตแบบทัวร์นาเมนต์",

  ar: "بطولة التصويت",

  bn: "ভোটিং টুর্নামেন্ট",


"it":"Torneo a eliminazione",
"pl":"Turniej eliminacyjny",
"nl":"Afvaltoernooi",
"cs":"Vyřazovací turnaj"
};



const winnerLabelMap = {

  en: "Winner",

  ko: "우승자",

  ja: "優勝",

  zh: "冠军",

  es: "Ganador",

  fr: "Gagnant",

  vi: "Người chiến thắng",

  de: "Gewinner",

  ru: "Победитель",

  id: "Pemenang",

  pt: "Vencedor",

  hi: "विजेता",

  tr: "Kazanan",

  th: "ผู้ชนะ",

  ar: "الفائز",

  bn: "বিজয়ী",


"it":"Vincitore",
"pl":"Zwycięzca",
"nl":"Winnaar",
"cs":"Vítěz"
};



const winnerLabel =

  winnerLabelMap[lang] || winnerLabelMap.en;



const bracketTitle =

  bracketTitleMap[lang] || bracketTitleMap.en;



  const [cup, setCup] = useState(null);

  const [winner, setWinner] = useState(null);
  const [winnerStatsSummary, setWinnerStatsSummary] = useState(null);

  const [loading, setLoading] = useState(true);



  const isMobile = useIsMobile(800);



  const locationCup =

    location.state?.cup ||

    (worldcupList && worldcupList.find((c) => String(c.id) === id));

  const locationWinner = location.state?.winner;



  const fetchSeqRef = useRef(0);



  useEffect(() => {

    let alive = true;

    const seq = ++fetchSeqRef.current;



    async function fetchData() {

      setLoading(true);

      let thisCup = locationCup;

      let thisWinner = locationWinner;



      try {

        if (!thisCup) {

          const { data: cupData, error } = await supabase

            .from("worldcups")

            .select("*").is("deleted_at", null)

            .eq("id", id)

            .single();

          if (error) throw error;

          thisCup = cupData || null;

        }



        if (!isStatsOnly && !thisWinner && thisCup) {

          let winnerObj = null;

          if (thisCup.winner_id) {

            if (thisCup.data) {

              winnerObj =

                thisCup.data.find(

                  (item) => String(item.id) === String(thisCup.winner_id)

                ) || null;

            } else {

              const { data: candidate, error: candErr } = await supabase

                .from("candidates")

                .select("*")

                .eq("id", thisCup.winner_id)

                .single();

              if (candErr) throw candErr;

              winnerObj = candidate || null;

            }

          }

          thisWinner = winnerObj;

        }



        if (!alive || seq !== fetchSeqRef.current) return;

        setCup(thisCup);

        setWinner(thisWinner);

        setLoading(false);

      } catch (e) {

        if (!alive || seq !== fetchSeqRef.current) return;

        console.error("ResultPage fetch error:", e);

        setCup(thisCup ?? null);

        setWinner(thisWinner ?? null);

        setLoading(false);

      }

    }



    fetchData();

    return () => {

      alive = false;

    };

  }, [id, locationCup, locationWinner, isStatsOnly]);



  useEffect(() => {

    if (cup?.id) pushRecentWorldcup(cup.id);

  }, [cup?.id]);



  const [statsRef, statsVisible] = useOnScreen({ rootMargin: "300px 0px" });



  if (loading)

    return (
      <PublicRoutePreview>
      <div

        style={{

          width: isMobile ? "96vw" : 650,

          minHeight: isMobile ? "60vh" : 400,

          margin: "40px auto",

          padding: isMobile ? 30 : 60,

          background: "#fff",

          borderRadius: 18,

          boxShadow: "0 3px 16px #0002",

          textAlign: "center",

          opacity: 0.6,

        }}

      >

        <div

          style={{

            width: 180,

            height: 180,

            borderRadius: 14,

            margin: "0 auto 18px",

            background: "#e7ecf7",

          }}

        />

        <div

          style={{

            height: 38,

            background: "#e3f0fb",

            width: 140,

            borderRadius: 10,

            margin: "0 auto 22px",

          }}

        />

        <div

          style={{

            height: 26,

            background: "#f3f3f3",

            width: 220,

            borderRadius: 8,

            margin: "0 auto 18px",

          }}

        />

        <div

          style={{

            height: 22,

            background: "#f0f2f7",

            width: 180,

            borderRadius: 8,

            margin: "0 auto 24px",

          }}

        />

        <div style={{ fontSize: 17, marginTop: 32, color: "#aaa" }}>

          {t("loading")}

        </div>

      </div>
      </PublicRoutePreview>
    );



  if (!cup)

    return (

      <div style={{ textAlign: "center", padding: 60, color: "#d33", minHeight: "60vh" }}>

        {t("error_no_data")}

        <br />

        <button onClick={() => window.location.reload()}>{t("retry")}</button>

        <br />

        <br />

        <a href={`/${lang}`} style={{ color: "#1976ed", textDecoration: "underline" }}>

          {t("home")}

        </a>

      </div>

    );



    const normalizedLang = String(lang || "en")

  .toLowerCase()

  .split("-")[0];



const translatedTitle =
  getWorldcupTitle(cup, normalizedLang) ||
  "";



const translatedDescription =
  worldcupMetadata.worldcupDescription(cup, normalizedLang, "result");



 return (

  <>

<Seo

  lang={lang}

  slug={`result/${cup.id}`}

title={

  winner?.name

    ? `${bracketTitle} | ${translatedTitle} | ${winner.name} | One Pick Game`

    : `${bracketTitle} | ${translatedTitle} | One Pick Game`

}

  description={translatedDescription.replace(/\s+/g, " ").trim()}

  image={

    winner?.image ||

    cup.thumbnail ||

    cup.image ||

    cup.data?.[0]?.image ||

    "/onepick-social.png"

  }

/>



<div

  style={{

    width: "100vw",

    minHeight: "100vh",

    background: "#ffffff",

    position: "relative",

    boxSizing: "border-box",

  }}

>



<div

  style={{

    position: "relative",

    zIndex: 1,

    width: "100%",

  }}

>




  {/* ✅ 상단 광고 */}

  {!isMobile && (

    <div style={{ display: "flex", justifyContent: "center", marginTop: 10 }}>

      <AdsenseTop />

    </div>

  )}



  <div

    style={{

      display: "flex",

      justifyContent: "center",

      alignItems: "flex-start",

    }}

  >



    {/* ✅ 왼쪽 광고 */}

    {!isMobile && (

      <div style={{ width: 160, marginRight: 20 }}>

        <AdsenseSide />

      </div>

    )}



    {/* ✅ 기존 메인 */}

    <div

      style={{

        maxWidth: 1200,
        minWidth: 0,

        width: "100%",

        margin: "0 auto",

        padding: isMobile ? "0 0 28px 0" : "0 0 44px 0",

        minHeight: "100vh",

        boxSizing: "border-box",

        contentVisibility: "auto",

        containIntrinsicSize: "1200px 800px",

      }}

    >

        {winner && !isStatsOnly && (

          <div

            style={{

              display: "flex",

              flexDirection: "column",

              alignItems: "center",

              justifyContent: "center",

              margin: "0 auto 10px auto",

              width: "100%",

            }}

          >

            <div

              style={{

                fontSize: isMobile ? 24 : 29,

                fontWeight: 700,

                margin: "8px 0 3px 0",

            color: "#202534",

textShadow: "none",

              }}

            >

              🥇 {t("winner")}

            </div>

            <div

              style={{

                width: isMobile ? 135 : 170,

                height: isMobile ? 135 : 170,

                borderRadius: 18,

                margin: "0 auto 0px auto",

                background: "#eee",

                border: "3.5px solid #1976ed",

                overflow: "hidden",

                display: "flex",

                alignItems: "center",

                justifyContent: "center",

              }}

            >

              <Suspense fallback={<div style={{ width: "100%", height: "100%", background: "#f3f4f9" }} />}>

                <MediaRenderer
                  autoPlayVideo url={winner.image}
                  previewCrop
                  alt={winner.name}
                  loading="lazy"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: "center",
                  }}
                />

              </Suspense>

            </div>

            <div

              style={{

                fontSize: isMobile ? 24 : 31,

                fontWeight: 700,

                margin: "14px auto 6px auto",

                padding: isMobile ? "0 14px" : "0 24px",

                width: "min(760px, 94vw)",

                boxSizing: "border-box",

                textAlign: "center",

                wordBreak: "keep-all",

                overflowWrap: "anywhere",

                lineHeight: 1.2,

                color: "#202534",

                textShadow: "none",

              }}

              title={winner.name}

            >

              {winner.name}

            </div>

            <WinnerStatsSummary summary={winnerStatsSummary} cupId={cup?.id} candidateId={winner.id} lang={lang} />

          </div>

        )}



        <div style={{ margin: "0 auto 0 auto", maxWidth: 1200, width: "100%" }}>

          <div ref={statsRef}>

            <Suspense

              fallback={

                <div style={{ padding: 16, textAlign: "center", color: "#aaa" }}>

                  {t("loading")}

                </div>

              }

            >

              {statsVisible ? (

                <StatsPage

                  selectedCup={cup}
                  resultDescription={translatedDescription}

                  showCommentBox={true}

                  highlightCandidateId={!isStatsOnly ? winner?.id : null}
                  onWinnerStatsChange={setWinnerStatsSummary}

                  winner={winner || null}

                  showShareAndReport={true}

                />

              ) : null}

            </Suspense>

          </div>

        </div>





      <ResultRecommendations kind="worldcup" id={cup.id} lang={lang} category={cup.category}/>
      </div> {/* ⭐ 메인 끝 */}



      {!isMobile && (

        <div style={{ width: 160, marginLeft: 20 }}>

          <AdsenseSide />

        </div>

      )}



    </div> {/* ⭐ flex 끝 */}

  </div> {/* ⭐ wrapper 끝 */}

      </div>

    </>

  );

}



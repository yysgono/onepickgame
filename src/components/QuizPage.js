import { useMobileViewport } from '../ads/AdExclusionProvider';
import {searchLabel} from '../seo/homeSearchTerms';
import GameSearchTerms, {useTypedSearch} from './GameSearchTerms';
import "../styles/homeResponsive.css";
import PublicListLinks from './PublicListLinks';
import contentTitle from '../utils/contentTitle';
import contentCategories from "../utils/contentCategories";
import {loadRecentContentActivity,formatRecentActivity} from '../utils/recentContentActivity';
import ContentLanguageSelect from "./ContentLanguageSelect";
import {localizeExtraUi} from "../utils/newLanguageUi";
import "../styles/activityPanels.css";
import useClickTargetDebug from "../hooks/useClickTargetDebug";
import { quizCardSummary } from "./quizCardSummary";
import { QuizTopicNav } from "./QuizTopics";
import QuizCategorySections from "./QuizCategorySections";
import QuizHomeCharts from "./QuizHomeCharts";
import { QuizPreview } from "./QuizPreview";
import "./QuizBrowse.css";
import useQuizPages from "../hooks/useQuizPages";
import listSeo from "../seo/listSeo";
import React, {



  useEffect,



  useMemo,



  useState,



} from "react";







import {

  Link,

  useLocation,

  useNavigate,

  useParams,

} from "react-router-dom";







import {



  useTranslation,



} from "react-i18next";







import PageIntro from "./PageIntro";
import ContentNav from "./ContentNav";



import Seo from "../seo/Seo";



import { getQuizSeo } from "../seo/quizSeo";







import {



  getQuizCopy,



} from "./components/quizCopy";







import MediaRenderer from "./MediaRenderer";







import {



  getRecentCreatedQuizCards,







  QUIZ_LANGUAGES,



} from "../utils/supabaseQuizApi";

import { supabase } from "../utils/supabaseClient";











const CATEGORIES = ['all', ...contentCategories.QUIZ_CATEGORIES];

const SORTS = [
  "popular",
  "latest",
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

function formatActivityDate(value) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toISOString().slice(0, 10).replace(/-/g, ".");
}











export { warmQuizHome } from "./QuizCategorySections";

// AdSense area exclusions match neighboring elements on similar layouts.
// Give the mobile quiz heading and search their own boundaries.
function MobileQuizGroup({ enabled, name, children }) {
  return enabled ? <div className={name}>{children}</div> : children;
}

export default function QuizPage({ user = null, listingAd = null }) {
  useClickTargetDebug();



  const {



    lang: routeLang,



  } = useParams();







  const {



    i18n,
    t,



  } = useTranslation();







  const navigate =



    useNavigate();



  const location = useLocation();







  const lang =



    routeLang ||



    (



      i18n.language ||



      "en"



    ).split("-")[0];



  const c =



    getQuizCopy(lang);



  const seo = getQuizSeo(lang);
  const mineOnly = new URLSearchParams(location.search || "").get("mine") === "1";

  const category = getAllowedParam(
    location.search,
    "category",
    CATEGORIES,
    "all"
  );

  const sort = getAllowedParam(
    location.search,
    "sort",
    SORTS,
    "popular"
  );



















  const [



    search,



    setSearch,



  ] = useState("");







  const [



    debounced,



    setDebounced,



  ] = useState("");







  const contentLanguage = QUIZ_LANGUAGES.some(item => item.code === lang) ? lang : "en";

  const [



    visibleCount,



    setVisibleCount,



  ] = useState(10);















  const [viewportWidth, setViewportWidth] = useState(() => typeof window === 'undefined' ? 1440 : window.innerWidth);
  const mobile = viewportWidth <= 650;
  // Match the header's 767px ad breakpoint independently of the card layout.
  const mobileAds = useMobileViewport();
  const mobileListingAd = mobileAds && !mineOnly ? listingAd : null;
  const twoColumn = viewportWidth >= 1100;

  const quizFilterHref = (nextCategory, nextSort) => {
    const params = new URLSearchParams(location.search || "");

    if (nextCategory && nextCategory !== "all") {
      params.set("category", nextCategory);
    } else {
      params.delete("category");
    }

    if (nextSort && nextSort !== "popular") {
      params.set("sort", nextSort);
    } else {
      params.delete("sort");
    }

    const query = params.toString();

    return `${location.pathname}${query ? `?${query}` : ""}${location.hash || ""}`;
  };


  const listMetadata = listSeo.getListSeo("quiz", lang, location.search);
  const quizSeoSlug = listMetadata.slug;
  const quizSeoTitle = listMetadata.title;
  const quizSeoDescription = listMetadata.description;
  const quizSeoIndexable = listMetadata.indexable;
  const categoryListHeading = debounced ? (lang === "ko" ? "검색 결과" : c.search) + " · " + debounced :
    category === "all" ? c.allQuizzes : c[category] || listMetadata.heading;
  const showCategoryOverview = !mineOnly && category === "all" && !debounced;
  const quizPages = useQuizPages({
    enabled: (!mineOnly || Boolean(user?.id)) && !showCategoryOverview,
    search: searchLabel(debounced, lang), category, sort, contentLanguage,
    ownerId: mineOnly ? user?.id || "" : "",
  });
  const { rows, loading, error } = quizPages;
  const noteSearch = useTypedSearch(lang, 'quiz',
    !mineOnly && !loading && !error && rows.length && search.trim() === debounced ? debounced : ''
  );
  const showPublicLinks = quizSeoIndexable && !mineOnly && !search.trim() && !debounced;













  useEffect(() => {
    const resize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);











  useEffect(() => {



    const timer =



      setTimeout(



        () =>



          setDebounced(



            search.trim()



          ),



        250



      );







    return () =>



      clearTimeout(timer);



  }, [search]);












  useEffect(() => {



    setVisibleCount(10);



  }, [



    debounced,



    category,



    sort,



    contentLanguage,



  ]);











  const cards =



    useMemo(



      () =>



        rows.map((q) => ({



          ...q,







          displayTitle:



            contentTitle.workTitle(q, lang),







          displayDescription: quizCardSummary(q, lang),
        })),



      [



        rows,



        lang,



      ]



    );











  /*



   * 한국어에서는 기존



   * "추천 퀴즈 맞히기"



   * 대신 "추천 퀴즈"로 표시



   *



   * 다른 언어는 기존 번역 유지



   */



  const quizActivityCopy =
    lang === "ko"
      ? {
          recentCreated: "최근 등록된 퀴즈",
          recentPlayed: "최근 플레이된 퀴즈",
          empty: "표시할 퀴즈가 없습니다.",
        }
      : localizeExtraUi({
          recentCreated: "Recently Added Quizzes",
          recentPlayed: "Recently Played Quizzes",
          empty: "No quizzes to show.",
        }, lang);

  const showQuizActivityPanels = viewportWidth >= 800 && showCategoryOverview;
  const [recentCreatedQuizRows, setRecentCreatedQuizRows] = useState([]);
  useEffect(() => {
    let alive = true;
    if (!showQuizActivityPanels) { setRecentCreatedQuizRows([]); return undefined; }
    setRecentCreatedQuizRows([]);
    getRecentCreatedQuizCards({ contentLanguage, category })
      .then(data => { if (alive) setRecentCreatedQuizRows(data || []); })
      .catch(error => { console.warn("Recent quiz cards unavailable:", error); });
    return () => { alive = false; };
  }, [showQuizActivityPanels, contentLanguage, category]);
  const recentCreatedQuizItems = useMemo(() => recentCreatedQuizRows.map(quiz => ({
    ...quiz, displayTitle: contentTitle.workTitle(quiz, lang),
  })), [recentCreatedQuizRows, lang]);

  const [recentPlayedQuizItems, setRecentPlayedQuizItems] = useState([]);

  useEffect(() => {
    let alive = true;

    async function loadRecentPlayedQuizzes() {
      if (!showQuizActivityPanels) {
        setRecentPlayedQuizItems([]);
        return;
      }

      try {
        const rows=await loadRecentContentActivity(supabase, 'quiz');
        if(alive)setRecentPlayedQuizItems(rows.map(({cup,time,eventKey})=>({...cup,lastPlayedAt:time,eventKey,displayTitle:contentTitle.workTitle(cup, lang)})));
      }catch(error){console.warn('Failed to load recent quiz plays',error);if(alive)setRecentPlayedQuizItems([]);}

    }

    loadRecentPlayedQuizzes();

    return () => {
      alive = false;
    };
  }, [lang, showQuizActivityPanels]);




  const renderQuizActivityPanel = ({
    title,
    items,
    metric = "date",
  }) => (
    <aside className="home-activity-panel"
      style={{
        "--activity-hover-border": "#E53935",
        "--activity-hover-bg": "#f5f5f5",
        minWidth: 0,
        background: "#ffffff",
        border: "1px solid #E53935",
        borderRadius: 10,
        padding: "17px 17px 15px",
        boxSizing: "border-box",
        boxShadow: "0 12px 28px rgba(0,0,0,0.08)",
      }}
    >
      <h2
        style={{
          margin: "0 0 11px",
          color: "#E53935",
          lineHeight: 1.25,
          fontWeight: 950,
          textAlign: "left",
          borderLeft: "4px solid #E53935",
          paddingLeft: 8,
        }}
      >
        {title}
      </h2>
      {items.length ? (
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: 9,
          }}
        >
          {items.slice(0, 4).map((item,eventIndex) => (
            <li key={`${title}-${item.id}-${eventIndex}`}>
              <Link
                className="home-activity-link"
                to={`/${lang}/quiz/${item.id}`}
                title={item.displayTitle || ""}
              >
                <span
                  className="home-activity-title"
                  style={metric === "playedAt" ? {
                    display: "block",
                    minWidth: 0,
                    overflow: "hidden",
                    whiteSpace: "nowrap",
                    textOverflow: "ellipsis",
                  } : undefined}
                >
                  {item.displayTitle}
                </span>
                <span className="home-activity-time">
                  {metric === "playedAt"
                    ? formatRecentActivity(item.lastPlayedAt || item.created_at,lang)
                    : formatActivityDate(item.created_at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p style={{ margin: 0, color: "#111111", fontSize: 13, fontWeight: 750 }}>
          {quizActivityCopy.empty}
        </p>
      )}
    </aside>
  );

  const searchPlaceholder = category === 'all' ? c.search : (c[category] || c.other) + ' · ' + c.search;
  const shortcuts = ['all', ...contentCategories.QUIZ_HOME_CATEGORIES];
  const categoryNav = React.useRef(null);

  useEffect(() => {
    const nav = categoryNav.current;
    const active = nav?.querySelector('[aria-current="page"]');
    if (!active || nav.scrollWidth <= nav.clientWidth) return;
    const rail = nav.getBoundingClientRect();
    const chip = active.getBoundingClientRect();
    if (chip.left < rail.left || chip.right > rail.right) {
      nav.scrollLeft += chip.left + chip.width / 2 - rail.left - rail.width / 2;
    }
  }, [category, lang, mobile]);

  return (



    <div



      style={{



        minHeight:



          "100vh",







        background:



          "transparent",







        color:



          "#202534",



      }}



    >



      <Seo



        lang={lang}



        slug={quizSeoSlug}



        title={quizSeoTitle}



        description={quizSeoDescription}



        image={seo.image}



        hreflangLangs={seo.languages}

        indexable={quizSeoIndexable}



      />

      {mineOnly && (
        <ContentNav active="quiz" user={user} />
      )}



      <div



        id={mobileAds ? "mobile-quiz-list" : undefined}
        className="tier-page-container quiz-home-page"



        style={{



          width:



            "100%",







          maxWidth: "none",







          margin:



            "0 auto",







          padding: mobile ? "16px 14px" : "22px",







          boxSizing:



            "border-box",

          position:



            "relative",



        }}



      >
        <div className={`home-top-layout${showQuizActivityPanels ? " has-activity-panels" : ""}`}>
          {showQuizActivityPanels && (
            <div className="home-activity-column" data-nosnippet="true">
              {renderQuizActivityPanel({
                title: quizActivityCopy.recentCreated,
                items: recentCreatedQuizItems,
              })}
            </div>
          )}
          <div id={mobileAds ? "mobile-quiz-intro" : undefined} className="home-intro-column">
            <MobileQuizGroup enabled={mobileAds} name="mobile-quiz-heading">
              <PageIntro
                createTo={`/${lang}/quiz/create`}
                icon="❓"
                title={listMetadata.heading || seo.heading}
                description={quizSeoDescription}
                buttonLabel={c.create}
                onCreate={() => navigate(`/${lang}/quiz/create`)}
                accentColor="#E53935"
              />
            </MobileQuizGroup>
            <MobileQuizGroup enabled={mobileAds} name="mobile-quiz-search">
              <div className="home-search-language-row">
                <div className="quiz-search" role="search">
                  <input
                    type="search"
                    value={search}
                    onChange={event => {
                      noteSearch(event.target.value);
                      setSearch(event.target.value);
                    }}
                    aria-label={searchPlaceholder}
                    placeholder={searchPlaceholder}
                  />
                </div>
                <ContentLanguageSelect />
              </div>
            </MobileQuizGroup>
            {mobile && showCategoryOverview && <QuizCategorySections section="first" lang={lang} contentLanguage={contentLanguage} sort={sort} c={c} />}
            {!mineOnly && (
              <GameSearchTerms lang={lang} game="quiz" value={search} onSelect={setSearch}/>
            )}
          </div>
          {showQuizActivityPanels && (
            <div className="home-activity-column" data-nosnippet="true">
              {renderQuizActivityPanel({
                title: quizActivityCopy.recentPlayed,
                items: recentPlayedQuizItems,
                metric: "playedAt",
              })}
            </div>
          )}
        </div>
        {(!mineOnly || category !== 'all') && (
          <nav className="quiz-home-category-shortcuts" aria-label={c.quizList} ref={categoryNav} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            {shortcuts.map(value => (
              <Link key={value} to={quizFilterHref(value, sort)} aria-current={category === value ? 'page' : undefined}>
                {c[value]}
              </Link>
            ))}
          </nav>
        )}
        {showCategoryOverview && <QuizTopicNav lang={lang} />}
        {showCategoryOverview && <QuizHomeCharts key={contentLanguage} lang={contentLanguage} empty={c.empty}/>}
        {!mobileAds && listingAd}

        {showCategoryOverview ? (
          <>
            <QuizCategorySections section={mobile ? 'remaining' : 'all'} afterSecondCategory={mobileListingAd} lang={lang} contentLanguage={contentLanguage} sort={sort} c={c} />
            {showPublicLinks && <PublicListLinks kind="quiz" lang={lang} category={category} sort={sort}
              heading={sort === "latest" ? c.latest : c.popular}/>}
          </>
        ) : <>
          <header className="quiz-list-heading">
            <h2>{categoryListHeading}</h2>
            <div role="group" aria-label={c.popular + ' / ' + c.latest}>
              {SORTS.map(value => (
                <Link key={value} to={quizFilterHref(category, value)} aria-current={sort === value ? 'true' : undefined}>
                  {c[value]}
                </Link>
              ))}
            </div>
          </header>

        {/* 오류 */}







        {error && (



          <div role="alert"



            style={{



              textAlign:



                "center",







              color:



                "#b42346",







              padding:



                20,



            }}



          >



            {



              error



            }



            <button type="button" disabled={loading} onClick={async () => {
              const count = await quizPages.loadMore();
              if (count !== false) setVisibleCount(count);
            }} style={{ ...primaryButton, marginLeft: 12 }}>{t("retry", { defaultValue: "Retry" })}</button>
          </div>



        )}











        {/* =========================



            전체 퀴즈 목록



        ========================== */}







        {showPublicLinks && !cards.length && (loading || error) &&
          <PublicListLinks kind="quiz" lang={lang} category={category} sort={sort}/>}
        {loading && !cards.length ? (



          <div



            style={{



              textAlign:



                "center",







              padding:



                50,







              color:



                "#596579",







              fontWeight:



                800,



            }}



          >



            {



              c.loading



            }



          </div>



        ) : error && !cards.length ? null : cards.length === 0 ? (



          <div



            style={{



              textAlign:



                "center",







              padding:



                50,







              color:



                "#596579",







              fontWeight:



                800,



            }}



          >



            {



              c.empty



            }



          </div>



          ) : viewportWidth < 950 ? (
            <div className="quiz-mobile-results">
              {cards.slice(0, visibleCount).map((quiz, index) => (
                <React.Fragment key={quiz.id}>
                  {/* Six cards fill complete rows in both mobile grid layouts. */}
                  {index === 6 && mobileListingAd}
                  <QuizPreview quiz={quiz} lang={lang} copy={c}/>
                </React.Fragment>
              ))}
            </div>
          ) : (



          <div



            style={{



              width:



                "100%",







              maxWidth:



                1740,







              margin:



                "0 auto",







              display:



                "grid",







              gridTemplateColumns:



                twoColumn



                  ? "repeat(2, minmax(0, 1fr))"



                  : "minmax(0, 1fr)",







              gap:



                16,



            }}



          >



            {cards



              .slice(



                0,



                visibleCount



              )



              .map(



                (q) => (



                  <Link



                    key={



                      q.id



                    }







                    to={`/${lang}/quiz/${q.id}`}







                    style={{



                      textDecoration: "none",



                      width:



                        "100%",







                      boxSizing:



                        "border-box",







                      padding:



                        0,







                      border:



                        "1px solid #dde2ea",







                      borderRadius:



                        12,







                      overflow:



                        "hidden",







                      background:



                        "#fff",







                      textAlign:



                        "left",







                      cursor:



                        "pointer",







                      color:



                        "#202534",







                      display:



                        "grid",







                      gridTemplateColumns:



                        twoColumn



                            ? "230px minmax(0,1fr)"



                            : "360px minmax(0,1fr) 190px 160px",







                      gap:



                        0,







                      alignItems:



                        "stretch",







                      minHeight:



                        twoColumn



                            ? 196



                            : 240,

                      boxShadow:
                        "0 14px 32px rgba(15,23,42,0.10)",

                      transition:
                        "transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease",







                      height:



                        twoColumn



                            ? 196



                            : 240,



                    }}



                  >



                    {/* 썸네일 */}







                    <div



                      style={{



                        minHeight:



                          twoColumn



                              ? 196



                              : 240,







                        height:



                          twoColumn



                              ? 196



                              : 240,







                        maxHeight:



                          twoColumn



                              ? 180



                              : 220,







                        background:



                          "linear-gradient(135deg, #fef2f2 0%, #eef6ff 100%)",







                        border:



                          "1px solid #e0e6ef",







                        borderRadius:



                          0,







                        display:



                          "flex",







                        alignItems:



                          "center",







                        justifyContent:



                          "center",







                        overflow:



                          "hidden",



                      }}



                    >



                      {q.thumbnail_url ? (



                        <MediaRenderer



                          url={



                            q.thumbnail_url



                          }







                          alt={contentTitle.workTitle(q, lang) || q.title || "Quiz"}







                          playable={



                            false



                          }







                          style={{



                            width:



                              "100%",







                            height:



                              "100%",







                            objectFit:



                              "cover",

                            objectPosition:
                              "center 35%",







                            display:



                              "block",



                          }}



                        />



                      ) : (



                        <span



                          style={{



                            fontSize:



                              54,



                          }}



                        >



                          ?



                        </span>



                      )}



                    </div>











                    {/* 제목 / 설명 */}







                    <div



                      style={{



                        minWidth:



                          0,







                        padding:



                          twoColumn



                              ? "16px 16px"



                              : "24px 22px",







                        alignSelf:



                          "center",



                      }}



                    >



                      <div



                        style={{



                          fontSize:



                            22,







                          fontWeight:



                            900,







                          lineHeight:



                            1.35,







                          minHeight:



                            30,







                          marginTop:



                            0,



                        }}



                      >



                        {



                          q.displayTitle



                        }



                      </div>











                      <div



                        style={{



                          fontSize:



                            16,







                          color:



                            "#657287",







                          lineHeight:



                            1.4,







                          minHeight:



                            38,







                          marginTop:



                            5,







                          overflow:



                            "hidden",







                          display:



                            "-webkit-box",







                          WebkitBoxOrient:



                            "vertical",







                          WebkitLineClamp:



                            2,







                          textOverflow:



                            "ellipsis",



                        }}



                      >



                        {q.displayDescription ||



                          "\u00A0"}



                      </div>







                      {twoColumn && (



                        <div



                          style={{



                            marginTop: 12,



                            display: "flex",



                            alignItems: "center",



                            justifyContent: "space-between",



                            gap: 10,



                          }}



                        >



                          <div



                            style={{



                              minWidth: 0,



                              color: "#58657a",



	                              fontSize: 14,



                              fontWeight: 800,



                              overflow: "hidden",



                              textOverflow: "ellipsis",



                              whiteSpace: "nowrap",



                            }}



                          >



                            {c[q.category] || c.other}



                            {" · "}



                            ▣ {q.question_count || 0} {c.questions}



                            {" · "}



                            ▶ {q.play_count || 0}



                          </div>







                          <div



                            style={{



                              flexShrink: 0,



                              padding: "8px 12px",



                              borderRadius: 8,



                              background: "#E53935",



                              color: "#fff",



                              fontSize: 14,



                              fontWeight: 950,



                            }}



                          >



                            {c.playNow}



                          </div>



                        </div>



                      )}



                    </div>











                    {/* PC 통계 */}







                    {!twoColumn && (



                      <div



                        style={{



                          alignSelf:



                            "center",







                          padding:



                            "4px 20px",







                          borderLeft:



                            "1px solid #e1e6ee",







                          color:



                            "#465166",







                          fontSize:



                            16,







                          fontWeight:



                            850,







                          lineHeight:



                            1.9,



                        }}



                      >



                        <div



                          style={{



                            display:



                              "inline-flex",







                            maxWidth:



                              "100%",







                            padding:



                              "4px 10px",







                            marginBottom:



                              5,







                            borderRadius:



                              999,







                            background:



                              "#FFF1F1",







                            color:



                              "#C62828",







                            lineHeight:



                              1.3,







                            whiteSpace:



                              "nowrap",







                            overflow:



                              "hidden",







                            textOverflow:



                              "ellipsis",







                            fontSize:



                              14,



                          }}



                        >



                          {c[



                            q.category



                          ] ||



                            c.other}



                        </div>







                        <div>



                          ▣{" "}



                          {q.question_count ||



                            0}{" "}



                          {



                            c.questions



                          }



                        </div>







                        <div>



                          ▶{" "}



                          {q.play_count ||



                            0}



                        </div>







                        <div>



                          💬{" "}



                          {q.comment_count ||



                            0}



                        </div>



                      </div>



                    )}











                    {/* PC 시작 버튼 */}







                    {!twoColumn && (



                      <div



                        style={{



                          alignSelf:



                            "center",







                          margin:



                            "0 18px",







                          minHeight:



                            62,







                          display:



                            "grid",







                          placeItems:



                            "center",







                          borderRadius:



                            10,







                          background:



                            "#E53935",







                          color:



                            "#fff",







                          fontSize:



                            19,







                          fontWeight:



                            950,







                          boxShadow:



                            "0 5px 12px rgba(229,57,53,.18)",



                        }}



                      >



                        {



                          c.playNow



                        }



                      </div>



                    )}



                  </Link>



                )



              )}



          </div>



        )}











        {loading && cards.length > 0 && <p role="status" style={{ textAlign: "center", padding: 16 }}>{c.loading}</p>}

        {/* 더보기 */}







        {!loading && (quizPages.hasMore || visibleCount < cards.length) && (



            <div



              style={{



                display:



                  "flex",







                justifyContent:



                  "center",







                gap:



                  10,







                flexWrap:



                  "wrap",







                marginTop:



                  20,



              }}



            >



              <button



                type="button"







                onClick={async () => {
                  const count = await quizPages.loadMore(visibleCount + 10);
                  if (count !== false) setVisibleCount(count);
                }}
                disabled={loading}







                style={



                  { ...primaryButton, border: "2px solid #9f2421" }



                }



              >



                {



                  c.loadMoreQuizzes



                }



              </button>







              <button



                type="button"







                onClick={async () => {
                  const count = await quizPages.loadAll();
                  if (count !== false) setVisibleCount(count);
                }}
                disabled={loading}







                style={{



                  ...primaryButton,







                  background:



                    "#fff",







                  color:



                    "#C62828",



                }}



              >



                {



                  c.showAll



                }



              </button>



            </div>



          )}



        </>}
      </div>



    </div>



  );



}











const primaryButton = {



  border:



    "1px solid #E53935",







  background:



    "#E53935",







  color:



    "#fff",







  borderRadius:



    8,







  padding:



    "11px 22px",







  fontWeight:



    900,







  cursor:



    "pointer",



};

import ContentDiscoveryLinks, { ContentDiscoveryProvider } from './components/ContentDiscoveryLinks';
import PlatformHome from "./components/PlatformHome";
import RouteGuide from "./components/HomeGuide";
import {directoryView, directorySeo, directorySlug, hasDirectoryFilters} from "./seo/worldcupDirectory";
import WorldcupDirectoryPanel from "./components/WorldcupDirectoryPanel";
import WorldcupCategoryNav from "./components/WorldcupCategoryNav";
import {getCategorySeo, isCollection, parseCategoryPage} from "./seo/categorySeo";
import GoogleAuthCallback from "./components/GoogleAuthCallback";
import DeferredPageBoundary from "./components/DeferredPageBoundary";
import { getPrivatePageSeo } from "./seo/privatePageSeo";
import { fetchWorldcupRelatedCards } from "./utils/worldcupHomeApi";
import WorldcupRouteDataLoader from "./components/WorldcupRouteDataLoader";
import { subscribeToAuthProfile } from "./utils/authSession";
import categoryLabels from "./seo/categoryLabels.json";
import NotFoundPage from "./components/NotFoundPage";
import sitePaths from "./seo/sitePaths";
import "./i18n";
import "./App.css";
import React, { useState, useEffect, useCallback, useRef, createContext, useContext, lazy } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
  useParams,
} from "react-router-dom";
import { useTranslation } from "react-i18next";
import Header from "./components/Header";
import ContentNav from "./components/ContentNav";
import Home from "./components/Home";
import SignupBox from "./components/SignupBox";
import LoginBox from "./components/LoginBox";
import FindIdBox from "./components/FindIdBox";
import ResetPasswordPage from "./components/ResetPasswordPage";
import FindPwBox from "./components/FindPwBox";
import Footer from "./components/Footer";
import SEOManager from "./seo/SEOManager";
import AdGuard from "./ads/AdGuard";
import AdSense from "./ads/AdSense";
import { AdExclusionProvider, useMobileViewport } from "./ads/AdExclusionProvider";
import { isBoardResult } from "./ads/mobilePolicy";
import CoupangHeaderBanner from "./ads/CoupangHeaderBanner";


import {
  getWorldcupGames,
  deleteWorldcupGame,
  softDeleteWorldcupGame,
  getWorldcupGame,
} from "./utils/supabaseWorldcupApi";

import { supabase } from "./utils/supabaseClient";
import Seo from "./seo/Seo";
import { DEFAULT_QUIZ_LANGUAGE } from "./seo/quizSeo";

function LegacyTopNineRedirect() {
  const location = useLocation();
  return <Navigate to={`${location.pathname.replace(/\/top-nine\/?$/, '/mytop9')}${location.search}${location.hash}`} replace />;
}

function LegacyQuizRedirect() {
  const location = useLocation();
  return <Navigate to={`/${DEFAULT_QUIZ_LANGUAGE}${location.pathname.replace(/\/+$/, "")}${location.search}${location.hash}`} replace />;
}

/* =====================================================
   모바일 여부
===================================================== */

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    typeof window !== "undefined"
      ? window.innerWidth <= 700
      : false
  );

  useEffect(() => {
    function onResize() {
      if (typeof window !== "undefined") {
        setIsMobile(window.innerWidth <= 700);
      }
    }

    window.addEventListener("resize", onResize);

    return () =>
      window.removeEventListener("resize", onResize);
  }, []);

  return isMobile;
}

/* =====================================================
   현재 언어를 포함한 URL 생성
===================================================== */

function getLangPath(i18n, path = "") {
  const pathname = typeof window === "undefined" ? "/" : window.location.pathname;
  const lang = sitePaths.isSiteHome(pathname)
    ? sitePaths.language(sitePaths.languageInPath(pathname))
    : sitePaths.languageInPath(pathname) || sitePaths.language(i18n.language);
  return path ? `/${lang}/${path.replace(/^\/+/, "")}` : sitePaths.siteHome(lang);
}

function LegacyLanguageRedirect() {
  const { pathname, search, hash } = useLocation();
  const path = sitePaths.legacyLanguagePath(pathname);
  return path ? <Navigate to={path + search + hash} replace /> : <NotFoundPage />;
}

/* =====================================================
   언어별 홈 페이지
===================================================== */

function CategoryRoute(props) {
  const {lang, categorySlug} = useParams();
  const {search} = useLocation();
  if (!isCollection(categorySlug)) return <CategoryPage {...props}/>;
  const params = new URLSearchParams(search);
  const meta = getCategorySeo(lang, categorySlug, parseCategoryPage(params.get('page')));
  if (!meta || params.getAll('page').length > 1) return <NotFoundPage/>;
  return <>
    <Seo lang={lang} slug={meta.slug} title={meta.title} description={meta.description} indexable/>
    <main className="cup-directory-page">
      <WorldcupDirectoryPanel lang={lang} page={1} topic={categorySlug}/>
    </main>
  </>;
}

function LanguageWrapper(props) {
  const { lang } = useParams();
  const { i18n } = useTranslation();
  useEffect(() => {
    if (sitePaths.LANGUAGES.includes(lang) && i18n.language !== lang) i18n.changeLanguage(lang);
  }, [lang, i18n]);

  const {search} = useLocation();
  const params = new URLSearchParams(search);
  const view = directoryView(params.get('page'), params.get('sort'));
  if (!view || params.getAll('page').length > 1) return <NotFoundPage/>;
  const {page, preview, sort} = view;
  const listingPage = preview ? undefined : page;
  const copy = directorySeo(lang, listingPage, sort, params);
  if (!copy) return <NotFoundPage/>;
  return <>
    <Seo lang={lang} slug={directorySlug(listingPage, sort)} title={copy.title}
      indexable={sort !== 'latest' && !hasDirectoryFilters(params)} description={copy.description}/>
    {preview ? <Home {...props}/> : (
      <main className="cup-directory-page">
        <WorldcupDirectoryPanel lang={lang} page={page} sort={sort}/>
        <WorldcupCategoryNav lang={lang}/>
      </main>
    )}
  </>;
}


/* =====================================================
   페이지 이동 시 스크롤 최상단
===================================================== */

// Home, header and login remain eager; route-only screens load on entry.
const PublicBoardPage = lazy(() => import("./components/topNine/PublicBoardPage"));
const PrivateContentCards = lazy(() => import("./components/PrivateContentCards"));
const MyWorldcupCards = lazy(() => import("./components/MyWorldcupCards"));
const BlogEditorPage = lazy(() => import("./components/BlogEditorPage"));
const CommunityBoardPage = lazy(() => import("./components/CommunityBoardPage"));
const SelectRoundPage = lazy(() => import("./components/SelectRoundPage"));
const MatchPage = lazy(() => import("./components/MatchPage"));
const ResultPage = lazy(() => import("./components/ResultPage"));
const StatsPage = lazy(() => import("./components/StatsPage"));
const WorldcupMaker = lazy(() => import("./components/WorldcupMaker"));
const BackupPage = lazy(() => import("./components/BackupPage"));
const ManageWorldcup = lazy(() => import("./components/ManageWorldcup"));
const EditWorldcupPage = lazy(() => import("./components/EditWorldcupPage"));
const AdminBar = lazy(() => import("./components/AdminBar"));
const TopNineTemplatePage=lazy(()=>import("./components/topNine/TemplatePage"));
const TopNinePage = lazy(() => import("./components/TopNinePage"));
const AdminDashboard = lazy(() => import("./components/AdminDashboard"));
const AdminStatsPage = lazy(() => import("./components/AdminStatsPage"));
const PrivacyPolicy = lazy(() => import("./components/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./components/TermsOfService"));
const SuggestionsBoard = lazy(() => import("./components/SuggestionsBoard"));
const BlogPage = lazy(() => import("./components/BlogPage"));
const BlogPostPage = lazy(() => import("./components/BlogPostPage"));
const CategoryPage = lazy(() => import("./components/CategoryPage"));
const TierListPage = lazy(() => import("./components/TierListPage"));
const TierListMaker = lazy(() => import("./components/TierListMaker"));
const TierListResultPage = lazy(() => import("./components/TierListResultPage"));
const QuizTopics = lazy(() => import("./components/QuizTopics"));
const QuizPage = lazy(() => import("./components/QuizPage"));
const QuizMaker = lazy(() => import("./components/QuizMaker"));
const QuizDetailPage = lazy(() => import("./components/QuizDetailPage"));

const RandomPickPage = lazy(() => import('./components/randomPick/RandomPickPage'));

function ScrollToTopOnRouteChange() {
  const location = useLocation();
  const previousPath = useRef(location.pathname);

  useEffect(() => {
    const samePage = previousPath.current === location.pathname;
    previousPath.current = location.pathname;
    if (samePage && location.state?.preserveScroll) return;
    try {
      if ("scrollRestoration" in window.history) {
        window.history.scrollRestoration = "manual";
      }
    } catch (e) {
      // 무시
    }

    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "auto",
    });

    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [
    location.pathname,
    location.search,
    location.hash,
  ]);

  return null;
}
function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setVisible(window.scrollY > 500);
    };

    window.addEventListener("scroll", handleScroll);
    handleScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={() => {
        window.scrollTo({
          top: 0,
          behavior: "smooth",
        });
      }}
className="scroll-top-button"
style={{
  position: "fixed",
  right: 24,
  bottom: 130,

  width: 72,
  height: 72,

  borderRadius: "50%",
  border: "3px solid #ffd400",

  background:
    "#6650d8",

  color: "#ffffff",
  fontSize: 42,
  fontWeight: 900,

  display: "flex",
  alignItems: "center",
  justifyContent: "center",

  cursor: "pointer",
  zIndex: 9999,

  boxShadow:
    "0 4px 16px rgba(25,32,52,0.07)",

  transition: "transform 0.2s ease",
}}
    >
      ↑
    </button>
  );
}
/* =====================================================
   APP
===================================================== */

function RouteBackground() { return null; }

const AppShellContext = createContext(null);
const AppRoutesContext = createContext(null);

function MyWorldcupsWrapper() {
  const { user, handleWorldcupDelete } = useContext(AppShellContext);
  return <MyWorldcupCards user={user} onDelete={id=>handleWorldcupDelete(id,{refresh:false})} />;
}

function RecentWorldcupsWrapper() {
  const { fetchWorldcups, handleWorldcupDelete, i18n, isAdmin, nickname, t, user, worldcupList } = useContext(AppShellContext);

    const navigate =
      useNavigate();

    let recents = [];

    try {
      recents =
        JSON.parse(
          localStorage.getItem(
            "onepickgame_recentWorldcups"
          ) || "[]"
        );
    } catch (error) {
      console.error(
        "최근 월드컵 목록 파싱 실패:",
        error
      );
    }

    recents = recents
      .reverse()
      .filter(
        (id, i, arr) =>
          arr.indexOf(id) === i
      );

    const recentCups =
      recents
        .map((id) =>
          worldcupList.find(
            (w) =>
              String(w.id) ===
              String(id)
          )
        )
        .filter(Boolean);

    return (
      <Home
        worldcupList={
          recentCups
        }
        fetchWorldcups={
          fetchWorldcups
        }
        onSelect={(cup) => {
          navigate(
            getLangPath(
              i18n,
              `select-round/${cup.id}`
            )
          );
        }}
        user={user}
        nickname={nickname}
        isAdmin={isAdmin}
        showFixedWorldcups={
          false
        }
        onDelete={async (id) => {
          try {
            await handleWorldcupDelete(
              id
            );
          } catch (e) {
            console.error(
              "삭제 실패:",
              e
            );

            alert(
              (t(
                "delete_failed"
              ) ||
                "Delete failed!") +
                " " +
                (e.message || e)
            );
          }
        }}
      />
    );
  }

function StatsPageWrapper() {
  const { worldcupList } = useContext(AppShellContext);

    const { id } =
      useParams();

    const { t } =
      useTranslation();

    const [
      cup,
      setCup,
    ] = useState(null);

    const [
      loading,
      setLoading,
    ] = useState(true);

    useEffect(() => {
      let mounted = true;

      async function fetchCup() {
        setLoading(true);

        let found =
          worldcupList.find(
            (c) =>
              String(c.id) ===
              String(id)
          );

        if (found) {
          if (mounted) {
            setCup(found);
            setLoading(false);
          }

          return;
        }

        try {
          const data =
            await getWorldcupGame(
              id
            );

          if (mounted) {
            setCup(data);
            setLoading(false);
          }
        } catch (error) {
          console.error(
            "통계용 월드컵 조회 실패:",
            error
          );

          if (mounted) {
            setCup(null);
            setLoading(false);
          }
        }
      }

      fetchCup();

      return () => {
        mounted = false;
      };
    }, [
      id,
      worldcupList,
    ]);

    if (loading) {
      return (
        <div
          style={{
            padding: 60,
            textAlign: "center",
          }}
        >
          {t("loading")}
        </div>
      );
    }

    if (!cup) {
      return (
        <div
          style={{
            padding: 60,
            textAlign: "center",
            color: "#b42346",
          }}
        >
          {t(
            "error_no_data"
          )}
        </div>
      );
    }

    return (
      <StatsPage
        selectedCup={cup}
        showCommentBox={
          true
        }
      />
    );
  }

function AppRoutes({ worldcupAllLoaded, fetchOneWorldcup, TemplatePage = TopNineTemplatePage }) {
  const { fetchWorldcups, fixedWorldcups, handleBackup, handleLangChange, handleRestore, handleWorldcupDelete, isAdmin, nickname, nicknameLoading, relatedWorldcupsById, setUser, setWorldcupAllLoaded, setWorldcupList, t, updateNickname, user, worldcupList } = useContext(AppShellContext);

    const navigate =
      useNavigate();

    const location =
      useLocation();

    const { i18n } =
      useTranslation();

    const currentLang = sitePaths.languageInPath(location.pathname)
      || (location.pathname === "/" ? sitePaths.DEFAULT_LANGUAGE : sitePaths.language(i18n.language));

    // Helmet may defer its head update. Apply direction before the first
    // frame on client-side navigations and pages without a localized shell.
    React.useLayoutEffect(() => {
      document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";
    }, [currentLang]);

    // 첫 문서는 자동 광고에 맡기고, 경로 이동 후 공개 목록에만 한 자리를 보완한다.
    const [landingPath, setLandingPath] = useState(location.pathname);
    useEffect(() => {
      if (landingPath && location.pathname !== landingPath) setLandingPath(null);
    }, [landingPath, location.pathname]);
    const mobileViewport = useMobileViewport();
  const listingAd = landingPath || isAdmin || nicknameLoading ? null : (
      <AdSense slot="3294216783" format="horizontal" responsive={false} lazy
        className="listing-ad" style={{ width: "100%", minHeight: /^\/[a-z]{2}\/quiz\/?$/.test(location.pathname) ? 1 : (mobileViewport ? 100 : 90), margin: "32px auto" }} />
    );

    /* ===============================================
       월드컵 만들기
    =============================================== */

function handleMakeWorldcup() {
  navigate(
    `/${currentLang}/worldcup-maker`
  );
}

    /* ===============================================
       메인 홈
    =============================================== */

    

    /* ===============================================
       라운드 선택
    =============================================== */

    
        /* ===============================================
       월드컵 만들기 래퍼
    =============================================== */

    

    /* ===============================================
       월드컵 관리 래퍼
    =============================================== */

    

    /* ===============================================
       월드컵 수정 래퍼
    =============================================== */

    

    /* ===============================================
       관리자 대시보드
    =============================================== */

    

    /* ===============================================
       관리자 통계
    =============================================== */

    

    /* ===============================================
       구 stats 주소 → result로 이동
    =============================================== */

    

    /* ===============================================
       ROUTES
    =============================================== */

    return (
      <AppRoutesContext.Provider value={{ currentLang, handleMakeWorldcup, i18n, navigate }}><>
        <SEOManager />

<div
  className="header-wrapper"
  style={{
    margin: 0,
    padding: 0,
    width: "100%",
    maxWidth: "none",
  }}
>
          <Header
            onLangChange={
              handleLangChange
            }
            onBackup={
              handleBackup
            }
            onRestore={
              handleRestore
            }
            onMakeWorldcup={
              handleMakeWorldcup
            }
            isAdmin={
              isAdmin
            }
            user={user}
            nickname={
              nickname
            }
            nicknameLoading={
              nicknameLoading
            }
            setUser={
              setUser
            }
            setNickname={
              updateNickname
            }
          />
        </div>

{/* Keep navigation and its reserved banner in place while game data loads. */}
<WorldcupRouteDataLoader worldcupList={worldcupList} allLoaded={worldcupAllLoaded} loadAll={fetchWorldcups} loadOne={fetchOneWorldcup}>
<AdGuard
  isAdmin={
    isAdmin
  }
/>

<div className="main-content-box" data-board-result={isBoardResult(location.pathname) || undefined}>
  <DeferredPageBoundary>
  <Routes>
    <Route path="/auth/callback" element={<GoogleAuthCallback setNickname={updateNickname} />} />
    <Route path="/:lang/suggestions-board" element={<SuggestionsBoard user={user} />} />
    <Route path="/:lang/admin-suggestions" element={<SuggestionsBoard user={user} adminView />} />
    <Route path="/:lang/notices" element={<CommunityBoardPage board="notices" user={user} />} />
    <Route path="/:lang/community" element={<CommunityBoardPage board="community" user={user} />} />
    <Route path="/:lang/blog/write" element={<BlogEditorPage />} />
    <Route path="/:lang/blog/:slug/edit" element={<BlogEditorPage />} />
            <Route path="/quiz/*" element={<LegacyQuizRedirect />} />
            {sitePaths.LEGACY_PAGES.map(page => (
              <Route key={page} path={`/${page}`} element={<LegacyLanguageRedirect />} />
            ))}
            <Route path="/:lang/notice" element={<LegacyLanguageRedirect />} />
            <Route path="/:lang/category/animals_plants" element={<LegacyLanguageRedirect />} />

            <Route
              path="/:lang/blog"
              element={
                <BlogPage />
              }
            />

<Route
  path="/:lang/blog/:slug"
  element={
    <BlogPostPage />
  }
/>

<Route
  path="/:lang/category/:categorySlug"
  element={
<CategoryRoute
  worldcupList={worldcupList}
  onDelete={handleWorldcupDelete}
  user={user}
  isAdmin={isAdmin}
/>
  }
/>
<Route path="/:lang/mytop9/templates/:templateId" element={<TemplatePage />}/>
<Route path="/:lang/mytop9/:id" element={<><PublicBoardPage />{mobileViewport && !isAdmin && <CoupangHeaderBanner lang={currentLang} />}</>} />
<Route path="/:lang/mytop9" element={<TopNinePage listingAd={listingAd} />} />
<Route path="/:lang/top-nine" element={<LegacyTopNineRedirect />} />
<Route path="/:lang/random-pick" element={<RandomPickPage user={user} listingAd={listingAd} />} />
<Route path="/:lang/random-pick/:mode" element={<RandomPickPage user={user} />} />
<Route
  path="/:lang/tier-list"
  element={
    new URLSearchParams(location.search).get('mine') === '1'
      ? <PrivateContentCards kind="tier-list" user={user} />
      : <TierListPage worldcupList={worldcupList} listingAd={listingAd} />
  }
/>
<Route
  path="/:lang/tier-list/create"
  element={
    <TierListMaker
      worldcupList={worldcupList}
    />
  }
/>

<Route
  path="/:lang/tier-list/create/:id"
  element={
    <TierListMaker
      worldcupList={worldcupList}
    />
  }
/>
<Route
  path="/:lang/tier-list/:id"
  element={<TierListResultPage />}
/>
<Route
  path="/:lang/quiz"
  element={new URLSearchParams(location.search).get('mine')==='1'?<PrivateContentCards kind="quiz" user={user}/>:<QuizPage user={user} listingAd={listingAd} />}
/>
<Route
  path="/:lang/quiz/topic/:topic"
  element={<QuizTopics />}
/>
<Route
  path="/:lang/quiz/create"
  element={<QuizMaker />}
/>
<Route
  path="/:lang/quiz/:id"
  element={<QuizDetailPage />}
/>
<Route path="/ko" element={<Navigate to={'/' + location.search + location.hash} replace/>}/>
<Route path="/:lang" element={Object.prototype.hasOwnProperty.call(categoryLabels,location.pathname.split("/")[1])?<PlatformHome listingAd={listingAd}/>:<NotFoundPage/>}/>
<Route
  path="/:lang/ideal-type-world-cup"
  element={Object.prototype.hasOwnProperty.call(categoryLabels, location.pathname.split("/")[1]) ? (
                <>
                                    <LanguageWrapper
                    worldcupList={
                      worldcupList
                    }
                    fetchWorldcups={
                      fetchWorldcups
                    }
                    onMakeWorldcup={
                      handleMakeWorldcup
                    }
                    onDelete={async (
                      id
                    ) => {
                      try {
                        await handleWorldcupDelete(
                          id
                        );
                      } catch (e) {
                        console.error(
                          "언어 홈 삭제 실패:",
                          e
                        );

                        alert(
                          (t(
                            "delete_failed"
                          ) ||
                            "Delete failed!") +
                            " " +
                            (e.message ||
                              e)
                        );
                      }
                    }}
                    user={
                      user
                    }
                    nickname={
                      nickname
                    }
                    isAdmin={
                      isAdmin
                    }
                    fixedWorldcups={
                      fixedWorldcups
                    }
                  />
                </>
              ) : <NotFoundPage />}
            />

{/* A game ID is required for these pages. */}
<Route
  path="/:lang/select-round"
  element={<NotFoundPage />}
/>

<Route
  path="/:lang/result"
  element={<NotFoundPage />}
/>

            <Route
              path="/:lang/select-round/:id"
              element={
                <SelectRoundPageWrapper />
              }
            />

            <Route
              path="/:lang/match/:id/:round"
              element={
                <MatchPage
                  worldcupList={
                    worldcupList
                  }
                />
              }
            />

            <Route
              path="/:lang/result/:id"
              element={
                <ResultPage
                  worldcupList={
                    worldcupList
                  }
                />
              }
            />

            <Route
              path="/:lang/result/:id/:round"
              element={
                <ResultPage
                  worldcupList={
                    worldcupList
                  }
                />
              }
            />

            <Route
              path="/:lang/stats/:id"
              element={
                <RedirectStatsToResult />
              }
            />

            <Route
              path="/:lang/worldcup-maker"
              element={
                <WorldcupMakerWrapper />
              }
            />

            <Route
              path="/:lang/manage"
              element={
                <ManageWorldcupWrapper />
              }
            />

            <Route
              path="/:lang/backup"
              element={
                <BackupPage
                  worldcupList={
                    worldcupList
                  }
                  setWorldcupList={
                    setWorldcupList
                  }
                />
              }
            />

            <Route
              path="/:lang/edit-worldcup/:id"
              element={
                <EditWorldcupPageWrapper />
              }
            />
                        <Route
              path="/:lang/admin"
              element={
                <AdminRoute />
              }
            />

            <Route
              path="/:lang/admin-stats"
              element={
                <AdminStatsRoute />
              }
            />

            <Route
              path="/:lang/signup"
              element={
                <SignupBox />
              }
            />

            <Route
              path="/:lang/login"
              element={
                <LoginBox
                  setUser={
                    setUser
                  }
                  setNickname={
                    updateNickname
                  }
                />
              }
            />

            <Route
              path="/:lang/find-id"
              element={
                <FindIdBox />
              }
            />

            <Route
              path="/:lang/find-pw"
              element={
                <FindPwBox />
              }
            />

            <Route path="/:lang/reset-password" element={<ResetPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            <Route
              path="/:lang/privacy-policy"
              element={
                <PrivacyPolicy />
              }
            />

            <Route
              path="/:lang/terms-of-service"
              element={
                <TermsOfService />
              }
            />

            <Route
              path="/:lang/suggestions"
              element={
                <SuggestionsBoard
                  user={
                    user
                  }
                  isAdmin={
                    isAdmin
                  }
                />
              }
            />

            <Route
              path="/:lang/my-worldcups"
              element={
                <MyWorldcupsWrapper />
              }
            />

            <Route
              path="/:lang/recent-worldcups"
              element={
                <RecentWorldcupsWrapper />
              }
            />

            <Route
              path="/"
              element={<PlatformHome language={sitePaths.DEFAULT_LANGUAGE} listingAd={listingAd} />}
            />

            <Route
              path="*"
              element={
                <NotFoundPage />
              }
            />
          </Routes>
          </DeferredPageBoundary>
        </div>
</WorldcupRouteDataLoader>
      </></AppRoutesContext.Provider>
    );
  }

function SelectRoundPageWrapper() {
  const { handleWorldcupDelete, isAdmin, relatedWorldcupsById, t, user, worldcupList } = useContext(AppShellContext);

  const { i18n, navigate } = useContext(AppRoutesContext);
  const { id } = useParams();

      const cup =
        worldcupList.find(
          (c) =>
            String(c.id) ===
            String(id)
        );

      if (!cup) {
        return (
          <div
            style={{
              minHeight: "60vh",
              display: "flex",
              alignItems: "center",
              justifyContent:
                "center",
              color: "#202534",
              fontSize: 20,
              fontWeight: 700,
            }}
          >
            {t("loading") ||
              "Loading..."}
          </div>
        );
      }

      return (
          <SelectRoundPage
            key={cup.id}
            cup={cup}
            worldcupList={relatedWorldcupsById[id] || worldcupList}
            user={user}
            isAdmin={isAdmin}
            onDelete={handleWorldcupDelete}
            candidates={cup.data}
            onSelect={(
              roundOrCandidate
            ) => {
              if (
                typeof roundOrCandidate ===
                "number"
              ) {
                navigate(
                  getLangPath(
                    i18n,
                    `match/${cup.id}/${roundOrCandidate}`
                  )
                );
              } else if (
                typeof roundOrCandidate ===
                  "object" &&
                roundOrCandidate?.id
              ) {
                navigate(
                  getLangPath(
                    i18n,
                    `match/${cup.id}/${cup.data.length}`
                  )
                );
              }
            }}
          />
      );
    }

function WorldcupMakerWrapper() {
  const { fetchWorldcups, nickname, setWorldcupAllLoaded, user } = useContext(AppShellContext);

  const { currentLang, i18n } = useContext(AppRoutesContext);

  const navigate =
    useNavigate();

  const makerSeo = getPrivatePageSeo(currentLang, "worldcup-maker");

  return (
    <>
      <Seo
        lang={currentLang}
        slug="worldcup-maker"
        title={makerSeo.title}
        description={makerSeo.description}
        indexable={false}
      />

      <WorldcupMaker
        fetchWorldcups={
          fetchWorldcups
        }
 onCreate={() => {
  setWorldcupAllLoaded(false);
  navigate(
    getLangPath(
      i18n
    )
  );
}}
        onCancel={() =>
          navigate(
            getLangPath(
              i18n
            )
          )
        }
        user={user}
        nickname={
          nickname
        }
      />
    </>
  );
}

function ManageWorldcupWrapper() {
  const { isAdmin, setWorldcupList, user, worldcupList } = useContext(AppShellContext);

      return (
        <ManageWorldcup
          user={user}
          isAdmin={
            isAdmin
          }
          worldcupList={
            worldcupList
          }
          setWorldcupList={
            setWorldcupList
          }
        />
      );
    }

function EditWorldcupPageWrapper() {
  const { fetchWorldcups, isAdmin, nickname, user, worldcupList } = useContext(AppShellContext);

      const { id } =
        useParams();

      return (
        <EditWorldcupPage
          worldcupList={
            worldcupList
          }
          fetchWorldcups={
            fetchWorldcups
          }
          cupId={id}
          user={user}
          nickname={
            nickname
          }
          isAdmin={
            isAdmin
          }
        />
      );
    }

function AdminRoute() {
  const { isAdmin, nickname, nicknameLoading, t } = useContext(AppShellContext);

  const { i18n } = useContext(AppRoutesContext);

      if (
        nicknameLoading
      ) {
        return (
          <div
            style={{
              padding: 60,
              textAlign:
                "center",
              fontWeight:
                700,
              fontSize: 24,
            }}
          >
            Loading...
          </div>
        );
      }

      if (!isAdmin) {
        return (
          <div
            style={{
              padding: 60,
              textAlign:
                "center",
              fontWeight:
                700,
              fontSize: 24,
            }}
          >
            {t(
              "admin_only"
            ) ||
              "Admins only."}

            <br />

            {t(
              "login_with_admin"
            ) ||
              "Please log in as admin."}
          </div>
        );
      }

      return (
        <>
          <AdminBar
            adminName={
              nickname
            }
            onLogout={() => {
              supabase.auth
                .signOut()
                .then(() => {
                  window.location.href =
                    getLangPath(
                      i18n
                    );
                });
            }}
          />

          <AdminDashboard />
        </>
      );
    }

function AdminStatsRoute() {
  const { isAdmin, nickname, nicknameLoading, t } = useContext(AppShellContext);

  const { i18n } = useContext(AppRoutesContext);

      if (
        nicknameLoading
      ) {
        return (
          <div
            style={{
              padding: 60,
              textAlign:
                "center",
              fontWeight:
                700,
              fontSize: 24,
            }}
          >
            Loading...
          </div>
        );
      }

      if (!isAdmin) {
        return (
          <div
            style={{
              padding: 60,
              textAlign:
                "center",
              fontWeight:
                700,
              fontSize: 24,
            }}
          >
            {t(
              "admin_only"
            ) ||
              "Admins only."}

            <br />

            {t(
              "login_with_admin"
            ) ||
              "Please log in as admin."}
          </div>
        );
      }

      return (
        <>
          <AdminBar
            adminName={
              nickname
            }
            onLogout={() => {
              supabase.auth
                .signOut()
                .then(() => {
                  window.location.href =
                    getLangPath(
                      i18n
                    );
                });
            }}
          />

          <AdminStatsPage />
        </>
      );
    }

function RedirectStatsToResult() {
      const {
        lang,
        id,
      } = useParams();

      return (
        <Navigate
          to={`/${lang}/result/${id}`}
          replace
        />
      );
    }

function App({ initialTemplatePage }) {
 useIsMobile();
  const [worldcupList, setWorldcupList] = useState([]);
  const [worldcupAllLoaded, setWorldcupAllLoaded] = useState(false);
  const [relatedWorldcupsById, setRelatedWorldcupsById] = useState({});

  const { t, i18n } = useTranslation();

  const [user, setUser] = useState(null);

  const [isAdmin, setIsAdmin] = useState(false);

  const [nickname, setNickname] = useState("");

  const [nicknameLoading, setNicknameLoading] =
    useState(false);

  const [fixedWorldcupIds, setFixedWorldcupIds] =
    useState([]);

  const [fixedWorldcups, setFixedWorldcups] =
    useState([]);

  /* ===================================================
     로그인 사용자 + 프로필 확인
  =================================================== */

  useEffect(() => subscribeToAuthProfile(supabase, {
    setUser,
    setNickname,
    setNicknameLoading,
    setIsAdmin,
  }), []);

  /* ===================================================
     닉네임 변경
  =================================================== */

  function updateNickname(nick) {
    setNickname(nick);

    // Nickname edits do not grant or revoke server-maintained administrator roles.
  }

  /* ===================================================
     월드컵 목록 다시 가져오기
  =================================================== */

  const fetchWorldcups = useCallback(async () => {
    const list = await getWorldcupGames();
    setWorldcupList(list);
    setWorldcupAllLoaded(true);
    return list;
  }, []);

  const fetchOneWorldcup = useCallback(async (id) => {
    const gameJob = getWorldcupGame(id);
    const relatedJob = fetchWorldcupRelatedCards(id).catch(error => {
      console.warn("Related games could not be loaded", error);
      return [];
    });
    const cup = await gameJob;
    // The round picker can open as soon as the game itself is available.
    setRelatedWorldcupsById(previous => ({ ...previous, [id]: [] }));
    setWorldcupList(previous => {
      const games = new Map(previous.map(item => [String(item.id), item]));
      games.set(String(id), cup);
      return [...games.values()];
    });
    relatedJob.then(related => {
      setRelatedWorldcupsById(previous => ({ ...previous, [id]: related }));
      if (!related.length) return;
      setWorldcupList(previous => {
        const games = new Map(previous.map(item => [String(item.id), item]));
        if (games.get(String(id)) !== cup) return previous;
        related.forEach(item => {
          const key = String(item.id);
          if (!games.has(key) || games.get(key)._homeCardOnly) games.set(key, item);
        });
        return [...games.values()];
      });
    });
    return cup;
  }, []);

  /* ===================================================
     월드컵 삭제

     관리자:
       실제 삭제 X
       deleted_at 설정
       → 관리자 휴지통

     일반 사용자:
       Storage 이미지 삭제
       DB 실제 삭제
  =================================================== */

  const handleWorldcupDelete = async (id, options = {}) => {
    if (!id) {
      throw new Error(
        "월드컵 ID가 없습니다."
      );
    }

    console.log(
      "🔥 월드컵 삭제 요청:",
      {
        id,
        isAdmin,
        nickname,
        mode: isAdmin
          ? "TRASH"
          : "TRASH",
      }
    );

    if (isAdmin) {
      await softDeleteWorldcupGame(id);

      console.log(
        "🗑️ 관리자 삭제 → 휴지통 이동 완료:",
        id
      );
    } else {
      await deleteWorldcupGame(id);

      console.log(
        "🗑️ 사용자 월드컵 휴지통 이동 완료:",
        id
      );
    }

    if (options.refresh !== false) await fetchWorldcups();

    return true;
  };

  /* ===================================================
     최초 월드컵 로딩
  =================================================== */

  // Data is requested by WorldcupRouteDataLoader only when the active route needs it.

  /* ===================================================
     운영자 PICK ID 로딩
  =================================================== */

  useEffect(() => {
    async function fetchFixedWorldcups() {
      try {
        const {
          data,
          error,
        } = await supabase
          .from("fixed_worldcups")
          .select("worldcup_id")
          .order("id", {
            ascending: true,
          });

        if (error) {
          console.error(
            "운영자 PICK 조회 실패:",
            error
          );

          setFixedWorldcupIds([]);
          return;
        }

        if (Array.isArray(data)) {
          setFixedWorldcupIds(
            data.map((d) =>
              String(d.worldcup_id)
            )
          );
        } else {
          setFixedWorldcupIds([]);
        }
      } catch (error) {
        console.error(
          "운영자 PICK 조회 오류:",
          error
        );

        setFixedWorldcupIds([]);
      }
    }

    fetchFixedWorldcups();
  }, []);

  /* ===================================================
     운영자 PICK 실제 월드컵 데이터 구성
  =================================================== */

  useEffect(() => {
    if (
      !worldcupList.length ||
      !fixedWorldcupIds.length
    ) {
      setFixedWorldcups([]);
      return;
    }

    const fixeds =
      fixedWorldcupIds
        .map((id) =>
          worldcupList.find(
            (cup) =>
              String(cup.id) ===
              String(id)
          )
        )
        .filter(Boolean);

    setFixedWorldcups(fixeds);
  }, [
    worldcupList,
    fixedWorldcupIds,
  ]);

 

  /* ===================================================
     언어 변경
  =================================================== */

  function handleLangChange(
    lng,
    _options
  ) {
    i18n.changeLanguage(lng);

    localStorage.setItem(
      "onepickgame_lang",
      lng
    );
  }
    /* ===================================================
     백업
  =================================================== */

  function handleBackup() {
    const data =
      JSON.stringify(
        worldcupList || []
      );

    const blob =
      new Blob([data], {
        type: "application/json",
      });

    const url =
      URL.createObjectURL(blob);

    const a =
      document.createElement("a");

    a.href = url;

    a.download =
      `worldcup_backup_${Date.now()}.json`;

    a.click();

    URL.revokeObjectURL(url);
  }

  /* ===================================================
     복구
     현재는 프론트 목록만 복원
     DB에는 직접 반영하지 않음
  =================================================== */

  function handleRestore(e) {
    const file =
      e.target.files[0];

    if (!file) return;

    const reader =
      new FileReader();

    reader.onload = function (ev) {
      try {
        const data =
          JSON.parse(
            ev.target.result
          );

        if (
          !Array.isArray(data)
        ) {
          throw new Error(
            "Invalid format"
          );
        }

        setWorldcupList(data);

        alert(
          t("restore_success") ||
            "Restore successful! (Front-end only, DB not affected)"
        );
      } catch (error) {
        console.error(
          "복구 실패:",
          error
        );

        alert(
          t("restore_fail") ||
            "Restore failed!"
        );
      }
    };

    reader.readAsText(file);

    e.target.value = "";
  }

  /* ===================================================
     내가 만든 월드컵
  =================================================== */

  

  /* ===================================================
     최근 본 월드컵
  =================================================== */

  

  /* ===================================================
     통계 페이지
  =================================================== */

  

  /* ===================================================
     앱 라우트
  =================================================== */

  

  /* ===================================================
     최종 APP 렌더링
  =================================================== */

  return (
    <AppShellContext.Provider value={{ fetchWorldcups, fixedWorldcups, handleBackup, handleLangChange, handleRestore, handleWorldcupDelete, i18n, isAdmin, nickname, nicknameLoading, relatedWorldcupsById, setUser, setWorldcupAllLoaded, setWorldcupList, t, updateNickname, user, worldcupList }}><Router><AdExclusionProvider>
    <div
      className="app-main-wrapper"
      style={{
        margin: 0,
        padding: 0,
        minHeight: "100vh",
position: "relative",
overflowX: "hidden",
      }}
    >
      <RouteBackground />


      <div
        style={{
          position: "fixed",
          inset: 0,
          width: "100vw",
          height: "100vh",
          zIndex: 1,
          pointerEvents: "none",
          background: "rgba(0,0,0,0.0)",
        }}
      />

      <div
        style={{
          position: "relative",
          zIndex: 2,
        }}
      >
        <div
          className="main-content-outer"
          style={{
            paddingTop: 0,
            margin: 0,
          }}
        >
  <ScrollToTopOnRouteChange />

  <ContentDiscoveryProvider>
  <AppRoutes TemplatePage={initialTemplatePage} worldcupAllLoaded={worldcupAllLoaded} fetchOneWorldcup={fetchOneWorldcup} />

  <ContentDiscoveryLinks />
  <RouteGuide />
  </ContentDiscoveryProvider>

  <ScrollToTopButton />

  <Footer />
        </div>
      </div>
    </div>
    </AdExclusionProvider></Router></AppShellContext.Provider>
  );
}

export default App;




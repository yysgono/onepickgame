import { graphicProps } from "../utils/renderAssets";
import { googleAuthCopy } from "../utils/googleAuthCopy";
import { requestPasswordReset } from "../utils/passwordRecovery";
import sitePaths from "../seo/sitePaths";
import platformModes from "../seo/platformModes";
import CoupangHeaderBanner from '../ads/CoupangHeaderBanner';
import ContentHomeLink from "./ContentHomeLink";
import TopNineIcon from "./TopNineIcon";
import VoteEmail from "./VoteEmail";
import NaverAccountLink from "./NaverAccountLink";
import {getCommunityUi} from './communityUi';
import headerCommunityCopy from "./headerCommunityCopy.json";
import useHeaderLanguage, {rememberHeaderLanguage} from "../utils/useHeaderLanguage";
import Link from '../ads/EntryLink';
import { useMobileViewport, useAffiliateAdsAllowed } from '../ads/AdExclusionProvider';
import { hideHeaderBanner } from '../ads/mobilePolicy';
import "../registerHeaderTranslations";
import "./OnePickHeader.css";
import "../registerPresetTranslations";
// src/components/Header.js
import React, { useRef, useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "../utils/supabaseClient";

function isValidNickname(nickname) {
  if (!nickname) return false;

  const regex = /^[\uAC00-\uD7A3\w-]+$/;

  if (!regex.test(nickname)) return false;

  if (
    nickname.replace(/[\uAC00-\uD7A3]/g, "**").length < 3
  ) {
    return false;
  }

  return true;
}

const languages = [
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
{"code":"it","label":"Italiano"},{"code":"pl","label":"Polski"},{"code":"nl","label":"Nederlands"},{"code":"cs","label":"Čeština"}];

export default function Header({
  onLangChange,
  onBackup,
  onRestore,
  isAdmin,
  user,
  nickname,
  nicknameLoading,
  setUser,
  setNickname,
}) {
  const { t, i18n } = useTranslation();

  const navigate = useNavigate();
  const location = useLocation();
  const mobileViewport = useMobileViewport();
  const affiliateAllowed = useAffiliateAdsAllowed();
  const currentLang = useHeaderLanguage(i18n);
  const ui=getCommunityUi(currentLang);
  const communityCopy = headerCommunityCopy[currentLang] || headerCommunityCopy.en;
  const inputRef = useRef();

  const [showProfile, setShowProfile] =
    useState(false);

  const [editNickname, setEditNickname] =
    useState(nickname || "");

  const [editError, setEditError] =
    useState("");

  const [editLoading, setEditLoading] =
    useState(false);

  const [profile, setProfile] =
    useState(null);

  const [
    withdrawLoading,
    setWithdrawLoading,
  ] = useState(false);

  const [
    cancelLoading,
    setCancelLoading,
  ] = useState(false);

  const [isMobile, setIsMobile] = useState(
    typeof window !== "undefined"
      ? window.innerWidth < 600
      : false
  );

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 600);
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    setEditNickname(nickname || "");
  }, [nickname]);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }

    supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single()
      .then(({ data }) => {
        setProfile(data || null);
      });
  }, [user, showProfile]);

  function handleLogout() {
    supabase.auth.signOut().then(() => {
      setUser(null);
      setNickname("");
      setShowProfile(false);
    });
  }

  async function handleNicknameChange() {
    setEditError("");

    const trimName =
      editNickname.trim();

    if (trimName === nickname) {
      setShowProfile(false);
      return;
    }
    if (!isValidNickname(trimName)) {
      setEditError(
        t("nickname_rule")
      );

      return;
    }

    setEditLoading(true);

    const { data: exist } =
      await supabase
        .from("profiles")
        .select("id")
        .eq("id", user.id)
        .single();

    let error;

    if (exist) {
      ({ error } =
        await supabase
          .from("profiles")
          .update({
            nickname: trimName,
          })
          .eq("id", user.id));
    } else {
      ({ error } =
        await supabase
          .from("profiles")
          .insert([
            {
              id: user.id,
              nickname: trimName,
            },
          ]));
    }

    setEditLoading(false);

    if (error) {
      setEditError(
        error.code === "23505" ? googleAuthCopy(currentLang).nicknameError : t("nickname_change_fail")
      );

      return;
    }

    setNickname(trimName);
    setShowProfile(false);

    alert(t("nickname_changed"));
  }

  async function handlePasswordChange() {
    setEditError("");

    if (!user?.email) {
      setEditError(
        t("no_email_info")
      );

      return;
    }

    setEditLoading(true);

    const { error } =
      await requestPasswordReset(supabase.auth, user.email, currentLang);

    setEditLoading(false);

    if (error) {
      setEditError(
        t("pw_mail_send_fail")
      );

      return;
    }

    alert(t("pw_mail_sent"));
  }

  async function handleWithdrawalRequest() {
    setEditError("");
    setWithdrawLoading(true);

    const { error } =
      await supabase
        .from("profiles")
        .update({
          withdrawal_requested_at:
            new Date().toISOString(),
        })
        .eq("id", user.id);

    setWithdrawLoading(false);

    if (error) {
      setEditError(
        `${t("withdraw_fail")}: ${error.message}`
      );

      return;
    }

    alert(
      `${t("withdraw_requested")}\n${t(
        "withdraw_in_week"
      )}`
    );

    setProfile((prev) => ({
      ...prev,

      withdrawal_requested_at:
        new Date().toISOString(),
    }));

    setShowProfile(false);
  }

  async function handleCancelWithdrawal() {
    setEditError("");
    setCancelLoading(true);

    const { error } =
      await supabase
        .from("profiles")
        .update({
          withdrawal_requested_at:
            null,
        })
        .eq("id", user.id);

    setCancelLoading(false);

    if (error) {
      setEditError(
        `${t("cancel_fail")}: ${error.message}`
      );

      return;
    }

    alert(t("withdraw_canceled"));

    setProfile((prev) => ({
      ...prev,

      withdrawal_requested_at:
        null,
    }));

    setShowProfile(false);
  }

  const languageRequest = useRef(0);
  async function changeLanguageAndKeepPath(
    lng
  ) {
    const request = ++languageRequest.current;
    const { pathname, search, hash } = location;
    let newPath = sitePaths.localizedPath(pathname, lng);
    // Blog translations can use different slugs. Only follow a published
    // alternate for the current article; otherwise open the local archive.
    if (/^\/[a-z]{2}\/blog\/(?!write\/?$)[^/]+\/?$/.test(pathname)) {
      newPath = `/${lng}/blog`;
      const canonical = document.head.querySelector('link[rel="canonical"]');
      const alternate = Array.from(document.head.querySelectorAll('link[rel="alternate"][hreflang]'))
        .find(node => node.hreflang === lng);
      if (canonical && alternate) {
        const here = new URL(canonical.href);
        const target = new URL(alternate.href);
        if (here.pathname === pathname.replace(/\/$/, "") && target.origin === here.origin &&
            target.pathname.startsWith(`/${lng}/blog/`)) newPath = target.pathname;
      }
      // A fast switch can precede the asynchronous Helmet update.
      if (newPath === `/${lng}/blog`) {
        const before = window.location.href;
        try {
          const {default: blogSeo} = await import('../seo/blogSeo');
          const [,language,,slug] = pathname.split('/');
          const target = await blogSeo.translationTarget(supabase,language,decodeURIComponent(slug),lng);
          if (target.published) newPath = `/${lng}/blog/${encodeURIComponent(target.slug)}`;
        } catch { /* Keep the local archive fallback. */ }
        if (request !== languageRequest.current || before !== window.location.href) return;
      }
    }

    rememberHeaderLanguage(lng);
    try {
      const quizPathMatch = pathname.match(/^\/[a-z]{2}\/quiz\/([^/?#]+)\/?$/i);
      if (quizPathMatch) {
        const quizId = quizPathMatch[1];
        if (sessionStorage.getItem(`quiz-view-phase:${quizId}`) === "result" && sessionStorage.getItem(`quiz-result:${quizId}`)) {
          sessionStorage.setItem(`quiz-language-switch:${quizId}`, String(Date.now()));
        }
      }

      const matchPathMatch = pathname.match(/^\/[a-z]{2}\/match\/([^/?#]+)\/([^/?#]+)\/?$/i);
      if (matchPathMatch) {
        sessionStorage.setItem(
          `match-language-switch:${matchPathMatch[1]}:${matchPathMatch[2]}`,
          String(Date.now())
        );
      }
      localStorage.setItem("onepickgame_lang", lng);
    } catch {
      // Navigation still works when storage is unavailable.
    }

    if (typeof onLangChange === "function") {
      try { onLangChange(lng); } catch { /* Storage may be unavailable. */ }
    }
    i18n.changeLanguage(lng);
    navigate(newPath + search + hash, { replace: true });
  }

  const logoImgUrl =
    "/ui/onepick-logo-v78.webp";

  const blueMain = "#6650d8";

  const modalOverlayStyle = {
    position:
      "fixed",

    left: 0,
    top: 0,

    width:
      "100vw",

    height:
      "100vh",

    background:
      "rgba(0,0,0,0.32)",

    zIndex:
      9999,

    display:
      "flex",

    alignItems:
      "center",

    justifyContent:
      "center",

    margin: 0,
    padding: 0,
  };

  const modalContentStyle = {
    maxHeight: "90dvh",
    overflowY: "auto",
    boxSizing: "border-box",
    overflowWrap: "anywhere",
    background:
      "#ffffff",

    color:
      "#202534",

    borderRadius:
      12,

    padding:
      isMobile ? "22px 18px" : "32px 28px",

    minWidth:
      isMobile ? 0 : 330,

    maxWidth:
      isMobile ? "calc(100vw - 28px)" : 380,

    width:
      "100%",

    boxShadow:
      "0 4px 16px rgba(25,32,52,0.07)",

    display:
      "flex",

    flexDirection:
      "column",

    gap:
      14,

    alignItems:
      "center",

    boxSizing:
      "border-box",

    margin:
      0,

    position:
      "fixed",

    top:
      isMobile ? "72px" : "110px",

    left:
      "50%",

    transform:
      "translateX(-50%)",

    zIndex:
      10001,
  };

  const modalInputStyle = {
    width:
      "100%",

    padding:
      "10px 11px",

    borderRadius:
      7,

    background:
      "#ffffff",

    color:
      "#202534",

    border:
      "1px solid #dde2ea",

    fontSize:
      18,

    marginBottom:
      9,

    boxSizing:
      "border-box",
  };

  const modalProfileButtonStyle = {
    width:
      "100%",

    background:
      blueMain,

    color:
      "#ffffff",

    border:
      "none",

    borderRadius:
      8,

    fontWeight:
      800,

    fontSize:
      18,

    padding:
      "10px 0",

    margin:
      "7px 0 0",

    cursor:
      "pointer",
  };

  const modalGrayButtonStyle = {
    width:
      "100%",

    background:
      "#f1f3f7",

    color:
      "#202534",

    border:
      "none",

    borderRadius:
      8,

    fontWeight:
      700,

    fontSize:
      17,

    padding:
      "8px 0",

    margin:
      "10px 0 0",

    cursor:
      "pointer",
  };

  const modalDeleteButtonStyle = {
    width:
      "100%",

    background:
      "#c83232",

    color:
      "#ffffff",

    border:
      "none",

    borderRadius:
      8,

    fontWeight:
      700,

    fontSize:
      17,

    padding:
      "10px 0",

    margin:
      "14px 0 0",

    cursor:
      "pointer",
  };

  const modalCloseButtonStyle = {
    background:
      "#eee",

    color:
      "#222",

    border:
      "none",

    borderRadius:
      8,

    padding:
      "7px 0",

    fontWeight:
      600,

    cursor:
      "pointer",

    width:
      180,

    marginTop:
      10,

    userSelect:
      "none",
  };

  const pathParts = location.pathname.split('/').filter(Boolean);
  const modePath = pathParts[languages.some(item => item.code === pathParts[0]) ? 1 : 0] || '';
  const headerSearchParams = new URLSearchParams(location.search);
  const isPlatformHome = sitePaths.isSiteHome(location.pathname) && !['search','creator','focus'].some(key=>headerSearchParams.has(key));
  const BrandArea = isPlatformHome ? 'h1' : 'div';
  const personalPage =
    modePath === 'my-worldcups' ||
    (modePath === 'tier-list' && headerSearchParams.get('mine') === '1') ||
    (modePath === 'quiz' && headerSearchParams.get('mine') === '1');
  const activeMode = personalPage ? '' : ['mytop9','top-nine'].includes(modePath) ? 'top-nine' : modePath === 'random-pick' ? 'random-pick' : modePath.startsWith('tier-list') ? 'tier-list' : modePath.startsWith('quiz') ? 'quiz' : ['ideal-type-world-cup','category','select-round','match','result','worldcup-maker','edit-worldcup','stats'].some(key => modePath === key || (key && modePath.startsWith(key))) ? 'worldcup' : '';
  const modeTitles = (platformModes.COPY[currentLang] || platformModes.COPY.en).titles;
  const modeLinks = platformModes.hrefs(currentLang);
  const headerModes = platformModes.MODES.map((mode, index) => ({
    key: mode.headerKey, icon: mode.headerIcon, label: modeTitles[index], path: modeLinks[index]
  }));
  useEffect(() => {
    document.querySelectorAll('.onepick-header details[open]').forEach(el => el.removeAttribute('open'));
  }, [location.pathname, location.search]);
  useEffect(() => {
    const closeMenus = event => {
      document.querySelectorAll('.onepick-header details[open]').forEach(el => {
        if (event.key === 'Escape' || (event.type === 'pointerdown' && !el.contains(event.target))) el.removeAttribute('open');
      });
    };
    document.addEventListener('pointerdown', closeMenus);
    document.addEventListener('keydown', closeMenus);
    return () => { document.removeEventListener('pointerdown', closeMenus); document.removeEventListener('keydown', closeMenus); };
  }, []);
  return (
    <header className={'onepick-header'+(isPlatformHome?' onepick-header--platform':'')}>
      <style>{`
        .onepick-header-modes {
          grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
        }

        @media (min-width: 1201px) {
          .onepick-header-main {
            grid-template-columns: minmax(230px, 1fr) minmax(420px, 2.2fr) minmax(280px, 1fr) !important;
          }

          .onepick-logo-frame {
            width: 80px !important;
            height: 80px !important;
            min-width: 80px !important;
            min-height: 80px !important;
            flex-basis: 80px !important;
          }

          .onepick-header-brand {
            font-size: clamp(28px, 1.9vw, 38px) !important;
            font-weight: 900 !important;
          }
        }
      `}</style>
      <div className="onepick-header-main">
          <BrandArea className="onepick-header-brand-area">
<Link
  to={sitePaths.siteHome(currentLang)}
  style={{ textDecoration: "none" }}
  aria-label={currentLang === "ko" ? "원픽게임" : "One Pick Game"}
  className="onepick-header-brand"
  onClick={(event) => {
    const homePath = sitePaths.siteHome(currentLang);
    if (location.pathname === homePath && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }}
>
  <span className="onepick-logo-frame">
    <img {...graphicProps(logoImgUrl)} alt={currentLang === "ko" ? "원픽게임" : "One Pick Game"} width="80" height="80" />
  </span>

<span
  style={{
    color: "#111111",
    fontStyle: "italic",
    fontSize: "1.14em",
    fontWeight: 900,
    letterSpacing: "-0.035em",
    display: "inline-block",
    lineHeight: 1,
    WebkitTextStroke: "0.2px #111111",
    textShadow: "0 1px 0 rgba(0,0,0,0.10)",
    whiteSpace: "nowrap",
  }}
>
  One Pick Game
</span>
</Link>

</BrandArea>
{!isPlatformHome&&<nav className="onepick-header-modes" aria-label={t('lightUi.gameModes', 'Game modes')}>
          {headerModes.map(mode => <div key={mode.key} className={`onepick-header-mode mode-${mode.key}${activeMode === mode.key ? ' is-active' : ''}${mode.pending ? ' is-pending' : ''}`}>
            {mode.pending ? <div className="onepick-header-mode-main" aria-disabled="true">
              <HeaderIcon name={mode.icon} /><span>{mode.label}</span><small>{t('gameModeNav.comingSoon')}</small>
            </div> : <ContentHomeLink className="onepick-header-mode-main" mode={mode.key} to={mode.path} aria-current={activeMode === mode.key ? 'page' : undefined}>
              <HeaderIcon name={mode.icon} /><span>{mode.label}</span>
            </ContentHomeLink>}
          </div>)}
        </nav>}
        <div className="onepick-header-account">
          <div className="onepick-header-tools">
            <label className="header-language-control"><span className="header-language-label">🌐 {ui.language}</span><select value={currentLang} onChange={e=>changeLanguageAndKeepPath(e.target.value)} aria-label={t('language_select','Select language')}>
              {languages.map(item=><option key={item.code} value={item.code}>{item.label}</option>)}
            </select></label>
          </div>
          <div className="onepick-header-user">
            {user ? <details className="onepick-profile-menu">
              <summary><HeaderIcon name="user" /><span>{ui.profile}</span></summary>
              <div className="onepick-profile-dropdown">
                <strong>{nicknameLoading ? t('loading_nickname') : nickname || t('no_nickname')}</strong>
                <button type="button" onClick={()=>setShowProfile(true)}>{t('edit_profile')}</button>
                <NaverAccountLink user={user} />
                {isAdmin && <Link to={`/${currentLang}/admin-suggestions`}>{ui.inbox}</Link>}
                {isAdmin && <>
                  <a href={`/${currentLang}/admin-stats`} style={{display:"block",position:"relative",zIndex:1,pointerEvents:"auto",padding:"11px 12px",border:"1px solid #dde2ea",borderRadius:8,color:"#202534",background:"#fff",textAlign:"center",textDecoration:"none"}}>{t('stats')}</a>
                  <a href={`/${currentLang}/admin`} style={{display:"block",position:"relative",zIndex:1,pointerEvents:"auto",padding:"11px 12px",border:"1px solid #dde2ea",borderRadius:8,color:"#202534",background:"#fff",textAlign:"center",textDecoration:"none"}}>{t('dashboard')}</a>
                  <button type="button" onClick={onBackup}>{t('backupAll')}</button>
                  <button type="button" onClick={()=>inputRef.current?.click()}>{t('restore')}</button>
                </>}
                <button type="button" onClick={handleLogout}>{t('logout')}</button>
              </div>
            </details> : <Link className="onepick-login-link" to={`/${currentLang}/login`}><HeaderIcon name="user" /><span>{ui.loginSignup}</span></Link>}
          </div>
        </div>
      </div>
      <nav className="onepick-community-nav" aria-label={communityCopy[3]}>
        <Link rel="nosublink" to={`/${currentLang}/notices`}>{communityCopy[0]}</Link>
        <Link rel="nosublink" to={`/${currentLang}/community`}>{communityCopy[1]}</Link>
        <Link rel="nosublink" to={`/${currentLang}/suggestions`}>{communityCopy[4]}</Link>
        <Link rel="nosublink" to={`/${currentLang}/my-worldcups`} aria-current={personalPage ? 'page' : undefined}>{ui.myContent}</Link>
        <Link rel="nosublink" to={`/${currentLang}/blog`}>{ui.blog}</Link>
      </nav>
      {activeMode&&!personalPage&&!isAdmin&&!(mobileViewport && hideHeaderBanner(location.pathname))&&<CoupangHeaderBanner allowed={affiliateAllowed} lang={currentLang}/>}
      {isAdmin && <input ref={inputRef} type="file" accept="application/json" hidden onChange={onRestore} />}

      {/* 프로필 모달 */}
      {showProfile && (
        <div
          style={
            modalOverlayStyle
          }
          onClick={() =>
            setShowProfile(
              false
            )
          }
        >
          <div
            role="dialog" aria-modal="true" aria-label={t("edit_profile")}
            style={
              modalContentStyle
            }
            onClick={(
              e
            ) =>
              e.stopPropagation()
            }
          >
            <div
              style={{
                fontWeight:
                  800,

                fontSize:
                  23,

                marginBottom:
                  18,

                textAlign:
                  "center",
              }}
            >
              {t(
                "edit_profile"
              )}
            </div>

            <div
              style={{
                width:
                  "100%",
              }}
            >
              <div
                style={{
                  marginBottom:
                    10,

                  fontSize:
                    17,
                }}
              >
                <b>
                  {t(
                    "email"
                  )}
                  :
                </b>{" "}
                {user?.email ||
                  ""}
              </div>

              <div
                style={{
                  marginBottom:
                    10,

                  fontSize:
                    17,
                }}
              >
                <b>
                  {t(
                    "nickname"
                  )}
                  :
                </b>

                <input
                  type="text"
                  value={
                    editNickname
                  }
                  onChange={(
                    e
                  ) =>
                    setEditNickname(
                      e.target.value
                    )
                  }
                  style={
                    modalInputStyle
                  }
                  placeholder={t(
                    "nickname"
                  )}
                  maxLength={
                    20
                  }
                  disabled={
                    editLoading
                  }
                />

                <button
                  style={
                    modalProfileButtonStyle
                  }
                  onClick={
                    handleNicknameChange
                  }
                  disabled={
                    editLoading
                  }
                >
                  {editLoading
                    ? t(
                        "changing"
                      )
                    : t(
                        "change_nickname"
                      )}
                </button>
              </div>

              <VoteEmail key={user?.id} user={user} lang={currentLang} label={t("email")}
                inputStyle={modalInputStyle} buttonStyle={modalGrayButtonStyle} />
              {user?.identities?.some(i => i.provider === "email") &&
              <button
                style={
                  modalGrayButtonStyle
                }
                onClick={
                  handlePasswordChange
                }
                disabled={
                  editLoading
                }
              >
                {t(
                  "send_pw_reset"
                )}
              </button>}

              {profile?.withdrawal_requested_at ? (
                <button
                  style={
                    modalGrayButtonStyle
                  }
                  onClick={
                    handleCancelWithdrawal
                  }
                  disabled={
                    cancelLoading
                  }
                >
                  {cancelLoading
                    ? t(
                        "canceling"
                      )
                    : t(
                        "withdraw_cancel"
                      )}
                </button>
              ) : (
                <button
                  style={
                    modalDeleteButtonStyle
                  }
                  onClick={
                    handleWithdrawalRequest
                  }
                  disabled={
                    withdrawLoading
                  }
                >
                  {withdrawLoading
                    ? t(
                        "changing"
                      )
                    : t(
                        "withdraw"
                      )}
                </button>
              )}

              {editError && (
                <div
                  style={{
                    color:
                      "#b42346",

                    marginTop:
                      7,

                    fontSize:
                      16,

                    textAlign:
                      "center",
                  }}
                >
                  {
                    editError
                  }
                </div>
              )}
            </div>

            <button
              style={
                modalCloseButtonStyle
              }
              onClick={() =>
                setShowProfile(
                  false
                )
              }
            >
              {t(
                "close"
              )}
            </button>

            <button
              style={{
                position:
                  "absolute",

                top:
                  10,

                right:
                  10,

                width:
                  32,

                height:
                  32,

                background:
                  "transparent",

                border:
                  "none",

                color:
                  "#555",

                fontSize:
                  30,

                cursor:
                  "pointer",

                zIndex:
                  10,
              }}
              aria-label={t(
                "close"
              )}
              tabIndex={
                0
              }
              onClick={() =>
                setShowProfile(
                  false
                )
              }
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 22 22"
              >
                <line
                  x1="4"
                  y1="4"
                  x2="18"
                  y2="18"
                  stroke="#333"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />

                <line
                  x1="18"
                  y1="4"
                  x2="4"
                  y2="18"
                  stroke="#333"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
function HeaderIcon({ name }) {
  const symbol = { trophy: "🏆", question: "❓", chart: "📊", dice: "🎲" }[name];
  if (symbol) return <span className="header-mode-symbol" aria-hidden="true">{symbol}</span>;
  if (name === "grid") return <TopNineIcon size={28} />;
  const paths = {
    grid: <>{[3,10,17].flatMap(y => [3,10,17].map(x => <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" rx=".5" />))}</>,
    dice: <><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 7h.01M12 12h.01M17 17h.01M7 17h.01M17 7h.01"/></>,
    trophy: <><path d="M8 3h8v6a4 4 0 0 1-8 0V3Z"/><path d="M8 5H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v5m-4 3h8m-6-3h4"/></>,
    chart: <><path d="M4 20h16M5 19v-7h3v7m3 0V8h3v11m3 0V3h3v16"/></>,
    question: <><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3h.01"/></>,
    folder: <path d="M3 7V5h6l2 2h10v13H3V7Zm0 3h18"/>,
    user: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M6 19v-1a6 5 0 0 1 12 0v1"/></>,
  };
  return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}





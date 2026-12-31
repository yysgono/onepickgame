import "./QuizSetup.css";
import { showSuggestedQuiz } from "./quizVisibility";
import { getQuizMakerCopy } from "./quizMakerCopy";
import { quizFormat, oxQuestion } from "../utils/quizFormats";
import { startMetric, finishMetric, quizReferral } from '../utils/gameMetrics';
import contentTitle from '../utils/contentTitle';
import SourceWorldcupCards from "./templates/SourceWorldcupCards";
import SocialShareButtons from './sharing/SocialShareButtons';
import loadCopy from "../seo/platformHomeCopy.json";
import trashCopy from "../utils/contentTrashCopy.json";
import NavigationLink from "./NavigationLink";
import quizTranslationHint from "./quizTranslationHint";
import GameBrandLabel from "./GameBrandLabel";
import { getGuestQuizCopy } from "./guestQuizCopy";
import { QuizDiscoveryLinks, RelatedQuizCards, useRelatedQuizzes } from "./ContentDiscoveryLinks";
import React, { useEffect, useMemo, useRef, useState } from "react";

import { Link, useNavigate, useParams, useLocation } from "react-router-dom";

import { useTranslation } from "react-i18next";

import {

  getQuiz,

  getQuizQuestions,
  getQuizSelection,

  incrementQuizPlay,

  getQuizzes,

  saveQuizAttempt,

  getQuizRankingStats,

  reportQuizQuestion,

  deleteQuiz, isQuizAdmin,

} from "../utils/supabaseQuizApi";

import QuizAccuracyResults from "./QuizAccuracyResults";
import QuizCommentBox from "./QuizCommentBox";

import Seo from "../seo/Seo";

import { getQuizSeo, socialImage } from "../seo/quizSeo";

// The supplied project contains the completed locale bundle in this folder.

import { getQuizCopy } from "./components/quizCopy";

import QuizAudio from "./QuizAudio";
import WatchLink, { youtubeWatchUrl } from "./WatchLink";
import MediaRenderer, { getYoutubeId, YoutubeWithFallback } from "./MediaRenderer";

import { supabase } from "../utils/supabaseClient";

function localize(map, fallback, lang) {

  return map && typeof map === "object"

    ? map[lang] || map.en || fallback || ""

    : fallback || "";

}

// The answer image belongs to the original question, including when an OX
// statement names a different character. Only mount it in a visible answer.
function QuizAnswerImage({ question, review = false }) {
  const path = question.answer_match_options?.answer_image_path;
  if (typeof path !== "string" || !/^(?:[\w-]+\/)*[\w-][\w.-]*\.(?:webp|png|jpe?g)$/i.test(path)) return null;
  const src = path.startsWith("quiz-media/")
    ? `/${path}`
    : supabase.storage.from("candidates").getPublicUrl(path).data.publicUrl;

  return (
    <img
      key={path}
      src={src}
      alt=""
      loading={review ? "lazy" : "eager"}
      decoding="async"
      onError={event => { event.currentTarget.hidden = true; }}
      style={{
        width: review ? "100%" : "min(41%, 192px)", aspectRatio: "1 / 1",
        objectFit: "contain", boxSizing: "border-box", background: "#fff",
        border: "1px solid #d5dde9", borderRadius: 10, marginTop: review ? 8 : 0,
      }}
    />
  );
}

function shuffle(arr) {

  const next = [...arr];

  for (let i = next.length - 1; i > 0; i -= 1) {

    const j = Math.floor(Math.random() * (i + 1));

    [next[i], next[j]] = [next[j], next[i]];

  }

  return next;

}

function normalizeAnswer(value, settings = {}) {

  let text = String(value || "").trim();

  if (settings.ignore_case !== false) text = text.toLocaleLowerCase();

  if (settings.ignore_spaces) text = text.replace(/\s+/g, "");

  return text;

}

function formatCopy(text, values = {}) {

  return Object.entries(values).reduce((result, [key, value]) => result.replaceAll(`{{${key}}}`, String(value)), text || "");

}

function displayChoiceLabels(options, choiceLabel = "Choice") {

  const result = (Array.isArray(options) ? options : [])

    .map((value) => String(value || "").trim())

    .slice(0, 4);

  const count = result.length === 2 ? 2 : 4;
  while (result.length < count) result.push("");

  return result.map((value, index) => value || `${choiceLabel} ${index + 1}`);

}

function preloadQuestionImages(questions) {

  const urls = Array.from(new Set((questions || []).map((q) => q.image_url).filter(Boolean)));

  return Promise.all(urls.map((url) => new Promise((resolve) => {

    const img = new Image();

    const timeout = setTimeout(resolve, 8000);

    const done = () => {

      clearTimeout(timeout);

      resolve();

    };

    img.onload = done;

    img.onerror = done;

    img.src = url;

  })));

}

function displayedOptions(question, lang, choiceLabel) {
  if (!question || question.question_type !== "multiple_choice") return [];
  if (question.auto_choices && !question.sessionChoicesAligned) return question.options || [];
  return displayChoiceLabels((question.options || []).map((option, index) =>
    question.options_translations?.[lang]?.[index] || option
  ), choiceLabel);
}

function buildSession(ordered, choiceLabel, distractors) {
  function choice(question, index) {
    const text = String(question.options?.[index] || "").trim();
    return { text, question, index };
  }

  const pool = distractors
    .filter(q => q.question_type === "multiple_choice" && q.source_candidate_id)
    .map(q => choice(q, q.correct_index));
  return ordered.map(q => {
    if (q.question_type !== "multiple_choice") return q;
    if (!q.auto_choices) return { ...q, options: displayChoiceLabels(q.options, choiceLabel) };

    const correct = choice(q, q.correct_index);
    const candidates = new Map();
    for (const item of [...pool, ...(q.options || []).map((_, i) => choice(q, i))]) {
      if (item.text && item.text !== correct.text) candidates.set(item.text, item);
    }
    const choices = shuffle([correct, ...shuffle([...candidates.values()]).slice(0, 3)]);
    const languages = new Set(choices.flatMap(item => Object.keys(item.question.options_translations || {})));
    const translations = Object.fromEntries([...languages].map(language => [
      language,
      choices.map(item => item.question.options_translations?.[language]?.[item.index] || item.text),
    ]));
    return {
      ...q,
      options: displayChoiceLabels(choices.map(item => item.text), choiceLabel),
      options_translations: translations,
      correct_index: choices.indexOf(correct),
      sessionChoicesAligned: true,
    };
  });
}

export default function QuizDetailPage() {

  const { id, lang: routeLang } = useParams();
  const related = useRelatedQuizzes();
  const {state: referralState, key: visitKey} = useLocation();
  const measuredVisit = useRef(null);

  const { i18n } = useTranslation();

  const navigate = useNavigate();

  const lang = routeLang || (i18n.language || "en").split("-")[0];

  const c = getQuizCopy(lang);
  const currentLanguage = useRef(lang);
  currentLanguage.current = lang;

  const [quiz, setQuiz] = useState(null);

  const [allQuestions, setAllQuestions] = useState([]);

  const [sessionQuestions, setSessionQuestions] = useState([]);
  const sourceWorldcupIds = useMemo(() => [...new Set([
    ...(Array.isArray(quiz?.source_worldcup_ids) ? quiz.source_worldcup_ids : []),
    ...allQuestions.map(question => question.source_worldcup_id),
  ].filter(value => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(String(value))))], [quiz?.source_worldcup_ids, allQuestions]);


  const [playFormat, setPlayFormat] = useState("standard");
  const availableFormat = useMemo(() => quizFormat(allQuestions), [allQuestions]);
  const [questionCount, setQuestionCount] = useState(10);

  const [timerSeconds, setTimerSeconds] = useState(0);

  const [shuffleQuestions, setShuffleQuestions] = useState(true);

  const [playerRevealMode, setPlayerRevealMode] = useState("both");

  const [timeLeft, setTimeLeft] = useState(0);

  const [timeRemainingMs, setTimeRemainingMs] = useState(0);

  const [index, setIndex] = useState(0);

  const [selected, setSelected] = useState(null);

  const [shortAnswer, setShortAnswer] = useState("");

  const [shortAnswerWarning, setShortAnswerWarning] = useState("");

  const [locked, setLocked] = useState(false);

  const [records, setRecords] = useState([]);

  const [phase, setPhase] = useState("setup");

  const [resultFilter, setResultFilter] = useState("all");

  const [resultVisibleCount, setResultVisibleCount] = useState(10);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  const [startFailed, setStartFailed] = useState(false);
  const preparing = useRef(null);
  const [missingQuizId,setMissingQuizId]=useState(null);

  const [recommended, setRecommended] = useState([]);

  const [randomLoading, setRandomLoading] = useState(false);

  const [attemptToken, setAttemptToken] = useState("");

  const [rankingStats, setRankingStats] = useState(null);

  const [previousResult, setPreviousResult] = useState(null);

  const [rankingLoading, setRankingLoading] = useState(false);

  const [reportTarget, setReportTarget] = useState(null);

  const [reportType, setReportType] = useState("wrong_answer");

  const [reportDetail, setReportDetail] = useState("");

  const [reportStatus, setReportStatus] = useState("");

  const [reportSending, setReportSending] = useState(false);

  const [admin, setAdmin] = useState(false);
  const [currentUserId, setCurrentUserId] = useState("");

  const [deletingQuiz, setDeletingQuiz] = useState(false);

  const [quizViewportWidth, setQuizViewportWidth] = useState(

    typeof window !== "undefined" ? window.innerWidth : 1200

  );

  const gameMetric = useRef(null);
  const timerRef = useRef(null);
  const questionCountHeading = useRef(null);

  const isQuizMobile = quizViewportWidth < 700;

  useEffect(() => {

    if (typeof window === "undefined") return undefined;

    const handleResize = () => {

      setQuizViewportWidth(window.innerWidth || 1200);

    };

    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);

  }, []);

  const deadlineRef = useRef(0);

  useEffect(() => {

    let active = true;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!active) return;
      setCurrentUserId(data?.user?.id || "");
      const allowed = data?.user && await isQuizAdmin();
      if (active) setAdmin(Boolean(allowed));
    });
    return () => { active = false; };

  }, []);

  const isOwner = Boolean(currentUserId && quiz?.user_id && String(currentUserId) === String(quiz.user_id));

  const canManage = isOwner || Boolean(quiz && admin);

  async function removeOwnedQuiz() {

    if (!canManage || deletingQuiz) return;

    if (!window.confirm((trashCopy[lang] || trashCopy.en))) return;

    setDeletingQuiz(true);

    try {

      await deleteQuiz(id);

      sessionStorage.removeItem(`quiz-result:${id}`);

      navigate(`/${lang}/quiz`, { replace: true });

    } catch (e) {

      alert(e?.message === "LOGIN_REQUIRED" ? c.deleteQuizLogin : (e?.message || c.deleteQuizFailed));

    } finally {

      setDeletingQuiz(false);

    }

  }

  const ownerControls = canManage ? (

    <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap", marginTop: 14 }}>

      <NavigationLink  to={`/${lang}/quiz/create?edit=${id}`} appearance="button" style={{ ...secondaryButton, minHeight: 46, padding: "10px 18px", color: "#2459a6", borderColor: "#93b4e8" }}>✏️ {c.editQuiz}</NavigationLink>

      <button type="button" disabled={deletingQuiz} onClick={removeOwnedQuiz} style={{ ...secondaryButton, minHeight: 46, padding: "10px 18px", color: "#b42346", borderColor: "#e7aab3" }}>🗑️ {deletingQuiz ? c.deletingQuiz : c.deleteQuiz}</button>

    </div>

  ) : quiz && !quiz.user_id && quiz.guest_nickname ? (
    <div style={{ textAlign: "center", marginTop: 14 }}>
      <NavigationLink  to={`/${lang}/quiz/create?edit=${id}`} appearance="button" style={secondaryButton}>✏️ {getGuestQuizCopy(lang).edit}</NavigationLink>
    </div>
  ) : null;

  useEffect(() => {

    let alive = true;

    setLoading(true);

    setError("");
    setMissingQuizId(null);
    setStartFailed(false);

    setQuiz(null);

    setAllQuestions([]);

    setSessionQuestions([]);

    setRecords([]);

    setPhase("setup");

    setRankingStats(null);

    setPreviousResult(null);

    setReportTarget(null);

    Promise.all([getQuiz(id), getQuizQuestions(id, { outline: true, language: currentLanguage.current })])

      .then(([q, questions]) => {

        if (!alive) return;

        setQuiz(q);

        setAllQuestions(questions);
        setPlayFormat(quizFormat(questions) === "ox" ? "ox" : "standard");

        setQuestionCount(Math.min(10, Math.max(1, questions.length)));

        setPlayerRevealMode(q.answer_reveal_mode || "both");

        try {

          const saved = JSON.parse(sessionStorage.getItem(`quiz-result:${id}`) || "null");

          const switchKey = `quiz-language-switch:${id}`;

          const switchedAt = Number(sessionStorage.getItem(switchKey) || 0);

          sessionStorage.removeItem(switchKey);

          if (saved && Date.now() - saved.savedAt < 2 * 60 * 60 * 1000 && saved.records?.length) {

            setPreviousResult(saved);

            if (switchedAt && Date.now() - switchedAt < 30000) {

              setRecords(saved.records);

              setSessionQuestions(saved.sessionQuestions || saved.records.map((item) => item.question));

              setQuestionCount(saved.questionCount || saved.records.length);

              setTimerSeconds(saved.timerSeconds || 0);

              setPlayFormat(saved.playFormat || (quizFormat(questions) === "ox" ? "ox" : "standard"));
              setPlayerRevealMode(saved.playerRevealMode || q.answer_reveal_mode || "both");

              setAttemptToken(saved.attemptToken || "");

              setPhase("result");

            }

          }

        } catch (_) {}

      })

      .catch((e) => {if(!alive)return;if(e?.code==="PGRST116")setMissingQuizId(id);setError(e.message || String(e));})

      .finally(() => alive && setLoading(false));

    return () => {
      alive = false;
      preparing.current = null;
    };

  }, [id]);

  // Switching languages must not reset an active round or saved results.
  // Only the setup prompts used for the localized description need refreshing.
  const previewLanguage = allQuestions[0]?.previewLanguage;
  useEffect(() => {
    if (!previewLanguage || previewLanguage === lang || quiz?.id !== id?.toLowerCase()) return;
    let active = true;
    getQuizQuestions(id, { outline: true, language: lang }).then(rows => {
      if (active) setAllQuestions(previous => (
        rows.length === previous.length && rows.every((q,i) => q.id === previous[i].id) ? rows : previous
      ));
    }).catch(() => { /* keep the existing setup if the network is unavailable */ });
    return () => { active = false; };
  }, [id, lang, quiz?.id, previewLanguage]);

  useEffect(() => {

    if (id) sessionStorage.setItem(`quiz-view-phase:${id}`, phase);

  }, [id, phase]);

  useEffect(() => {

    setRecommended([]);
    if (!quiz || related.length || phase !== "result") return;
    let active = true;
    getQuizzes({ category: quiz.category || "all", sort: "popular", contentLanguage: lang, limit: 6 })
      .then(rows => { if (active) setRecommended((rows || []).filter(item => String(item.id) !== String(id) && showSuggestedQuiz(item)).slice(0,4)); })
      .catch(() => {});
    return () => { active = false; };
  }, [quiz, lang, id, phase, related.length]);

  const title = useMemo(

    () => contentTitle.workTitle(quiz, lang),

    [quiz, lang]

  );

  const current = sessionQuestions[index];
  const watchUrl = youtubeWatchUrl(current?.image_url, getYoutubeId(current?.image_url));
  const QuestionMedia = watchUrl ? YoutubeWithFallback : MediaRenderer;
  const currentOptions = displayedOptions(current, lang, c.choice);
  const hideBottomLabel = current?.answer_match_options?.hide_bottom_label === true;

  const score = records.filter((x) => x.correct).length;

  const revealMode = playerRevealMode || quiz?.answer_reveal_mode || "both";

  const revealImmediately = revealMode === "both" || revealMode === "immediate";

  const showAnswersInResult = revealMode === "both" || revealMode === "final";

  useEffect(() => {

    if (phase !== "playing" || !current || timerSeconds <= 0 || locked) {

      if (timerRef.current) clearInterval(timerRef.current);

      return undefined;

    }

    const totalMs = timerSeconds * 1000;

    deadlineRef.current = Date.now() + totalMs;

    setTimeRemainingMs(totalMs);

    setTimeLeft(timerSeconds);

    const tick = () => {

      const remaining = Math.max(0, deadlineRef.current - Date.now());

      setTimeRemainingMs(remaining);

      setTimeLeft(Math.ceil(remaining / 1000));

      if (remaining <= 0) {

        clearInterval(timerRef.current);

        timerRef.current = null;

        setTimeout(() => submitAnswer(true), 0);

      }

    };

    timerRef.current = setInterval(tick, 100);

    return () => {

      if (timerRef.current) clearInterval(timerRef.current);

    };

  }, [phase, index, timerSeconds, locked, current?.id]);

  async function start(customQuestions = null) {

    if (preparing.current) return;
    const request = {};
    preparing.current = request;
    setStartFailed(false);
    setPhase("preparing");
    let prepared = customQuestions;
    try {
      if (!prepared) {
        const useOx = playFormat === "ox" && availableFormat !== "standard";
        const selected = (shuffleQuestions ? shuffle(allQuestions) : allQuestions).slice(0, questionCount);
        if (!selected.length) throw Error("Empty quiz");
        const { rows, pool } = selected[0].outline
          ? await getQuizSelection(quiz.id, selected.map(q => q.id), useOx)
          : { rows: selected, pool: allQuestions };
        if (preparing.current !== request) return;
        if (useOx && quizFormat(rows) === "standard") throw Error("Quiz format changed");
        prepared = buildSession(useOx ? rows.map(q => oxQuestion(q, quiz.original_language)) : rows,
          c.choice, useOx ? [] : pool);
      }
      await preloadQuestionImages(prepared);
      if (preparing.current !== request) return;
    } catch {
      if (preparing.current === request) {
        setStartFailed(true);
        setPhase("setup");
      }
      return;
    } finally {
      if (preparing.current === request) preparing.current = null;
    }

    setSessionQuestions(prepared);

    setIndex(0);

    setSelected(null);

    setShortAnswer("");

    setLocked(false);

    setRecords([]);

    setRankingStats(null);

    const nextAttemptToken = typeof crypto !== "undefined" && crypto.randomUUID

      ? crypto.randomUUID()

      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    setAttemptToken(nextAttemptToken);

    sessionStorage.removeItem(`quiz-result:${id}`);

    setPreviousResult(null);

    setResultFilter("all");

    setResultVisibleCount(10);

    setPhase("playing");

    gameMetric.current = startMetric('quiz', id);
    if (!customQuestions && measuredVisit.current !== visitKey) {
      measuredVisit.current = visitKey;
      quizReferral(referralState?.quizFrom,'start');
    }
    incrementQuizPlay(id);

  }

  useEffect(() => {

    if (phase !== "result" || !records.length || !attemptToken) return;

    sessionStorage.setItem(`quiz-result:${id}`, JSON.stringify({

      savedAt: Date.now(), records, sessionQuestions, questionCount,

      timerSeconds, playerRevealMode, playFormat, attemptToken,

    }));

    let alive = true;

    setRankingLoading(true);

    saveQuizAttempt({ quizId: id, attemptToken, records, language:lang })

      .then(() => getQuizRankingStats({ quizId: id, answeredCount: records.length, attemptToken }))

      .then((stats) => alive && setRankingStats(stats))

      .catch((e) => console.warn("quiz ranking update failed", e))

      .finally(() => alive && setRankingLoading(false));

    return () => { alive = false; };

  }, [phase, records, attemptToken, id, lang]);

  function evaluate(q, forcedTimeout = false) {

    if (q.question_type === "short_answer") {

      const settings = q.answer_match_options || {};

      const normalized = normalizeAnswer(shortAnswer, settings);

      const answers = Array.isArray(q.answers) ? q.answers : [];

      const correct =

        !forcedTimeout &&

        normalized &&

        answers.some((answer) => normalizeAnswer(answer, settings) === normalized);

      return {

        correct: Boolean(correct),

        userAnswer: forcedTimeout ? `(${c.timeout})` : shortAnswer.trim(),

        correctAnswer: answers.join(" / "),

      };

    }

    const options = displayedOptions(q, lang, c.choice);

    const correct = !forcedTimeout && selected === q.correct_index;

    return {

      correct,

      userAnswer:

        forcedTimeout || selected === null ? `(${c.timeout})` : options[selected] || "",

      correctAnswer: options[q.correct_index] || "",

    };

  }

  function submitAnswer(forcedTimeout = false, skipped = false) {

    if (!current || locked) return;

    if (

      !forcedTimeout &&

      current.question_type === "multiple_choice" &&

      selected === null

    ) {

      return;

    }

    if (

      !forcedTimeout &&

      current.question_type === "short_answer" &&

      !shortAnswer.trim()

    ) {

      setShortAnswerWarning(c.answerRequired);

      return;

    }

    setShortAnswerWarning("");

    const judged = evaluate(current, forcedTimeout);

    if (skipped) judged.userAnswer = `(${c.skipped})`;

    const record = {

      question: current,
      selectedIndex: forcedTimeout || skipped ? null : selected,

      ...judged,

    };

    setRecords((prev) => [...prev, record]);

    setLocked(true);

    if (!revealImmediately) {

      setTimeout(() => moveNext(), 120);

    }

  }

  function moveNext() {

    if (index + 1 >= sessionQuestions.length) {
      finishMetric(gameMetric.current);
      setPhase("result");

      setLocked(false);

      return;

    }

    setIndex((v) => v + 1);

    setSelected(null);

    setShortAnswer("");

    setShortAnswerWarning("");

    setLocked(false);

  }

  function focusQuestionCount() {
    const heading = questionCountHeading.current;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "center" });
  }

  function returnToSetup() {
    setPreviousResult({
      records, sessionQuestions, questionCount, timerSeconds,
      playerRevealMode, playFormat, attemptToken,
    });
    setPhase("setup");
    requestAnimationFrame(focusQuestionCount);
  }

  function retryWrong() {

    const wrong = records.filter((x) => !x.correct).map((x) => x.question);

    if (!wrong.length) return;

    start(wrong);

  }

  function showPreviousResult() {

    if (!previousResult?.records?.length) return;

    setRecords(previousResult.records);

    setSessionQuestions(previousResult.sessionQuestions || previousResult.records.map((item) => item.question));

    setQuestionCount(previousResult.questionCount || previousResult.records.length);

    setTimerSeconds(previousResult.timerSeconds || 0);

    setPlayFormat(previousResult.playFormat || (availableFormat === "ox" ? "ox" : "standard"));
    setPlayerRevealMode(previousResult.playerRevealMode || quiz?.answer_reveal_mode || "both");

    setAttemptToken(previousResult.attemptToken || "");

    setResultFilter("all");

    setResultVisibleCount(10);

    setPhase("result");

    window.scrollTo({ top: 0, behavior: "smooth" });

  }

  function restartCurrentQuiz() {

    if (!window.confirm(c.restartConfirm)) return;

    start(sessionQuestions);

  }

  function finishEarly() {

    if (!window.confirm(c.finishConfirm)) return;

    const remaining = sessionQuestions.slice(index + (locked ? 1 : 0));

    const skipped = remaining.map((question) => ({

      question,

      correct: false,

      userAnswer: `(${c.skippedPlain})`,

      correctAnswer: question.question_type === "short_answer"

        ? (Array.isArray(question.answers) ? question.answers.join(" / ") : "")

        : String(question.options?.[question.correct_index] || ""),

    }));

    setRecords((prev) => [...prev, ...skipped]);

    setLocked(false);

    setPhase("result");

  }

  async function playRandomQuiz() {

    if (randomLoading) return;

    setRandomLoading(true);

    try {

      const rows = await getQuizzes({ sort: "popular", limit: 50 });

      const candidates = (rows || []).filter((item) => String(item.id) !== String(id));

      if (!candidates.length) {

        alert(c.noOtherQuiz);

        return;

      }

      const picked = candidates[Math.floor(Math.random() * candidates.length)];

      sessionStorage.removeItem(`quiz-result:${picked.id}`);

      navigate(`/${lang}/quiz/${picked.id}`);

      window.scrollTo({ top: 0, behavior: "smooth" });

    } catch (e) {

      alert(e?.message || c.randomLoadFailed);

    } finally {

      setRandomLoading(false);

    }

  }

  function openQuestionReport(question) {

    setReportTarget(question);

    setReportType("wrong_answer");

    setReportDetail("");

    setReportStatus("");

  }

  async function submitQuestionReport() {

    if (!reportTarget || reportSending) return;

    setReportSending(true);

    setReportStatus("");

    try {

      await reportQuizQuestion({

        quizId: id,

        questionId: reportTarget.id,

        ownerId: quiz?.user_id,

        issueType: reportType,

        detail: reportDetail,
        language: lang,
        quizTitle: title,
        questionText: localize(reportTarget.question_translations, reportTarget.question_text, lang),

      });

      setReportStatus(c.reportSuccess);

    } catch (e) {

      setReportStatus(e?.message === "LOGIN_REQUIRED" ? c.reportLogin : (e?.message || c.reportFailed));

    } finally {

      setReportSending(false);

    }

  }

  async function shareResult() {

    const rate = records.length ? Math.round((score / records.length) * 100) : 0;

    const text = `${title} - ${formatCopy(c.shareSummary, { total: records.length, correct: score, rate })}`;

    const url = window.location.href;

    try {

      if (navigator.share) await navigator.share({ title, text, url });

      else {

        await navigator.clipboard.writeText(`${text} ${url}`);

        alert(c.copied);

      }

    } catch (e) {

      if (e?.name !== "AbortError") console.warn(e);

    }

  }

  if (loading) return <div style={{ padding: 60, textAlign: "center" }}>Loading...</div>;

  if (error || !quiz) {

    return <>{missingQuizId===id&&<Seo lang={lang} slug={`quiz/${id}`} title="Quiz unavailable | OnePickGame" indexable={false} />}<div style={{ padding: 60, textAlign: "center", color: "#b42346" }}>{error || "Quiz not found"}</div></>;

  }

  const countOptions = [1, 5, 10, 20, 30, 50, 100, allQuestions.length]

    .filter((v, i, arr) => v > 0 && v <= allQuestions.length && arr.indexOf(v) === i);

  const filteredRecords = records.filter((r) => {

    if (resultFilter === "correct") return r.correct;

    if (resultFilter === "wrong") return !r.correct;

    return true;

  });

  const changeResultFilter = (nextFilter) => {

    setResultFilter(nextFilter);

    setResultVisibleCount(10);

  };

  const fallbackSeoImage = socialImage("");

  const quizSeoImage = [quiz.thumbnail_url, ...allQuestions.map(question => question?.image_url)]

    .map(value => socialImage(value))

    .find(value => value !== fallbackSeoImage) || fallbackSeoImage;

  const seo = getQuizSeo(lang, { ...quiz, seo_image_url: quizSeoImage, seo_questions: allQuestions });

  return (

    <div style={{ minHeight: "100vh", background: "#fff", color: "#202534", padding: "28px 16px 72px" }}>

      <Seo

        lang={lang}

        slug={`quiz/${id}`}

        title={seo.title}

        description={seo.description}

        image={seo.image}

        hreflangLangs={seo.languages}

        indexable={seo.languages.includes(lang)}

      />

      <div style={{ maxWidth: 1320, margin: "0 auto" }}>

        <NavigationLink  to={`/${lang}/quiz`} appearance="button" style={{ ...secondaryButton, minHeight: 48, padding: "11px 18px", fontSize: 16 }}>← {c.quizList}</NavigationLink>

        {phase === "setup" && (

          <>

            <div className="quiz-setup" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            <section className={`quiz-setup-summary${quiz.thumbnail_url ? ' has-cover' : ''}`}>
              <div>
                <GameBrandLabel />
                <h1 className="onepick-brand-game-title">{title}</h1>
                <p className="quiz-setup-meta">
                  <span>{lang === 'ko' ? `총 ${allQuestions.length}문제` : `${allQuestions.length} ${c.questions}`}</span>
                  <span>{new Intl.NumberFormat(lang).format(quiz.play_count || 0)}{lang === 'ko' ? '회 플레이' : ` ${c.plays}`}</span>
                </p>
                <div className="quiz-setup-actions">
                  <button type="button" className="quiz-setup-start" disabled={!allQuestions.length} onClick={() => start()}>
                    <span aria-hidden="true">▶</span>
                    {lang === 'ko'
                      ? `${Math.min(questionCount, allQuestions.length)}문제 시작하기`
                      : `${c.startQuiz} · ${Math.min(questionCount, allQuestions.length)} ${c.questions}`}
                  </button>
                  <button type="button" className="quiz-setup-configure" onClick={focusQuestionCount}>
                    {c.questionCount} <span aria-hidden="true">↓</span>
                  </button>
                </div>
                {startFailed && <p role="alert">{(loadCopy[lang] || loadCopy.en).failed}</p>}
                {ownerControls}
              </div>
              {quiz.thumbnail_url && (
                <div className="quiz-setup-cover">
                  <MediaRenderer url={quiz.thumbnail_url} alt={title || "Quiz"} playable={false}
                    style={{display:"block",width:"100%",height:"100%",objectFit:"contain"}} />
                </div>
              )}
              {seo.description && <p className="quiz-setup-description">{seo.description}</p>}
            </section>

            <div className="quiz-setup-options">
              <div ref={questionCountHeading} tabIndex={-1} style={sectionTitle}>{c.questionCount}</div>

              <div style={buttonRow}>

                {countOptions.map((n) => (

                  <button key={n} type="button" aria-pressed={questionCount === n} onClick={() => setQuestionCount(n)} style={choiceButton(questionCount === n)}>

                    {n === allQuestions.length ? formatCopy(c.allCount, { count: n }) : formatCopy(c.totalQuestions, { count: n })}

                  </button>

                ))}

              </div>

              <div style={{ ...sectionTitle, marginTop: 18 }}>{c.timeLimit}</div>

              <div style={buttonRow}>

                {[0, 3, 5, 10, 30].map((n) => (

                  <button key={n} type="button" aria-pressed={timerSeconds === n} onClick={() => setTimerSeconds(n)} style={choiceButton(timerSeconds === n)}>

                    {n === 0 ? c.noLimit : formatCopy(c.seconds, { count: n })}

                  </button>

                ))}

              </div>

              <button

                type="button"

                onClick={() => setShuffleQuestions((value) => !value)}

                aria-pressed={shuffleQuestions}

                style={{

                  width: "100%",

                  marginTop: 20,

                  padding: "15px 16px",

                  border: shuffleQuestions ? "2px solid var(--accent, #6542ce)" : "1.5px solid #bccae0",

                  borderRadius: 11,

                  background: shuffleQuestions ? "var(--accent-soft, #f2efff)" : "#fff",

                  color: shuffleQuestions ? "var(--accent-text, #5335b3)" : "#465166",

                  textAlign: "start",

                  cursor: "pointer",

                  boxShadow: "none",

                }}

              >

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>

                  <strong style={{ fontSize: 18 }}>🔀 {c.shuffleQuestions}</strong>

                  <span style={{ minWidth: 52, padding: "5px 10px", borderRadius: 999, background: shuffleQuestions ? "var(--accent, #6542ce)" : "#e4e9f0", color: shuffleQuestions ? "#fff" : "#667085", textAlign: "center", fontWeight: 950 }}>{shuffleQuestions ? c.on : c.off}</span>

                </div>

                <div style={{ marginTop: 6, color: "#667085", fontSize: 14, fontWeight: 750 }}>{c.shuffleHelp}</div>

              </button>

              <div style={{ ...sectionTitle, marginTop: 20 }}>{c.revealMethod}</div>

              <div style={{ ...buttonRow, marginTop: 9 }}>

                {[

                  ["immediate", c.revealImmediate],

                  ["final", c.revealFinal],

                  ["both", c.revealBoth],

                ].map(([value, label]) => (

                  <button key={value} type="button" aria-pressed={playerRevealMode === value} onClick={() => setPlayerRevealMode(value)} style={choiceButton(playerRevealMode === value)}>{label}</button>

                ))}

              </div>

              <div style={buttonRow}>
                <button type="button" aria-pressed={playFormat === "standard"} disabled={availableFormat === "ox"} onClick={() => setPlayFormat("standard")} style={choiceButton(playFormat === "standard")}>{allQuestions.some(q => q.question_type === "short_answer") ? [getQuizMakerCopy(lang).multipleChoice, getQuizMakerCopy(lang).shortAnswer].join(" / ") : getQuizMakerCopy(lang).multipleChoice}</button>
                <button type="button" aria-pressed={playFormat === "ox"} disabled={availableFormat === "standard"} onClick={() => setPlayFormat("ox")} style={{ ...choiceButton(playFormat === "ox"), opacity: availableFormat === "standard" ? 0.45 : 1 }}>{lang === "ko" ? "OX로 맞히기" : "O / X"}</button>
              </div>
              <button type="button" className="quiz-setup-start" disabled={!allQuestions.length} onClick={() => start()}>{c.startQuiz}</button>

              <QuizAccuracyResults key={id} quizId={id} lang={lang} copy={c} />

              <SocialShareButtons lang={lang} title={title} url={`${window.location.origin}/${lang}/quiz/${encodeURIComponent(id)}`}/>

              {previousResult?.records?.length > 0 && (

                <button type="button" onClick={showPreviousResult} style={{ ...secondaryButton, width: "100%", marginTop: 10, minHeight: 54, fontSize: 17, borderColor: "#efb7bc", color: "#a3363f", background: "#fff8f8" }}>

                  🕘 {c.viewRecentResult} · {previousResult.records.filter((item) => item.correct).length}/{previousResult.records.length}

                </button>

              )}

            </div>

            </div>

            <QuizCommentBox quizId={id} />

          </>

        )}

        {phase === "preparing" && (

          <div style={{ ...cardStyle, maxWidth: 680, margin: "70px auto", padding: 34, textAlign: "center" }}>

            <div style={{ fontSize: 24, fontWeight: 950, color: "var(--accent, #6542ce)" }}>{c.preparingTitle}</div>

            <div style={{ marginTop: 10, color: "#667085", fontSize: 16 }}>{c.preparingHelp}</div>

          </div>

        )}

        {phase === "playing" && current && (

          <div style={{ maxWidth: 1080, margin: "26px auto" }}>

            <GameBrandLabel />

            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 12, padding: 12, border: "1.5px solid #FFCDD2", borderRadius: 10, background: "#FFF8F8" }}>

              <button type="button" onClick={restartCurrentQuiz} style={{ ...secondaryButton, minHeight: 54, padding: "12px 20px", fontSize: 17 }}>↻ {c.restart}</button>

              <button type="button" onClick={finishEarly} style={{ ...secondaryButton, minHeight: 54, padding: "12px 20px", fontSize: 17, borderColor: "#EF5350", color: "#C62828" }}>{c.finishNow} →</button>

            </div>

            <div style={{ ...cardStyle, padding: 26 }}>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, color: "#68758a", fontWeight: 850, marginBottom: 10, flexWrap: "wrap" }}>

              <span>{index + 1} / {sessionQuestions.length}</span>

              <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>

                <span style={{ fontSize: 15, color: "#596579", fontWeight: 900 }}>

                  {c.currentAccuracy} {records.length ? Math.round((score / records.length) * 100) : 0}% ({score}/{records.length})

                </span>

                <span style={{ fontSize: timerSeconds > 0 ? 28 : 16, color: timerSeconds > 0 && timeLeft <= 3 ? "#b42346" : "#202534", fontWeight: 950 }}>

                  {timerSeconds > 0 ? `⏱ ${formatCopy(c.seconds, { count: timeLeft })}` : `${c.scoreLabel} ${score}`}

                </span>

              </div>

            </div>

            {timerSeconds > 0 && (

              <div style={{ height: 11, borderRadius: 999, background: "#FFEBEE", overflow: "hidden", marginBottom: 16, border: "1px solid #FFCDD2" }}>

                <div style={{ width: `${Math.max(0, Math.min(100, timeRemainingMs / (timerSeconds * 10)))}%`, height: "100%", background: "#E53935", transition: "width 0.1s linear" }} />

              </div>

            )}

            {!current.image_url && !current.audio_url && quiz.thumbnail_url?.startsWith("https://www.onepickgame.com/quiz-banners/") && (
              <img src={quiz.thumbnail_url} alt="" style={{ display: "block", width: "100%", maxHeight: 160, objectFit: "cover", borderRadius: 10, marginBottom: 16 }} />
            )}
            {current.audio_url && <QuizAudio key={current.id} url={current.audio_url} lang={lang} />}
            {current.image_url && (

              <div style={{ width: "100%", height: isQuizMobile ? undefined : 540, aspectRatio: isQuizMobile ? "4 / 3" : undefined, maxHeight: isQuizMobile ? undefined : "65vh", background: "#f6f8fb", border: "1.5px solid #cfd8e6", borderRadius: 10, marginBottom: watchUrl ? 0 : 22, overflow: "hidden", ...(hideBottomLabel ? { containerType: "size", display: "flex", alignItems: "center", justifyContent: "center" } : {}) }}>

                <QuestionMedia key={watchUrl ? `${index}:${current.image_url}` : undefined} url={current.image_url} alt={localize(current.question_translations, current.question_text, lang) || title || "Quiz question"} playable active style={{ display: "block", width: "100%", height: "100%", objectFit: "contain", background: "#f6f8fb",
                  // Some square item cards print the answer in the bottom strip.
                  ...(hideBottomLabel ? {
                    width: "min(100cqw, 128cqh)", height: "min(100cqw, 128cqh)", flexShrink: 0,
                    clipPath: "inset(0 0 22% 0)", transform: "translateY(11%)",
                  } : {}),
                }} />

              </div>

            )}

            {watchUrl && (
              <div style={{ marginBottom: 22 }}>
                <WatchLink href={watchUrl} lang={lang} mobile={isQuizMobile} />
              </div>
            )}
            <h2 style={{ fontSize: 25, lineHeight: 1.45, whiteSpace: "pre-line", overflowWrap: "anywhere", margin: "8px 0 18px" }}>{localize(current.question_translations, current.question_text, lang)}{current.question_type !== "short_answer" && <small style={{ display: "block", fontSize: 16, lineHeight: 1.7, fontWeight: 600, color: "#354f86", marginTop: 10, padding: "12px 16px", background: "#eef3ff", border: "1px solid #c6d4f1", borderRadius: 10 }}>({quizTranslationHint(lang)})</small>}</h2>

            {current.question_type === "short_answer" ? (

              <div>

                <input value={shortAnswer} disabled={locked} onChange={(e) => { setShortAnswer(e.target.value); if (e.target.value.trim()) setShortAnswerWarning(""); }} onKeyDown={(e) => { if (e.key === "Enter") submitAnswer(false); }} placeholder={c.answerInput} style={{ width: "100%", height: 56, boxSizing: "border-box", border: shortAnswerWarning ? "2px solid #E53935" : "1.5px solid #bccae0", borderRadius: 8, padding: "0 14px", fontSize: 19 }} />

                {shortAnswerWarning && <div role="alert" style={{ marginTop: 8, color: "#C62828", fontSize: 15, fontWeight: 850 }}>{shortAnswerWarning}</div>}

                {!locked && <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, marginTop: 10 }}>

                  <button type="button" onClick={() => submitAnswer(false)} style={{ ...primaryButton, width: "100%", minHeight: 58, fontSize: 20 }}>{c.submitAnswer}</button>

                  <button type="button" onClick={() => submitAnswer(true, true)} style={{ ...secondaryButton, minHeight: 58, padding: "12px 18px", fontSize: 16, borderColor: "#EF5350", color: "#C62828" }}>{c.skipAnswer}</button>

                </div>}

              </div>

            ) : (

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>

                {currentOptions.map((option, oi) => {

                  const isSelected = selected === oi;

                  const isCorrect = current.correct_index === oi;

                  let border = isSelected ? "2px solid #E53935" : "1.5px solid #cfd8e6";

                  let background = "#fff";

                  if (locked && revealImmediately && isCorrect) {

                    border = "2px solid #2f9e62";

                    background = "#effbf4";

                  } else if (locked && revealImmediately && isSelected && !isCorrect) {

                    border = "2px solid #c94b5b";

                    background = "#fff3f4";

                  }

                  return (

                    <button key={oi} type="button" disabled={locked} onClick={() => setSelected(oi)} style={{ border, background, borderRadius: 10, minHeight: 58, padding: "10px 12px", color: "#202534", fontSize: 17, fontWeight: 850, cursor: locked ? "default" : "pointer" }}>

                      {option}

                    </button>

                  );

                })}

              </div>

            )}

            {current.question_type === "multiple_choice" && !locked && selected !== null && (

              <button type="button" onClick={() => submitAnswer(false)} style={{ ...primaryButton, width: "100%", marginTop: 14, minHeight: 54, padding: "14px 18px", fontSize: 19 }}>{c.submitChoice}</button>

            )}

            {locked && revealImmediately && records.length > 0 && (

              <div style={{ marginTop: 16, border: records[records.length - 1].correct ? "1.5px solid #78c99b" : "1.5px solid #e3a5ad", background: records[records.length - 1].correct ? "#f2fbf6" : "#fff6f7", borderRadius: 10, padding: 14 }}>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center" }}>
                  <QuizAnswerImage question={current} />
                  <div style={{ flex: "1 1 130px", minWidth: 0, overflowWrap: "anywhere" }}>
                    <div style={{ fontSize: 19, fontWeight: 950 }}>{records[records.length - 1].correct ? `✅ ${c.correctBang}` : `❌ ${c.incorrect}`}</div>
                    <div style={{ marginTop: 6 }}><strong>{c.answerLabel}:</strong> {currentOptions[current.correct_index] || records[records.length - 1].correctAnswer}</div>
                    {current.explanation && <div style={{ marginTop: 6, color: "#596579" }}>{localize(current.explanation_translations, current.explanation, lang)}</div>}
                  </div>
                </div>

                <button type="button" onClick={moveNext} style={{ ...primaryButton, width: "100%", minHeight: 58, marginTop: 14, padding: "15px 20px", fontSize: 20 }}>{index + 1 >= sessionQuestions.length ? c.resultView : c.nextQuestion}</button>

              </div>

            )}

            </div>

          </div>

        )}

        {phase === "result" && (

          <>

            <div style={{ ...cardStyle, maxWidth: 1120, width: "100%", boxSizing: "border-box", margin: "35px auto 22px", padding: "clamp(20px, 3vw, 38px)", textAlign: "center" }}>

              <div style={{ fontSize: 17, fontWeight: 900, color: "#596579", marginBottom: 6 }}>{title}</div>

              <h1 style={{ marginTop: 0 }}>{c.resultTitle}</h1>
              {!rankingLoading && <QuizAccuracyResults key={id} quizId={id} lang={lang} copy={c} />}

              <div style={{ fontSize: 50, fontWeight: 950, color: "#E53935" }}>{score} / {records.length}</div>

              <div style={{ fontSize: 18, fontWeight: 850, marginTop: 4 }}>{c.accuracy} {records.length ? Math.round((score / records.length) * 100) : 0}%</div>

              <div style={{ margin: "18px auto 0", maxWidth: 720, padding: "18px 20px", borderRadius: 12, background: "#FFF6F6", border: "1.5px solid #FFCDD2" }}>

                {rankingLoading ? (

                  <div style={{ color: "#667085", fontWeight: 850 }}>{c.rankingLoading}</div>

                ) : rankingStats ? (

                  <>

                    <div style={{ fontSize: 24, fontWeight: 950, color: "#C62828" }}>

                      {formatCopy(c.rankLine, { rank: rankingStats.rank, count: rankingStats.comparable_count })}

                    </div>

                    <div style={{ marginTop: 5, color: "#596579", fontSize: 15, fontWeight: 800 }}>

                      {formatCopy(c.participantsLine, { count: rankingStats.participant_count, percent: rankingStats.top_percent })}

                    </div>

                    <div style={{ display: "flex", justifyContent: "center", gap: 7, flexWrap: "wrap", marginTop: 13 }}>

                      {(rankingStats.distribution || []).map((item) => (

                        <span key={item.score} style={{ padding: "6px 10px", borderRadius: 999, background: item.score === score ? "#E53935" : "#fff", color: item.score === score ? "#fff" : "#465166", border: "1px solid #FFCDD2", fontSize: 14, fontWeight: 850 }}>

                          {formatCopy(c.distributionLine, { score: item.score, count: item.count })}

                        </span>

                      ))}

                    </div>

                    <div style={{ marginTop: 10, color: "#7a4650", fontSize: 16, lineHeight: 1.6, fontWeight: 650 }}>

                      {formatCopy(c.comparisonLine, { count: records.length })}

                    </div>

                  </>

                ) : (

                  <div style={{ color: "#667085", fontWeight: 800 }}>{c.noRanking}</div>

                )}

              </div>

              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 8, margin: "18px auto 0", maxWidth: 1040 }}>

                <button type="button" onClick={returnToSetup} style={{ ...resultPrimaryButton, ...resultActionLayout }}>{c.retry}</button>

                <button type="button" disabled={!records.some((x) => !x.correct)} onClick={retryWrong} style={{ ...resultSecondaryButton, ...resultActionLayout }}>{c.retryWrong}</button>

                <button type="button" onClick={playRandomQuiz} disabled={randomLoading} style={{ ...resultSecondaryButton, ...resultActionLayout }}>{randomLoading ? c.loading : `🎲 ${c.randomQuiz}`}</button>

                <NavigationLink  to={`/${lang}/quiz`} appearance="button" style={{ ...resultSecondaryButton, ...resultActionLayout }}>{c.otherQuizzes}</NavigationLink>

                <button type="button" onClick={shareResult} style={{ ...resultSecondaryButton, ...resultActionLayout }}>{c.share}</button>

              </div>

              <div style={{ display: "flex", justifyContent: "center", marginTop: 10 }}>

                <NavigationLink  to={`/${lang}/quiz/create`} appearance="button" style={{ ...resultPrimaryButton, minWidth: 230, whiteSpace: "nowrap" }}>＋ {c.createMyQuiz}</NavigationLink>

              </div>

              {ownerControls}

            </div>

            <div style={{ ...buttonRow, justifyContent: "center", marginBottom: 14 }}>

              <button type="button" onClick={() => changeResultFilter("all")} style={choiceButton(resultFilter === "all")}>{c.all} {records.length}</button>

              <button type="button" onClick={() => changeResultFilter("correct")} style={choiceButton(resultFilter === "correct")}>{c.correct} {score}</button>

              <button type="button" onClick={() => changeResultFilter("wrong")} style={choiceButton(resultFilter === "wrong")}>{c.wrong} {records.length - score}</button>

            </div>

            <div style={{ display: "grid", gap: 12 }}>

              {filteredRecords.slice(0, resultVisibleCount).map((record, ri) => {

                const q = record.question;
                const labels = displayedOptions(q, lang, c.choice);
                const hasAnswerImage = Boolean(q.answer_match_options?.answer_image_path);
                const mediaWidth = hasAnswerImage ? "min(120px, 38%)" : "120px";

                return (

                  <div key={`${q.id}-${ri}`} style={{ ...cardStyle, borderColor: record.correct ? "#bcdcca" : "#e2c0c5" }}>

                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>

                      <div style={{ fontSize: 18, fontWeight: 950 }}>{record.correct ? `✅ ${c.correct}` : `❌ ${c.wrong}`}</div>

                      <button type="button" onClick={() => openQuestionReport(q)} style={{ ...secondaryButton, minHeight: 36, padding: "6px 11px", color: "#a23b43", borderColor: "#efc6ca", background: "#fff8f8" }}>🚩 {c.reportError}</button>

                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: q.image_url ? `${mediaWidth} minmax(0, 1fr)` : "1fr", gap: 14, alignItems: "start" }}>

                      {q.image_url && (
                        <div>
                          <MediaRenderer url={q.image_url} alt={localize(q.question_translations, q.question_text, lang) || title || "Quiz question"} playable={false} style={{ width: "100%", height: hasAnswerImage ? "auto" : 120, objectFit: hasAnswerImage ? "contain" : "cover", border: "1px solid #d5dde9", boxSizing: "border-box", borderRadius: 8 }} />
                          <ReviewWatchLink url={q.image_url} lang={lang} />
                          {showAnswersInResult && hasAnswerImage && <QuizAnswerImage question={q} review />}
                        </div>
                      )}

                      <div style={{ overflowWrap: "anywhere" }}>

                        <div style={{ fontWeight: 850, lineHeight: 1.5, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{localize(q.question_translations, q.question_text, lang)}</div>

                        <div style={{ marginTop: 8 }}><strong>{c.myAnswer}:</strong> {labels[record.selectedIndex] || record.userAnswer || `(${c.unanswered})`}</div>

                        {showAnswersInResult && (

                          <div style={{ marginTop: 5 }}><strong>{c.answerLabel}:</strong> {labels[q.correct_index] || record.correctAnswer}</div>

                        )}

                        {showAnswersInResult && q.explanation && <div style={{ marginTop: 7, color: "#596579" }}>{localize(q.explanation_translations, q.explanation, lang)}</div>}

                      </div>

                    </div>

                  </div>

                );

              })}

            </div>

            {resultVisibleCount < filteredRecords.length && (

              <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap", marginTop: 18 }}>

                <button type="button" onClick={() => setResultVisibleCount((count) => count + 10)} style={resultPrimaryButton}>

                  {c.moreResults}

                </button>

                <button type="button" onClick={() => setResultVisibleCount(filteredRecords.length)} style={resultSecondaryButton}>

                  {c.expandAll}

                </button>

              </div>

            )}

            {sourceWorldcupIds.length > 0 && <SourceWorldcupCards sourceIds={sourceWorldcupIds} lang={lang}/>}

            <RelatedQuizCards lang={lang} links={related} placement="quiz_result"/>
            {!related.length && recommended.length > 0 && (

              <div style={{ marginTop: 28 }}>

                <h2 style={{ fontSize: 22, margin: "0 0 12px", textAlign: "center" }}>{c.featured}</h2>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,280px))", justifyContent: "center", gap: 12 }}>

                  {recommended.map((item) => (

                    <Link state={{quizFrom:"quiz_result"}} onClick={()=>quizReferral("quiz_result","click")} key={item.id} to={`/${lang}/quiz/${item.id}`} style={{ ...cardStyle, textDecoration: "none", padding: 0, overflow: "hidden", textAlign: "left", cursor: "pointer", color: "#202534" }}>

                      <div style={{ aspectRatio: "16/9", background: "#f3f6fb", overflow: "hidden" }}>

                        {item.thumbnail_url ? <MediaRenderer url={item.thumbnail_url} alt={contentTitle.workTitle(item, lang) || item.title || "Quiz"} playable={false} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <div style={{ display: "grid", placeItems: "center", height: "100%", fontSize: 36 }}>?</div>}

                      </div>

                      <div style={{ padding: 12 }}>

                        <div style={{ fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{contentTitle.workTitle(item, lang)}</div>

                        <div style={{ marginTop: 5, fontSize: 13, color: "#667085" }}>▶ {item.play_count || 0} · {c.questionWord} {item.question_count || 0}</div>

                      </div>

                    </Link>

                  ))}

                </div>

              </div>

            )}

            <div style={{ marginTop: 28 }}>

              <QuizCommentBox quizId={id} />

            </div>

            {reportTarget && (

              <div role="dialog" aria-modal="true" aria-label={c.reportError} style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(18,24,38,.55)", display: "grid", placeItems: "center", padding: 16 }}>

                <div style={{ ...cardStyle, width: "min(540px,100%)", boxSizing: "border-box", padding: 24, boxShadow: "0 18px 60px rgba(16,24,40,.24)" }}>

                  <h2 style={{ margin: "0 0 8px" }}>🚩 {c.reportError}</h2>

                  <div style={{ color: "#667085", lineHeight: 1.5, marginBottom: 16 }}>{c.reportHelp}</div>

                  <label style={{ display: "block", fontWeight: 850 }}>

                    {c.reportReason}

                    <select value={reportType} onChange={(e) => setReportType(e.target.value)} style={{ width: "100%", height: 46, marginTop: 7, border: "1.5px solid #bccae0", borderRadius: 8, padding: "0 10px", fontSize: 16 }}>

                      <option value="wrong_answer">{c.reportWrongAnswer}</option>

                      <option value="question_error">{c.reportQuestionError}</option>

                      <option value="broken_media">{c.reportBrokenMedia}</option>

                      <option value="other">{c.reportOther}</option>

                    </select>

                  </label>

                  <textarea value={reportDetail} onChange={(e) => setReportDetail(e.target.value)} maxLength={500} placeholder={c.reportPlaceholder} style={{ width: "100%", minHeight: 100, boxSizing: "border-box", marginTop: 12, border: "1.5px solid #bccae0", borderRadius: 8, padding: 11, font: "inherit", resize: "vertical" }} />

                  {reportStatus && <div role="status" style={{ marginTop: 10, color: reportStatus === c.reportSuccess ? "#248653" : "#b42346", fontWeight: 800 }}>{reportStatus}</div>}

                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>

                    <button type="button" onClick={() => setReportTarget(null)} style={secondaryButton}>{c.close}</button>

                    <button type="button" onClick={submitQuestionReport} disabled={reportSending || reportStatus === c.reportSuccess} style={{ ...primaryButton, opacity: reportSending || reportStatus === c.reportSuccess ? .6 : 1 }}>{reportSending ? c.reporting : c.submitReport}</button>

                  </div>

                </div>

              </div>

            )}

          </>

        )}

        {phase === "setup" && <RelatedQuizCards lang={lang} links={related} placement="quiz_setup"/>}
            {phase !== "playing" && phase !== "preparing" && <QuizDiscoveryLinks />}

      </div>

    </div>

  );

}

const cardStyle = {

  border: "1.5px solid #cfd8e6",

  borderRadius: 12,

  padding: 20,

  background: "#fff",

};

const sectionTitle = { fontWeight: 900, fontSize: 17 };

const buttonRow = { display: "flex", gap: 8, flexWrap: "wrap" };

const primaryButton = {

  border: "1px solid #E53935",

  background: "#E53935",

  color: "#fff",

  borderRadius: 8,

  minHeight: 46,

  padding: "11px 17px",

  fontSize: 16,

  fontWeight: 900,

  cursor: "pointer",

};

const secondaryButton = {

  border: "1px solid #d5dde9",

  background: "#fff",

  color: "#3f4a5a",

  borderRadius: 8,

  minHeight: 42,

  padding: "9px 14px",

  fontSize: 15,

  fontWeight: 800,

  cursor: "pointer",

};

const resultActionLayout = { flex: "1 0 auto", minWidth: "min(180px, 100%)", maxWidth: "100%", boxSizing: "border-box", whiteSpace: "nowrap", padding: "14px 16px" };

const resultPrimaryButton = {

  ...primaryButton,

  minHeight: 58,

  padding: "14px 22px",

  fontSize: 18,

};

const resultSecondaryButton = {

  ...secondaryButton,

  minHeight: 58,

  padding: "14px 22px",

  fontSize: 18,

};

const choiceButton = (active) => ({

  border: active ? "1px solid var(--accent, #6542ce)" : "1px solid #d5dde9",

  background: active ? "var(--accent, #6542ce)" : "#fff",

  color: active ? "#fff" : "#3f4a5a",

  borderRadius: 8,

  minHeight: 46,

  padding: "10px 15px",

  fontSize: 16,

  fontWeight: 850,

  cursor: "pointer",

});




function ReviewWatchLink({ url, lang }) {
  const href = youtubeWatchUrl(url, getYoutubeId(url));
  return href ? <WatchLink href={href} lang={lang} mobile /> : null;
}

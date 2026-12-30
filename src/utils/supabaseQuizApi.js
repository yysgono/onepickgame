import quizRules from '../seo/quizLanguages';
import contentTitle from './contentTitle';
import {currentActivityLanguage} from './activityLanguage';
import {trashContent,contentRevision} from "./contentTrashApi";
import { supabase } from "./supabaseClient";
import imageCompression from "browser-image-compression";

const QUIZ_LIST_CACHE_TTL = 5000;
const QUIZ_LIST_CACHE_LIMIT = 40;
const quizListCache = new Map();
const quizListInflight = new Map();

function pruneQuizListCache(now) {
  for (const [key, entry] of quizListCache) {
    if (now < entry.at || now - entry.at >= QUIZ_LIST_CACHE_TTL) quizListCache.delete(key);
  }
}

async function getCachedQuizList(key, loader) {
  const revision = contentRevision("quiz");
  key = `${revision}:${key}`;
  pruneQuizListCache(Date.now());
  const cached = quizListCache.get(key);
  if (cached) return cached.data;

  if (quizListInflight.has(key)) {
    return quizListInflight.get(key);
  }

  const request = Promise.resolve()
    .then(loader)
    .then((data) => {
      // A cleared request may finish after a newer request for the same list.
      if (quizListInflight.get(key) !== request || revision !== contentRevision("quiz")) return data;
      const at = Date.now();
      pruneQuizListCache(at);
      quizListCache.set(key, { at, data });
      if (quizListCache.size > QUIZ_LIST_CACHE_LIMIT) {
        quizListCache.delete(quizListCache.keys().next().value);
      }
      return data;
    })
    .finally(() => {
      if (quizListInflight.get(key) === request) quizListInflight.delete(key);
    });

  quizListInflight.set(key, request);
  return request;
}

function clearQuizListCache() {
  quizListCache.clear();
  quizListInflight.clear();
}

export const QUIZ_LANGUAGES = [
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

const QUIZ_CARD_FIELDS = 'id,user_id,guest_nickname,title,title_translations,description,description_translations,original_language,content_languages,category,thumbnail_url,question_count,play_count,like_count,comment_count,answer_reveal_mode,is_featured,featured_order,created_at,is_published,source_worldcup_ids';
// Only the home rails have this narrower contract. The language is
// checked against the supported set before using it in a PostgREST path.
const QUIZ_HOME_FIELDS = 'id,title,title_translations,original_language,category,thumbnail_url,question_count,play_count,source_worldcup_ids,description';
// Two bounded, left-embedded samples distinguish mixed quizzes without
// downloading questions, media, answers or an entire question array.
let formatsAvailable = true;
async function readQuizCards(build, showFormat, contentLanguage, homeOnly, ranked) {
  const withFormat = showFormat && formatsAvailable;
  const compact = !ranked && homeOnly && QUIZ_LANGUAGES.some(item => item.code === contentLanguage);
  const cardFields = compact
    ? QUIZ_HOME_FIELDS + ',home_description:description_translations->>' + contentLanguage
    : QUIZ_CARD_FIELDS;
  const projectedFields = ranked ? cardFields + ',deleted_at' : cardFields;
  const fields = withFormat
    ? projectedFields + ',choice_sample:quiz_questions(question_type),text_sample:quiz_questions(question_type)'
    : projectedFields;
  let query = build((ranked ? supabase.rpc('title_ranked_quizzes', ranked, {get:true}) : supabase.from('quizzes')).select(fields));
  if (withFormat) {
    query = query.eq('choice_sample.question_type', 'multiple_choice').limit(1, { referencedTable: 'choice_sample' })
      .eq('text_sample.question_type', 'short_answer').limit(1, { referencedTable: 'text_sample' });
  }
  const { data, error } = await query;
  if (error && compact && ['PGRST100','PGRST204','42703','42883'].includes(error.code)) {
    return readQuizCards(build, showFormat, contentLanguage, false, ranked);
  }
  if (error && withFormat && ['PGRST100','PGRST108','PGRST200','PGRST201','PGRST204','42501','42703','42P01','57014'].includes(error.code)) {
    // Older schemas or restricted question reads can still serve the cards.
    formatsAvailable = false;
    return readQuizCards(build, false, contentLanguage, homeOnly, ranked);
  }
  if (error) throw error;
  const cards = compact ? (data || []).map(({ home_description, ...card }) => ({
    ...card, description_translations: { [contentLanguage]: home_description },
  })) : data || [];
  return contentTitle.enrichWorkTitles(supabase, cards, contentLanguage);
}

export async function getQuizzes({
  search = "",
  category = "all",
  sort = "popular",
  contentLanguage = "",
  ownerId = "",
  showFormat = false,
  homeOnly = false,
  limit = 60,
  offset = 0,
} = {}) {
  const key = JSON.stringify({
    type: "list",
    homeOnly,
    showFormat,
    search: String(search || "").trim(),
    category,
    sort,
    contentLanguage,
    ownerId,
    limit,
    offset,
  });

  const ranked = search.trim() ? { p_term: search.trim(), p_sort: sort } : null;
  return getCachedQuizList(key, () => readQuizCards(base => {
    let query = base.is("deleted_at", null)
      .eq("is_published", true);
    if (!ranked) query = query.order(sort === "latest" ? "created_at" : "play_count", {
        ascending: false,
      })
      .order("id", { ascending: true });
    query = query.range(offset, offset + limit - 1);

    if (category && category !== "all") {
      query = query.eq("category", category);
    }

    if (contentLanguage) {
      query = quizRules.filterPlayable(query, contentLanguage);
    }

    if (ownerId) {
      query = query.eq("user_id", ownerId);
    }

    if (search.trim()) {
      const safe = search.trim().replace(/[%*_,()"\\\r\n]/g, " ").trim();
      if (safe) {
        const fields = ["title", "description", ...QUIZ_LANGUAGES.flatMap(({ code }) => [
          `title_translations->>${code}`, `description_translations->>${code}`,
        ])];
        query = query.or(fields.map(field => `${field}.ilike.%${safe}%`).join(","));
      }
    }
    return query;
  }, showFormat, contentLanguage, homeOnly, ranked));
}


export async function getQuizPage({ offset = 0, pageSize = 10, ...filters } = {}) {
  const start = Math.max(0, Math.floor(Number(offset) || 0));
  const size = Math.max(1, Math.min(40, Math.floor(Number(pageSize) || 10)));
  // One extra row checks whether another page exists; it is not displayed yet.
  const rows = await getQuizzes({ ...filters, showFormat: true, offset: start, limit: size + 1 });
  const items = rows.slice(0, size);
  return { items, hasMore: rows.length > size, nextOffset: start + items.length };
}

export async function getRecentCreatedQuizCards({ contentLanguage = "", category = "all" } = {}) {
  const key = JSON.stringify({ type: "recent-created-cards", contentLanguage, category });
  return getCachedQuizList(key, async () => {
    let query = supabase.from("quizzes").select("id,title,title_translations,original_language,source_worldcup_ids,created_at").is("deleted_at", null)
      .eq("is_published", true).order("created_at", { ascending: false })
      .order("id", { ascending: true }).limit(4);
    if (contentLanguage) query = quizRules.filterPlayable(query, contentLanguage);
    if (category && category !== "all") query = query.eq("category", category);
    const { data, error } = await query;
    if (error) throw error;
    return contentTitle.enrichWorkTitles(supabase, data || [], contentLanguage);
  });
}

export function getQuizHomeCharts(lang) {
  return getCachedQuizList('charts:' + lang, async () => {
    const response = await fetch('/api/quiz-home-charts?lang=' + encodeURIComponent(lang));
    if (!response.ok) throw Error('QUIZ_CHARTS_UNAVAILABLE');
    return response.json();
  });
}

export async function getFeaturedQuizzes({
  contentLanguage = "",
  limit = 8,
} = {}) {
  const key = JSON.stringify({
    type: "featured",
    contentLanguage,
    limit,
  });

  return getCachedQuizList(key, () => readQuizCards(base => {
    let query = base.is("deleted_at", null)
      .eq("is_published", true)
      .eq("is_featured", true)
      .order("featured_order", { ascending: true, nullsFirst: false })
      .order("play_count", { ascending: false })
      .limit(limit);

    if (contentLanguage) {
      query = quizRules.filterPlayable(query, contentLanguage);
    }
    return query;
  }, true, contentLanguage, true));
}


export async function getQuiz(id) {
  const { data, error } = await supabase
    .from("quizzes")
    .select("*").is("deleted_at", null)
    .eq("id", id)
    .eq("is_published", true)
    .single();
  if (error) throw error;
  return (await contentTitle.enrichWorkTitles(supabase, [data]))[0];
}

async function quizOutline(quizId, language) {
  const { data, error } = await supabase.rpc("opg_quiz_outline_v1", { p_quiz_id: quizId, p_lang: language });
  if (!error && data?.rows?.length === 0 && data.prompts === null) return [];
  if (error || !Array.isArray(data?.rows) || !Array.isArray(data.prompts)) {
    throw error || Error("Invalid quiz outline");
  }
  const seen = new Set();
  return data.rows.map(row => {
    if (!Array.isArray(row) || row.length !== 8) throw Error("Incomplete quiz outline");
    const [id, question_type, source_worldcup_id, image_url, has_audio, ox_mode, ox_valid, ix] = row;
    if (!id || seen.has(id) || !Number.isInteger(ix) || ix < 0 || ix >= data.prompts.length) {
      throw Error("Invalid quiz outline row");
    }
    seen.add(id);
    const [question_text, question_translations] = data.prompts[ix] || [];
    return { id, question_type, source_worldcup_id, image_url, has_audio, ox_mode, ox_valid,
      question_text, question_translations, outline: true, previewLanguage: data.prompts[0] ? language : null };
  });
}

// Preserve the exact shuffled order regardless of the database's row order.
// A partial or concurrently edited selection must never start a shorter game.
function alignQuestions(quizId, ids, rows) {
  const lookup = new Map(rows.map(row => [row.id, row]));
  if (lookup.size !== rows.length) throw Error("Duplicate quiz questions");
  return ids.map(id => {
    const q = lookup.get(id);
    if (q?.quiz_id !== quizId) throw Error("Quiz selection changed");
    return q;
  });
}

export async function getQuizSelection(quizId, ids, useOx) {
  let result;
  try {
    result = await supabase.rpc("opg_quiz_play_v1", {
      p_quiz_id: quizId, p_ids: ids, p_ox: useOx,
    });
  } catch { /* An older deployment may require the paginated read. */ }
  if (!result || result.error) {
    const pool = await getQuizQuestions(quizId);
    return { rows: alignQuestions(quizId, ids, pool), pool };
  }
  const { data } = result;
  if (!Array.isArray(data?.rows) || data.rows.length !== ids.length || !Array.isArray(data.pool)) {
    throw Error("Quiz selection changed");
  }
  // Only the correct label of each possible distractor is needed. Keep its
  // translations aligned, including on a language switch in the results.
  const pool = data.pool.map(([label, localized]) => ({
    question_type: "multiple_choice", source_candidate_id: true, correct_index: 0, options: [label],
    options_translations: Object.fromEntries(Object.entries(localized || {}).map(([lang, text]) => [lang, [text]])),
  }));
  return { rows: alignQuestions(quizId, ids, data.rows), pool };
}

export async function getQuizQuestions(quizId, { outline = false, language = "en" } = {}) {
  if (outline) {
    try {
      return await quizOutline(quizId, language);
    } catch { /* Editors and pre-migration databases retain the full, paginated read. */ }
  }
  // PostgREST can cap a response below the requested range. Advance by rows received.
  const rows = [];
  const pageSize = 1000;
  let total;
  do {
    const { data, count, error } = await supabase
      .from("quiz_questions")
      .select(
        "id,quiz_id,question_type,question_text,question_translations,image_url,audio_url,options,options_translations,correct_index,answers,answer_match_options,explanation,explanation_translations,source_worldcup_id,source_candidate_id,auto_choices,sort_order",
        rows.length === 0 ? { count: "exact" } : {}
      )
      .eq("quiz_id", quizId)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true })
      .range(rows.length, rows.length + pageSize - 1);
    if (error) throw error;
    if (total === undefined) total = count;
    if (!Array.isArray(data) || !Number.isInteger(total) || (!data.length && rows.length < total)) {
      throw new Error("Incomplete quiz question page");
    }
    rows.push(...data);
  } while (rows.length < total);
  if (rows.length !== total || new Set(rows.map(row => row.id)).size !== total) {
    throw new Error("Quiz questions changed while loading");
  }
  return rows;
}

export async function isQuizAdmin() {
  const { data, error } = await supabase.rpc("account_site_admin");
  return !error && data === true;
}

export async function deleteQuiz(quizId) {
 await trashContent('quiz',quizId);
 clearQuizListCache();
}

export async function getQuizSourceWorldcups(ids = []) {
  const uniqueIds = [...new Set(ids.filter(Boolean).map(String))];
  if (!uniqueIds.length) return [];
  const { data, error } = await supabase.from("worldcups")
    .select("id,title,title_translations,category,original_language,data,created_at")
    .in("id", uniqueIds).is("deleted_at", null);
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function searchWorldcupsForQuiz({ search = "", limit = 1000 } = {}) {
  let query = supabase
    .from("worldcups")
    .select("id,title,title_translations,category,original_language,data,created_at")
    .is("deleted_at", null)
    .limit(Math.max(limit, 1000));

  if (search.trim()) {
    const safe = search.trim().replace(/[%_,()]/g, " ").trim();
    if (safe) query = query.ilike("title", `%${safe}%`);
  }

  const [{ data, error }, playResult] = await Promise.all([
    query,
    supabase.rpc("get_worldcup_play_counts"),
  ]);
  if (error) throw error;

  const playMap = new Map();
  if (!playResult?.error) {
    (playResult?.data || []).forEach((row) => {
      playMap.set(String(row.cup_id), Number(row.play_count || 0));
    });
  }

  return (data || [])
    .map((cup) => ({
      ...cup,
      play_count: playMap.get(String(cup.id)) || 0,
    }))
    .sort((a, b) => {
      const diff = Number(b.play_count || 0) - Number(a.play_count || 0);
      if (diff !== 0) return diff;
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    })
    .slice(0, limit);
}

// Client-side hint only. The RPC independently compares against saved DB images.
export function isSavedGuestMedia(question, quizId) {
  const saved = question?.savedGuestMedia;
  return Boolean(quizId && saved && saved.quizId === quizId &&
    saved.imageUrl === (question.imageUrl || "") &&
    (saved.sourceWorldcupId || null) === (question.sourceWorldcupId || null));
}

export async function createQuiz({
  quizId = "",
  title,
  titleTranslations = {},
  description,
  descriptionTranslations = {},
  category,
  thumbnailUrl,
  questions,
  user,
  nickname,
  lang,
  contentLanguages,
  answerRevealMode,
  sourceWorldcupIds = [],
  adminEdit = false,
  guestCredentials = null,
}) {
  const guestMode = Boolean(guestCredentials) || !user?.id;
  if (guestMode && !guestCredentials) throw new Error("GUEST_CREDENTIALS_INVALID");

  const uniqueLanguages = Array.from(
    new Set([lang, ...(contentLanguages || [])].filter(Boolean))
  );

  const quizPayload = {
      user_id: guestMode ? null : user.id,
      guest_nickname: nickname || null,
      title: title.trim(),
      title_translations: {
        ...Object.fromEntries(Object.entries(titleTranslations || {}).filter(([, value]) => String(value || "").trim()).map(([code, value]) => [code, String(value).trim()])),
        [lang]: title.trim(),
      },
      description: description.trim(),
      description_translations: {
        ...Object.fromEntries(Object.entries(descriptionTranslations || {}).filter(([, value]) => String(value || "").trim()).map(([code, value]) => [code, String(value).trim()])),
        ...(description.trim() ? { [lang]: description.trim() } : {}),
      },
      category,
      thumbnail_url: thumbnailUrl || null,
      question_count: questions.length,
      original_language: lang,
      content_languages:
        uniqueLanguages.length > 0 ? uniqueLanguages : [lang],
      answer_reveal_mode: ["both", "immediate", "final", "none"].includes(answerRevealMode)
        ? answerRevealMode
        : "both",
      source_worldcup_ids: sourceWorldcupIds,
      is_published: true,
    };

  const rows = questions.map((q, index) => {
    const questionType =
      q.type === "short_answer" ? "short_answer" : "multiple_choice";

    const options = Array.isArray(q.options)
      ? q.options.map((x) => String(x || "").trim())
      : [];
    const answers = Array.isArray(q.answers)
      ? q.answers.map((x) => String(x || "").trim()).filter(Boolean)
      : [];
    const translatedEntries = Object.entries(q.translations || {}).filter(([code]) => code && code !== lang);
    const questionTranslations = Object.fromEntries(translatedEntries.filter(([, value]) => String(value?.question || "").trim()).map(([code, value]) => [code, String(value.question).trim()]));
    const optionsTranslations = Object.fromEntries(translatedEntries.filter(([, value]) => Array.isArray(value?.options) && value.options.some((item) => String(item || "").trim())).map(([code, value]) => [code, value.options.map((item) => String(item || "").trim())]));
    const explanationTranslations = Object.fromEntries(translatedEntries.filter(([, value]) => String(value?.explanation || "").trim()).map(([code, value]) => [code, String(value.explanation).trim()]));
    const translatedAnswers = translatedEntries.flatMap(([, value]) => Array.isArray(value?.answers) ? value.answers : []).map((value) => String(value || "").trim()).filter(Boolean);

    return {
      quiz_id: quizId || null,
      question_type: questionType,
      question_text: String(q.question || "").trim(),
      question_translations: {
        ...questionTranslations,
        [lang]: String(q.question || "").trim(),
      },
      image_url: q.imageUrl || null,
      audio_url: q.audioUrl || null,
      options: questionType === "multiple_choice" ? options : [],
      options_translations:
        questionType === "multiple_choice" ? { ...optionsTranslations, [lang]: options } : {},
      correct_index:
        questionType === "multiple_choice" ? Number(q.correctIndex || 0) : null,
      answers: questionType === "short_answer" ? Array.from(new Set([...answers, ...translatedAnswers])) : [],
      answer_match_options: {
        ...(q.ox ? { ox: q.ox } : {}),
        ...(q.answerImagePath ? { answer_image_path: q.answerImagePath } : {}),
        source_name: String(q.sourceName || "").trim(),
        ignore_case: q.ignoreCase !== false,
        ignore_spaces: Boolean(q.ignoreSpaces),
      },
      explanation: String(q.explanation || "").trim(),
      explanation_translations: q.explanation?.trim()
        ? { ...explanationTranslations, [lang]: q.explanation.trim() }
        : explanationTranslations,
      source_worldcup_id: q.sourceWorldcupId || null,
      source_candidate_id: q.sourceCandidateId
        ? String(q.sourceCandidateId)
        : null,
      auto_choices: Boolean(q.autoChoices),
      sort_order: index,
    };
  });

  if (guestMode) {
    if (!user?.id && questions.some(q => q.audioFile || q.audioUrl || q.imageFile || (!q.sourceWorldcupId && !isSavedGuestMedia(q, quizId)))) throw new Error("GUEST_SOURCE_REQUIRED");
    const { data, error } = await supabase.rpc("save_guest_quiz", {
      p_quiz_id: quizId || null,
      p_guest_nickname: guestCredentials.nickname.trim(),
      p_password: guestCredentials.password,
      p_quiz: quizPayload,
      p_questions: rows,
    });
    if (error) throw error;
    if (!data?.id) throw new Error(data?.error || "GUEST_SETUP_REQUIRED");
    clearQuizListCache();
    return data.id;
  }

  if (adminEdit && quizId) {
    const { data, error } = await supabase.rpc("admin_edit_quiz", {
      p_id: quizId, p_quiz: quizPayload,
      p_questions: rows.map((row, index) => ({ ...row, id: questions[index].savedQuestionId || null })),
    });
    if (error) throw error;
    clearQuizListCache();
    return data;
  }

  const quizQuery = quizId
    ? supabase.from("quizzes").update(quizPayload).eq("id", quizId).eq("user_id", user.id)
    : supabase.from("quizzes").insert(quizPayload);
  const { data: quiz, error: quizError } = await quizQuery
    .select("id")
    .single();

  if (quizError) throw quizError;

  rows.forEach(row => { row.quiz_id = quiz.id; });

  if (quizId) {
    const { error: deleteQuestionError } = await supabase
      .from("quiz_questions")
      .delete()
      .eq("quiz_id", quiz.id);
    if (deleteQuestionError) throw deleteQuestionError;
  }

  const { error: questionError } = await supabase
    .from("quiz_questions")
    .insert(rows);

  if (questionError && !quizId) {
    await trashContent("quiz", quiz.id);
  }
  if (questionError) throw questionError;

  clearQuizListCache();
  return quiz.id;
}

export function validQuizAudio(file) {
  return file?.size > 0 && file.size <= 2 * 1024 * 1024 &&
    (file.type === "audio/mpeg" || ((!file.type || file.type === "audio/mp3") && /\.mp3$/i.test(file.name)));
}

export async function uploadQuizAudio(file, userId) {
  if (!userId) throw new Error("LOGIN_REQUIRED");
  if (!validQuizAudio(file)) throw new Error("MP3 · ≤ 2 MB");
  const bucket = supabase.storage.from("quiz-audio");
  const path = userId + "/" + crypto.randomUUID() + ".mp3";
  const { error } = await bucket.upload(path, file, { contentType: "audio/mpeg", cacheControl: "31536000" });
  if (error) throw error;
  return bucket.getPublicUrl(path).data.publicUrl;
}

export async function uploadQuizImage(file, userId) {
  if (!userId) throw new Error("LOGIN_REQUIRED");
  if (!file) return "";
  if (!file.type?.startsWith("image/")) {
    throw new Error("이미지 파일만 업로드할 수 있습니다.");
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error("원본 이미지는 2MB 이하만 가능합니다.");
  }

  const optimizedFile = await imageCompression(file, {
    maxSizeMB: 0.9,
    maxWidthOrHeight: 1600,
    useWebWorker: true,
    fileType: "image/webp",
    initialQuality: 0.82,
  });

  const ext = "webp";
  const random =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  const path = `${userId}/${Date.now()}-${random}.${ext}`;

  const { error } = await supabase.storage
    .from("quiz-images")
    .upload(path, optimizedFile, {
      upsert: false,
      cacheControl: "31536000",
      contentType: "image/webp",
    });
  if (error) throw error;

  return supabase.storage.from("quiz-images").getPublicUrl(path).data
    .publicUrl;
}

export async function incrementQuizPlay(quizId) {
  try {
    await supabase.rpc("increment_quiz_play", { p_quiz_id: quizId });
  } catch (e) {
    console.warn("quiz play count update failed", e);
  }
}

function getQuizParticipantId() {
  const key = "onepickgame_quiz_participant";
  let value = localStorage.getItem(key);
  if (!value) {
    value = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(key, value);
  }
  return value;
}

export async function saveQuizAttempt({ quizId, attemptToken, records, language }) {
  const answers = (records || []).map((record, index) => ({
    index,
    question_id: record.question?.id || null,
    correct: Boolean(record.correct),
  }));
  const { error } = await supabase.from("quiz_attempts").upsert({
    quiz_id: quizId,
    participant_id: getQuizParticipantId(),
    attempt_token: attemptToken,
    page_language:currentActivityLanguage(language),
    answered_count: answers.length,
    correct_count: answers.filter((answer) => answer.correct).length,
    answers,
  }, { onConflict: "attempt_token", ignoreDuplicates: true });
  if (error) throw error;
}

export async function getQuizRankingStats({ quizId, answeredCount, attemptToken }) {
  const { data, error } = await supabase.rpc("get_quiz_ranking_stats", {
    p_quiz_id: quizId,
    p_answered_count: answeredCount,
    p_attempt_token: attemptToken,
  });
  if (error) throw error;
  return data || null;
}

export async function reportQuizQuestion({ quizId, questionId, issueType, detail = "", language = "en", quizTitle = "", questionText = "" }) {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!authData?.user?.id) throw new Error("LOGIN_REQUIRED");
  const supported = ["ko","en","ja","zh","es","fr","vi","de","ru","id","pt","hi","tr","th","ar","bn"];
  const lang = supported.includes(language) ? language : "en";
  const ko = lang === "ko";
  const reasons = ko
    ? {wrong_answer:"정답이 잘못됨",question_error:"문제 또는 선택지가 잘못됨",broken_media:"이미지·영상이 나오지 않음",other:"기타"}
    : {wrong_answer:"Incorrect answer",question_error:"Question or choices error",broken_media:"Image or video unavailable",other:"Other"};
  const reason = reasons[issueType] || reasons.other;
  const url = `https://www.onepickgame.com/${lang}/quiz/${encodeURIComponent(quizId)}`;
  const body = [
    `${ko ? "오류 유형" : "Issue"}: ${reason}`,
    `${ko ? "퀴즈" : "Quiz"}: ${String(quizTitle || quizId).slice(0,300)}`,
    `${ko ? "문제" : "Question"}: ${String(questionText || "").slice(0,1500)}`,
    `${ko ? "내용" : "Details"}: ${String(detail || "").trim().slice(0,500)}`,
    url,
    `quiz_id: ${quizId}`,
    `question_id: ${questionId}`,
  ].join("\n\n");
  const { error } = await supabase.from("site_suggestions").insert({
    author_id: authData.user.id,
    language: lang,
    title: `[${ko ? "퀴즈 문제 오류" : "Quiz question report"}] ${reason}`.slice(0,200),
    body,
  });
  if (error) throw error;
}


export async function getGuestQuizForEdit(quizId, nickname, password) {
  const { data, error } = await supabase.rpc("get_guest_quiz_for_edit", {
    p_quiz_id: quizId, p_guest_nickname: nickname.trim(), p_password: password,
  });
  if (error) throw error;
  if (!data?.quiz) throw new Error(data?.error || "GUEST_AUTH_FAILED");
  return data;
}



import {currentActivityLanguage} from './utils/activityLanguage';
import { deleteWorldcupGame as deleteWorldcupAndImages } from "./utils/supabaseWorldcupApi";
// src/utils.js
import { supabase } from "./utils/supabaseClient";
import { readStatsCache, writeStatsCache, invalidateStatsCache, getStatsRevision } from "./utils/statsCache";
import { largeStatsMode, readLargeStats, expandStats } from "./utils/compactWorldcupStats";
export { invalidateStatsCache } from "./utils/statsCache";

/* ======================= YouTube 유틸 ======================= */
export function getYoutubeId(url = "") {
  if (!url) return "";
  const reg =
    /(?:youtube\.com\/.*[?&]v=|youtube\.com\/(?:v|embed)\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const match = url.match(reg);
  return match ? match[1] : "";
}

export function getThumbnail(url = "") {
  const ytid = getYoutubeId(url);
  if (ytid) return `https://img.youtube.com/vi/${ytid}/mqdefault.jpg`;
  return url || "";
}

export function isValidImageUrl(url = "") {
  return /\.(jpeg|jpg|png|gif|webp|svg)$/i.test(url) && !getYoutubeId(url);
}

export function getYoutubeEmbed(url = "") {
  const ytid = getYoutubeId(url);
  if (ytid) return `https://www.youtube.com/embed/${ytid}?autoplay=0&mute=1`;
  return "";
}

/* ================= Recent Worldcups (localStorage) ================= */
export function pushRecentWorldcup(id) {
  if (!id || typeof window === "undefined") return;

  try {
    const KEY = "onepickgame_recentWorldcups";
    const arr = JSON.parse(localStorage.getItem(KEY) || "[]");

    const next = [
      id,
      ...arr.filter((x) => String(x) !== String(id)),
    ].slice(0, 30);

    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
}

/* ===================== Guest / User ID ===================== */
export function getOrCreateGuestId() {
  let guestId = localStorage.getItem("guest_id");

  if (!guestId) {
    guestId =
      crypto.randomUUID?.() ||
      Math.random().toString(36).slice(2) + Date.now();

    localStorage.setItem("guest_id", guestId);
  }

  return guestId;
}

export async function getUserOrGuestId() {
  const { data } = await supabase.auth.getUser();

  if (data?.user?.id) {
    return {
      user_id: data.user.id,
      guest_id: null,
    };
  }

  return {
    user_id: null,
    guest_id: getOrCreateGuestId(),
  };
}

/* ===================== Worldcup CRUD ===================== */
export async function getWorldcupGames() {
  const { data, error } = await supabase
    .from("worldcups")
    .select("*").is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data;
}

export async function getWorldcupGame(id) {
  const { data, error } = await supabase
    .from("worldcups")
    .select("*").is("deleted_at", null)
    .eq("id", id)
    .single();

  if (error) throw error;
  return data;
}

export async function addWorldcupGame(cup) {
  const { data, error } = await supabase
    .from("worldcups")
    .insert([cup])
    .select("id")
    .single();

  if (error) throw error;
  return data.id;
}

export async function updateWorldcupGame(id, updates) {
  const { error } = await supabase
    .from("worldcups")
    .update(updates)
    .eq("id", id);

  if (error) throw error;
  return true;
}

export async function deleteWorldcupGame(id) {
  await deleteWorldcupAndImages(id);
  return true;
}

/* ================ winner_logs / stats ================ */
export async function deleteOldWinnerLogAndStats(cup_id) {
  const { user_id, guest_id } = await getUserOrGuestId();

  let deleteQuery = supabase
    .from("winner_logs")
    .delete()
    .eq("cup_id", cup_id);

  if (user_id) {
    deleteQuery = deleteQuery.eq("user_id", user_id);
  }

  if (guest_id) {
    deleteQuery = deleteQuery.eq("guest_id", guest_id);
  }

  await deleteQuery;

  let statsDelete = supabase
    .from("winner_stats")
    .delete()
    .eq("cup_id", cup_id);

  if (user_id) {
    statsDelete = statsDelete.eq("user_id", user_id);
  }

  if (guest_id) {
    statsDelete = statsDelete.eq("guest_id", guest_id);
  }

  await statsDelete;
  invalidateStatsCache(cup_id);
}

// The database expands untouched candidates to preserve total_games.
export async function saveWorldcupResult(cupId, winnerId, language, stats) {
  const {user_id, guest_id} = await getUserOrGuestId();
  const played = stats.filter(s => s.match_count || s.match_wins || s.win_count)
    .map(s => ({id: s.candidate_id, w: s.match_wins, m: s.match_count}));
  const args = {
    p_cup_id: cupId, p_winner_id: winnerId, p_guest_id: guest_id,
    p_language: currentActivityLanguage(language), p_stats: played,
  };
  // A statement timeout rolls the transaction back. Never replay a write
  // after a network error or an unknown response, or under a different account.
  let {data, error} = await supabase.rpc("save_worldcup_result_v1", args);
  if (error?.code === '57014' && /statement timeout/i.test(error.message || '')) {
    await new Promise(resolve => setTimeout(resolve, 400));
    const current = await getUserOrGuestId();
    if (current.user_id === user_id && current.guest_id === guest_id) {
      ({data, error} = await supabase.rpc("save_worldcup_result_v1", args));
    }
  }
  if (error) throw error;
  if (!Number.isInteger(data) || data < 1) throw Error('Result not confirmed');
}

export async function insertWinnerLog(cup_id, winner_id = null, language) {
  const { user_id, guest_id } = await getUserOrGuestId();

  const { error } = await supabase
    .from("winner_logs")
    .insert([
      {
        user_id,
        guest_id,
        cup_id,
        winner_id,
        page_language:currentActivityLanguage(language),
      },
    ]);

  if (error) {
    if (
      error.code === "23505" ||
      error.message?.includes("duplicate")
    ) {
      return false;
    }

    return false;
  }

  return true;
}
export async function upsertMyWinnerStat({
  cup_id,
  candidate_id,
  win_count = 0,
  match_wins = 0,
  total_games = 0,
  name = "",
  image = "",
  match_count = 0,
}) {
  const { user_id, guest_id } = await getUserOrGuestId();

  const payload = {
    cup_id,
    candidate_id,
    win_count,
    match_wins,
    total_games,
    name,
    image,
    match_count,
    user_id,
    guest_id,
  };

  const { data, error } = await supabase
    .from("winner_stats")
    .upsert([payload], {
      onConflict: [
        "user_id",
        "guest_id",
        "cup_id",
        "candidate_id",
      ],
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function upsertMyWinnerStat_parallel(
  statsArr,
  cup_id
) {
  const { user_id, guest_id } = await getUserOrGuestId();

  const rows = statsArr.map((stat) => ({
    ...stat,
    cup_id,
    user_id,
    guest_id,
  }));

  const { error } = await supabase
    .from("winner_stats")
    .upsert(rows, {
      onConflict: [
        "user_id",
        "guest_id",
        "cup_id",
        "candidate_id",
      ],
    });

  if (error) throw error;
}

export async function getMyWinnerStats({ cup_id } = {}) {
  const { user_id, guest_id } = await getUserOrGuestId();

  let query = supabase
    .from("winner_stats")
    .select("*");

  if (user_id) {
    query = query.eq("user_id", user_id);
  }

  if (guest_id) {
    query = query.eq("guest_id", guest_id);
  }

  if (cup_id) {
    query = query.eq("cup_id", cup_id);
  }

  const { data, error } = await query.order(
    "created_at",
    { ascending: false }
  );

  if (error) throw error;
  return data;
}

/* ================== 통계 가져오기 (RPC + 캐시) ================== */
/**
 * Supabase Database Function(get_winner_stats)에서 통계를 집계해 가져옵니다.
 * - 전체 winner_stats 행을 브라우저로 내려받지 않습니다.
 * - 기간 필터(All / 최근 N일 / 사용자 지정 기간)를 지원합니다.
 * - 5분 TTL 캐시(sessionStorage만 사용, 용량·개수 제한)
 */
const statsRequests = new Map();

export async function fetchWinnerStatsFromDB(
  cup_id,
  since = null,
  candidates = null
) {
  if (!cup_id) return [];

  const isCustomRange =
    since &&
    typeof since === "object" &&
    typeof since.from === "string" &&
    typeof since.to === "string";

  const sinceKey = isCustomRange
    ? `from:${since.from}|to:${since.to}`
    : typeof since === "string"
    ? `since:${since}`
    : "all";


  const mode = largeStatsMode(candidates);
  const variant = mode ? `${mode}-v1:` : "";
  const cacheKey = `onepick_winner_stats_v1:${cup_id}:by-email:${variant}${sinceKey}`;
  // Share and cache only the numeric tuples for complete large rosters.
  // Resolve names and images from the caller's current roster, even on hits.
  const display = value => mode ? expandStats(value, mode, candidates) : value;
  const cached = readStatsCache(cacheKey);
  if (Array.isArray(cached)) {
    try { return display(cached); } catch { /* Replace a malformed snapshot. */ }
  }
  const revision = getStatsRevision(cup_id);
  const existing = statsRequests.get(cacheKey);
  if (existing?.revision === revision) return display(await existing.request);

  const args = {
    p_cup_id: cup_id,
    p_from: isCustomRange ? since.from : typeof since === "string" ? since : null,
    p_to: isCustomRange ? since.to : null,
  };
  const request = mode ? readLargeStats(supabase, args, mode) : readWinnerStats(args);
  statsRequests.set(cacheKey, { revision, request });
  try {
    const data = await request;
    const result = display(data);
    if (getStatsRevision(cup_id) === revision) writeStatsCache(cacheKey, data);
    return result;
  } finally {
    if (statsRequests.get(cacheKey)?.request === request) statsRequests.delete(cacheKey);
  }
}

async function readWinnerStats(args) {
  const { data, error } = await supabase.rpc("get_winner_stats", args);
  if (error) throw error;
  return (data || []).map((row) => ({
    ...row,
    win_count: Number(row.win_count || 0),
    match_wins: Number(row.match_wins || 0),
    match_count: Number(row.match_count || 0),
    total_games: Number(row.total_games || 0),
    user_win_count: Number(
      row.user_win_count || 0
    ),
    user_match_wins: Number(
      row.user_match_wins || 0
    ),
    user_match_count: Number(
      row.user_match_count || 0
    ),
    user_total_games: Number(
      row.user_total_games || 0
    ),
  }));
}
/* ================ 계산 함수 ================ */
export function calcStatsFromMatchHistory(
  candidates,
  winner,
  matchHistory
) {
  const statsMap = {};

  candidates.forEach((c) => {
    statsMap[c.id] = {
      candidate_id: c.id,
      name: c.name,
      image: c.image,
      win_count: 0,
      match_wins: 0,
      match_count: 0,
      total_games: 0,
    };
  });

  if (!Array.isArray(matchHistory)) {
    matchHistory = [];
  }

  matchHistory.forEach(
    ({ c1, c2, winner: w }) => {
      if (c1) {
        statsMap[c1.id].match_count++;
      }

      if (c2) {
        statsMap[c2.id].match_count++;
      }

      if (w) {
        statsMap[w.id].match_wins++;
      }
    }
  );

  if (winner) {
    statsMap[winner.id].win_count = 1;
    statsMap[winner.id].total_games = 1;

    Object.keys(statsMap).forEach((id) => {
      if (id !== winner.id) {
        statsMap[id].total_games = 1;
      }
    });
  }

  return Object.values(statsMap);
}

export function getMostWinnerFromDB(
  statsArr,
  cupData
) {
  if (!statsArr || !Array.isArray(statsArr)) {
    return null;
  }

  let maxWin = -1;
  let mostWinner = null;

  for (const stat of statsArr) {
    if ((stat.win_count || 0) > maxWin) {
      maxWin = stat.win_count || 0;

      mostWinner = cupData.find(
        (c) =>
          String(c.id) ===
          String(stat.candidate_id)
      );
    }
  }

  return mostWinner;
}

/* ===== 호환성 별칭 ===== */
export const fetchWinnerStatsFast =
  fetchWinnerStatsFromDB;

export const fetchWinnerStatsFromDB_SLOW =
  fetchWinnerStatsFromDB;

/* ================= Head-to-head stats ================= */

/**
 * 현재 두 후보의 누적 상대전적을 가져옵니다.
 * RPC가 없거나 오류가 나면 호출부에서 UI만 0전적으로 처리할 수 있도록 예외를 전달합니다.
 */
export async function fetchHeadToHead(
  cup_id,
  candidate1_id,
  candidate2_id
) {
  if (
    !cup_id ||
    candidate1_id === null ||
    candidate1_id === undefined ||
    candidate2_id === null ||
    candidate2_id === undefined
  ) {
    return {
      candidate1_wins: 0,
      candidate2_wins: 0,
      total_matches: 0,
    };
  }

  const { data, error } = await supabase.rpc(
    "get_worldcup_head_to_head",
    {
      p_cup_id: String(cup_id),
      p_candidate_1: String(candidate1_id),
      p_candidate_2: String(candidate2_id),
    }
  );

  if (error) throw error;

  const row = Array.isArray(data)
    ? data[0]
    : data;

  return {
    candidate1_wins: Number(
      row?.candidate1_wins || 0
    ),
    candidate2_wins: Number(
      row?.candidate2_wins || 0
    ),
    total_matches: Number(
      row?.total_matches || 0
    ),
  };
}

/**
 * 플레이 도중 DB를 건드리지 않고, 월드컵이 정상 종료된 뒤
 * 최종 matchHistory를 한 번에 RPC로 넘겨 상대전적을 누적합니다.
 */
export async function saveHeadToHeadStats(
  cup_id,
  matchHistory = []
) {
  if (
    !cup_id ||
    !Array.isArray(matchHistory)
  ) {
    return false;
  }

  const matches = matchHistory
    .map(({ c1, c2, winner }) => {
      if (
        c1?.id === null ||
        c1?.id === undefined ||
        c2?.id === null ||
        c2?.id === undefined ||
        winner?.id === null ||
        winner?.id === undefined
      ) {
        return null;
      }

      return {
        candidate_1_id: String(c1.id),
        candidate_2_id: String(c2.id),
        winner_id: String(winner.id),
      };
    })
    .filter(Boolean);

  if (matches.length === 0) {
    return true;
  }

  const { error } = await supabase.rpc(
    "record_worldcup_head_to_head",
    {
      p_cup_id: String(cup_id),
      p_matches: matches,
    }
  );

  if (error) throw error;

  return true;
}

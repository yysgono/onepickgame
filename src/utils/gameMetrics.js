import { supabase } from './supabaseClient';

let enabled = true;

// Only the same attempt shares an id. No game id, query or visitor id is sent.
function send(metric, completed) {
  if (!enabled || !metric) return;
  const { id, kind, round, returning } = metric;
  Promise.resolve().then(() => supabase.rpc('record_game_metric_v5', {
    p_id: id, p_kind: kind, p_round: round, p_completed: completed, p_returning: returning
  })).then(({error}) => {
    if (error?.code === 'PGRST202' || error?.code === '42883') enabled = false;
  }).catch(() => {
    // A statistics outage must never block a game or a download.
  });
}

function replayOnLaterDay(kind, contentId) {
  if (!contentId) return false;
  try {
    const key = 'opg:play-days:' + kind;
    const today = Math.floor((Date.now() + 9 * 3600000) / 86400000);
    const days = JSON.parse(localStorage.getItem(key) || '[]');
    const recent = days.filter(item => item.day >= today - 30 && item.day <= today);
    const previous = recent.find(item => item.id === contentId);
    if (previous?.day === today) return false;
    const updated = [{id: contentId, day: today}, ...recent.filter(item => item.id !== contentId)];
    localStorage.setItem(key, JSON.stringify(updated.slice(0, 100)));
    return Boolean(previous);
  } catch {
    return false;
  }
}

export function startMetric(kind, contentId, round = 0) {
  if (!enabled || typeof window === 'undefined' || typeof window.crypto?.randomUUID !== 'function') return null;
  const metric = {
    id: window.crypto.randomUUID(), kind, round,
    returning: replayOnLaterDay(kind, contentId)
  };
  send(metric, false);
  return metric;
}

export function finishMetric(metric) {
  if (!metric || metric.finished) return;
  metric.finished = true;
  send(metric, true);
}

// Only a fixed placement and action leave the browser. No player or quiz identifiers.
export function quizReferral(placement, action) {
  if (!['cup_setup','cup_result','quiz_setup','quiz_result','recent'].includes(placement)) return;
  Promise.resolve().then(() => supabase.rpc('count_quiz_referral_v1', {
    p_placement: placement, p_action: action
  })).catch(() => {});
}

export function countAction(kind) {
  startMetric(kind);
}

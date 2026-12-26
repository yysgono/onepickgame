import { supabase } from './supabaseClient';
import { rankingKey, searchTerm } from '../seo/homeSearchTerms';

const cooldown = 30 * 60 * 1000;
const pending = new Set();

export async function recordSearch(value, lang, game) {
  const query = searchTerm(value).toLowerCase();
  if (!query) return;
  const scope = game ? game + '_' : '';
  const key = 'onepick_search_' + scope + lang + '_' + encodeURIComponent(rankingKey(query, lang));
  if (pending.has(key)) return;
  try {
    if (Date.now() - Number(localStorage.getItem(key) || 0) < cooldown) return;
    pending.add(key);
    const params = {p_query: query, p_language: lang};
    // The original home RPC only supports the first 16 locales.
    const scoped = game || ['it', 'pl', 'nl', 'cs'].includes(lang);
    const {error} = scoped
      ? await supabase.rpc('record_game_search', {...params, p_game: game || 'home'})
      : await supabase.rpc('record_search', params);
    if (!error) localStorage.setItem(key, String(Date.now()));
  } catch {
    // Searches continue even when storage or statistics are unavailable.
  } finally {
    pending.delete(key);
  }
}

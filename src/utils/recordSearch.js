import { supabase } from './supabaseClient';
import { searchTerm } from '../seo/homeSearchTerms';

const cooldown = 30 * 60 * 1000;
const pending = new Set();

export async function recordSearch(value, lang) {
  const query = searchTerm(value).toLowerCase();
  if (!query) return;
  const key = 'onepick_search_' + lang + '_' + encodeURIComponent(query);
  if (pending.has(key)) return;
  try {
    if (Date.now() - Number(localStorage.getItem(key) || 0) < cooldown) return;
    pending.add(key);
    const {error} = await supabase.rpc('record_search', {p_query: query, p_language: lang});
    if (!error) localStorage.setItem(key, String(Date.now()));
  } catch {
    // Searches continue even when storage or statistics are unavailable.
  } finally {
    pending.delete(key);
  }
}

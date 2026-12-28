import { supabase } from './supabaseClient';
import { contentRevision } from './contentTrashApi';
import { PRIMARY_HOME_ROWS } from './worldcupHomePager';

export function homeCardLayout(vw) {
  const mobile = vw < 600;
  const width = mobile ? Math.max(1, Math.min(360, vw - 32)) : 504;
  const gap = mobile ? 7 : 13;
  const size = Math.max(1, Math.ceil(Math.max(width, vw - (mobile ? 84 : 152)) / (width + gap)));
  return { width, gap, size };
}

async function readFirstPage(size, signal) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timer = setTimeout(cancel, 1800);
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    const response = await fetch('/api/worldcup-first/' + size, {
      // Match the anonymous preload's same-origin credentials mode.
      credentials: 'same-origin', signal: controller.signal,
    });
    if (!response.ok) return null;
    const page = await response.json();
    if (!page?.totals || !Array.isArray(page.activity?.created)) return null;
    for (const key of PRIMARY_HOME_ROWS) {
      const row = page.rows?.[key];
      if (row?.offset !== 0 || !Array.isArray(row.items) || !Number.isFinite(row.total) ||
          row.items.length !== Math.min(size, row.total) ||
          row.items.some(item => !item?.id || !Array.isArray(item.data))) return null;
    }
    return page;
  } catch {
    // Preserve the existing RPC on older deployments, timeouts and invalid data.
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

// Single use, for a direct visit. Start in parallel with the translation bundle.
let initial;
export function warmWorldcupHome(vw) {
  const { size } = homeCardLayout(vw);
  if (size > 6 || contentRevision('worldcup')) return;
  const entry = { size, request: readFirstPage(size) };
  initial = entry;
  setTimeout(() => { if (initial === entry) initial = undefined; }, 5000);
}

export async function fetchWorldcupHomeRows({ requests, search, creator, includeActivity, signal, publicFirst }) {
  const size = requests?.[0]?.limit;
  if (!search && !creator && includeActivity && !contentRevision('worldcup') &&
      Number.isInteger(size) && size > 0 && size <= 6 &&
      requests.length === PRIMARY_HOME_ROWS.length &&
      requests.every((r, i) => r.key === PRIMARY_HOME_ROWS[i] && r.offset === 0 &&
        r.sort === 'popular' && r.limit === size)) {
    // The HTTP endpoint always reads as anonymous. Scope this single entry
    // to the mounted query and its retry cycle, never to the whole document.
    let entry = publicFirst?.entry;
    if (entry?.size !== size || entry.until <= Date.now()) {
      const ready = initial;
      initial = undefined;
      // A shared read has its own 1.8s timeout. Disposing the old account's
      // pager must not cancel a read still needed by the replacement pager.
      const request = ready?.size === size ? ready.request : readFirstPage(size, publicFirst ? undefined : signal);
      entry = {size, request, until: Date.now() + 5000};
      if (publicFirst) publicFirst.entry = entry;
    }
    const data = await entry.request;
    if (!data && publicFirst?.entry === entry) publicFirst.entry = undefined;
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (data) return data;
  }
  let query = supabase.rpc('get_worldcup_home_rows', {
    p_requests: requests,
    p_search: String(search || ''),
    p_creator: String(creator || ''),
    p_include_activity: Boolean(includeActivity),
  });
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function fetchWorldcupRelatedCards(id) {
  const { data, error } = await supabase.rpc('get_worldcup_related_cards', { p_id: id });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

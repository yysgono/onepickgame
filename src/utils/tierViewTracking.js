import {shouldRecordView} from './viewAudience';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const LIMIT = 128;
const stores = new WeakMap();

function parseCount(value) {
  const count = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return Number.isSafeInteger(count) && count > 0 ? count : null;
}

function applyTierViewCount(current, id, value) {
  const count = parseCount(value);
  if (count === null || !current?.id || current.id.toLowerCase() !== id.toLowerCase()) return current;
  // The request may finish after a newer read or another visitor's increment.
  return count > (parseCount(current.view_count) || 0) ? {...current, view_count: count} : current;
}

async function increment(client, id) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const {data, error} = await client.rpc('increment_tier_list_view', {p_tier_list_id: id});
      if (error) throw error;
      return parseCount(data);
    } catch (error) {
      // Only this explicit PostgreSQL cancellation confirms the write was rolled back.
      if (attempt || error?.code !== '57014' || !/statement timeout/i.test(error.message || '')) return null;
      await new Promise(resolve => setTimeout(resolve, 150 + Math.floor(Math.random() * 150)));
    }
  }
  return null;
}

async function logView(client, id, language) {
  try {
    const {error} = await client.from('tier_list_play_logs').insert({tier_list_id: id, page_language: language});
    if (error) throw error;
  } catch (error) {
    // A lost response doesn't prove the insert failed. Never replay this log.
    console.warn('Failed to record tier list view log', error?.code || 'network');
  }
}

function recordTierView(client, rawId, language) {
  if (!UUID.test(rawId || '') || !shouldRecordView()) return Promise.resolve(null);
  const id = rawId.toLowerCase();
  const key = 'onepick_tier_viewed_' + id;
  let storage;
  try { storage = sessionStorage; } catch {}
  const owner = storage || client;
  let store = stores.get(owner);
  if (!store) {
    store = {pending: new Map(), recent: new Map()};
    stores.set(owner, store);
  }
  if (store.pending.has(id)) return store.pending.get(id);
  if (store.recent.has(id)) return Promise.resolve(store.recent.get(id));
  try {
    if (storage?.getItem(key) || (rawId !== id && storage?.getItem('onepick_tier_viewed_' + rawId))) {
      return Promise.resolve(null);
    }
  } catch {}
  if (store.pending.size >= LIMIT) return Promise.resolve(null);

  // Preserve the old per-tab key. Reserve it before either write so a reload
  // during an ambiguous response cannot replay the counter or the play log.
  try { storage?.setItem(key, 'pending'); } catch {}
  const request = Promise.resolve().then(() => {
    void logView(client, id, language);
    return increment(client, id);
  }).then(count => {
    try { storage?.setItem(key, count === null ? 'attempted' : '1'); } catch {}
    store.recent.set(id, count);
    if (store.recent.size > LIMIT) store.recent.delete(store.recent.keys().next().value);
    return count;
  }).finally(() => store.pending.delete(id));
  store.pending.set(id, request);
  return request;
}

export {recordTierView, applyTierViewCount};

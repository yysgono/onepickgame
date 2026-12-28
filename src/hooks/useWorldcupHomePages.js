import {subscribeContentChanges} from "../utils/contentTrashApi";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWorldcupHomePager, HOME_ROW_KEYS, PRIMARY_HOME_ROWS } from '../utils/worldcupHomePager';
import { fetchWorldcupHomeRows } from '../utils/worldcupHomeApi';

const EMPTY = { rows: {}, totals: {}, activity: { created: [], played: [] }, loading: false, error: null };
export default function useWorldcupHomePages({ enabled, search, creator, sorts, pageSize, includeDeferred, includeActivity, searchScope }) {
  const [state, setState] = useState(() => ({ ...EMPTY, loading: Boolean(enabled) }));
  const [retryTick, setRetryTick] = useState(0);
  const pagerRef = useRef(null);
  useEffect(()=>subscribeContentChanges("worldcup",()=>setRetryTick(v=>v+1)),[]);
  // Cache only this mounted visitor's successful first pages. Drop on account,
  // language, retry or content changes, and never reuse creator-filtered data.
  const scope = JSON.stringify([enabled, searchScope, retryTick]);
  const cache = useMemo(() => ({ scope, pages: new Map() }), [scope]).pages;
  const latest = useRef(null);
  latest.current = { includeDeferred, includeActivity, pageSize };
  const queryKey = JSON.stringify([search, creator, sorts]);
  // Session resolution resets the scoped pager. Its anonymous first response
  // alone may survive that transition, never a fallback RPC or a search.
  const publicFirst = useMemo(() => ({enabled, queryKey, retryTick}), [enabled, queryKey, retryTick]);
  useEffect(() => {
    if (!enabled) { setState(EMPTY); return undefined; }
    const [querySearch, queryCreator, querySorts] = JSON.parse(queryKey);
    const querySize = latest.current.pageSize;
    const canReuse = Boolean(querySearch && !queryCreator && !latest.current.includeActivity);
    const key = JSON.stringify([queryKey,querySize]);
    const saved = canReuse && cache.get(key);
    const hit = saved && saved.until > Date.now();
    const fetchRows = async params => {
      const [row] = params.requests;
      if (!querySearch && !queryCreator) return fetchWorldcupHomeRows({...params, publicFirst});
      if (!canReuse || params.includeActivity || params.requests.length !== 1 ||
          row.key !== 'search' || row.offset !== 0 || row.limit !== querySize) return fetchWorldcupHomeRows(params);
      if (hit) return saved.page;
      const page = await fetchWorldcupHomeRows(params);
      const result = page?.rows?.search;
      if (!params.signal.aborted && result?.offset === 0 && Number.isInteger(result.total) &&
          result.total > 0 && page.totals?.search === result.total && Array.isArray(result.items) &&
          result.items.length === Math.min(querySize,result.total) && result.items.every(item=>item?.id)) {
        if (cache.size >= 6) cache.delete(cache.keys().next().value);
        cache.set(key, {page,until:Date.now()+30000});
      }
      return page;
    };
    const update = next => setState(previous => {
      // Keep the last search in place while typing, never across scope changes.
      if (canReuse && next.loading && !next.rows.search && previous.scope === cache && previous.rows.search?.items.length) {
        return {...previous, loading:true, replacing:true, error:null};
      }
      return {...next, scope:canReuse ? cache : null};
    });
    update({...EMPTY, loading:true});
    const pager = createWorldcupHomePager({ fetchRows, search: querySearch, creator: queryCreator, sorts: querySorts, pageSize: querySize, onChange: update });
    pagerRef.current = pager;
    const timer = setTimeout(() => {
      const config = latest.current;
      pager.ensureRows(querySearch ? ['search'] : config.includeDeferred ? HOME_ROW_KEYS : PRIMARY_HOME_ROWS, config.includeActivity);
    }, querySearch && !hit ? 250 : 0);
    return () => { clearTimeout(timer); pager.dispose(); if (pagerRef.current === pager) pagerRef.current = null; };
  }, [enabled, queryKey, cache, publicFirst]);
  useEffect(() => {
    if (enabled && includeDeferred && !search) pagerRef.current?.ensureRows(HOME_ROW_KEYS, includeActivity);
  }, [enabled, search, includeDeferred, includeActivity]);
  // A viewport change must not dispose the pager or clear loaded / expanded rows.
  useEffect(() => {
    if (!enabled) return undefined;
    const pager = pagerRef.current;
    if (!pager) return undefined;
    pager.setPageSize(pageSize);
    const timer = setTimeout(async () => {
      if (pagerRef.current !== pager || pager.snapshot().error) return;
      const config = latest.current;
      const keys = search ? ['search'] : config.includeDeferred ? HOME_ROW_KEYS : PRIMARY_HOME_ROWS;
      if (keys.some(key => !pager.snapshot().rows[key]) &&
          !await pager.ensureRows(keys, config.includeActivity)) return;
      if (pagerRef.current !== pager) return;
      await Promise.all(keys.filter(key => key !== 'etc').map(key => pager.loadMore(key, pageSize)));
    }, 250);
    return () => clearTimeout(timer);
  }, [enabled, search, queryKey, pageSize, cache]);
  const loadMore = useCallback((key, desired) => pagerRef.current?.loadMore(key, desired) || Promise.resolve(false), []);
  const retry = useCallback(() => setRetryTick(value => value + 1), []);
  // Keep the same list identity until actual page data changes. Thumbnail state and
  // resize renders must not restart consumers' effects with an identical new array.
  const cups = useMemo(() => [...new Map(Object.values(state.rows).flatMap(row => row.items).map(cup => [String(cup.id), cup])).values()], [state.rows]);
  return { rows:state.rows, totals:state.totals, activity:state.activity, loading:state.loading, error:state.error, replacing:state.replacing, cups, loadMore, retry };
}

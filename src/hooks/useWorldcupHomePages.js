import {subscribeContentChanges} from "../utils/contentTrashApi";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWorldcupHomePager, HOME_ROW_KEYS, PRIMARY_HOME_ROWS } from '../utils/worldcupHomePager';
import { fetchWorldcupHomeRows } from '../utils/worldcupHomeApi';

const EMPTY = { rows: {}, totals: {}, activity: { created: [], played: [] }, loading: false, error: null };
export default function useWorldcupHomePages({ enabled, search, creator, sorts, pageSize, includeDeferred, includeActivity }) {
  const [state, setState] = useState(() => ({ ...EMPTY, loading: Boolean(enabled) }));
  const [retryTick, setRetryTick] = useState(0);
  const pagerRef = useRef(null);
  useEffect(()=>subscribeContentChanges("worldcup",()=>setRetryTick(v=>v+1)),[]);
  const latest = useRef(null);
  latest.current = { includeDeferred, includeActivity, pageSize };
  const queryKey = JSON.stringify([search, creator, sorts]);
  useEffect(() => {
    if (!enabled) { setState(EMPTY); return undefined; }
    setState({ ...EMPTY, loading: true });
    const [querySearch, queryCreator, querySorts] = JSON.parse(queryKey);
    const querySize = latest.current.pageSize;
    const pager = createWorldcupHomePager({ fetchRows: fetchWorldcupHomeRows, search: querySearch, creator: queryCreator, sorts: querySorts, pageSize: querySize, onChange: setState });
    pagerRef.current = pager;
    const timer = setTimeout(() => {
      const config = latest.current;
      pager.ensureRows(querySearch ? ['search'] : config.includeDeferred ? HOME_ROW_KEYS : PRIMARY_HOME_ROWS, config.includeActivity);
    }, querySearch ? 250 : 0);
    return () => { clearTimeout(timer); pager.dispose(); if (pagerRef.current === pager) pagerRef.current = null; };
  }, [enabled, queryKey, retryTick]);
  useEffect(() => {
    if (enabled && includeDeferred) pagerRef.current?.ensureRows(search ? ['search'] : HOME_ROW_KEYS, includeActivity);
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
  }, [enabled, search, queryKey, pageSize, retryTick]);
  const loadMore = useCallback((key, desired) => pagerRef.current?.loadMore(key, desired) || Promise.resolve(false), []);
  const retry = useCallback(() => setRetryTick(value => value + 1), []);
  // Keep the same list identity until actual page data changes. Thumbnail state and
  // resize renders must not restart consumers' effects with an identical new array.
  const cups = useMemo(() => [...new Map(Object.values(state.rows).flatMap(row => row.items).map(cup => [String(cup.id), cup])).values()], [state.rows]);
  return { ...state, cups, loadMore, retry };
}

import React, { memo, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WorldcupDirectory from './WorldcupDirectory';
import copy from '../seo/platformHomeCopy.json';
import { PREVIEW_SIZE, PAGE_SIZE } from '../seo/worldcupDirectory';
import './WorldcupDirectory.css';

// Avoid another request on first render and on a quick return to a sort
// order. Bound both the lifetime and the number of public pages kept here.
const pages = new Map();
function keep(key, data) {
  pages.delete(key);
  pages.set(key, {data, until: Date.now() + 300000});
  if (pages.size > 6) pages.delete(pages.keys().next().value);
}
function matches(data, lang, page, preview, sort, topic) {
  return data?.lang === lang && data.page === page && data.preview === preview &&
    data.sort === sort && data.topic === topic && Array.isArray(data.items) && data.items.length > 0 &&
    data.items.length <= (preview ? PREVIEW_SIZE : PAGE_SIZE);
}
function cachedDirectory(key) {
  const cached = pages.get(key);
  if (cached && cached.until > Date.now()) return cached.data;
  return null;
}
function pageKey({lang, preview, sort, page, topic}) {
  return [lang, topic || '', preview ? 'preview' : sort, page].join(':');
}

// The server includes the public slice in this document. Register it once,
// so returning after the TTL cannot repopulate the cache with stale HTML.
if (typeof document !== 'undefined') {
  try {
    const initial = JSON.parse(document.getElementById('worldcup-directory-data')?.textContent || 'null');
    if (initial && matches(initial, initial.lang, initial.page, initial.preview, initial.sort, initial.topic)) {
      keep(pageKey(initial), initial);
    }
  } catch { /* Missing or incomplete snapshots are fetched on demand. */ }
}

function WorldcupDirectoryPanel({lang, page, visible = true, preview = false, sort = 'popular', topic}) {
  if (!visible) return null;
  const key = pageKey({lang, page, preview, sort, topic});
  return <DirectoryView key={key} cacheKey={key} lang={lang} page={page} preview={preview} sort={sort} topic={topic}/>;
}

function DirectoryView({cacheKey, lang, page, preview, sort, topic}) {
  const [data, setData] = useState(() => cachedDirectory(cacheKey));
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (data) return;
    const controller = new AbortController();
    setFailed(false);
    const params = new URLSearchParams({lang});
    if (!preview) params.set('page',page);
    if (topic) params.set('topic',topic);
    if (sort === 'latest') params.set('sort',sort);
    fetch('/api/worldcup-directory?' + params, {signal: controller.signal})
      .then(response => {
        if (!response.ok) throw Error('DIRECTORY_UNAVAILABLE');
        return response.json();
      })
      .then(result => {
        if (!matches(result,lang,page,preview,sort,topic)) throw Error('INVALID_DIRECTORY');
        if (controller.signal.aborted) return;
        keep(cacheKey,result);
        setData(result);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [lang, page, preview, sort, topic, cacheKey, data, retry]);

  if (data) return <WorldcupDirectory directory={data} Link={Link}/>;
  if (failed) return <button type="button" onClick={() => setRetry(n => n + 1)}>{copy[lang].retry}</button>;
  return <p role="status">{copy[lang].loading}</p>;
}
export default memo(WorldcupDirectoryPanel);

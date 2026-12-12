import React, { memo, useEffect, useState } from 'react';
import WorldcupDirectory from './WorldcupDirectory';
import copy from '../seo/platformHomeCopy.json';
import './WorldcupDirectory.css';

function initialDirectory(lang, page) {
  try {
    const data = JSON.parse(document.getElementById('worldcup-directory-data')?.textContent || 'null');
    if (data?.lang === lang && data.page === page && Array.isArray(data.items) && data.items.length) return data;
  } catch {
    // Fetch the public page if the cached HTML was incomplete.
  }
  return null;
}

function WorldcupDirectoryPanel({lang, page, visible = true}) {
  const [data, setData] = useState(() => initialDirectory(lang, page));
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const current = data?.lang === lang && data.page === page ? data : null;

  useEffect(() => {
    if (!visible || current) return;
    const controller = new AbortController();
    setFailed(false);
    fetch('/api/worldcup-directory?lang=' + lang + '&page=' + page, {signal: controller.signal})
      .then(response => {
        if (!response.ok) throw Error('DIRECTORY_UNAVAILABLE');
        return response.json();
      })
      .then(result => {
        if (result?.lang !== lang || result.page !== page || !Array.isArray(result.items) || !result.items.length) {
          throw Error('INVALID_DIRECTORY');
        }
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [lang, page, visible, current, retry]);

  if (!visible) return null;
  if (current) return <WorldcupDirectory directory={current}/>;
  if (failed) return <button type="button" onClick={() => setRetry(n => n + 1)}>{copy[lang].retry}</button>;
  return <p role="status">{copy[lang].loading}</p>;
}

export default memo(WorldcupDirectoryPanel);

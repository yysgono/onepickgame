import {useEffect, useRef, useState} from 'react';
import {supabase} from '../../utils/supabaseClient';
import {readListing} from './templateListing';

function bootstrap(category, page) {
  try {
    const data = JSON.parse(document.getElementById('top-nine-list-data')?.textContent || 'null');
    if (data?.category === category && data.page === page && Array.isArray(data.templates)) return data;
  } catch {
    // Fetch the same public list if the initial HTML was incomplete.
  }
  return null;
}

export default function useTemplateListing(category, page, enabled) {
  const [listing, setListing] = useState(() => enabled ? bootstrap(category, page) : null);
  const [retry, setRetry] = useState(0);
  const controller = useRef(null);
  const current = listing?.category === category && listing.page === page ? listing : null;
  const initial = useRef(current);

  useEffect(() => {
    if (!enabled) {
      initial.current = null;
      return;
    }
    if (initial.current && initial.current.category === category && initial.current.page === page && !retry) return;
    initial.current = null;
    const request = new AbortController();
    controller.current = request;
    setListing(previous => previous?.category === category && previous.page === page
      ? {...previous, loading: true, error: false} : null);
    readListing(supabase, category, page, request.signal).then(result => {
      if (!request.signal.aborted) setListing({...result, category, page});
    }).catch(() => {
      if (!request.signal.aborted) setListing(previous => ({
        ...(previous || {category, page, templates: []}), loading: false, error: true
      }));
    });
    return () => request.abort();
  }, [category, page, enabled, retry]);

  useEffect(() => () => controller.current?.abort(), [category, page, enabled]);

  const nextPage = (current?.lastPage || page) + 1;
  async function more(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!current?.hasNext || current.loading) return;
    const request = new AbortController();
    controller.current = request;
    setListing({...current, loading: true, error: false});
    try {
      const result = await readListing(supabase, category, nextPage, request.signal);
      if (request.signal.aborted) return;
      const rows = new Map(current.templates.map(row => [row.id, row]));
      for (const row of result.templates) rows.set(row.id, row);
      setListing({...result, templates: [...rows.values()], category, page, lastPage: nextPage});
    } catch {
      if (!request.signal.aborted) setListing({...current, error: true});
    }
  }

  return {
    templates: current?.templates || [], hasNext: current?.hasNext, nextPage,
    loading: !current || current.loading, error: current?.error, more,
    retry: () => setRetry(n => n + 1)
  };
}

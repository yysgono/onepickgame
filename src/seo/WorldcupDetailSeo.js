import React, { useEffect, useState } from 'react';
import Seo from './Seo';
import metadata from './worldcupMetadata';
import { fetchWinnerStatsFromDB } from '../utils.js';
function initialImage(cup) {
  if (typeof document !== 'undefined') {
    const canonical = document.querySelector('link[rel="canonical"]')?.href;
    try {
      if (new URL(canonical).pathname.endsWith(`/select-round/${cup.id}`)) {
        return { id: String(cup.id), image: document.querySelector('meta[property="og:image"]')?.content || '', fromServer: true };
      }
    } catch {}
  }
  return { id: String(cup.id), image: '', fromServer: false };
}
export default function WorldcupDetailSeo({ cup, image, ...props }) {
  const [selected, setSelected] = useState(() => image ? null : initialImage(cup));
  const id = String(cup.id);
  const current = selected?.id === id ? selected : null;
  const fromServer = current?.fromServer;
  useEffect(() => {
    // The round screen owns both its ranking and its preview image.
    if (image || fromServer) return;
    let live = true;
    fetchWinnerStatsFromDB(id, null, cup.data)
      .then(stats => {
        if (live) setSelected({ id, image: metadata.winnerImage(cup, stats), fromServer: false });
      })
      .catch(() => {});
    return () => { live = false; };
  }, [id, image, fromServer, cup]);
  return <Seo {...props} image={image || current?.image || metadata.fallbackImage(cup)} />;
}

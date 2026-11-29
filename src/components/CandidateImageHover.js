import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import './statsCandidatePreview.css';

export function useCandidateImageHover(resetKey) {
  const [hover, setHover] = useState(null);
  useEffect(() => { setHover(null); }, [resetKey]);
  useEffect(() => {
    if (!hover) return undefined;
    const clear = () => setHover(null);
    window.addEventListener('scroll', clear, true);
    window.addEventListener('resize', clear);
    return () => {
      window.removeEventListener('scroll', clear, true);
      window.removeEventListener('resize', clear);
    };
  }, [hover]);

  function show(event, url) {
    if (event.pointerType !== 'mouse' || !url) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const margin = 12;
    const width = Math.min(300, window.innerWidth - 2 * margin);
    const height = Math.min(300, window.innerHeight - 2 * margin);
    if (width <= 0 || height <= 0) return;
    const left = rect.right + margin + width <= window.innerWidth - margin
      ? rect.right + margin : Math.max(margin, rect.left - margin - width);
    const top = Math.max(margin, Math.min(rect.top, window.innerHeight - height - margin));
    setHover({ url, left, top, width, height });
  }

  return { hover, show, hide: () => setHover(null) };
}

export function CandidateImageHover({ hover, onClose }) {
  if (!hover) return null;
  const { url, ...position } = hover;
  return createPortal(
    <div className="stats-candidate-hover" aria-hidden="true" style={position}>
      <img src={url} alt="" decoding="async" onError={onClose} />
    </div>,
    document.body
  );
}

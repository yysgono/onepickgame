import React, { useEffect, useRef, useState } from 'react';
import './roundCandidateNames.css';

function ClippedName({ name }) {
  const [view, setView] = useState(null);
  useEffect(() => {
    if (view !== 'hover') return;
    const dismiss = event => {
      if (event.key === 'Escape') setView(null);
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [view]);

  return (
    <button
      type="button"
      dir="auto"
      className="round-candidate-name"
      aria-expanded={view !== null}
      data-preview={view === 'hover' || undefined}
      onPointerEnter={event => {
        if (event.pointerType === 'mouse') setView(current => current || 'hover');
      }}
      onPointerLeave={() => setView(current => current === 'hover' ? null : current)}
      onFocus={event => {
        if (event.currentTarget.matches(':focus-visible')) setView('focus');
      }}
      onBlur={() => setView(null)}
      onClick={() => setView(current => (!current || current === 'hover') ? 'pinned' : null)}
      onKeyDown={event => {
        if (event.key === 'Escape') setView(null);
      }}
    >
      {name}
    </button>
  );
}

export default function RoundCandidateNames({ names }) {
  const list = useRef(null);
  const [clipped, setClipped] = useState(new Set());

  useEffect(() => {
    const node = list.current;
    // Only names that actually overflow need an interactive control or tab stop.
    const measure = () => {
      const next = new Set();
      for (const item of node.children) {
        const label = item.firstElementChild;
        if (label.scrollWidth > label.clientWidth || label.getAttribute('aria-expanded') === 'true') {
          next.add(label.textContent);
        }
      }
      setClipped(next);
    };
    let width = node.clientWidth;
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      // Expanding a label changes height only, even in a list of 1,024 names.
      if (width === node.clientWidth) return;
      width = node.clientWidth;
      measure();
    }) : null;
    observer?.observe(node);
    if (!observer) window.addEventListener('resize', measure);
    document.fonts?.addEventListener('loadingdone', measure);
    measure();
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', measure);
      document.fonts?.removeEventListener('loadingdone', measure);
    };
  }, [names]);

  return (
    <ul ref={list} className="round-candidate-names">
      {names.map(name => (
        <li key={name}>
          {clipped.has(String(name))
            ? <ClippedName name={name} />
            : <div className="round-candidate-name" dir="auto">{name}</div>}
        </li>
      ))}
    </ul>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { downloadBlob } from './media';
import copy from './copy.json';
import help from './imageDownloadCopy.json';
import './imageDownload.css';

export function needsImageSavePreview() {
  const mobileDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  const desktopModeIPad = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return mobileDevice || desktopModeIPad;
}

export default function ImageDownload({ blob, lang, onClose }) {
  const t = copy[lang] || copy.en;
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    const preview = URL.createObjectURL(blob);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [blob]);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.showModal?.();
    dialog.current?.querySelector('button')?.focus();
    return () => previous?.focus?.();
  }, []);
  async function save() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const file = new File([blob], 'onepickgame-my-top-9.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] }) && typeof navigator.share === 'function') {
        await navigator.share({ files: [file] });
      } else {
        downloadBlob(blob);
      }
    } catch (failure) {
      if (failure?.name !== 'AbortError') setError(true);
    } finally {
      setBusy(false);
    }
  }
  return createPortal(
    <dialog ref={dialog} className="tn-image-download" aria-label={t.download} dir={lang === 'ar' ? 'rtl' : 'ltr'}
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
      <header>
        <h2>{t.download}</h2>
        <button type="button" disabled={busy} onClick={onClose}>{t.close}</button>
      </header>
      <p>{help[lang] || help.en}</p>
      {url && <img src={url} alt={t.download} />}
      <footer>
        <button type="button" disabled={busy || !url} onClick={save}>
          {busy ? t.loading : t.download}
        </button>
        {url && <a href={url} download="onepickgame-my-top-9.png" target="_blank" rel="noopener noreferrer">{t.download} ↗</a>}
      </footer>
      {error && <p role="alert">{t.error} {help[lang] || help.en}</p>}
    </dialog>, document.body
  );
}

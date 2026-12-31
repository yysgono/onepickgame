import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { candidateSources, hasYouTube, normalizeImageSource } from "../../utils/candidateSources";
import copy from "./imageSourceCopy.json";
import "./imageSource.css";

const labels = lang => copy[String(lang).split(/[-_]/)[0]] || copy.en;
const stop = event => event.stopPropagation();

export function imageSourceError(rows, lang) {
  const index = rows.findIndex(row => row?.imageSourceUrl && !hasYouTube(row) &&
    normalizeImageSource(row.imageSourceUrl) === null);
  if (index < 0) return "";
  document.querySelector('input[data-image-source][aria-invalid="true"]')?.focus();
  return "#" + (index + 1) + " " + labels(lang)[6];
}

export function ImageSourceFields({ row, lang, disabled, onChange }) {
  if (hasYouTube(row)) return null;
  const [, label, author, , , , error] = labels(lang);
  const invalid = normalizeImageSource(row.imageSourceUrl) === null;
  const preventSubmit = event => { if (event.key === "Enter") event.preventDefault(); };
  return (
    <div className="cup-source-fields">
      <label>
        <span>{label}</span>
        <input type="text" data-image-source="" inputMode="url" dir="ltr" maxLength={2048}
          placeholder="https://" autoCapitalize="none" autoComplete="off" spellCheck={false}
          disabled={disabled} value={row.imageSourceUrl || ""} aria-invalid={invalid}
          onKeyDown={preventSubmit} onChange={e => onChange("imageSourceUrl", e.target.value)} />
      </label>
      {invalid && <span role="alert">{error}</span>}
      {candidateSources(row).imageSourceUrl && (
        <label>
          <span>{author}</span>
          <input type="text" dir="auto" autoComplete="off" maxLength={80} disabled={disabled}
            value={row.imageSourceAuthor || ""} onKeyDown={preventSubmit}
            onChange={e => onChange("imageSourceAuthor", e.target.value)} />
        </label>
      )}
    </div>
  );
}

function SourceDialog({ href, author, name, lang, close }) {
  const ref = useRef(null);
  const [, , , by, open, dismiss, , title] = labels(lang);
  useEffect(() => {
    const node = ref.current;
    const previous = document.activeElement;
    if (node.showModal) node.showModal();
    else node.setAttribute("open", "");
    return () => {
      if (node.open) node.close?.();
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return createPortal(
    <dialog ref={ref} className="cup-source-dialog" aria-label={title} dir={lang === "ar" ? "rtl" : "ltr"}
      onCancel={e => { e.preventDefault(); close(); }}
      onClick={e => { stop(e); if (e.target === e.currentTarget) close(); }}>
      <div>
        <header><strong>{title}</strong><button type="button" autoFocus aria-label={dismiss} onClick={close}>×</button></header>
        {name && <strong dir="auto">{name}</strong>}
        {author && <div>{by} · <bdi>{author}</bdi></div>}
        <bdi dir="ltr">{new URL(href).hostname}</bdi>
        <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc" title={href}>
          {open} <span aria-hidden="true">↗</span>
        </a>
      </div>
    </dialog>,
    document.body
  );
}

function SourceButton({ href, author, name, lang, title = labels(lang)[0] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="cup-source-button" aria-haspopup="dialog"
        aria-label={name ? title + " · " + name : title}
        onClick={e => { stop(e); setOpen(true); }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.08l-1.72 1.72M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.08l1.72-1.72"/>
        </svg>
        {title}
      </button>
      {open && <SourceDialog href={href} author={author} name={name} lang={lang} close={() => setOpen(false)} />}
    </>
  );
}

function sourceButton(row, lang, title) {
  if (!row?.imageSourceUrl) return null;
  const { imageSourceUrl: href, imageSourceAuthor: author } = candidateSources(row);
  return href ? <SourceButton key={JSON.stringify([row.id, href, title])}
    href={href} author={author} name={row.name} lang={lang} title={title} /> : null;
}

export default function ImageSource({ row, lang }) {
  return sourceButton(row, lang);
}

export function MatchImageSources({ first, second, lang }) {
  const [, , , , , , , group, left, right] = labels(lang);
  // The match cards follow the document's reading direction. Label the
  // physical side before omitting any card without a usable source.
  const rtl = lang === "ar";
  const a = sourceButton(first, lang, rtl ? right : left);
  const b = sourceButton(second, lang, rtl ? left : right);
  if (!a && !b) return null;
  return (
    <div className="cup-match-sources" role="group" aria-label={group}>
      {a}
      {b}
    </div>
  );
}

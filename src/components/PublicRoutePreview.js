import React from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Seo from '../seo/Seo';
import { previewFor } from '../utils/initialRoutePreview';

export function CategoryPreviewLinks() {
  const preview = previewFor(useLocation());
  if (!preview?.links.length) return null;
  return <ul style={{ lineHeight: 1.8, overflowWrap: 'anywhere' }}>
    {preview.links.map(({href, text}) => <li key={href}><a href={href}>{text}</a></li>)}
  </ul>;
}

export default function PublicRoutePreview({ children }) {
  const preview = previewFor(useLocation());
  const { t } = useTranslation();
  if (!preview) return children;
  const { seo, heading, candidates } = preview;
  return <main lang={seo.lang} dir={seo.lang === 'ar' ? 'rtl' : 'ltr'}
    style={{ maxWidth: 900, margin: '32px auto', padding: 24, lineHeight: 1.65, overflowWrap: 'anywhere' }}>
    <Seo {...seo} />
    <h1 style={{ fontSize: 24 }}>{heading}</h1>
    <p>{seo.description}</p>
    <p role="status" style={{ color: '#5542b8' }}>{t('loading', { defaultValue: 'Loading…' })}</p>
    <CategoryPreviewLinks />
    {!!candidates.length && <ul style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 0, listStyle: 'none' }}>
      {candidates.map((name, index) => <li key={index} style={{ padding: '4px 10px', border: '1px solid #ddd', borderRadius: 8 }}>
        <bdi>{name}</bdi>
      </li>)}
    </ul>}
  </main>;
}

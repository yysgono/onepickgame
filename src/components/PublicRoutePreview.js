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
  const { seo, heading } = preview;
  const kind = preview.path.split('/')[2];
  if (kind === 'select-round' || kind === 'result') {
    return <main className="cup-route-loading" data-kind={kind}
      lang={seo.lang} dir={seo.lang === 'ar' ? 'rtl' : 'ltr'} aria-busy="true">
      <Seo {...seo} />
      <h1>{heading}</h1>
      <span role="status" aria-label={t('loading', { defaultValue: 'Loading…' })} />
    </main>;
  }
  return <main lang={seo.lang} dir={seo.lang === 'ar' ? 'rtl' : 'ltr'}
    style={{ maxWidth: 900, margin: '32px auto', padding: 24, lineHeight: 1.65, overflowWrap: 'anywhere' }}>
    <Seo {...seo} />
    <h1 style={{ fontSize: 24 }}>{heading}</h1>
    <p>{seo.description}</p>
    <p role="status" style={{ color: '#5542b8' }}>{t('loading', { defaultValue: 'Loading…' })}</p>
    <CategoryPreviewLinks />
  </main>;
}

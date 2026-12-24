import React from 'react';
import { roundCss, roundLabel } from '../utils/roundPreview';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Seo from '../seo/Seo';
import viewLabels from '../seo/worldcupViewSeoCopy.json';
import { previewFor } from '../utils/initialRoutePreview';

export function CategoryPreviewLinks() {
  const preview = previewFor(useLocation());
  if (!preview?.links.length) return null;
  return <ul style={{ lineHeight: 1.8, overflowWrap: 'anywhere' }}>
    {preview.links.map(({href, text}) => <li key={href}><a href={href}>{text}</a></li>)}
  </ul>;
}

// Only a canonical, indexable server page can supply these public details.
export function GamePreviewLinks({ preview }) {
  if (!preview) return null;
  const { lang, slug } = preview.seo;
  const [kind, id] = slug.split('/');
  const entry = kind === 'select-round';
  if (!entry && kind !== 'result') return null;
  const labels = viewLabels[lang];
  return <div className="op-more" style={{ overflowWrap: 'anywhere', lineHeight: 1.65, paddingInline: 12 }}>
    {entry && preview.candidates.length > 0 && <p>
      <strong>{labels.candidates}</strong>{' · '}
      {preview.candidates.slice(0, 6).map((name, i) =>
        <React.Fragment key={i}>{i > 0 && ' · '}<bdi>{name}</bdi></React.Fragment>)}
    </p>}
    <a href={'/' + lang + (entry ? '/result/' : '/select-round/') + id}>
      {entry ? labels.result : labels.start}
    </a>
  </div>;
}

export default function PublicRoutePreview({ children }) {
  const location = useLocation();
  const preview = previewFor(location);
  const { t } = useTranslation();
  const loading = t('loading', { defaultValue: 'Loading…' });

  // Keep the same layout while data, route code and results load, including
  // in-app navigation where there is no initial server preview.
  const game = /^\/[a-z]{2}\/(select-round|result)\/[^/]+\/?$/.exec(location.pathname);
  if (game) {
    const isResult = game[1] === 'result';
    return <>
      {preview && <Seo {...preview.seo} />}
      <WorldcupLoading preview={preview} isResult={isResult} lang={preview?.seo.lang || location.pathname.split('/')[1]}
        heading={preview?.heading} description={preview?.seo.description} loading={loading} />
    </>;
  }

  if (!preview) return children;
  const { seo, heading } = preview;
  return <main lang={seo.lang} dir={seo.lang === 'ar' ? 'rtl' : 'ltr'}
    style={{ maxWidth: 900, margin: '32px auto', padding: 24, lineHeight: 1.65, overflowWrap: 'anywhere' }}>
    <Seo {...seo} />
    <h1 style={{ fontSize: 24 }}>{heading}</h1>
    <p>{seo.description}</p>
    <p role="status" style={{ color: '#5542b8' }}>{loading}</p>
    <CategoryPreviewLinks />
  </main>;
}

export function WorldcupLoading({ preview, isResult, lang, heading, description, loading }) {
  if (!isResult) {
    return <main className="op-round" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <style>{roundCss}</style>
      <article className="op-card">
        {heading && <h1>{heading}</h1>}
        <div className="op-status" role="status">
          {roundLabel(lang)}<span className="op-track" aria-hidden="true" />
        </div>
        {description && <p className="op-desc">{description}</p>}
      </article>
      <GamePreviewLinks preview={preview} />
    </main>;
  }
  return <main lang={lang} dir={lang === 'ar' ? 'rtl' : undefined}
    style={{ width: '100%', maxWidth: 1200, minHeight: '85vh',
      boxSizing: 'border-box', margin: '0 auto', padding: '32px 16px',
      textAlign: 'center', overflowWrap: 'anywhere' }}>
    {heading &&
      <h1 style={{ color: '#202534', fontSize: 'clamp(24px, 4vw, 32px)', lineHeight: 1.2 }}>
        {heading}
      </h1>
    }
    <div role="status" style={{ color: '#5542b8', padding: '16px 0' }}>{loading}</div>
    <GamePreviewLinks preview={preview} />
    <div aria-hidden="true" style={{ maxWidth: 850, margin: '0 auto' }}>
      {[0, 1, 2, 3, 4].map(row =>
        <div key={row} style={{ height: 64, marginBottom: 10, borderRadius: 10, background: '#f5f6fa' }} />
      )}
    </div>
    {description && <p style={{ maxWidth: 850, margin: '20px auto', lineHeight: 1.65 }}>{description}</p>}
  </main>;
}

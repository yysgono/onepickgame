import React from 'react';
import languageLinks from '../seo/languageLinks';

export default function PageLanguageLinks({canonical, languages, language}) {
  const links = languageLinks.pageLanguageLinks(canonical, languages);
  if (links.length < 2) return null;
  const label = languageLinks.menuLabel(language);
  return <>
    <style>{languageLinks.styles}</style>
    <details className="page-language-links">
      <summary>🌐 {label}</summary>
      <nav aria-label={label}>
        {links.map(link => <a key={link.language} href={link.href} hrefLang={link.language}
          lang={link.language} dir="auto" aria-current={link.language === language ? 'page' : undefined}>
          {link.label}
        </a>)}
      </nav>
    </details>
  </>;
}

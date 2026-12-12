import React from 'react';
import guides from '../seo/gameGuides.json';

export default function GameGuide({ lang, kind }) {
  const copy = guides[lang] || guides.en;
  const guide = copy[kind];
  return (
    <section className="game-guide" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <h2>{copy.how}</h2>
      <p>{guide.intro}</p>
      <h2>{copy.faq}</h2>
      {guide.questions.map(([question, answer]) => (
        <details key={question}>
          <summary>{question}</summary>
          <p>{answer}</p>
        </details>
      ))}
    </section>
  );
}

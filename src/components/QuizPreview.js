import { quizCardSummary } from './quizCardSummary';
import React, {useEffect, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import contentTitle from '../utils/contentTitle';
import {getFeaturedQuizzes} from '../utils/supabaseQuizApi';
import MediaRenderer from './MediaRenderer';
import categoryCopy from './quizCategoryHomeCopy.json';

export function QuizPreview({quiz, lang, copy}) {
  const title = contentTitle.workTitle(quiz, lang);
  const summary = quizCardSummary(quiz, lang);
  const plays = Number(quiz.play_count || 0).toLocaleString(lang);
  const questions = Number(quiz.question_count || 0).toLocaleString(lang);
  return (
    <Link className="quiz-preview" to={'/' + lang + '/quiz/' + quiz.id}>
      <div className="quiz-preview-image">
        {quiz.thumbnail_url ? (
          <MediaRenderer url={quiz.thumbnail_url} alt="" loading="lazy" deferUntilVisible playable={false}
            style={{width:'100%', height:'100%', objectFit:'cover', objectPosition:'center 35%'}}/>
        ) : <span aria-hidden="true">❓</span>}
        {copy[quiz.category] && <span className="quiz-preview-topic">{copy[quiz.category]}</span>}
      </div>
      <h3 title={title}>{title}</h3>
      {summary && <span className="quiz-card-summary">{summary}</span>}
      <div className="quiz-preview-meta">
        <span>{questions} {copy.questions}</span>
        <span aria-label={plays + ' ' + copy.plays}><span aria-hidden="true">▶</span> {plays}</span>
      </div>
    </Link>
  );
}

export function FeaturedQuizzes({lang, copy, title}) {
  const [items, setItems] = useState([]);
  const [edges, setEdges] = useState({first: true, last: false});
  const track = useRef(null);
  const labels = categoryCopy[lang] || categoryCopy.en;
  const rtl = lang === 'ar';

  useEffect(() => {
    let live = true;
    getFeaturedQuizzes({contentLanguage: lang, limit: 5})
      .then(rows => { if (live) setItems(rows || []); })
      .catch(() => { if (live) setItems([]); });
    return () => { live = false; };
  }, [lang]);

  useEffect(() => {
    const rail = track.current;
    if (!rail) return;
    function update() {
      const left = Math.abs(rail.scrollLeft);
      const first = left < 1;
      const last = left + rail.clientWidth >= rail.scrollWidth - 1;
      setEdges(prev => prev.first === first && prev.last === last ? prev : {first, last});
    }
    update();
    rail.addEventListener('scroll', update, {passive: true});
    window.addEventListener('resize', update);
    return () => {
      rail.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [items]);

  function move(direction) {
    const rail = track.current;
    const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
    rail.scrollBy({left: (rtl ? -1 : 1) * direction * (rail.clientWidth + gap)});
  }

  if (!items.length) return null;
  return (
    <section className="quiz-featured" dir={rtl ? 'rtl' : 'ltr'}>
      <header>
        <h2>{title}</h2>
        {items.length > 2 && <div className="quiz-featured-controls">
          <button type="button" aria-label={labels.previous} disabled={edges.first} onClick={() => move(-1)}>
            {rtl ? '›' : '‹'}
          </button>
          <button type="button" aria-label={labels.next} disabled={edges.last} onClick={() => move(1)}>
            {rtl ? '‹' : '›'}
          </button>
        </div>}
      </header>
      <div ref={track} className="quiz-featured-scroll">
        {items.map(quiz => <QuizPreview key={quiz.id} quiz={quiz} lang={lang} copy={copy}/>)}
      </div>
    </section>
  );
}

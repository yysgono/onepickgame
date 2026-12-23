import React, { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import Seo from '../seo/Seo';
import descriptions from '../seo/contentDescription';
import topics from '../seo/quizTopics.json';
import home from '../seo/quizSeoData.json';
import { supabase } from '../utils/supabaseClient';
import { getQuizCopy } from './components/quizCopy';
import './QuizTopics.css';

const icons = { sound:'🎧', ox:'⭕', knowledge:'🌍', people:'👤', picture:'📷', math:'🧮' };

export function QuizTopicNav({ lang, current }) {
  if (!topics[lang]?.types) return null;
  return (
    <nav className="quiz-topics" aria-label={home[lang].name} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {Object.entries(topics[lang].types).map(([key, item]) =>
        <Link key={key} to={'/' + lang + '/quiz/topic/' + key} aria-current={key === current ? 'page' : undefined}>
          <span aria-hidden="true">{icons[key]}</span>{item.name}
        </Link>)}
    </nav>
  );
}

function Collection({ lang, topic }) {
  const c = getQuizCopy(lang);
  const { name, intro } = topics[lang].types[topic];
  const [rows, setRows] = useState(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    async function fetchCollection() {
      setRows(null);
      try {
        const { data, error } = await supabase.rpc('quiz_collections_v1', { p_lang:lang, p_type:topic });
        if (error || !Array.isArray(data)) throw error || new Error('Invalid collection');
        if (active) setRows(data);
      } catch {
        if (active) setRows(false);
      }
    }
    fetchCollection();
    return () => { active = false; };
  }, [lang, topic, attempt]);

  return (
    <main className="quiz-collection" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <Seo lang={lang} slug={'quiz/topic/' + topic} title={name + ' | ' + (lang === 'ko' ? '원픽게임' : 'OnePickGame')}
        description={intro} hreflangLangs={Object.keys(topics)} indexable={rows === null || !!rows.length} />
      <Link to={'/' + lang + '/quiz'}>{home[lang].name}</Link>
      <h1>{name}</h1>
      <p>{intro}</p>
      <QuizTopicNav lang={lang} current={topic} />
      {rows === null ? <p role="status">{c.loading}</p> :
        rows === false ? <button type="button" onClick={() => retry(n => n+1)}>{c.retry}</button> :
        !rows.length ? <p>{c.empty}</p> :
        <ul>{rows.map(q =>
          <li key={q.id}>
            <Link to={'/' + lang + '/quiz/' + q.id}>
              <div aria-hidden="true">{icons[topic]}
                {/^(https?:\/\/|\/[^/]|data:image\/(png|jpeg|webp|gif);)/i.test(q.thumbnail_url) &&
                  <img src={q.thumbnail_url} alt="" loading="lazy" onError={e => { e.currentTarget.hidden = true; }} />}
              </div>
              <strong>{q.title}</strong>
              <small>{descriptions.quizCount(lang, q.question_count)}</small>
            </Link>
          </li>)}</ul>}
    </main>
  );
}

export default function QuizTopics() {
  const { lang, topic } = useParams();
  if (!Object.keys(topics).includes(lang)) return <Navigate replace to="/ko/quiz" />;
  if (!Object.keys(topics[lang].types).includes(topic)) return <Navigate replace to={'/' + lang + '/quiz'} />;
  return <Collection key={lang + topic} lang={lang} topic={topic} />;
}

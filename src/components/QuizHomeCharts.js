import React, {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {getQuizHomeCharts} from '../utils/supabaseQuizApi';
import labels from './quizChartCopy.json';
import hub from '../seo/worldcupHubCopy.json';
import './QuizHomeCharts.css';

export default function QuizHomeCharts({lang, empty}) {
  const [charts, setCharts] = useState(null);
  useEffect(() => {
    let live = true;
    getQuizHomeCharts(lang).then(data => {
      if (live) setCharts(data);
    }).catch(() => { if (live) setCharts(null); });
    return () => { live = false; };
  }, [lang]);

  const keys = ['popular', 'last24h', 'rising'];
  if (!keys.every(key => Array.isArray(charts?.[key])) || !keys.some(key => charts[key].length)) return null;
  const copy = labels[lang];
  const format = new Intl.NumberFormat(lang);
  const headings = [copy.popular, copy.daily || hub[lang].last24h, copy.rising || hub[lang].rising];
  const notes = [copy.plays, hub[lang].last24hNote, copy.growth];
  return <div className="quiz-charts" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
    {keys.map((key, index) => <section key={key} data-chart={key}>
      <header>
        <h2>{headings[index]} {index < 2 && <bdi dir="ltr">TOP {format.format(5)}</bdi>}</h2>
        <small>{notes[index]}</small>
      </header>
      {!charts[key].length ? <p>{empty}</p> : <ol>
        {charts[key].map(({id, title, image, score}, rank) => <li key={id}>
          <Link to={'/' + lang + '/quiz/' + id} title={title}>
            <span aria-hidden="true">{format.format(rank + 1)}</span>
            {image && /^https:\/\//i.test(image) && <img src={image} alt="" width="32" height="32"
              decoding="async" loading="lazy" referrerPolicy="no-referrer" onError={e => { e.currentTarget.hidden = true; }}/>}
            <strong>{title}</strong>
            <bdi dir="ltr">{key === 'rising' ? '+' : ''}{format.format(score)}{lang === 'ko' && '회'}</bdi>
          </Link>
        </li>)}
      </ol>}
    </section>)}
  </div>;
}

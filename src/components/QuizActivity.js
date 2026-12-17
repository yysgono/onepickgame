import React, {useEffect, useState} from 'react';
import EntryLink from '../ads/EntryLink';
import contentTitle from '../utils/contentTitle';
import {formatRecentActivity, loadRecentContentActivity} from '../utils/recentContentActivity';
import {getQuizPage} from '../utils/supabaseQuizApi';
import {supabase} from '../utils/supabaseClient';
import MediaRenderer from './MediaRenderer';
import labels from './quizActivityLabels.json';

export function latestPool(contentLanguage) {
  return getQuizPage({contentLanguage, category: 'all', sort: 'latest', homeOnly: true, pageSize: 10});
}

function ActivityList({type, lang, entries}) {
  const label = (labels[lang] || labels.en)[type];
  if (!entries.length) return null;
  return (
    <section className={'qh-activity qh-' + type} aria-label={label} data-nosnippet="true">
      <h2>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {type === 'fresh' ? <path d="M10 3c.7 6.6 2.4 8.3 9 9-6.6.7-8.3 2.4-9 9-.7-6.6-2.4-8.3-9-9 6.6-.7 8.3-2.4 9-9ZM19 2v5m-2.5-2.5h5M20 17v4m-2-2h4"/>
            : <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></>}
        </svg>
        {label}
      </h2>
      {entries.map(({cup, time}) => {
        const title = contentTitle.workTitle(cup, lang);
        return (
          <EntryLink key={cup.id} to={'/' + lang + '/quiz/' + cup.id} title={title}>
            <div className="qh-mini">{cup.thumbnail_url ?
              <MediaRenderer url={cup.thumbnail_url} alt="" loading="lazy" deferUntilVisible playable={false}
                style={{width:'100%',height:'100%',objectFit:'cover',objectPosition:'center 35%'}}/>
              : <span aria-hidden="true">?</span>}</div>
            <span>{title}</span>
            <time dateTime={time}>{formatRecentActivity(time, lang)}</time>
          </EntryLink>
        );
      })}
    </section>
  );
}

export default function QuizActivity({lang}) {
  const [fresh, setFresh] = useState([]);
  const [played, setPlayed] = useState([]);
  useEffect(() => {
    let live = true;
    // Reuse the same compact latest page fetched for the recommendation mix.
    latestPool(lang).then(({items}) => {
      if (live) setFresh(items.slice(0, 4).map(cup => ({cup, time:cup.created_at})));
    }).catch(() => {});
    loadRecentContentActivity(supabase, 'quiz', 60, lang).then(events => {
      if (live) setPlayed(events);
    }).catch(() => {});
    return () => { live = false; };
  }, [lang]);

  const used = new Set(fresh.map(event => event.cup.id));
  const unique = [];
  for (const event of played) {
    if (used.has(event.cup.id)) continue;
    used.add(event.cup.id);
    unique.push(event);
    if (unique.length === 4) break;
  }
  return (
    <>
      <ActivityList type="fresh" lang={lang} entries={fresh}/>
      <ActivityList type="played" lang={lang} entries={unique}/>
    </>
  );
}

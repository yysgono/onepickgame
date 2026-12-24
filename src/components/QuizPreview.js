import { quizCardSummary } from './quizCardSummary';
import React from 'react';
import {Link} from 'react-router-dom';
import contentTitle from '../utils/contentTitle';
import MediaRenderer from './MediaRenderer';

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

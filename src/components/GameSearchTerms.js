import React, {useEffect, useRef, useState} from 'react';
import {rankingKey, searchSuggestions} from '../seo/homeSearchTerms';
import {recordSearch} from '../utils/recordSearch';
import './GameSearchTerms.css';

const rankings = new Map();
const RANKING_TTL = 300000;
const RETRY_DELAY = 10000;

function loadRankings(lang) {
  const cached = rankings.get(lang);
  if (cached?.expires > Date.now()) return cached.request;

  const entry = {expires: Date.now() + RANKING_TTL};
  entry.request = fetch('/api/game-searches?lang=' + encodeURIComponent(lang))
    .then(response => response.ok ? response.json() : null)
    .catch(() => null)
    .then(data => {
      // Even an empty successful ranking has an "all" list.
      const valid = Array.isArray(data?.all);
      entry.expires = Date.now() + (valid ? RANKING_TTL : RETRY_DELAY);
      return valid ? data : null;
    });
  rankings.set(lang, entry);
  return entry.request;
}

// Only count settled, successful typed searches. Suggestions and restored URLs
// must not reinforce their own rank.
export function useTypedSearch(lang, game, matchedTerm) {
  const typed = useRef('');
  useEffect(() => { typed.current = ''; }, [game, lang]);
  useEffect(() => {
    if (!matchedTerm || typed.current !== matchedTerm) return;
    const timer = setTimeout(() => {
      if (typed.current === matchedTerm) {
        typed.current = '';
        recordSearch(matchedTerm, lang, game);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [lang, game, matchedTerm]);

  return value => { typed.current = value.trim(); };
}

export default function GameSearchTerms({lang, game, value, onSelect}) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    loadRankings(lang).then(data => {
      if (active) setResult({lang, data});
    });
    return () => { active = false; };
  }, [lang]);

  const lists = result?.lang === lang ? result.data : null;
  const local = lists?.[game];
  const {label, terms} = local?.length
    ? searchSuggestions(lang, local, lists.all)
    : searchSuggestions(lang, lists?.all);
  const selected = rankingKey(value, lang);
  return (
    <div className="game-search-terms" data-game={game} data-nosnippet="true" role="group" aria-label={label}>
      <strong>{label}</strong>
      <div className="game-search-chips">
        {terms.map(({word, marker, title}) => {
          const pressed = selected === rankingKey(word, lang);
          return (
            <button key={word} type="button" title={title} aria-label={title} aria-pressed={pressed}
              onClick={() => onSelect(pressed ? '' : word)}>
              {marker && <span aria-hidden="true">{marker}</span>}
              <bdi>{word}</bdi>
            </button>
          );
        })}
      </div>
    </div>
  );
}

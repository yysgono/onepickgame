import { homeSearchResponse } from '../utils/homeSearchResponse';
import { countAction } from '../utils/gameMetrics';
import { recordSearch } from '../utils/recordSearch';
import { homeSuggestions, rankingKey } from '../seo/homeSearchTerms';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import searchCopy from '../seo/homeSearchCopy.json';
import './HomeSearchWorks.css';
import homeCopy from '../seo/platformHomeCopy.json';
import modes from '../seo/platformModes';
import ToolArt from './randomPick/ToolArt';
import {createPortal} from 'react-dom';

const MOBILE_QUERY = '(max-width: 700px)';
const MOBILE_PREVIEW_COUNT = 2;

function SearchPreview({ row, kind }) {
  const [failed, setFailed] = useState([]);
  const images = (row.images || [row.image]).concat(row.backups || [])
    .filter(src => src && !failed.includes(src)).slice(0, 2);
  const duel = images.length > 1;
  return <div className={'home-search-preview' + (duel ? ' home-search-duel' : '')} aria-hidden="true">
    {row.mode ? <ToolArt mode={row.mode}/> : images.length ? images.map(src =>
      <img key={src} src={src} alt="" loading="lazy" decoding="async"
        onError={() => setFailed(previous => previous.concat(src))}/>
    ) : modes.MODES.find(item => item.kind === kind)?.icon}
    {duel && <img className="home-search-vs" src="/ui/vs-badge-v78.webp" alt="" loading="lazy" decoding="async"/>}
  </div>;
}

function Results({ lang, term, close, submitted, cache }) {
  const copy = searchCopy[lang];
  const home = homeCopy[lang];
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [partial, setPartial] = useState(false);
  const [primaryOnly, setPrimaryOnly] = useState(false);
  const [request, setRequest] = useState({});
  const [mobile, setMobile] = useState(false);
  const [expanded, setExpanded] = useState({});
  const recorded = useRef(false);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({lang, q: term});
    if (request.kind) {
      params.set('kind', request.kind);
      params.set('offset', request.offset);
    }
    setLoading(true);
    setFailed(false);
    function display(data) {
      if (controller.signal.aborted) return;
      if (!Array.isArray(data.groups)) throw Error('INVALID_RESULTS');
      if (!request.kind) {
        if (!recorded.current && !data.partial && !data.pending) {
          recorded.current = true;
          countAction(data.groups.length ? 'search_hit' : 'search_empty');
          if (submitted.current === term && data.groups.some(group => group.rows.length)) {
            recordSearch(term, lang);
          }
          submitted.current = '';
        }
        setPrimaryOnly(Boolean(data.primaryOnly));
        setGroups(data.groups);
        setPartial(data.partial);
        return;
      }
      const next = data.groups.find(group => group.kind === request.kind);
      if (data.partial) throw Error('INCOMPLETE_PAGE');
      setGroups(current => current.map(group => {
        if (group.kind !== request.kind) return group;
        const rows = new Map(group.rows.map(row => [row.href, row]));
        for (const row of next?.rows || []) rows.set(row.href, row);
        return {...group, total: next?.total || 0, rows: [...rows.values()], offset: request.offset + (next?.rows.length || 0)};
      }));
    }
    homeSearchResponse(params, controller.signal, cache.current, display)
      .then(display)
      .catch(() => { if (!controller.signal.aborted) setFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [lang, term, request, submitted, cache]);

  // World Cups and quizzes can arrive first. Reserve their actual desktop
  // positions until the other catalogues settle, then omit missing modes.
  const reserve = primaryOnly && loading && !mobile;
  const slots = modes.MODES.map(mode => groups.find(group => group.kind === mode.kind))
    .filter(group => reserve || group);
  return <section className="home-search-results" aria-busy={loading}>
    <header>
      <h2>{copy.results} · <bdi>{term}</bdi></h2>
      <button type="button" aria-label={copy.close} onClick={close}>×</button>
    </header>
    <div role="status">
      {loading ? home.loading : failed || partial ? <>
        {failed ? home.failed : copy.partial}{' '}
        <button type="button" onClick={() => setRequest(failed ? {...request} : {})}>{home.retry}</button>
      </> : !groups.length && copy.empty}
    </div>
    <div className="home-search-grid" data-groups={slots.length}>
      {slots.map((group, index) => {
        if (!group) return <span key={'pending-' + index} aria-hidden="true" />;
        const offset = group.offset ?? group.rows.length;
        const compact = mobile && groups.length > 1;
        const limit = Math.min(group.previewCount ?? group.rows.length, compact ? MOBILE_PREVIEW_COUNT : Infinity);
        const visible = expanded[group.kind] ? group.rows : group.rows.slice(0, limit);
        const hidden = visible.length < group.rows.length;
        const visibleLinks = new Set(visible.map(row => row.href));
        function showMore() {
          setExpanded(current => ({...current, [group.kind]: true}));
          if (!hidden) setRequest({kind: group.kind, offset});
        }
        const more = (hidden || offset < group.total) && (
          <button type="button" disabled={loading} onClick={showMore}>
            {copy.more} ({visible.length}/{group.total})
          </button>
        );
        return <div key={group.kind} className={'home-search-group home-search-' + group.kind}>
          <div className="home-search-heading">
            <h3><Link to={group.href} onClick={() => countAction('search_open')}>{group.label} <span aria-hidden="true">{lang === 'ar' ? '←' : '→'}</span></Link></h3>
            {compact && hidden && more}
          </div>
          {group.rows.length > 0 && <div className="home-search-cards">
            {visible.map(row => {
              const works = group.works?.[row.href]?.filter(work => !visibleLinks.has(work.href));
              const card = <Link key={row.href} to={row.href} rel="nosublink"
                className={works?.length ? 'home-search-primary' : 'home-search-item'}
                onClick={() => countAction('search_open')}>
                <SearchPreview row={row} kind={group.kind}/>
                <div className="home-search-caption">
                  {row.template && <span>{copy.template}</span>}<bdi>{row.label}</bdi>
                </div>
              </Link>;
              if (!works?.length) return card;
              return <div className="home-search-item" key={row.href}>
                {card}
                <details className="home-search-works">
                  <summary>{group.worksLabel || copy.more}</summary>
                  {works.map(work => <Link key={work.href} to={work.href} rel="nosublink"
                    onClick={() => countAction('search_open')}><bdi>{work.label}</bdi></Link>)}
                </details>
              </div>;
            })}
          </div>}
          {!(compact && hidden) && more}
        </div>;
      })}
    </div>
  </section>;
}

export default function HomeSearch({lang, popular}) {
  const location = useLocation();
  const navigate = useNavigate();
  const input = useRef(null);
  const submitted = useRef('');
  const cache = useRef(new Map());
  const suggestions = homeSuggestions(lang, popular);
  const [expanded, setExpanded] = useState(false);
  const visible = suggestions.terms;
  const params = new URLSearchParams(location.search);
  const term = (params.get('q') || '').slice(0, 100).trim();
  const copy = searchCopy[lang];
  const selected = word => lang === 'ko' ? rankingKey(word, lang) === rankingKey(term, lang) : word === term;
  const [draft, setDraft] = useState(term);
  useEffect(() => setDraft(term), [term]);

  function change(value, typed = false) {
    submitted.current = typed ? value : '';
    if (value) params.set('q', value);
    else params.delete('q');
    navigate({pathname: location.pathname, search: params.toString(), hash: location.hash}, {replace: Boolean(term)});
  }

  function submit(event) {
    event.preventDefault();
    const value = input.current.value.trim();
    if (value && window.matchMedia(MOBILE_QUERY).matches) input.current.blur();
    if (value !== term) change(value, true);
  }

  function close() {
    setDraft('');
    input.current.focus();
    change('');
  }

  const [target, setTarget] = useState(null);
  React.useLayoutEffect(() => {
    setTarget(document.getElementById('onepick-global-search'));
  }, []);
  const form = (
      <form className="home-search" role="search" onSubmit={submit}>
        <input type="search" ref={input} name="q" value={draft} maxLength={100}
          placeholder={copy.placeholder} aria-label={copy.placeholder} enterKeyHint="search"
          onKeyDown={event => {
            if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
            if (event.key === 'Escape' && term && !event.nativeEvent.isComposing) close();
          }}
          onChange={event => {
            setDraft(event.target.value);
            if (!event.target.value && term) change('');
          }}/>
        <button type="submit">{copy.submit}</button>
      </form>
  );
  return <>
    {target ? createPortal(form, target) : form}
    <div className="home-search-terms home-two-rows" data-ranked={suggestions.ranked} data-expanded={expanded}>
      <strong>{suggestions.label}</strong>
      <div id="home-search-topics">
        {visible.map(({word, marker, title}) =>
          <button type="button" key={word} title={title} aria-label={title} data-marker={marker} aria-pressed={selected(word)}
            onClick={() => { if (!selected(word)) { setDraft(word); change(word); } else setDraft(term); }}>
            <bdi>{word}</bdi>
          </button>
        )}
      </div>
      {suggestions.terms.length > 6 && (
        <button type="button" className="home-terms-toggle" aria-controls="home-search-topics"
          aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
          {expanded ? copy.less : copy.more}
        </button>
      )}
    </div>
    {term && <Results key={term} lang={lang} term={term} close={close} submitted={submitted} cache={cache}/>}
  </>;
}

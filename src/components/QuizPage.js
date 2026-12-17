import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Link, useLocation, useParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import EntryLink from '../ads/EntryLink';
import useClickTargetDebug from '../hooks/useClickTargetDebug';
import useQuizPages from '../hooks/useQuizPages';
import Seo from '../seo/Seo';
import listSeo from '../seo/listSeo';
import {getQuizSeo} from '../seo/quizSeo';
import contentCategories from '../utils/contentCategories';
import contentTitle from '../utils/contentTitle';
import discovery from '../utils/quizDiscovery';
import {formatRecentActivity, loadRecentContentActivity} from '../utils/recentContentActivity';
import {localizeExtraUi} from '../utils/newLanguageUi';
import {supabase} from '../utils/supabaseClient';
import {getFeaturedQuizzes, getQuizPage, getRandomQuizId, QUIZ_LANGUAGES} from '../utils/supabaseQuizApi';
import ContentLanguageSelect from './ContentLanguageSelect';
import ContentNav from './ContentNav';
import GameSearchTerms, {useTypedSearch} from './GameSearchTerms';
import MediaRenderer from './MediaRenderer';
import PublicListLinks from './PublicListLinks';
import {getQuizCopy} from './components/quizCopy';
import {quizDescription, quizFormat} from './quizCardSummary';
import recommendedLabels from './quizRecommendedLabels.json';
import './QuizHome.css';

const topics = ['all', ...contentCategories.QUIZ_HOME_CATEGORIES];
const pageSize = 10;
function firstPage(contentLanguage, sort) {
  return getQuizPage({contentLanguage, sort, category: 'all', homeOnly: true, pageSize});
}
function extras(language) {
  return Promise.allSettled([
    getFeaturedQuizzes({contentLanguage: language}),
    firstPage(language, 'latest'),
  ]).then(([featured, latest]) => ({
    featured: featured.value || [], latest: latest.value?.items || [],
  }));
}

export function warmQuizHome(lang) {
  return Promise.allSettled([firstPage(lang, 'popular'), extras(lang)]);
}

function QuizTile({quiz, lang, copy, priority}) {
  const title = contentTitle.workTitle(quiz, lang);
  const format = quizFormat(quiz, lang);
  const description = quizDescription(quiz, lang);
  const plays = Number(quiz.play_count || 0).toLocaleString(lang);
  return (
    <EntryLink className="qh-card" to={'/' + lang + '/quiz/' + quiz.id}>
      <div className="qh-cover">
        {quiz.thumbnail_url ?
          <MediaRenderer url={quiz.thumbnail_url} alt="" playable={false}
            loading={priority ? 'eager' : 'lazy'} deferUntilVisible={!priority}
            style={{width:'100%', height:'100%', objectFit:'cover', objectPosition:'center 35%'}}/>
          : <span className="qh-placeholder" aria-hidden="true">?</span>}
        {format && <span className="qh-format">{format}</span>}
      </div>
      <h2 title={title}>{title}</h2>
      {description && description !== title && <p>{description}</p>}
      <div className="qh-meta">
        {copy[quiz.category] && <span>{copy[quiz.category]}</span>}
        <span>{Number(quiz.question_count || 0).toLocaleString(lang)} {copy.questions}</span>
        <span aria-label={copy.plays + ' ' + plays} title={copy.plays}><span aria-hidden="true">▶</span> {plays}</span>
      </div>
    </EntryLink>
  );
}

function RecentlyPlayed({lang, exclude}) {
  const [recent, setRecent] = useState([]);
  useEffect(() => {
    let active = true;
    loadRecentContentActivity(supabase, 'quiz', 60, lang).then(events => {
      if (!active) return;
      const unique = new Map();
      for (const event of events) {
        if (!unique.has(event.cup.id)) unique.set(event.cup.id, event);
      }
      setRecent([...unique.values()]);
    }).catch(() => {});
    return () => { active = false; };
  }, [lang]);
  const seen = new Set(exclude.map(row => row.id));
  const rows = recent.filter(row => !seen.has(row.cup.id)).slice(0, 4);
  if (!rows.length) return null;
  const heading = lang === 'ko' ? '최근 플레이된 퀴즈'
    : localizeExtraUi({recentPlayed:'Recently Played Quizzes'}, lang).recentPlayed;
  return (
    <section className="qh-recent" data-nosnippet="true">
      <h2>{heading}</h2>
      <div>{rows.map(({cup, time}) => (
        <EntryLink key={cup.id} to={'/' + lang + '/quiz/' + cup.id}>
          <span>{contentTitle.workTitle(cup, lang)}</span>
          <time dateTime={time}>{formatRecentActivity(time, lang)}</time>
        </EntryLink>
      ))}</div>
    </section>
  );
}

function QuizCards({pages, lang, copy, recommended, category, sort, fallback, listingAd}) {
  const {rows, loading, error, hasMore, loadMore, loadAll} = pages;
  const {t} = useTranslation();
  const [additional, setAdditional] = useState(null);
  const [visible, setVisible] = useState(pageSize);
  useEffect(() => {
    if (!recommended) return undefined;
    let active = true;
    // Don't move a card under the user's pointer when a slow extra pool arrives.
    const finish = data => {
      if (active) setAdditional(data);
      active = false;
    };
    const timer = setTimeout(() => finish({}), 2000);
    extras(lang).then(finish);
    return () => { active = false; clearTimeout(timer); };
  }, [recommended, lang]);
  const all = useMemo(() => recommended && additional ?
    discovery.mixQuizCards(rows, additional.featured, additional.latest) : rows,
    [recommended, additional, rows]);
  const waiting = (loading && !rows.length) || (recommended && !additional && !error);
  const cards = waiting ? [] : all.slice(0, visible);
  async function more(everything) {
    const target = visible + pageSize;
    const count = await (everything ? loadAll() : loadMore(target));
    if (count !== false) setVisible(everything ? Math.max(target, count, all.length) : target);
  }
  return (
    <>
      {waiting && <div className="qh-grid" role="status" aria-label={copy.loading}>
        {Array.from({length: pageSize}, (_, i) => <div key={i} className="qh-placeholder-card"/>)}
      </div>}
      {!!cards.length && <div className="qh-grid" aria-busy={loading}>
        {cards.map((quiz, index) => <QuizTile key={quiz.id} quiz={quiz} lang={lang} copy={copy} priority={index < 2}/>)}
      </div>}
      {!waiting && !cards.length && !error && <p className="qh-message" role="status">{copy.empty}</p>}
      {error && <div className="qh-actions" role="alert">
        <button type="button" disabled={loading} onClick={() => more(false)}>{t('retry', {defaultValue:'Retry'})}</button>
      </div>}
      {!waiting && !error && (hasMore || cards.length < all.length) &&
        <div className="qh-actions">
          <button type="button" disabled={loading} onClick={() => more(false)}>{loading ? copy.loading : copy.loadMoreQuizzes}</button>
          <button type="button" disabled={loading} onClick={() => more(true)}>{copy.showAll}</button>
        </div>}
      {fallback && !cards.length && (waiting || error) &&
        <PublicListLinks kind="quiz" lang={lang} category={category} sort={sort}/>}
      {!waiting && !!cards.length && listingAd}
      {recommended && !!cards.length && <RecentlyPlayed lang={lang} exclude={cards}/>}
    </>
  );
}

export default function QuizPage({user = null, listingAd = null}) {
  useClickTargetDebug();
  const {lang: routeLang} = useParams();
  const {i18n} = useTranslation();
  const location = useLocation();
  const lang = routeLang || (i18n.language || 'en').split('-')[0];
  const contentLanguage = QUIZ_LANGUAGES.some(item => item.code === lang) ? lang : 'en';
  const c = getQuizCopy(lang);
  const seo = getQuizSeo(lang);
  const meta = listSeo.getListSeo('quiz', lang, location.search);
  const params = new URLSearchParams(location.search);
  const mine = params.get('mine') === '1';
  const category = topics.includes(params.get('category')) ? params.get('category') : 'all';
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [picking, setPicking] = useState(false);
  const activeRequest = useRef(null);
  const nav = useRef(null);
  const overview = !mine && category === 'all' && !term;
  const requested = params.get('sort');
  const sort = requested === 'latest' ? 'latest' : 'popular';
  const recommended = overview && !['latest', 'popular'].includes(requested);
  const selected = recommended ? 'recommended' : sort;
  const pages = useQuizPages({
    enabled: !mine || Boolean(user?.id), category, sort, contentLanguage,
    search: term, ownerId: mine ? user?.id || '' : '',
  });
  const noteSearch = useTypedSearch(lang, 'quiz',
    !mine && !pages.loading && !pages.error && pages.rows.length && search.trim() === term ? term : '');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    const rail = nav.current;
    const active = rail?.querySelector('[aria-current="page"]');
    if (!active || rail.scrollWidth <= rail.clientWidth) return;
    const bounds = rail.getBoundingClientRect();
    const chip = active.getBoundingClientRect();
    if (chip.left < bounds.left || chip.right > bounds.right)
      rail.scrollLeft += chip.left + chip.width / 2 - bounds.left - bounds.width / 2;
  }, [category, lang]);
  useEffect(() => {
    setPicking(false);
    return () => { activeRequest.current = null; };
  }, [category, lang, search, selected]);

  function href(topic, order) {
    const query = new URLSearchParams(location.search);
    if (topic === 'all') query.delete('category');
    else query.set('category', topic);
    if (order === 'latest' || (topic === 'all' && order === 'popular')) query.set('sort', order);
    else query.delete('sort');
    const suffix = query.toString();
    return location.pathname + (suffix ? '?' + suffix : '');
  }
  async function chooseRandom() {
    if (activeRequest.current) return;
    const token = {};
    activeRequest.current = token;
    setPicking(true);
    try {
      const id = await getRandomQuizId({contentLanguage, category, search: search.trim()});
      if (activeRequest.current !== token) return;
      if (id) window.location.assign('/' + lang + '/quiz/' + id);
      else window.alert(c.noOtherQuiz);
    } catch {
      if (activeRequest.current === token) window.alert(c.randomLoadFailed);
    } finally {
      if (activeRequest.current === token) {
        activeRequest.current = null;
        setPicking(false);
      }
    }
  }
  const orders = overview ? ['recommended','popular','latest'] : ['popular','latest'];
  const placeholder = lang === 'ko' ? '제목이나 키워드로 퀴즈 검색' : c.search;
  return (
    <>
      <Seo lang={lang} slug={meta.slug} title={meta.title} description={meta.description}
        image={seo.image} hreflangLangs={seo.languages} indexable={meta.indexable}/>
      {mine && <ContentNav active="quiz" user={user}/>}
      <div className="qh" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <div className="qh-head">
          <h1>{meta.heading || seo.heading}</h1>
          <div className="qh-search" role="search">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
            </svg>
            <input type="search" placeholder={placeholder} aria-label={placeholder} value={search}
              onChange={event => { noteSearch(event.target.value); setSearch(event.target.value); }}
              onKeyDown={e => { if (e.key === 'Escape' || (e.key === 'Enter' && !e.nativeEvent.isComposing)) e.currentTarget.blur(); }}/>
            {!mine && <GameSearchTerms lang={lang} game="quiz" value={search} onSelect={setSearch}/>}
          </div>
          <ContentLanguageSelect/>
          <Link className="qh-create" to={'/' + lang + '/quiz/create'}>＋ {c.create}</Link>
        </div>
        <nav className="qh-topics" ref={nav} aria-label={c.quizList}>
          {topics.map(value => (
            <Link key={value} to={href(value, requested)} aria-current={category === value ? 'page' : undefined}>{c[value]}</Link>
          ))}
        </nav>
        <div className="qh-controls">
          <div className="qh-sorts">
            {orders.map(order => (
              <Link key={order} to={href(category, order)} aria-current={selected === order ? 'page' : undefined}>
                {order === 'recommended' ? recommendedLabels[lang] || recommendedLabels.en : c[order]}
              </Link>
            ))}
          </div>
          {!mine && <button className="qh-random" type="button" disabled={picking} onClick={chooseRandom}>
            <span aria-hidden="true">🎲</span> {picking ? c.loading : c.randomQuiz}
          </button>}
        </div>
        <QuizCards key={JSON.stringify([lang, category, selected, term, mine, mine && user?.id])}
          pages={pages} lang={lang} copy={c} recommended={recommended} category={category}
          sort={sort} listingAd={listingAd} fallback={meta.indexable && !mine && !term && !search.trim()}/>
      </div>
    </>
  );
}

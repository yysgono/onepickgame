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
import QuizActivity, {latestPool} from './QuizActivity';
import browseLabels from './quizCategoryHomeCopy.json';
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
function extras(language) {
  return Promise.allSettled([
    getFeaturedQuizzes({contentLanguage: language}),
    latestPool(language),
  ]).then(([featured, latest]) => ({
    featured: featured.value || [], latest: latest.value?.items || [],
  }));
}

export function warmQuizHome(lang, width = 1440) {
  return Promise.allSettled([
    getQuizPage({contentLanguage:lang, category:'all', sort:'popular', homeOnly:true,
      pageSize:discovery.openingCount(discovery.quizColumns(width))}),
    extras(lang),
  ]);
}

function useColumns() {
  const [columns, setColumns] = useState(() => discovery.quizColumns(typeof window === 'undefined' ? 1440 : window.innerWidth));
  useEffect(() => {
    const resize = () => setColumns(discovery.quizColumns(window.innerWidth));
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  return columns;
}

function QuizTile({quiz, lang, copy, priority, rank, subheading}) {
  const Heading = subheading ? 'h3' : 'h2';
  const title = contentTitle.workTitle(quiz, lang);
  const format = quizFormat(quiz, lang);
  const description = quizDescription(quiz, lang);
  const plays = Number(quiz.play_count || 0).toLocaleString(lang);
  return (
    <EntryLink className="qh-card" to={'/' + lang + '/quiz/' + quiz.id}
      title={description && description !== title ? title + '\n' + description : title}>
      <div className="qh-cover">
        {quiz.thumbnail_url ?
          <MediaRenderer url={quiz.thumbnail_url} alt="" playable={false}
            loading={priority ? 'eager' : 'lazy'} deferUntilVisible={!priority}
            style={{width:'100%', height:'100%', objectFit:'cover', objectPosition:'center 35%'}}/>
          : <span className="qh-placeholder" aria-hidden="true">?</span>}
        {format && <span className="qh-format">{format}</span>}
        <span className="qh-count">{Number(quiz.question_count || 0).toLocaleString(lang)}{lang === 'ko' ? '' : ' '}{copy.questions}</span>
      </div>
      <div className="qh-info">
        <Heading>{rank && <b className="qh-rank">{rank}</b>}{title}</Heading>
        <div className="qh-meta">
          {copy[quiz.category] && <span>{copy[quiz.category]}</span>}
          <span aria-label={copy.plays + ' ' + plays} title={copy.plays}>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M3 2Q3 1 4 1.5L14 7.4Q15 8 14 8.6L4 14.5Q3 15 3 14Z"/></svg>
            {plays}
          </span>
        </div>
      </div>
    </EntryLink>
  );
}

// Fetch only topics the visitor reaches. Picking more cards in the main
// list may hide a duplicate below, but never triggers a second topic query.
const shelfTopics = ['animation', 'game', 'entertainment', 'sports', 'animals_plants', 'food', 'knowledge'];
function TopicShelf({topic, lang, copy, columns, shown}) {
  const node = useRef(null);
  const [active, setActive] = useState(false);
  const [pool, setPool] = useState(null);
  const size = Math.max(4, columns);
  const initialExcluded = useRef(shown.filter(q => q.category === topic).length);
  useEffect(() => {
    if (!window.IntersectionObserver) { setActive(true); return undefined; }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      setActive(true);
      observer.disconnect();
    }, {rootMargin: '320px 0px'});
    if (node.current) observer.observe(node.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!active) return undefined;
    let live = true;
    getQuizPage({contentLanguage:lang, category:topic, sort:'popular', homeOnly:true,
      pageSize:Math.min(40, size + initialExcluded.current + 5)})
      .then(({items}) => { if (live) setPool(items); })
      .catch(() => { if (live) setPool([]); });
    return () => { live = false; };
  }, [active, lang, topic, size]);
  const seen = new Set(shown.map(q => q.id));
  const cards = pool?.filter(q => !seen.has(q.id)).slice(0, size);
  if (cards && cards.length < Math.ceil(size / 2)) return null;
  const href = '/' + lang + '/quiz?category=' + topic;
  return (
    <section ref={node} className="qh-shelf" aria-busy={!cards}>
      <div className="qh-shelf-head">
        <h2><Link to={href}>{copy[topic]}</Link></h2>
        <Link to={href}>{(browseLabels[lang] || browseLabels.en).viewAll} <span aria-hidden="true">{lang === 'ar' ? '←' : '→'}</span></Link>
      </div>
      <div className="qh-grid">
        {cards ? cards.map(quiz =>
          <QuizTile key={quiz.id} quiz={quiz} lang={lang} copy={copy} subheading/>)
          : Array.from({length:size}, (_, i) => <div key={i} className="qh-placeholder-card"/>)}
      </div>
    </section>
  );
}

function QuizCards({pages, lang, copy, recommended, category, sort, fallback, listingAd, columns}) {
  const {rows, loading, error, hasMore, loadMore, loadAll} = pages;
  const {t} = useTranslation();
  const [additional, setAdditional] = useState(null);
  const opening = discovery.openingCount(columns);
  const [expanded, setExpanded] = useState(0);
  const visible = Math.max(opening, expanded);
  useEffect(() => {
    if (rows.length < opening && !error && !loading && hasMore) loadMore(opening);
  }, [opening, rows.length, error, loading, hasMore, loadMore]);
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
    discovery.mixQuizCards(rows, additional.featured, additional.latest?.slice(4)) : rows,
    [recommended, additional, rows]);
  const waiting = (loading && !rows.length) || (recommended && !additional && !error);
  const cards = waiting ? [] : all.slice(0, visible);
  async function more(everything) {
    const target = visible + pageSize;
    const count = await (everything ? loadAll() : loadMore(target));
    if (count !== false) setExpanded(everything ? Math.max(target, count, all.length) : target);
  }
  return (
    <>
      {waiting && <div className="qh-grid" role="status" aria-label={copy.loading}>
        {Array.from({length: opening}, (_, i) => <div key={i} className="qh-placeholder-card"/>)}
      </div>}
      {!!cards.length && <div className="qh-grid" aria-busy={loading}>
        {cards.map((quiz, index) => <QuizTile key={quiz.id} quiz={quiz} lang={lang} copy={copy} priority={index < 2}
          rank={!recommended && sort === 'popular' && index < 10 ? index + 1 : undefined}/>)}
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
      {recommended && !!cards.length && (hasMore || cards.length < all.length) &&
        shelfTopics.map(topic => <TopicShelf key={topic} topic={topic} columns={columns}
          lang={lang} copy={copy} shown={cards}/>)}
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
  const columns = useColumns();
  // Keep the pager stable while resizing. Only fetch more when a wider layout needs it.
  const [initialSize] = useState(() => discovery.openingCount(columns));
  const pages = useQuizPages({
    initialSize,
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
      <div className="qh" dir={lang === 'ar' ? 'rtl' : 'ltr'} style={{'--qh-columns': columns}}>
        <div className="qh-head">
          <h1>
            <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true">
              <path fill="currentColor" d="M19.5 2C9.8 2 2 9 2 18c0 5.3 2.6 9.6 7.2 12.9l-1.5 6.8 9.1-4.1c.9.1 1.8.2 2.7.2 10.4 0 18.5-6.6 18.5-15.8S29.9 2 19.5 2Z"/>
              <path d="M14.6 13.6c.3-6 10.7-6 10.7-.2 0 4.1-5.3 4-5.3 8.1" stroke="white" strokeWidth="3.6" strokeLinecap="round" fill="none"/>
              <circle fill="white" cx="20" cy="26.5" r="2.1"/>
            </svg>
            {meta.heading || seo.heading}
          </h1>
          <p>{category === 'all' ? lang === 'ko' ? '사진 한 장으로 어디까지 맞힐 수 있을까요?' : c.intro : meta.description}</p>
          <div className="qh-buttons">
            <Link className="qh-create" to={'/' + lang + '/quiz/create'}>＋ {c.create}</Link>
            {!mine && <button className="qh-random" type="button" disabled={picking} onClick={chooseRandom}>
              <span aria-hidden="true">🎲</span> {picking ? c.loading : c.randomQuiz}
            </button>}
          </div>
          <div className="qh-search-row">
            <div className="qh-search" role="search">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
              </svg>
              <input type="search" placeholder={placeholder} aria-label={placeholder} value={search}
                onChange={event => { noteSearch(event.target.value); setSearch(event.target.value); }}
                onKeyDown={e => { if (e.key === 'Escape' || (e.key === 'Enter' && !e.nativeEvent.isComposing)) e.currentTarget.blur(); }}/>
            </div>
            <ContentLanguageSelect/>
          </div>
          {!mine && <GameSearchTerms lang={lang} game="quiz" value={search} onSelect={setSearch}/>}
        </div>
        {!mine && <QuizActivity key={lang} lang={lang}/>}
        <div className="qh-catalog">
          <nav className="qh-topics" ref={nav} aria-label={c.quizList}>
            {topics.map(value => (
              <Link key={value} to={href(value, requested)} aria-current={category === value ? 'page' : undefined}>{c[value]}</Link>
            ))}
          </nav>
          <div className="qh-sorts">
            {orders.map(order => (
              <Link key={order} to={href(category, order)} aria-current={selected === order ? 'page' : undefined}>
                {order === 'recommended' ? recommendedLabels[lang] || recommendedLabels.en : c[order]}
              </Link>
            ))}
          </div>
          <QuizCards key={JSON.stringify([lang, category, selected, term, mine, mine && user?.id])}
            pages={pages} lang={lang} copy={c} recommended={recommended} category={category} columns={columns}
            sort={sort} listingAd={listingAd} fallback={meta.indexable && !mine && !term && !search.trim()}/>
        </div>
      </div>
    </>
  );
}

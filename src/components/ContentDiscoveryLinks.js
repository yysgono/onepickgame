import publicCardRead from '../utils/publicCardRead';
import { createContext, useContext, useEffect, useState } from 'react';
import { quizReferral } from '../utils/gameMetrics';
import { Link, useLocation } from 'react-router-dom';
import latestCopy from '../seo/latestGamesCopy.json';
import detailCopy from '../seo/detailCopy.json';
import recentCopy from '../seo/recentWorldcupsCopy.json';
import recentTierCopy from '../seo/recentTierListsCopy.json';
import resultCopy from '../seo/resultDiscoveryCopy.json';
import TierCardPreview from './tierList/TierCardPreview';
import './recommendations/recommendations.css';

const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const detailPath = new RegExp('^/([a-z]{2})/(select-round|quiz|tier-list|mytop9)/(' + UUID + ')/?$', 'i');
const listPath = /^\/([a-z]{2})\/(quiz|tier-list|mytop9)\/?$/;
const kindFor = { 'select-round': 'worldcup', quiz: 'quiz', 'tier-list': 'tier', mytop9: 'nine' };
const makeKey = (pathname, search) => pathname + search;
function requestFor(pathname, search) {
  const detail = detailPath.exec(pathname);
  const route = detail || listPath.exec(pathname);
  if (!route || !Object.hasOwn(latestCopy, route[1])) return null;
  if ((detail && route[2] === 'mytop9') || (!detail && route[2] === 'quiz')) return null;
  const params = new URLSearchParams(search);
  if (['mine','edit','clone','source','preset','tag','search','creator','exclude'].some(key => params.has(key))) return null;
  if (!detail && ((params.has('category') && params.get('category') !== 'all') || params.has('sort'))) return null;
  return { lang: route[1], kind: kindFor[route[2]], id: detail?.[3] || '' };
}
function validLinks(links) {
  return Array.isArray(links) ? links.filter(item => item && typeof item.label === 'string' && detailPath.test(item.href)).slice(0, 6) : [];
}
function recentWorldcupLinks(links) {
  return validLinks(links).filter(item => detailPath.exec(item.href)?.[2] === 'select-round').slice(0, 4);
}
function readLinks(selector) {
  return [...document.querySelectorAll(selector)].map(a => {
    let tierPreview, boardPreview;
    try {
      if (a.dataset.tierPreview) tierPreview = JSON.parse(a.dataset.tierPreview);
      if (a.dataset.boardPreview) boardPreview = JSON.parse(a.dataset.boardPreview);
    } catch { /* Use the cover. */ }
    return { href: a.getAttribute('href'), label: a.querySelector('.discovery-card-title')?.textContent || a.textContent, image: a.dataset.preview, tierPreview, boardPreview };
  });
}
// Capture server-rendered links before React takes over. Direct visits need
// no API call, and in-app navigation fetches both sections together.
function readInitialDiscovery() {
  if (typeof document === 'undefined' || !document.defaultView) return null;
  const { pathname, search } = document.location;
  const request = requestFor(pathname, search);
  if (!request) return null;
  const links = validLinks(readLinks('[data-discovery="source-quiz"] a[href], [data-discovery="quiz-topic"] a[href], [data-discovery="latest-tier-lists"] a[href], [data-discovery="recent-tier-views"] a[href], [data-discovery="recent-nine-views"] a[href]'));
  const latestWorldcups = recentWorldcupLinks(readLinks('[data-discovery="latest-worldcups"] a[href]'));
  const relatedQuizzes = validLinks(readLinks('[data-discovery="related-quizzes"] a[href]'));
  const recentQuizzes = validLinks(readLinks('[data-discovery="recent-quizzes"] a[href]'));
  if (!relatedQuizzes.length && !links.length && !latestWorldcups.length && !recentQuizzes.length) return null;
  return { key: makeKey(pathname,search), links, latestWorldcups, recentQuizzes, relatedQuizzes };
}
const initial = readInitialDiscovery();
const DiscoveryContext = createContext(null);

export function ContentDiscoveryProvider({ children }) {
  const { pathname, search } = useLocation();
  const key = makeKey(pathname, search);
  const request = requestFor(pathname, search);
  const [response, setResponse] = useState(null);
  const data = initial?.key === key ? initial : response?.key === key ? response : null;
  useEffect(() => {
    const target = requestFor(pathname, search);
    if (!target || initial?.key === key) return undefined;
    const controller = new AbortController();
    const query = new URLSearchParams({ kind: target.kind, lang: target.lang });
    if (target.id) query.set('id', target.id);
    publicCardRead(fetch, '/api/content-discovery?' + query, {
      signal: controller.signal,
      reusable: value => [value?.links, value?.latestWorldcups, value?.recentQuizzes, value?.relatedQuizzes]
        .some(list => validLinks(list).length > 0),
    })
      .then(value => {
        if (!controller.signal.aborted) setResponse({
          key, links: validLinks(value?.links), latestWorldcups: recentWorldcupLinks(value?.latestWorldcups),
          recentQuizzes: validLinks(value?.recentQuizzes), relatedQuizzes: validLinks(value?.relatedQuizzes),
        });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [key, pathname, search]);
  return <DiscoveryContext.Provider value={{ request, data }}>{children}</DiscoveryContext.Provider>;
}

export function SourceQuizLink() {
  const { request, data } = useContext(DiscoveryContext) || {};
  if (request?.kind !== 'worldcup' || !request.id) return null;
  const quiz = data?.links?.find(item => item.href.startsWith('/'+request.lang+'/quiz/'));
  if (!quiz) return null;
  return <Link className="round-source-link" to={quiz.href} title={quiz.label}
    state={{quizFrom:'cup_setup'}} onClick={()=>quizReferral('cup_setup','click')}>
    {resultCopy[request.lang].sameQuiz}
  </Link>;
}

export function RecentWorldcupLinks() {
  const { request, data } = useContext(DiscoveryContext) || {};
  const links = data?.latestWorldcups;
  if (request?.kind !== 'worldcup' || !request.id || !links?.length) return null;
  return <section className="round-recent-worldcups round-detail-section" dir={request.lang === 'ar' ? 'rtl' : undefined}>
    <h2>{recentCopy[request.lang]}</h2>
    <ul className="round-recent-grid">
      {links.map(item => (
        <li key={item.href}>
          <Link className="round-recent-card" to={item.href}>
            <img
              src={typeof item.image === 'string' && /^https?:\/\//i.test(item.image) ? item.image : '/default-thumb.png'}
              alt=""
              loading="lazy"
              decoding="async"
              onError={event => {
                const image = event.currentTarget;
                if (image.getAttribute('src') !== '/default-thumb.png') image.src = '/default-thumb.png';
              }}
            />
            <span>{item.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  </section>;
}

function DiscoveryCards({ heading, links, section, lang, BoardPreview, placement }) {
  if (!links?.length) return null;
  const cards = links.slice(0, 4);
  return <section className="discovery-links discovery-card-section" data-discovery={section} dir={lang==='ar'?'rtl':undefined}>
    <h2>{heading}</h2>
    <ul className="discovery-card-grid" data-count={cards.length}>{cards.map(item => <li key={item.href}>
      <Link className="discovery-card" to={item.href} state={placement ? {quizFrom:placement} : undefined}
        onClick={placement ? ()=>quizReferral(placement,'click') : undefined}>
        {section==='recent-tier-views' && item.tierPreview?.hasTierPreview
          ? <TierCardPreview item={item.tierPreview}/>
          : BoardPreview && item.boardPreview
          ? <BoardPreview {...item.boardPreview}/>
          : <img className="discovery-card-image" src={typeof item.image==='string' && /^https?:\/\//i.test(item.image) ? item.image : '/default-thumb.png'} alt="" loading="lazy" decoding="async"
          onError={event => {
            const image = event.currentTarget;
            if (image.getAttribute('src') !== '/default-thumb.png') image.src = '/default-thumb.png';
          }}/>}
        <span className="discovery-card-title">{item.label}</span>
      </Link>
    </li>)}</ul>
  </section>;
}

export function useRelatedQuizzes() {
  const { request, data } = useContext(DiscoveryContext) || {};
  if (request?.kind !== 'quiz' || !request.id) return [];
  return (data?.relatedQuizzes || []).filter(item=>item.href.startsWith('/'+request.lang+'/quiz/') && !item.href.endsWith('/'+request.id));
}

export function RelatedQuizCards({links, lang, placement}) {
  return <DiscoveryCards heading={(resultCopy[lang] || resultCopy.en).relatedQuiz} links={links}
    section="related-quizzes" lang={lang} placement={placement}/>;
}

export function QuizDiscoveryLinks() {
  const { request, data } = useContext(DiscoveryContext) || {};
  if (request?.kind !== 'quiz' || !request.id) return null;
  const { lang } = request;
  return <>
    <DiscoveryCards heading={detailCopy[lang][0]} links={data?.links} section="quiz-topic" lang={lang}/>
    <DiscoveryCards heading={resultCopy[lang].recentQuiz} links={data?.recentQuizzes} section="recent-quizzes" placement="recent" lang={lang}/>
  </>;
}

export function RecentTopNineLinks({ BoardPreview }) {
  const { request, data } = useContext(DiscoveryContext) || {};
  if (request?.kind !== 'nine' || request.id) return null;
  return <DiscoveryCards heading={resultCopy[request.lang].recentNine} links={data?.links} section="recent-nine-views" lang={request.lang} BoardPreview={BoardPreview}/>;
}

export default function ContentDiscoveryLinks() {
  const { request, data } = useContext(DiscoveryContext) || {};
  if (request?.kind !== 'tier' || !data?.links?.length) return null;
  const latestTiers = Boolean(request.id);
  const links = latestTiers ? data.links.filter(item => {
    const match = detailPath.exec(item.href);
    return match?.[1] === request.lang && match[2] === 'tier-list' && match[3].toLowerCase() !== request.id.toLowerCase();
  }).slice(0, 4) : data.links;
  if (!links.length) return null;
  const heading = latestTiers ? recentTierCopy[request.lang] : resultCopy[request.lang].recentTier;
  return <DiscoveryCards heading={heading} links={links} section={latestTiers?'latest-tier-lists':'recent-tier-views'} lang={request.lang}/>;
}

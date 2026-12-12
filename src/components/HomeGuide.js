import React, { lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { LANGUAGES } from '../seo/sitePaths';

const GameGuide = lazy(() => import('./GameGuide'));
const routes = {
  'ideal-type-world-cup': 'worldcup',
  'quiz': 'quiz',
  'tier-list': 'tier',
  'random-pick': 'random'
};

export function HomeGuide({lang,kind}) {
  return (
    <Suspense fallback={null}>
      <GameGuide key={lang + kind} lang={lang} kind={kind} />
    </Suspense>
  );
}

export default function RouteGuide() {
  const { pathname, search } = useLocation();
  const [,lang,route,...rest] = pathname.replace(/\/+$/, '').split('/');
  if (rest.length || !LANGUAGES.includes(lang) || !Object.hasOwn(routes,route)) return null;
  const params = new URLSearchParams(search);
  if (['mine','source','preset','tag','search','creator','exclude'].some(key => params.get(key))) return null;
  if (route === 'ideal-type-world-cup' && Number(params.get('page')) > 1) return null;
  if (params.has('category') && params.get('category') !== 'all') return null;
  return <HomeGuide lang={lang} kind={routes[route]}/>;
}

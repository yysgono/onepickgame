// Capture only public titles and same-site game URLs before React replaces #root.
// Never carry a server list across languages, searches or private filters.
const paths = {
  quiz: 'quiz/',
  tiers: 'tier-list/',
  presets: 'tier-list/create/'
};
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const snapshots = new Map();

export function capturePublicLinks(root) {
  snapshots.clear();
  for (const list of root.querySelectorAll('ul[data-public-list]')) {
    const {publicList: kind, lang, category, sort} = list.dataset;
    if (!Object.hasOwn(paths, kind) || !/^[a-z]{2}$/.test(lang)) continue;
    const prefix = '/' + lang + '/' + paths[kind];
    const links = new Map();
    for (const a of list.querySelectorAll('a[href]')) {
      const href = a.pathname;
      if (a.origin !== window.location.origin && a.origin !== 'https://www.onepickgame.com') continue;
      if (!href.startsWith(prefix) || !idPattern.test(href.slice(prefix.length))) continue;
      const title = a.textContent.trim();
      if (title) links.set(href, {href, title});
    }
    snapshots.set(kind, {lang, category, sort, links: [...links.values()]});
  }
}

export function initialLinks(kind, lang, category, sort) {
  const entry = snapshots.get(kind);
  return entry && entry.lang === lang && entry.category === category && entry.sort === sort ? entry.links : [];
}

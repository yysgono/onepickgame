// Keep only text and public game links when React takes over the server page.
// Never copy markup, user sessions or the full game data into the preview.
const { LANGUAGES } = require('../seo/sitePaths');
const gameId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const origin = 'https://www.onepickgame.com';
let initial;

function captureRoutePreview(root, location) {
  initial = undefined;
  const { pathname, search } = location;
  const match = /^\/([a-z]{2})\/(select-round|result|category)\/([a-z0-9-]+)$/.exec(pathname);
  if (!match || !LANGUAGES.includes(match[1])) return;
  const [, lang, kind, id] = match;
  const category = kind === 'category';
  if (!category && !gameId.test(id)) return;
  if (search && !(category && /^\?page=[1-9]\d{0,8}$/.test(search))) return;
  const doc = root.ownerDocument;
  const path = pathname + search;
  if (doc.querySelector('link[rel="canonical"]')?.href !== origin + path) return;
  if (/\b(noindex|none)\b/i.test(doc.querySelector('meta[name="robots"]')?.content || '')) return;
  const main = root.querySelector('main');
  const heading = main?.querySelector('h1')?.textContent.trim();
  const description = doc.querySelector('meta[name="description"]')?.content;
  if (!heading || !description || !doc.title) return;

  const links = [];
  const candidates = [];
  if (category) {
    const prefix = '/' + lang + '/select-round/';
    for (const a of main.querySelectorAll('ul > li > a[href]')) {
      if (a.origin === origin && a.pathname.startsWith(prefix) && gameId.test(a.pathname.slice(prefix.length))) {
        links.push({ href: a.pathname, text: a.textContent.trim() });
        if (links.length === 12) break;
      }
    }
  } else {
    for (const item of main.querySelectorAll('section > ul > li')) {
      if (!item.querySelector('a') && item.textContent.trim()) candidates.push(item.textContent.trim());
      if (candidates.length === 12) break;
    }
  }
  initial = {
    path, heading, links, candidates,
    seo: { lang, slug: path.slice(4), title: doc.title, description,
      image: doc.querySelector('meta[property="og:image"]')?.content }
  };
}

function previewFor({ pathname, search }) {
  return initial?.path === pathname + search ? initial : undefined;
}

function discardOtherPreviews(location) {
  if (!previewFor(location)) initial = undefined;
}

module.exports = { captureRoutePreview, previewFor, discardOtherPreviews };

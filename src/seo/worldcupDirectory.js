const { WORLDCUP_SLUG } = require('./sitePaths.js');
const { parseCategoryPage } = require('./categorySeo.js');
const homeCopy = require('./worldcupHomeCopy.json');
const labels = require('./worldcupDirectoryCopy.json');

const PAGE_SIZE = 36;
const POPULAR_SIZE = 10;
const PREVIEW_SIZE = 5;

function directoryPage(value) {
  const page = parseCategoryPage(value);
  return page && page <= 9999 ? page : null;
}

// No page parameter is the game hub. An explicit page=1 starts the full list.
// Keep the old page=2 and later links, including saved links and search results.
function directoryView(pageValue, sortValue) {
  const page = directoryPage(pageValue);
  if (!page) return null;
  const preview = pageValue == null;
  const sort = !preview && sortValue === 'latest' ? 'latest' : 'popular';
  return {page, preview, sort};
}

// Read the same keys from Express query objects and React Router's URLSearchParams.
// Never put a user's query string into public metadata or use it as a cache key here.
function hasDirectoryFilters(params) {
  return ['search', 'creator', 'focus', 'q', 'tag'].some(key =>
    params instanceof URLSearchParams ? params.has(key) : Object.hasOwn(params || {}, key));
}

function directorySlug(page, sort = 'popular') {
  if (page == null) return WORLDCUP_SLUG;
  return WORLDCUP_SLUG + '?page=' + page + (sort === 'latest' ? '&sort=latest' : '');
}

function directorySeo(lang, page, sort = 'popular', params) {
  const copy = homeCopy[lang];
  if (copy && ['search','q'].some(key => params instanceof URLSearchParams ? params.has(key) : Object.hasOwn(params || {}, key))) {
    // Keep user input out of metadata, and separate filtered pages from the public hub.
    const label = require('./searchResultLabels.json')[lang];
    return Object.assign({},copy,{title:label + ' · ' + copy.title, description:label + ' · ' + labels[lang].description});
  }
  if (!copy || page == null) return copy;
  const text = labels[lang];
  const order = sort === 'latest' ? text.latest : text.popular;
  const pageName = text.page.replace('{n}', new Intl.NumberFormat(lang, {useGrouping:false}).format(page));
  const num = page > 1 ? ' · ' + pageName : '';
  const heading = text.all + num;
  const brand = lang === 'ko' ? '원픽게임' : 'OnePickGame';
  return {
    title: text.all + ' · ' + order + num + ' | ' + brand,
    heading,
    description: lang === 'ko' ? heading + ' · ' + text.description
      : (page > 1 ? pageName + ' · ' : '') + text.description
  };
}

module.exports = { PREVIEW_SIZE, PAGE_SIZE, POPULAR_SIZE, directoryPage, directoryView, hasDirectoryFilters, directorySlug, directorySeo };

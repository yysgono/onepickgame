const { WORLDCUP_SLUG } = require('./sitePaths.js');
const { parseCategoryPage } = require('./categorySeo.js');
const homeCopy = require('./worldcupHomeCopy.json');
const labels = require('./worldcupDirectoryCopy.json');

const PAGE_SIZE = 36;
const POPULAR_SIZE = 6;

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

function directorySlug(page, sort = 'popular') {
  if (page == null) return WORLDCUP_SLUG;
  return WORLDCUP_SLUG + '?page=' + page + (sort === 'latest' ? '&sort=latest' : '');
}

function directorySeo(lang, page, sort = 'popular') {
  const copy = homeCopy[lang];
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

module.exports = { PAGE_SIZE, POPULAR_SIZE, directoryPage, directoryView, directorySlug, directorySeo };

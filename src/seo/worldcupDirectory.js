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
  const [all, popular, newest] = labels[lang];
  const order = sort === 'latest' ? newest : popular;
  const num = page > 1 ? ' · ' + page : '';
  const brand = lang === 'ko' ? '원픽게임' : 'OnePickGame';
  const description = lang === 'ko'
    ? '아이돌, 애니, 게임, 음식 등 모든 주제의 이상형 월드컵을 인기순과 최신순으로 둘러보고 원하는 대결을 시작하세요.'
    : copy.description;
  return {
    title: all + ' · ' + order + num + ' | ' + brand,
    heading: all + num,
    description: all + num + ' · ' + description
  };
}

module.exports = { PAGE_SIZE, POPULAR_SIZE, directoryPage, directoryView, directorySlug, directorySeo };

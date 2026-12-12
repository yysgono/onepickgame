const { WORLDCUP_SLUG } = require('./sitePaths.js');
const { parseCategoryPage } = require('./categorySeo.js');
const homeCopy = require('./worldcupHomeCopy.json');

const PAGE_SIZE = 36;
const POPULAR_SIZE = 6;

function directoryPage(value) {
  const page = parseCategoryPage(value);
  return page && page <= 9999 ? page : null;
}

function directorySlug(page) {
  return WORLDCUP_SLUG + (page > 1 ? '?page=' + page : '');
}

function directorySeo(lang, page) {
  const copy = homeCopy[lang];
  if (!copy || page === 1) return copy;
  return Object.assign({}, copy, {
    title: copy.title.replace(/(\s*\|[^|]+)?$/, suffix => ' · ' + page + suffix),
    heading: copy.heading + ' · ' + page,
    description: page + ' · ' + copy.description
  });
}

module.exports = { PAGE_SIZE, POPULAR_SIZE, directoryPage, directorySlug, directorySeo };

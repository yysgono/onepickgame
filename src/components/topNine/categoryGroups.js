function normalizeCategory(category) {
  return category === 'person' ? 'celebrities' : category;
}

function categoryValues(category) {
  return normalizeCategory(category) === 'celebrities'
    ? ['celebrities', 'person']
    : [category];
}

// World cups and My Top 9 use different category keys. An explicit preset
// category takes priority, including the legacy "person" selection.
const labels = require('./categoryLabels.json').en;
const sourceCategories = {
  game: 'games', anime_manga: 'anime', movie_drama: 'movies',
  korea: 'celebrities', person: 'celebrities'
};

function savedCategory(value) {
  const key = normalizeCategory(value);
  return key && key !== 'all' && Object.hasOwn(labels, key) ? key : '';
}

function sourceCategory(value) {
  const key = String(value || '').replace(/-/g, '_');
  return savedCategory(key) || (Object.hasOwn(sourceCategories, key) ? sourceCategories[key] : 'other');
}

function templateCategory(cup) {
  return savedCategory(cup?.template_category) || sourceCategory(cup?.category);
}

module.exports = {normalizeCategory, categoryValues, savedCategory, sourceCategory, templateCategory};

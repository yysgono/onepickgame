function normalizeCategory(category) {
  return category === 'person' ? 'celebrities' : category;
}

function categoryValues(category) {
  return normalizeCategory(category) === 'celebrities'
    ? ['celebrities', 'person']
    : [category];
}

module.exports = {normalizeCategory, categoryValues};

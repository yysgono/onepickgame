function map(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return {}; }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
}

// A hyphen can be part of a name or topic. Only remove a known author's suffix.
function withoutAuthor(title, author) {
  const suffix = ' - ' + author;
  return author && title.endsWith(suffix) && title.length > suffix.length
    ? title.slice(0, -suffix.length).trimEnd() : title;
}

function cloneBaseTitle(value, author, labels) {
  const preset = labels._sourcePresetName;
  const title = String(value || '').trim();
  if (!title || title === preset) return title;
  // Older clones appended a UUID fragment on every copy. Presets also used
  // " - nickname (xxxxxxxx)" when a stored title was already taken.
  const base = title.replace(/(?: · [a-f0-9]{10})+$/i, '').trimEnd();
  if (base === preset) return base;
  // Legacy copies of an automatic preset can carry a *previous* owner's name.
  // Recover only an exact stored preset prefix with the old generated marker.
  if (base !== title && preset && labels._presetTitleTranslationsSaved && !labels._customPublicTitle &&
      base.startsWith(preset + ' - ') && !base.slice(preset.length + 3).includes(' - ')) {
    return preset;
  }
  const plain = withoutAuthor(base, author);
  if (plain !== base) return plain;
  const prior = base.replace(/ \([a-f0-9]{8}\)$/i, '');
  const stripped = withoutAuthor(prior, author);
  return stripped !== prior ? stripped : base;
}

// Reserve space for the entire author, even for a long localized title.
export function authoredTierTitle(value, author, disambiguator = '') {
  const base = withoutAuthor(value.trim(), author);
  const suffix = disambiguator + ' - ' + author;
  return Array.from(base).slice(0, 80 - Array.from(suffix).length).join('').trimEnd() + suffix;
}

// Rebase only a NEW clone. Editing an existing post keeps its original language.
export function localizeTierClone(payload, language, originalLanguage, descriptionFields = {}) {
  const labels = map(payload.tier_labels);
  const author = String(labels._titleAuthor || payload.sourceAuthor || payload.guest_nickname || '').trim();
  const titles = map(labels._titleTranslations);
  for (const [code, value] of Object.entries(map(payload.title_translations))) {
    if (typeof value === 'string' && value.trim()) titles[code] = value;
  }
  if (!String(titles[originalLanguage] || '').trim()) titles[originalLanguage] = payload.title;
  for (const code of Object.keys(titles)) {
    titles[code] = cloneBaseTitle(titles[code], author, labels);
    if (!titles[code]) delete titles[code];
  }
  const nextLanguage = titles[language] ? language : originalLanguage;
  const descriptions = map(descriptionFields.description_translations);
  const originalDescription = String(descriptionFields.description || '').trim();
  if (originalDescription && !String(descriptions[originalLanguage] || '').trim()) {
    descriptions[originalLanguage] = originalDescription;
  }
  const description = String(descriptions[nextLanguage] || '').trim() ||
    (nextLanguage === originalLanguage ? originalDescription : '');

  const title = titles[nextLanguage] || cloneBaseTitle(payload.title, author, labels);
  delete labels._titleAuthor;
  delete labels._customPublicTitle;
  return {
    ...payload,
    guest_nickname: '',
    title,
    title_translations: titles,
    description,
    description_translations: descriptions,
    tier_labels: {
      ...labels, _originalLanguage: nextLanguage, _titleTranslations: titles,
      _descriptionTranslations: descriptions, _description: description,
    },
  };
}

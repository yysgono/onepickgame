const { LANGUAGES } = require('./sitePaths.js');
function normalizeLanguage(value) { return String(value || '').toLowerCase().split(/[-_]/)[0]; }
function quizLanguages(quiz) {
  // Only languages with actual quiz content are indexable.
  const configured = [
    ...(Array.isArray(quiz?.content_languages) ? quiz.content_languages : []),
    quiz?.original_language,
  ];
  return [...new Set(configured.map(normalizeLanguage))].filter(l => LANGUAGES.includes(l));
}

// Use the same rule before pagination for older quizzes whose language list
// didn't repeat the original language.
function filterPlayable(query, language) {
  const lang = normalizeLanguage(language);
  if (!LANGUAGES.includes(lang)) throw Error('Invalid quiz language');
  return query.or(`content_languages.cs.{${lang}},original_language.eq.${lang}`);
}
module.exports = { normalizeLanguage, quizLanguages, filterPlayable };


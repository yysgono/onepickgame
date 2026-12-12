const guides = require('./gameGuides.json');

function escape(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

module.exports = function renderGameGuide(lang, kind) {
  if (!Object.hasOwn(guides, lang)) lang = 'en';
  const copy = guides[lang];
  const guide = copy[kind];
  const questions = guide.questions.map(([question, answer]) =>
    `<details><summary>${escape(question)}</summary><p>${escape(answer)}</p></details>`
  ).join('');
  return `<section class="game-guide" lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
    <h2>${escape(copy.how)}</h2><p>${escape(guide.intro)}</p>
    <h2>${escape(copy.faq)}</h2>${questions}</section>`;
};

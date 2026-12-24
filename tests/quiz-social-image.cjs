const assert = require('node:assert/strict');
const { getQuizSeo, LANGS, SITE_URL } = require('../src/seo/quizSeo.cjs');

const thumbnail = SITE_URL + '/cover.webp';
const question = SITE_URL + '/question.jpg';
for (const lang of LANGS) {
  const quiz = {
    id: 'quiz-preview', title: 'Quiz',
    description_translations: { [lang]: 'First, second.' },
    content_languages: LANGS,
    thumbnail_url: thumbnail, seo_image_url: question,
    seo_questions: [{ image_url: question }],
  };
  const image = overrides => getQuizSeo(lang, { ...quiz, ...overrides }).image;
  assert.equal(image({}), thumbnail, lang);
  assert.equal(image({ thumbnail_url: '/cover.webp' }), thumbnail);
  for (const invalid of [null, '', '   ', '/clip.mp4', 'data:text/plain,test']) {
    assert.equal(image({ thumbnail_url: invalid }), question);
  }
  assert.equal(image({ thumbnail_url: null, seo_image_url: null }), SITE_URL + '/ogimg.png');
  assert.equal(getQuizSeo(lang).image, SITE_URL + '/ogimg.png');
}

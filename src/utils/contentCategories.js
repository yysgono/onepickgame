const labels = require('../seo/categoryLabels.json');
const QUIZ_CATEGORIES = ['knowledge','animation','game','entertainment','sports','food','animals_plants','person','brands','movie_drama','travel','other'];
const QUIZ_HOME_CATEGORIES = ['animals_plants','animation','game','entertainment','sports','food','knowledge','person','movie_drama','brands','travel','other'];
const QUIZ_EXTRA_CATEGORIES = ['animals_plants','person','brands','movie_drama','travel'];
function quizCategoryLabels(language) {
 const source = labels[language] || labels.en;
 return Object.fromEntries(QUIZ_EXTRA_CATEGORIES.map(key => [key, source[key]]));
}
function quizBrowseCategoryLabels(language) {
 const categories = quizCategoryLabels(language);
 // Keep performers and other public figures distinct in the browse menu.
 categories.entertainment = require('../seo/tierListSeoData.json')[language]?.categories?.entertainment || 'Entertainment';
 return categories;
}
module.exports = {QUIZ_HOME_CATEGORIES,QUIZ_CATEGORIES,QUIZ_EXTRA_CATEGORIES,quizCategoryLabels,quizBrowseCategoryLabels};

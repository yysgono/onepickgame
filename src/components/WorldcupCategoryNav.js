// Render the same category links in the initial HTML and the interactive home.
const { createElement: el, Fragment } = require('react');
const { categoryLinks, hubFooterLinks, navigation } = require('../seo/categorySeo');

const { directorySlug } = require('../seo/worldcupDirectory');
const copy = require('../seo/worldcupDirectoryCopy.json');

function browseLinks(lang, Link) {
  const labels = copy[lang];
  return el('nav', {className:'cup-browse-links', 'aria-label':labels.all},
    ...[['popular', labels.browsePopular, '🔥'], ['latest', labels.browseLatest, '🆕']].map(([sort,label,icon]) => {
      const href = '/' + lang + '/' + directorySlug(1,sort);
      return el(Link || 'a', Link ? {key:sort, to:href} : {key:sort, href},
        el('span', {'aria-hidden':true}, icon), el('span', null, label));
    }));
}

const icons = {
  korea: ['#c55413', 'M12 2 15 8.3 22 9.2 17 14.2 18.2 21 12 17.7 5.8 21 7 14.2 2 9.2 9 8.3Z'],
  'anime-manga': ['#b36b10', 'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20M5 9H9M5 12H8M15 9H19M15 12H18'],
  game: ['#266dc7', 'M8 6H16Q20 6 21 11L22 17Q22 21 18.5 19L15.5 16H8.5L5.5 19Q2 21 2 17L3 11Q4 6 8 6ZM6 11H10M8 9V13M15.5 12H15.6M18 10H18.1'],
  person: ['#c44368', 'M16 7A4 4 0 1 1 8 7A4 4 0 1 1 16 7ZM4 21V19C4 12 20 12 20 19V21Z'],
  sports: ['#217c55', 'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12ZM5 5 19 19M5 19 19 5M11 2C10.8 8 16 13 22 13M2 11C8 11 13 16 13 22'],
  music: ['#8653bc', 'M9 17V6L20 3V14M9 10 20 7M9 17A3.5 3 0 1 1 2 17A3.5 3 0 1 1 9 17ZM20 14A3.5 3 0 1 1 13 14A3.5 3 0 1 1 20 14Z'],
  'movie-drama': ['#c7523d', 'M3 10H21V19Q21 21 19 21H5Q3 21 3 19ZM3 10 2 6 20 2 21 6ZM7 5 10 8.4M13 3.6 16 7M10 13 15 15.5 10 18Z'],
  food: ['#b86612', 'M4 3V8A3 3 0 0 0 10 8V3M7 3V21M19 21V3C15 6 14 10 14 14H19'],
  'animals-plants': ['#34804e', 'M5 17C5 15 7 14 9 11Q12 8 15 11C17 14 19 15 19 17Q19 21 15 20Q12 19 9 20Q5 21 5 17ZM5.5 9A1.7 2.2 0 1 1 2.1 9A1.7 2.2 0 1 1 5.5 9ZM11 5A1.8 2.4 0 1 1 7.4 5A1.8 2.4 0 1 1 11 5ZM16.6 5A1.8 2.4 0 1 1 13 5A1.8 2.4 0 1 1 16.6 5ZM21.9 9A1.7 2.2 0 1 1 18.5 9A1.7 2.2 0 1 1 21.9 9Z'],
  travel: ['#087f8a', 'M20 10C20 16 12 22 12 22S4 16 4 10A8 8 0 0 1 20 10ZM15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10Z'],
  brands: ['#606bbb', 'M4.5 8H19.5L21 21H3ZM8 10V7A4 4 0 0 1 16 7V10'],
  etc: ['#64748b', 'M4 4H10V10H4ZM14 4H20V10H14ZM4 14H10V20H4ZM14 14H20V20H14Z'],
  'female-idols': ['#bf4175', 'M21 8A5 5 0 1 1 11 8A5 5 0 1 1 21 8ZM11 9 3 19 5 21 15 13M9 12 12 15M13 4 20 11'],
  'male-idols': ['#4269c8', 'M3 15V12A9 9 0 0 1 21 12V15M3 14Q3 12 5 12H8V20H5Q3 20 3 18ZM21 14Q21 12 19 12H16V20H19Q21 20 21 18Z'],
  'anime-characters': ['#956533', 'M10 4Q11 12 18 13Q11 14 10 22Q9 14 2 13Q9 12 10 4ZM19 2V8M16 5H22M19 17V21M17 19H21'],
  'game-characters': ['#287d98', 'M8 13 18 3H21V6L11 16M5 11 13 19M8 16 4 20M3 19 5 21M17 7 10 14'],
  vtubers: ['#8551b3', 'M5 5H19Q22 5 22 8V16Q22 19 19 19H5Q2 19 2 16V8Q2 5 5 5ZM9 5 6 2M15 5 18 2M8 10V12M16 10V12M10 15Q12 17 14 15'],
  cheerleaders: ['#c04846', 'M3 10V15H8L18 20V5L8 10ZM8 10V15M5 15 7 21H10L8 15M21 10V15']
};

function WorldcupCategoryNav({lang, preview, Link}) {
  const links = preview ? hubFooterLinks(lang) : categoryLinks(lang);
  const title = navigation[lang].category;
  const categories = el('nav', {className:'worldcup-categories', 'aria-label':title},
    el('h2', null, title),
    ...links.map(({slug, href, label}) => {
      const [stroke, d] = icons[slug] || icons.etc;
      return el(Link || 'a', Link ? {key:slug, to:href} : {key:slug, href},
        el('svg', {width:21, height:21, viewBox:'0 0 24 24', 'aria-hidden':true,
          fill:'none', stroke, strokeWidth:1.85, strokeLinecap:'round', strokeLinejoin:'round'},
          el('path', {d})),
        el('span', null, label));
    }));
  return preview ? el(Fragment, null, browseLinks(lang, Link), categories) : categories;
}

module.exports = WorldcupCategoryNav;

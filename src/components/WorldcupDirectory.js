// The server and the browser render the same public links, including the pager.
// Plain anchors also work without a router or a successful client-side RPC.
const { createElement: element } = require('react');
const { categoryLinks, pagination } = require('../seo/categorySeo');
const { PAGE_SIZE, POPULAR_SIZE, directorySlug } = require('../seo/worldcupDirectory');
const home = require('../seo/worldcupHomeCopy.json');
const cards = require('../seo/worldcupCardCopy.json');
const stats = require('../locales/statsTableLabels.json');

function WorldcupDirectory({directory}) {
  const {lang, page, total, items} = directory;
  if (!items.length) return null;
  const labels = new Map(categoryLinks(lang).map(row => [row.key, row.label]));
  const links = pagination(lang, page, Math.ceil(total / PAGE_SIZE),
    number => '/' + lang + '/' + directorySlug(number));
  const format = new Intl.NumberFormat(lang);
  const heading = home[lang].heading;
  const title = lang === 'ko' ? '전체 이상형 월드컵' : heading;
  const count = format.format(total) + (lang === 'ko' ? '개' : '');
  const games = items.map(({id, title, plays, category, leader}, index) => {
    const popular = page === 1 && index < POPULAR_SIZE && plays > 0;
    return element('li', {key: id, className: popular ? 'cup-directory-popular' : undefined},
      element('a', {href: '/' + lang + '/select-round/' + id},
        element('span', {className: 'cup-directory-meta'},
          element('span', null, labels.get(category)),
          plays != null && element('span', null, '▶ ', cards[lang].plays, ' ', format.format(plays))),
        element('strong', null, title),
        leader && element('span', {className: 'cup-directory-leader'},
          '🏆 ', element('bdi', null, leader.name), ' · ',
          lang === 'ko' ? format.format(leader.wins) + '회 우승' : stats[lang].win_count + ' ' + format.format(leader.wins))
      )
    );
  });
  const pager = links.map(({href, label, current, rel}) =>
    element('a', {key: rel || label, href, rel, 'aria-current': current ? 'page' : undefined}, label));
  return element('section', {className: 'cup-directory', 'aria-label': title},
    element('h2', null, title, ' ', element('span', null, count)),
    element('ul', {className: 'home-shell-list'}, games),
    links.length > 0 && element('nav', {'aria-label': heading}, pager)
  );
}

module.exports = WorldcupDirectory;

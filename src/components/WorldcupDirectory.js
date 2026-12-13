// Server and browser use the same anchors, including the complete pager.
const { createElement: el } = require('react');
const { categoryLinks, pagination } = require('../seo/categorySeo');
const { PAGE_SIZE, POPULAR_SIZE, directorySlug } = require('../seo/worldcupDirectory');
const labels = require('../seo/worldcupDirectoryCopy.json');
const home = require('../seo/worldcupHomeCopy.json');
const shell = require('../seo/homeShellCopy.json');
const cards = require('../seo/worldcupCardCopy.json');

function WorldcupDirectory({directory, Link}) {
  const {lang, page, total, items, preview = false, sort = 'popular'} = directory;
  if (!items.length) return null;
  const {all, popular, latest, viewAll, wins} = labels[lang];
  const category = new Map(categoryLinks(lang).map(row => [row.key, row.label]));
  const format = new Intl.NumberFormat(lang);
  const title = preview ? shell[lang].popular : all;
  const path = (n, order) => '/' + lang + '/' + directorySlug(n, order);
  const link = (href, props, text) => Link
    ? el(Link, Object.assign({to:href}, props), text)
    : el('a', Object.assign({href}, props), text);
  const arrow = lang === 'ar' ? '←' : '→';
  const number = format.format(total);
  const heading = preview
    ? el('div', {className:'cup-directory-intro'},
        el('h2', null, title),
        el('a', {href:path(1), className:'cup-directory-all'}, viewAll.replace('{count}', number),
          el('span', {'aria-hidden':true}, arrow)))
    : el('div', {className:'cup-directory-intro'},
        el('h1', null, all, ' ', el('span', null, number + (lang === 'ko' ? '개' : ''))),
        el('nav', {className:'cup-directory-sort', 'aria-label':all},
          ...[['popular',popular],['latest',latest]].map(([value,label]) =>
            sort === value ? el('span', {key:value,'aria-current':'true'}, label)
              : link(path(1,value),{key:value},label))));
  const rows = preview ? items.slice(0,POPULAR_SIZE) : items;
  const games = rows.map(({id, title, plays, category:key, leader}, index) => {
    const top = sort === 'popular' && page === 1 && index < POPULAR_SIZE;
    return el('li', {key:id, className:top ? 'cup-directory-popular' : undefined},
      el('a', {href:'/' + lang + '/select-round/' + id, className:'cup-directory-card'},
        el('span', {className:'cup-directory-meta'},
          el('span', {className:'cup-directory-category'},
            top && el('span', {className:'cup-directory-rank'}, format.format(index+1)),
            category.get(key)),
          plays != null && el('span', {className:'cup-directory-plays'},
            el('span', {'aria-hidden':true}, '▶ '), cards[lang].plays, ' ', format.format(plays))),
        el('strong', null, title),
        leader && el('span', {className:'cup-directory-leader'},
          '🏆 ', el('bdi', null, leader.name), ' · ',
          lang === 'ko' ? format.format(leader.wins) + '회 우승' : wins + ' ' + format.format(leader.wins))
      )
    );
  });
  const links = preview ? [] : pagination(lang, page, Math.ceil(total / PAGE_SIZE), n => path(n,sort));
  const pager = links.map(({href, label, current, rel}) =>
    link(href, {key:rel || label, rel, 'aria-current':current ? 'page' : undefined}, rel ? label : format.format(Number(label))));
  return el('section', {className:'cup-directory ' + (preview ? 'cup-directory-preview' : 'cup-directory-full'), 'aria-label':title},
    !preview && el('a', {className:'cup-directory-back',href:path()}, lang === 'ar' ? '→ ' : '← ', home[lang].heading),
    heading,
    el('ul', {className:'home-shell-list'}, games),
    preview && lang === 'zh' && el('details', {lang:'zh-Hant', className:'cup-directory-guide'},
      el('summary', null, '繁體中文 · 理想型世界盃怎麼玩？'),
      el('p', null, '先選喜歡的主題和起始輪次。每場對決都是二選一，點選比較喜歡的那一方，勝出者就能晉級。一路選到決賽，看看你的冠軍和大家選的一不一樣！'),
      el('p', null, '想找更多主題？點選「查看全部」，就能依熱門程度或發布時間瀏覽所有對決。')),
    pager.length > 0 && el('nav', {className:'cup-directory-pager', 'aria-label':home[lang].heading}, pager)
  );
}
module.exports = WorldcupDirectory;

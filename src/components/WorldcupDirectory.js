// Server and browser use the same anchors, including the complete pager.
const { createElement: el } = require('react');
const { categoryLinks, pagination, topicLinks, getCategorySeo } = require('../seo/categorySeo');
const { PAGE_SIZE, POPULAR_SIZE, directorySlug } = require('../seo/worldcupDirectory');
const labels = require('../seo/worldcupDirectoryCopy.json');
const home = require('../seo/worldcupHomeCopy.json');
const shell = require('../seo/homeShellCopy.json');
const cards = require('../seo/worldcupCardCopy.json');

const hubCopy = require('../seo/worldcupHubCopy.json');
const recentLabel = require('../seo/recentWorldcupsCopy.json');

function WorldcupDirectory({directory, Link}) {
  const {lang, page, total, items, preview = false, sort = 'popular'} = directory;
  if (!items.length) return null;
  const {all, popular, latest, viewAll, wins} = labels[lang];
  const category = new Map(categoryLinks(lang).map(row => [row.key, row.label]));
  const format = new Intl.NumberFormat(lang);
  const {topic, recent = [], rising = []} = directory;
  const hub = hubCopy[lang];
  const collection = topic && getCategorySeo(lang,topic);
  const title = preview ? shell[lang].popular : collection ? collection.label : all;
  const path = (n, order) => '/' + lang + '/' + directorySlug(n, order);
  const link = (href, props, text) => Link
    ? el(Link, Object.assign({to:href}, props), text)
    : el('a', Object.assign({href}, props), text);
  const arrow = lang === 'ar' ? '←' : '→';
  const number = format.format(total);
  const topics = el('nav', {className:'cup-topics', 'aria-label':hub.browse},
    ...topicLinks(lang).map(row => row.slug === topic
      ? el('span', {key:row.slug,'aria-current':'page'}, row.label)
      : link(row.href,{key:row.slug},row.label)));
  const random = el('form', {action:'/api/worldcup-random', method:'get'},
    el('input', {type:'hidden', name:'lang', value:lang}),
    el('button', {type:'submit'}, el('span', {'aria-hidden':true}, '🎲 '), hub.random));
  const activity = (key, label, list) => list.length > 0 && el('section', {
    className:'cup-activity cup-activity-' + key, 'data-discovery':key
  }, el('h2', null, label),
    key === 'rising' && lang === 'ko' && el('p', null, '최근 7일 완주 횟수가 직전 7일보다 많이 늘어난 순서예요.'),
    el('ul', null, list.map(({id, title, delta}) =>
      el('li', {key:id}, el('a', {href:'/' + lang + '/select-round/' + id},
        el('span', null, title),
        delta && el('bdi', {dir:'ltr'}, '+' + format.format(delta) + (lang === 'ko' ? '회' : '')))))));
  const heading = collection
    ? el('div', {className:'cup-directory-intro'},
        el('h1', null, collection.label, ' ', el('span', null, number + (lang === 'ko' ? '개' : ''))),
        el('p', null, collection.description))
    : preview
    ? el('div', {className:'cup-directory-intro'},
        el('h2', null, title, ' ', el('span', {className:'cup-top-count'}, 'TOP ' + format.format(items.length))),
        el('a', {href:path(1), className:'cup-directory-all'}, viewAll.replace('{count}', number),
          el('span', {'aria-hidden':true}, arrow)))
    : el('div', {className:'cup-directory-intro'},
        el('h1', null, all, ' ', el('span', null, number + (lang === 'ko' ? '개' : ''))),
        el('nav', {className:'cup-directory-sort', 'aria-label':all},
          ...[['popular',popular],['latest',latest]].map(([value,label]) =>
            sort === value ? el('span', {key:value,'aria-current':'true'}, label)
              : link(path(1,value),{key:value},label))));
  const rows = preview ? items.slice(0,POPULAR_SIZE) : items;
  const games = rows.map(({id, title, plays, category:key, leader, image}, index) => {
    const top = sort === 'popular' && page === 1 && index < POPULAR_SIZE;
    return el('li', {key:id, className:top ? 'cup-directory-popular' : undefined},
      el('a', {href:'/' + lang + '/select-round/' + id, className:'cup-directory-card'},
        el('span', {className:'cup-directory-meta'},
          el('span', {className:'cup-directory-category'},
            top && el('span', {className:'cup-directory-rank'}, format.format(index+1)),
            category.get(key)),
          plays != null && el('span', {className:'cup-directory-plays'},
            el('span', {'aria-hidden':true}, '▶ '), cards[lang].plays, ' ', format.format(plays))),
        el('div', {className:'cup-card-body'},
          image && el('img', {src:image, alt:'', width:60, height:60, decoding:'async',
            loading:index < 2 ? 'eager' : 'lazy'}),
          el('strong', null, title)),
        leader && el('span', {className:'cup-directory-leader'},
          '🏆 ', el('bdi', null, leader.name), ' · ',
          lang === 'ko' ? format.format(leader.wins) + '회\u00a0우승' : wins + ' ' + format.format(leader.wins))
      )
    );
  });
  const links = preview || collection ? [] : pagination(lang, page, Math.ceil(total / PAGE_SIZE), n => path(n,sort));
  const pager = links.map(({href, label, current, rel}) =>
    link(href, {key:rel || label, rel, 'aria-current':current ? 'page' : undefined}, rel ? label : format.format(Number(label))));
  return el('section', {className:'cup-directory ' + (preview ? 'cup-directory-preview' : 'cup-directory-full'), 'aria-label':title},
    !preview && el('a', {className:'cup-directory-back',href:path()}, lang === 'ar' ? '→ ' : '← ', home[lang].heading),
    preview && el('div', {className:'cup-tools'}, random, topics),
    heading,
    el('ul', {className:'home-shell-list'}, games),
    preview && el('div', {className:'cup-updates'},
      activity('rising', hub.rising, rising),
      activity('latest-worldcups', recentLabel[lang], recent)),
    !preview && el('div', {className:'cup-tools'}, topics),
    preview && lang === 'zh' && el('details', {lang:'zh-Hant', className:'cup-directory-guide'},
      el('summary', null, '繁體中文 · 理想型世界盃怎麼玩？'),
      el('p', null, '先選喜歡的主題和起始輪次。每場對決都是二選一，點選比較喜歡的那一方，勝出者就能晉級。一路選到決賽，看看你的冠軍和大家選的一不一樣！'),
      el('p', null, '想找更多主題？點選「查看全部」，就能依熱門程度或發布時間瀏覽所有對決。')),
    pager.length > 0 && el('nav', {className:'cup-directory-pager', 'aria-label':home[lang].heading}, pager)
  );
}
module.exports = WorldcupDirectory;

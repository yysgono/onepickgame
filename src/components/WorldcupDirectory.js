// Server and browser use the same anchors, including the complete pager.
const { createElement: el } = require('react');
const { categoryLinks, pagination, topicLinks, getCategorySeo } = require('../seo/categorySeo');
const { PAGE_SIZE, POPULAR_SIZE, PREVIEW_SIZE, directorySlug } = require('../seo/worldcupDirectory');
const labels = require('../seo/worldcupDirectoryCopy.json');
const home = require('../seo/worldcupHomeCopy.json');
const shell = require('../seo/homeShellCopy.json');
const cards = require('../seo/worldcupCardCopy.json');

const hubCopy = require('../seo/worldcupHubCopy.json');
const recentLabel = require('../seo/recentWorldcupsCopy.json');

function icon(d) {
  return el('svg', {width:18, height:18, viewBox:'0 0 24 24', fill:'none', stroke:'currentColor',
    strokeWidth:2, strokeLinecap:'round', strokeLinejoin:'round', 'aria-hidden':true}, el('path', {d}));
}

function WorldcupDirectory({directory, Link}) {
  const {lang, page, total, items, preview = false, sort = 'popular'} = directory;
  if (!items.length) return null;
  const {all, popular, latest, viewAll, wins} = labels[lang];
  const category = new Map(categoryLinks(lang).map(row => [row.key, row.label]));
  const format = new Intl.NumberFormat(lang);
  const {topic, recent = [], last24h, rising = []} = directory;
  const hub = hubCopy[lang];
  const collection = topic && getCategorySeo(lang,topic);
  const title = preview ? shell[lang].popular : collection ? collection.label : all;
  const path = (n, order) => '/' + lang + '/' + directorySlug(n, order);
  const link = (href, props, text) => Link
    ? el(Link, Object.assign({to:href}, props), text)
    : el('a', Object.assign({href}, props), text);
  const arrow = lang === 'ar' ? '←' : '→';
  const number = format.format(total);
  const topics = !preview && el('nav', {className:'cup-topics', 'aria-label':hub.browse},
    ...topicLinks(lang).map(row => row.slug === topic
      ? el('span', {key:row.slug,'aria-current':'page'}, row.label)
      : link(row.href,{key:row.slug},row.label)));
  const activity = (key, label, list) => {
    const trending = key === 'rising';
    const daily = key === 'last24h';
    const ranked = daily || trending;
    if (!list || (!daily && !list.length)) return null;
    return el('section', {className:'cup-activity cup-activity-' + key, 'data-discovery':key},
      el('div', {className:'cup-chart-heading'},
        el('h2', null, trending && icon('M3 17l6-6 4 4 8-9m-7 0h7v7'), label,
          daily && el('span', {className:'cup-top-count'}, ' TOP ' + format.format(PREVIEW_SIZE))),
        daily && el('span', {className:'cup-change-note'}, hub.last24hNote),
        trending && lang === 'ko' && el('span', {className:'cup-change-note',
          title:'최근 7일 완주 횟수에서 직전 7일 완주 횟수를 뺀 값이에요.'}, '직전 7일 대비 완주 증가량')),
      !list.length ? el('p', {className:'cup-last24h-empty'}, hub.last24hEmpty) :
      el('ul', null, list.map(({id, title, delta, plays, image}, i) =>
        el('li', {key:id}, el('a', {href:'/' + lang + '/select-round/' + id, title},
          ranked && el('span', {className:'cup-chart-rank'}, format.format(i+1)),
          ranked ? el('span', {className:'cup-activity-game'},
            image && el('img', {key:image, src:image, alt:'', width:32, height:32, loading:'lazy', decoding:'async',
              onError:event => { event.currentTarget.hidden = true; }}),
            el('span', {className:'cup-activity-title'}, title))
            : el('span', {className:'cup-activity-title'}, title),
          ranked && el('bdi', {dir:'ltr'}, (daily ? format.format(plays) : '+' + format.format(delta)) + (lang === 'ko' ? '회' : '')))))));
  };
  const heading = collection
    ? el('div', {className:'cup-directory-intro'},
        el('h1', null, collection.label, ' ', el('span', null, number + (lang === 'ko' ? '개' : ''))),
        el('p', null, collection.description))
    : preview
    ? el('div', {className:'cup-chart-heading'},
        el('h2', null, title, ' ', el('span', {className:'cup-top-count'}, 'TOP ' + format.format(Math.min(items.length,PREVIEW_SIZE)))),
        el('div', {className:'cup-chart-actions'},
          el('a', {href:path(1), className:'cup-directory-all', 'aria-label':viewAll.replace('{count}', number)},
            lang === 'ko' ? '전체 ' + number + '개' : viewAll.replace('{count}', number),
            el('span', {'aria-hidden':true}, arrow))))
    : el('div', {className:'cup-directory-intro'},
        el('h1', null, all, ' ', el('span', null, number + (lang === 'ko' ? '개' : ''))),
        el('nav', {className:'cup-directory-sort', 'aria-label':all},
          ...[['popular',popular],['latest',latest]].map(([value,label]) =>
            sort === value ? el('span', {key:value,'aria-current':'true'}, label)
              : link(path(1,value),{key:value},label))));
  const rows = preview ? items.slice(0,PREVIEW_SIZE) : items;
  const games = rows.map(({id, title, plays, category:key, leader, image}, index) => {
    const top = sort === 'popular' && page === 1 && index < POPULAR_SIZE;
    const count = leader && (lang === 'ko' ? format.format(leader.wins) + '회\u00a0우승' : wins + ' ' + format.format(leader.wins));
    const cover = image && el('img', {src:image, alt:'', width:60, height:60, decoding:'async',
      loading:index < 2 ? 'eager' : 'lazy'});
    const href = '/' + lang + '/select-round/' + id;
    if (preview) {
      return el('li', {key:id}, el('a', {href, className:'cup-directory-card', title},
        el('span', {className:'cup-chart-rank'}, format.format(index + 1)),
        cover,
        el('div', {className:'cup-chart-game'},
          el('strong', null, title),
          el('span', {className:'cup-directory-meta'},
            category.get(key), plays != null && ' · ' + cards[lang].plays + ' ' + format.format(plays))),
        leader && el('span', {className:'cup-directory-leader', title:leader.name + ' · ' + count},
          el('bdi', null, leader.name),
          el('span', {className:'cup-win-count'},
            icon('M7 4h10v5c0 4-2 7-5 7s-5-3-5-7zM7 6H3c0 4 1 6 5 6m9-6h4c0 4-1 6-5 6m-4 4v4m-4 0h8'), count))));
    }
    return el('li', {key:id, className:top ? 'cup-directory-popular' : undefined},
      el('a', {href, className:'cup-directory-card'},
        el('span', {className:'cup-directory-meta'},
          el('span', {className:'cup-directory-category'},
            top && el('span', {className:'cup-directory-rank'}, format.format(index+1)),
            category.get(key)),
          plays != null && el('span', {className:'cup-directory-plays'},
            el('span', {'aria-hidden':true}, '▶ '), cards[lang].plays, ' ', format.format(plays))),
        el('div', {className:'cup-card-body'}, cover, el('strong', null, title)),
        leader && el('span', {className:'cup-directory-leader'},
          '🏆 ', el('bdi', null, leader.name), ' · ', count)
      )
    );
  });
  const links = preview || collection ? [] : pagination(lang, page, Math.ceil(total / PAGE_SIZE), n => path(n,sort));
  const pager = links.map(({href, label, current, rel}) =>
    link(href, {key:rel || label, rel, 'aria-current':current ? 'page' : undefined}, rel ? label : format.format(Number(label))));
  return el('section', {className:'cup-directory ' + (preview ? 'cup-directory-preview' : 'cup-directory-full'), 'aria-label':title},
    !preview && el('a', {className:'cup-directory-back',href:path()}, lang === 'ar' ? '→ ' : '← ', home[lang].heading),
    preview ? el('div', {className:'cup-charts'},
      el('div', {className:'cup-popular-chart'}, heading,
        el('ul', {className:'cup-chart-list'}, games)),
      activity('last24h', hub.last24h, last24h),
      activity('rising', hub.rising, rising))
      : el('div', null, heading, el('ul', {className:'home-shell-list'}, games)),
    preview && activity('latest-worldcups', recentLabel[lang], recent),
    !preview && el('div', {className:'cup-tools'}, topics),
    preview && lang === 'zh' && el('details', {lang:'zh-Hant', className:'cup-directory-guide'},
      el('summary', null, '繁體中文 · 理想型世界盃怎麼玩？'),
      el('p', null, '先選喜歡的主題和起始輪次。每場對決都是二選一，點選比較喜歡的那一方，勝出者就能晉級。一路選到決賽，看看你的冠軍和大家選的一不一樣！'),
      el('p', null, '想找更多主題？點選「查看全部」，就能依熱門程度或發布時間瀏覽所有對決。')),
    pager.length > 0 && el('nav', {className:'cup-directory-pager', 'aria-label':home[lang].heading}, pager)
  );
}
module.exports = WorldcupDirectory;

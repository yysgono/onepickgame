'use strict';
const { example } = require('./src/seo/resultExamples');
const labels = require('./src/seo/worldcupViewSeoCopy.json');

// The same placement data and source results are visible after React loads.
function renderExample(kind, row, lang, escape) {
  const entry = example(kind, row.id, row, lang);
  if (!entry) return '';
  const { group, selected, one, heading, oneLabel, ranked } = entry;
  const list = ranked ? 'ol' : 'ul';
  const pick = one.length ? '<p>' + escape(oneLabel) + ' · ' + escape(one[0]) + '</p>' : '';
  return '<section data-result-example="' + kind + '"><h2>' + escape(entry.labels.example) + ' · ' +
    escape(heading) + '</h2>' + pick + '<' + list + '>' +
    selected.map(name => '<li><bdi>' + escape(name) + '</bdi></li>').join('') + '</' + list + '>' +
    '<a href="/' + lang + '/result/' + group.source + '">' + escape(entry.labels.cup) +
    ' · ' + escape((labels[lang] || labels.en).result) + '</a></section>';
}
module.exports = { renderExample };

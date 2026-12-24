// Query aliases only. Do not change public labels, search history or recommendations.
const aliases = new Set(['adultstartierlist','av女優tier','javtierlist','av女優ティア表']);
function isTierAlias(term) {
  return aliases.has(String(term || '').normalize('NFKC').toLowerCase().replace(/\s+/g,''));
}
function tierLookup(term) {
  return isTierAlias(term) ? 'AV女優' : term;
}
module.exports = {isTierAlias,tierLookup};

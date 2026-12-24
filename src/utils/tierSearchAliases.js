// Query aliases only. Do not change public labels, search history or recommendations.
const aliases = new Set(['adultstartierlist','av女優tier','javtierlist','av女優ティア表']);
function isTierAlias(term) {
  return aliases.has(String(term || '').normalize('NFKC').toLowerCase().replace(/\s+/g,''));
}
function tierAliasSource(term) {
  return isTierAlias(term) ? 'f36ba254-140f-4153-b551-e0df5c90674d' : null;
}
module.exports = {tierAliasSource};

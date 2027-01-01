// Reviewed, public editorial samples only. Never infer authorship from a title,
// a display name, a timestamp, a template or a low view count. First ID = lead.
const groups = require('./reviewedExamples.json');
const tierCopy = require('./tierDetailSeoCopy.json');
const copy = require('./resultExampleCopy.json');
const byId = new Map();
for (const group of groups) {
  for (const kind of ['tier', 'nine']) {
    for (const id of group[kind]) byId.set(id, { kind, group });
  }
}

function review(kind, id) {
  const entry = byId.get(id);
  return entry && entry.kind === kind ? entry.group : null;
}

function instant(value) {
  return typeof value === 'string' ? value.replace(/\+00(?::?00)?$/, 'Z') : '';
}

// Filter AFTER paging. The other public results keep their file, order and
// lastmod. Never drop an incomplete group, even across a page boundary.
function selectExamples(kind, rows) {
  const found = new Map();
  for (const row of rows) {
    const group = review(kind, row.id);
    if (!group || instant(row.created_at) !== group.created) continue;
    if (kind === 'tier' && instant(row.updated_at) !== group.created) continue;
    if (!found.has(group)) found.set(group, new Set());
    found.get(group).add(row.id);
  }
  const omit = new Set();
  for (const [group, present] of found) {
    const ids = group[kind];
    if (ids.length >= 2 && ids.length === present.size && ids.every(id => present.has(id))) {
      ids.slice(1).forEach(id => omit.add(id));
    }
  }
  return omit.size ? rows.filter(row => !omit.has(row.id)) : rows;
}

const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
const idOf = value => value && typeof value === 'object' ? value.id : value;
const asList = v => Array.isArray(v) ? v : v == null ? [] : [v];

function tierSelection(row) {
  if (!Array.isArray(row.candidates) || !row.tiers || row.tier_labels?._customPublicTitle) return null;
  // The compact server projection numbers candidates from zero. Full rows
  // use original candidate IDs. Resolve against this row's own dictionary.
  const names = new Map(row.candidates.filter(c => c?.id != null)
    .map(c => [String(c.id), clean(c.name || c.title)]));
  const resolve = items => [...new Set(asList(items).map(idOf).filter(id => id != null)
    .map(id => names.get(String(id))).filter(Boolean))];
  const selected = resolve(row.tiers.S);
  if (!selected.length || selected.length !== row.tiers.S?.length) return null;
  return { selected, one: resolve(row.tiers.ONE_PICK).slice(0, 1) };
}

function nineSelection(row) {
  if ((row.show_names ?? row.names) !== true || row.title_is_custom || row.titleIsCustom ||
      !Array.isArray(row.slots) || row.slots.length !== 9) return null;
  const selected = row.slots.map(c => c && c.id !== 'tn-empty-cell' ? clean(c.name) : '');
  if (selected.some(name => !name) || new Set(selected).size !== 9) return null;
  return { selected, one: [] };
}

function example(kind, id, row, lang) {
  const group = review(kind, id);
  if (!group || !row || (row.id && row.id !== id) || row.unlisted || row.deleted_at ||
      row.is_public === false || (row.visibility && row.visibility !== 'public')) return null;
  const tier = kind === 'tier';
  const sources = tier ? [row.source_worldcup_id] : row.source_worldcup_ids || row.sourceIds;
  if (!Array.isArray(sources) || sources.length !== 1 || sources[0] !== group.source) return null;
  if (!(tier ? row.user_id : row.author_id || row.authorId)) return null;
  const result = tier ? tierSelection(row) : nineSelection(row);
  if (!result) return null;
  const labels = copy[lang] || copy.en;
  const grade = tierCopy[lang] || tierCopy.en;
  const heading = tier ? grade.tier.replace('{tier}', 'S') : labels.picks;
  return { kind, id, group, labels, heading, oneLabel: grade.onePick,
    ranked: !tier && row.design === 'cards' && (row.show_ranks ?? row.showRanks) === true,
    selected: result.selected, one: result.one };
}

module.exports = { example, selectExamples, clean };

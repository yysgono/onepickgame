// Optional, public, read-only data. Called on first expansion, never during SSR.
// Only select the other examples' S choices or nine labels, never their images.
const { clean } = require('./resultExamples');

async function sampleChoices(client, entry, signal) {
  const { group, kind, id } = entry;
  const peers = group[kind].filter(value => value !== id);
  const tier = kind === 'tier';
  const slots = Array.from({length: 9}, (_, i) => 'p' + i + ':slots->' + i + '->>name');
  const query = tier
    ? client.from('tier_lists').select('id,picks:tiers->S')
        .eq('source_worldcup_id', group.source).is('deleted_at', null)
    : client.from('top_nine_public_boards').select(['id', ...slots].join(','))
        .eq('show_names', true).eq('title_is_custom', false)
        .eq('source_worldcup_ids', '{' + group.source + '}');
  const { data, error } = await query.in('id', peers).eq('created_at', group.created).abortSignal(signal);
  if (error || !Array.isArray(data)) return null;
  const sets = new Map();
  for (const row of data) {
    if (!peers.includes(row.id)) continue;
    const values = tier ? row.picks : slots.map((_,i) => clean(row['p' + i]));
    if (!Array.isArray(values) || !values.length || values.some(v => typeof v !== 'string' || !v)) continue;
    sets.set(row.id, new Set(values));
  }
  return sets.size ? [...sets.values()] : null;
}

async function winners(client, source, signal) {
  // Lifetime, aggregate, positive win counts. Never use viewer-specific fields.
  const query = client.rpc('get_winner_stats', {p_cup_id:source, p_from:null, p_to:null})
    .select('candidate_id,name,win_count').gt('win_count', 0);
  const { data, error } = await query.abortSignal(signal);
  if (error || !Array.isArray(data)) return null;
  const rows = data.map(r => ({id:String(r.candidate_id ?? ''), name:clean(r.name), wins:Number(r.win_count)}));
  if (rows.some(r => !r.id || !r.name || !Number.isSafeInteger(r.wins) || r.wins <= 0)) return null;
  return rows.sort((a, b) => b.wins - a.wins);
}

async function compareExamples(client, entry, row, signal) {
  const [peers, stats] = await Promise.all([
    sampleChoices(client, entry, signal).catch(() => null),
    winners(client, entry.group.source, signal).catch(() => null)
  ]);
  const tier = entry.kind === 'tier';
  // Boards store local slot IDs. Only match unique exact names in these reviewed
  // rosters. Tier clients retain the original candidate IDs, unlike compact SSR.
  const roster = tier ? row.candidates : [];
  const items = entry.selected.map(name => {
    const matches = tier ? roster.filter(c => clean(c.name || c.title) === name) : [];
    const key = tier ? (matches.length === 1 ? String(matches[0].id) : null) : name;
    const overlap = peers && key ? peers.filter(set => set.has(key)).length : null;
    const found = (stats || []).filter(r => (tier ? r.id : r.name) === key);
    const wins = stats && key && found.length <= 1 ? found[0]?.wins || 0 : null;
    const rank = wins ? 1 + stats.filter(r => r.wins > wins).length : null;
    return {name, overlap, wins, rank};
  });
  const games = stats && stats.reduce((count, r) => count + r.wins, 0);
  const leaders = (stats || []).filter(r => r.wins === stats[0].wins);
  return {items, games, leaders, peerCount:peers?.length || 0};
}
module.exports = { compareExamples };

// Shared by React and the public HTML renderer. Tuple order is part of the v1 RPC.
const counters = [
  'win_count', 'match_wins', 'match_count', 'total_games',
  'user_win_count', 'user_match_wins', 'user_match_count', 'user_total_games',
];

function largeStatsMode(candidates, publicOnly = false) {
  if (!Array.isArray(candidates) || candidates.length < 900) return null;
  // Older rosters can rely on names and images saved alongside the votes.
  const complete = candidates.every(c => c?.id != null && (publicOnly
    ? c.name || c.title
    : c.name && c.image));
  return complete ? 'compact' : 'legacy';
}

// Use a stable, explicitly paginated projection for old rosters or a rolling
// deployment. Never interpret a timeout or a denied read as a missing function.
async function readPages(client, args, mode, signal, publicOnly) {
  const fields = ['candidate_id', ...counters];
  if (mode === 'legacy') fields.push('name', ...(publicOnly ? [] : ['image']));
  const rows = [];
  let total;
  do {
    const query = client.rpc('get_winner_stats', args, { count: 'exact' })
      .select(fields.join(',')).order('candidate_id').range(rows.length, rows.length + 999);
    const { data, count, error } = await (signal ? query.abortSignal(signal) : query);
    if (error) throw error;
    if (total === undefined) total = count;
    if (!Number.isSafeInteger(total) || count !== total || !Array.isArray(data) ||
        (!data.length && rows.length !== total)) throw Error('Incomplete winner statistics');
    for (const row of data) rows.push(fields.map(key => row[key]));
  } while (rows.length < total);
  if (rows.length !== total) throw Error('Winner statistics changed during read');
  return rows;
}

async function readLargeStats(client, args, mode, { signal, publicOnly = false } = {}) {
  if (mode === 'compact') {
    const query = client.rpc('opg_worldcup_stats_compact_v1', args);
    const { data, error } = await (signal ? query.abortSignal(signal) : query);
    if (!error) return data;
    if (signal?.aborted || !['PGRST202', '42883'].includes(error.code)) throw error;
  }
  return readPages(client, args, mode, signal, publicOnly);
}

// Keep historical rows in the snapshot for lifetime totals. The existing
// candidate filters still decide which rows to display in the ranking.
function expandStats(tuples, mode, candidates = null) {
  if (!Array.isArray(tuples)) throw Error('Invalid winner statistics');
  const byId = new Map();
  for (const candidate of candidates || []) {
    const id = String(candidate?.id);
    if (!byId.has(id)) byId.set(id, candidate);
  }
  const seen = new Set();
  const expected = mode === 'compact' ? 9 : candidates ? 11 : 10;
  return tuples.map(tuple => {
    if (!Array.isArray(tuple) || tuple.length !== expected || typeof tuple[0] !== 'string' ||
        !tuple[0] || seen.has(tuple[0])) throw Error('Invalid candidate in winner statistics');
    seen.add(tuple[0]);
    const row = { candidate_id: tuple[0] };
    for (let i = 0; i < counters.length; i++) {
      const value = tuple[i + 1];
      if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid winner statistic');
      if (candidates || i < 4) row[counters[i]] = value;
    }
    if (candidates) {
      const candidate = byId.get(tuple[0]);
      row.name = candidate?.name || tuple[9] || '';
      row.image = candidate?.image || tuple[10] || '';
    } else if (mode === 'legacy') {
      row.name = tuple[9];
    }
    return row;
  });
}

module.exports = { largeStatsMode, readLargeStats, expandStats };

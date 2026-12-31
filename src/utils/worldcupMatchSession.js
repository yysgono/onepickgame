// One immutable bracket per round. Each committed choice appends exactly one
// match, and round transitions reset idx, so undo needs no copies of the draw.
function canUndoMatch(idx, roundNum, history) {
  return idx > 0 && history.length >= idx && history[history.length - 1].round === roundNum;
}

// Store IDs only once, including when the same winner appears in every round.
// The table covers the actual draw, not thousands of other eligible players.
function encodeMatchSession(state) {
  const ids = [];
  const positions = new Map();
  function ref(candidate) {
    if (candidate == null) return null;
    const id = String(candidate.id);
    if (!positions.has(id)) {
      positions.set(id, ids.length);
      ids.push(id);
    }
    return positions.get(id);
  }
  return JSON.stringify({
    version: 2, ids,
    cupId: state.cupId, selectedCount: state.selectedCount,
    gameMetric: state.gameMetric, distinctRoster: state.distinctRoster,
    idx: state.idx, roundNum: state.roundNum,
    bracket: state.bracket.map(pair => pair.map(ref)),
    pendingWinners: state.pendingWinners.map(ref),
    matchHistory: state.matchHistory.map(m => [m.round, ref(m.c1), ref(m.c2), ref(m.winner)]),
    showResurrect: state.showResurrect, resurrectUsed: state.resurrectUsed,
    eliminatedCandidates: state.eliminatedCandidates.map(ref),
    advanceCandidates: state.advanceCandidates.map(ref),
    selElim: state.selElim.map(ref), selAdv: state.selAdv.map(ref),
  });
}

// Resolve by ID, never the current position. Renames, new media, additions and
// reordering are safe. An unresolvable player must not be silently substituted.
function decodeMatchSession(raw, cup, count) {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (!s || String(s.cupId) !== String(cup.id) || Number(s.selectedCount) !== Number(count) ||
        !Array.isArray(s.bracket) || !s.bracket.length || s.bracket.length > count ||
        !Number.isInteger(s.idx) || s.idx < 0 || s.idx > s.bracket.length ||
        !Number.isInteger(s.roundNum) || s.roundNum < 1 || s.roundNum > 32) return null;
    const compact = s.version === 2;
    if (!compact && s.version != null) return null;
    const roster = new Map();
    for (const c of cup.data) {
      if (c?.id != null && !roster.has(String(c.id))) roster.set(String(c.id), c);
    }
    if (compact && (!Array.isArray(s.ids) || s.ids.length > roster.size ||
        new Set(s.ids).size !== s.ids.length || s.ids.some(id => !roster.has(id)))) return null;
    const resolve = value => {
      if (value === null) return null;
      const id = compact ? (Number.isInteger(value) ? s.ids[value] : undefined) : value?.id;
      const candidate = id == null ? null : roster.get(String(id));
      if (!candidate) throw Error('Missing candidate');
      return candidate;
    };
    function list(rows = []) {
      const result = rows.map(resolve);
      if (result.includes(null) || new Set(result).size !== result.length) throw Error('Invalid entrants');
      return result;
    }
    const bracket = s.bracket.map(pair => {
      if (!Array.isArray(pair) || pair.length !== 2 || pair.every(v => v === null)) throw Error('Invalid pair');
      return pair.map(resolve);
    });
    const pendingWinners = list(s.pendingWinners);
    const participants = bracket.flat().filter(Boolean).concat(pendingWinners);
    if (participants.length > count || new Set(participants).size !== participants.length ||
        (s.roundNum !== 1 && pendingWinners.length)) return null;
    // Old snapshots contain full candidate objects and a bulky historyStack.
    // Discard that stack. Only the committed history determines undo points.
    const history = s.matchHistory || [];
    if (!Array.isArray(history) || history.length < s.idx || history.length > count) return null;
    const preceding = history.length - s.idx;
    // Each earlier match removes one player. A rescue is an equal swap.
    if (preceding + participants.length > count || preceding < s.roundNum - 1) return null;
    let lastRound = 0;
    const seenInRound = new Set();
    const matchHistory = history.map((m, i) => {
      const [round, left, right, won] = compact ? m : [m.round ?? 1, m.c1, m.c2, m.winner];
      const c1 = resolve(left), c2 = resolve(right), winner = resolve(won);
      if (!winner || (winner !== c1 && winner !== c2) || c1 === c2 ||
          !Number.isInteger(round) || round < 1 || round < lastRound || round > lastRound + 1 ||
          (i < preceding ? round >= s.roundNum :
            round !== s.roundNum || c1 !== bracket[i - preceding][0] || c2 !== bracket[i - preceding][1])) {
        throw Error('Invalid match');
      }
      if (round !== lastRound) seenInRound.clear();
      lastRound = round;
      for (const c of [c1, c2]) {
        if (!c) continue;
        if (seenInRound.has(c)) throw Error('Repeated participant');
        seenInRound.add(c);
      }
      return { round, c1, c2, winner };
    });
    if (lastRound !== (s.idx ? s.roundNum : s.roundNum - 1)) return null;
    const advanceCandidates = list(s.advanceCandidates), eliminatedCandidates = list(s.eliminatedCandidates);
    const selAdv = list(s.selAdv), selElim = list(s.selElim);
    if (s.showResurrect) {
      const advanced = new Set(pendingWinners.concat(matchHistory.slice(preceding).map(m => m.winner)));
      if (s.resurrectUsed || s.idx !== bracket.length || advanceCandidates.length !== 16 ||
          advanced.size !== 16 || advanceCandidates.some(c => !advanced.has(c)) ||
          eliminatedCandidates.some(c => advanced.has(c)) ||
          selAdv.length > 4 || selElim.length > 4 || selAdv.some(c => !advanced.has(c)) ||
          selElim.some(c => !eliminatedCandidates.includes(c))) return null;
    } else if (advanceCandidates.length || eliminatedCandidates.length || selAdv.length || selElim.length) {
      return null;
    }
    return {
      idx: s.idx, roundNum: s.roundNum, bracket, pendingWinners, matchHistory,
      gameMetric: s.gameMetric || null, distinctRoster: s.distinctRoster === true,
      showResurrect: Boolean(s.showResurrect), resurrectUsed: Boolean(s.resurrectUsed),
      eliminatedCandidates, advanceCandidates, selElim, selAdv,
    };
  } catch {
    return null;
  }
}

module.exports = { canUndoMatch, encodeMatchSession, decodeMatchSession };

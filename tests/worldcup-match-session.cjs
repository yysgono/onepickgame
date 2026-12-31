const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { encodeMatchSession, decodeMatchSession, canUndoMatch } = require('../src/utils/worldcupMatchSession');

const source = readFileSync('src/components/Match.js', 'utf8');
const draw = Function(source.slice(source.indexOf('function nextPowerOfTwo('), source.indexOf('function truncateNames('))
  + 'return {makeFirstRound, makeNextRound}')();
const undo = Function('game', 'canUndoMatch', 'selectedIdx', [
  'const {idx, roundNum, matchHistory, showResurrect} = game;',
  'const setIdx = n => game.idx = n, setMatchHistory = rows => game.matchHistory = rows;',
  'const setSelectedIdx = () => {}, autoByeIdxRef = {}, pickingGuardRef = {};',
  source.slice(source.indexOf('function handleBack()'), source.indexOf('const STAGE_SIZE =')),
  'handleBack();',
].join('\n'));

function tournament(size, count = size) {
  const cup = {id: randomUUID(), data: Array.from({length: size}, (_, i) => ({
    id: randomUUID(), name: 'entrant-' + i, image: 'https://example.org/' + 'a'.repeat(400) + i,
  }))};
  const {matches, byes} = draw.makeFirstRound(cup.data.slice(0, count));
  const game = {
    cupId: cup.id, selectedCount: count, bracket: matches, pendingWinners: byes,
    idx: 0, roundNum: 1, distinctRoster: true, matchHistory: [], gameMetric: {id: randomUUID()},
    resurrectUsed: false, showResurrect: false, eliminatedCandidates: [], advanceCandidates: [],
    selElim: [], selAdv: [],
  };
  return {cup, game};
}

function play(game, until = game.bracket.length) {
  while (game.idx < until) {
    const pair = game.bracket[game.idx];
    game.matchHistory.push({round: game.roundNum, c1: pair[0], c2: pair[1], winner: pair[game.idx % 2]});
    game.idx++;
  }
}

function winners(game) {
  return game.pendingWinners.concat(game.matchHistory.slice(-game.bracket.length).map(m => m.winner));
}

test('5,000 candidates, byes, compact storage and updated image sources after a language switch', () => {
  const {cup, game} = tournament(5000);
  assert.equal(game.pendingWinners.length, 3192);
  assert.equal(game.bracket.length, 904);
  play(game, 300);
  const raw = encodeMatchSession(game);
  assert.ok(raw.length < 300000);
  assert.doesNotMatch(raw, /entrant-|https:|historyStack/);
  const changed = game.bracket[299][1];
  const fresh = {...changed, name: 'new', imageSourceUrl: 'https://example.org/new'};
  cup.data = cup.data.map(c => c === changed ? fresh : c).reverse();
  cup.data.push({id: randomUUID()});
  const restored = decodeMatchSession(raw, cup, 5000);
  assert.equal(restored.matchHistory[299].winner, fresh);
  assert.equal(restored.bracket[299][1], fresh);
  assert.deepEqual(restored.gameMetric, game.gameMetric);
  undo(restored, canUndoMatch, 0);
  assert.equal(restored.idx, 300, 'ignore clicks while animating');
  undo(restored, canUndoMatch, null);
  assert.equal(restored.idx, 299);
  assert.equal(restored.matchHistory.length, 299);
  assert.deepEqual(restored.pendingWinners, game.pendingWinners);
});

test('complete 2, 7, 32 and 5,000-player tournaments restore every round and undo stays in that round', () => {
  for (const n of [2, 7, 32, 5000]) {
    const {cup, game} = tournament(n);
    for (;;) {
      const priorCount = game.matchHistory.length;
      const start = decodeMatchSession(encodeMatchSession(game), cup, n);
      assert.equal(start.idx, 0);
      assert.equal(start.roundNum, game.roundNum);
      play(game);
      const raw = encodeMatchSession(game);
      assert.ok(raw.length < 350000);
      const restored = decodeMatchSession(raw, cup, n);
      assert.equal(restored.matchHistory.length, game.matchHistory.length);
      assert.equal(restored.matchHistory.at(-1).winner, game.matchHistory.at(-1).winner);
      undo(restored, canUndoMatch, null);
      assert.equal(restored.idx, game.idx - 1);
      if (restored.idx === 0) {
        undo(restored, canUndoMatch, null);
        assert.equal(restored.matchHistory.length, priorCount);
      }
      const next = winners(game);
      if (next.length === 1) break;
      if (next.length === 16 && n >= 32) game.resurrectUsed = true;
      game.bracket = draw.makeNextRound(next);
      game.pendingWinners = [];
      game.roundNum++;
      game.idx = 0;
      assert.equal(canUndoMatch(game.idx, game.roundNum, game.matchHistory), false);
    }
    assert.equal(game.matchHistory.length, n - 1);
  }
});

test('legacy state drops undo snapshots, resolves current objects and preserves rescue swaps beyond the draw', () => {
  const {cup, game} = tournament(5000, 32);
  play(game);
  game.showResurrect = true;
  game.advanceCandidates = winners(game);
  game.eliminatedCandidates = cup.data.filter(c => !game.advanceCandidates.includes(c));
  game.selElim = [cup.data[4999]];
  game.selAdv = game.advanceCandidates.slice(0, 1);
  const legacy = JSON.stringify({...game, historyStack: [{idx: 0}], distinctRoster: undefined});
  for (const [raw, distinct] of [[legacy, false], [encodeMatchSession(game), true]]) {
    const restored = decodeMatchSession(raw, cup, 32);
    assert.equal(restored.historyStack, undefined);
    assert.equal(restored.distinctRoster, distinct);
    assert.equal(restored.selElim[0], cup.data[4999]);
    assert.equal(restored.selAdv[0], restored.advanceCandidates[0]);
    undo(restored, canUndoMatch, null);
    assert.equal(restored.idx, 16);
  }
  game.selElim = game.selAdv;
  assert.equal(decodeMatchSession(encodeMatchSession(game), cup, 32), null);
});

test('missing players, stale sessions and corrupt references fall back to a fresh draw', () => {
  const {cup, game} = tournament(8);
  play(game, 2);
  const raw = encodeMatchSession(game);
  assert.equal(decodeMatchSession('{', cup, 8), null);
  assert.equal(decodeMatchSession(raw, cup, 4), null);
  assert.equal(decodeMatchSession(raw, {...cup, id: 'other'}, 8), null);
  for (const corrupt of [
    s => s.roundNum = 2, s => s.idx++, s => s.ids[1] = s.ids[0], s => s.bracket[0][0] = -1,
    s => s.bracket[1] = s.bracket[0], s => s.matchHistory[0][3] = 3,
    s => s.matchHistory[1][0]++, s => s.version++, s => s.pendingWinners.push(0),
  ]) {
    const data = JSON.parse(raw);
    corrupt(data);
    assert.equal(decodeMatchSession(JSON.stringify(data), cup, 8), null);
  }
  cup.data.pop();
  assert.equal(decodeMatchSession(raw, cup, 8), null);
});

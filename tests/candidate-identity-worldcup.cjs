const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { uniqueCandidates } = require('../src/utils/candidateIdentity');

// Exercise the Match handlers without mounting the full page or calling the DB.
const page = fs.readFileSync('src/components/Match.js', 'utf8');
function block(start, end) {
  const i = page.indexOf(start), j = page.indexOf(end, i);
  assert.ok(i >= 0 && j > i);
  return page.slice(i, j);
}
const draw = Function('cup', 'uniqueCandidates', 'distinctRoster', 'selectedCount', 'shuffle',
  block('const seen =', 'try {') + 'return players;');
const restore = Function('savedState', 'distinctRoster', 'setBracket',
  block('distinctRoster.current = savedState', 'setPendingWinners(savedState'));
const rescue = Function('cup', 'uniqueCandidates', 'distinctRoster', 'nextRoundCandidates', 'resurrectUsed',
  block('const rescuePool =', 'setShowResurrect(') + 'return eliminated; } return null;');

for (const [id, primary, alternate] of [
  ['70e27e0e-1112-4785-b2f6-7aee5f508b0e', '243634b9-1470-4d2a-805d-d0285272fed0', '5c65c16d-0d1e-4721-b7bf-08d700f8bd5d'],
  ['9117e591-dbf2-4145-84ec-9d81c3dd842b', '55142663-caff-4fc8-b075-536be3fb0fb4', '37781fcf-7584-4034-abdd-a8f7aa445664'],
]) {
  test('new draws and restored rescue pools in ' + id, () => {
    const others = Array.from({ length: 32 }, (_, i) => ({ id: String(i) }));
    const cup = { id, data: Object.freeze([{ id: alternate }, { id: primary }, ...others]) };
    const flag = { current: false };
    for (const count of [16, 32, 34]) {
      const players = draw(cup, uniqueCandidates, flag, count, rows => rows);
      assert.deepEqual(players, cup.data.slice(1, count + 1));
      assert.equal(flag.current, true);
    }
    assert.match(page, /distinctRoster:\s*distinctRoster\.current/);
    for (const legacy of [true, false]) {
      const bracket = [cup.data[legacy ? 0 : 1], ...others.slice(0, 15)];
      const saved = legacy ? { bracket } : { bracket, distinctRoster: true };
      restore(saved, flag, rows => assert.deepEqual(rows, bracket));
      assert.equal(flag.current, !legacy);
      const pool = rescue(cup, uniqueCandidates, flag, bracket, false);
      assert.deepEqual(pool, legacy ? [cup.data[1], ...others.slice(15)] : others.slice(15));
      assert.equal(rescue(cup, uniqueCandidates, flag, bracket, true), null);
    }
  });
}

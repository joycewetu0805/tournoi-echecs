// @ts-nocheck
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { swissPairings, roundRobinPairings, roundRobinRoundCount } from '../lib/pairing.ts';

const entrant = (id, points = 0, elo = 1200, opponents = [], hadBye = false) => ({ id, points, elo, opponents, hadBye });

test('suisse : nombre pair, tout le monde est apparie une fois', () => {
  const pairs = swissPairings([entrant('a'), entrant('b'), entrant('c'), entrant('d')]);
  assert.equal(pairs.length, 2);
  const ids = pairs.flatMap((p) => [p.white, p.black]);
  assert.deepEqual([...ids].sort(), ['a', 'b', 'c', 'd']);
});

test('suisse : evite les revanches', () => {
  const pairs = swissPairings([
    entrant('a', 1, 1500, ['b']),
    entrant('b', 1, 1400, ['a']),
    entrant('c', 0, 1300, ['d']),
    entrant('d', 0, 1200, ['c'])
  ]);
  for (const p of pairs) {
    const key = [p.white, p.black].sort().join('-');
    assert.notEqual(key, 'a-b');
    assert.notEqual(key, 'c-d');
  }
});

test('suisse : nombre impair, bye au plus faible sans bye anterieur', () => {
  const pairs = swissPairings([
    entrant('a', 2, 1500),
    entrant('b', 1, 1400),
    entrant('c', 1, 1300),
    entrant('d', 0, 1200),
    entrant('e', 0, 1100, [], true)
  ]);
  const bye = pairs.filter((p) => p.black === null);
  assert.equal(bye.length, 1);
  assert.equal(bye[0].white, 'd');
  assert.equal(pairs.length, 3);
});

test('suisse : revanche autorisee si aucune autre solution', () => {
  const pairs = swissPairings([entrant('a', 1, 1200, ['b']), entrant('b', 0, 1200, ['a'])]);
  assert.deepEqual(pairs, [{ white: 'a', black: 'b' }]);
});

for (const n of [4, 5, 6]) {
  test(`toutes-rondes : chaque paire se rencontre exactement une fois (n=${n})`, () => {
    const players = Array.from({ length: n }, (_, i) => `p${i}`);
    const rounds = roundRobinRoundCount(n);
    assert.equal(rounds, n % 2 === 0 ? n - 1 : n);
    const seen = new Map();
    const byes = new Map();
    for (let r = 1; r <= rounds; r += 1) {
      const pairs = roundRobinPairings(players, r);
      const inRound = pairs.flatMap((p) => [p.white, p.black]).filter(Boolean);
      assert.equal(new Set(inRound).size, n, `ronde ${r} : chaque joueur une seule fois`);
      for (const p of pairs) {
        if (p.black === null) {
          byes.set(p.white, (byes.get(p.white) ?? 0) + 1);
          continue;
        }
        const key = [p.white, p.black].sort().join('-');
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
    }
    assert.equal(seen.size, (n * (n - 1)) / 2);
    for (const count of seen.values()) assert.equal(count, 1);
    if (n % 2 === 1) {
      assert.equal(byes.size, n);
      for (const count of byes.values()) assert.equal(count, 1);
    }
  });
}

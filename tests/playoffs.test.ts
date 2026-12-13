// @ts-nocheck
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupRoundCount, pairNeighbours, qualifierCount, resolveTie, stageLabel, usesFullSchedule } from '../lib/playoffs.ts';

test('qualifiés : 8 dès 8 joueurs, 4 de 4 à 7, 2 en dessous', () => {
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8, 9, 12].map(qualifierCount), [2, 2, 4, 4, 4, 4, 8, 8, 8]);
});

test('phase de classement : même nombre de parties pour tous', () => {
  // pair : le nombre demandé, au plus n-1
  assert.equal(groupRoundCount(8, 3), 3);
  assert.equal(groupRoundCount(8, 20), 7);
  assert.equal(groupRoundCount(4, 3), 3);
  // impair : tout le monde se rencontre (n rondes, 1 repos chacun)
  assert.equal(groupRoundCount(7, 3), 7);
  assert.equal(groupRoundCount(9, 3), 9);
  assert.equal(usesFullSchedule(8, 3), false);
  assert.equal(usesFullSchedule(8, 7), true);
  assert.equal(usesFullSchedule(9, 9), true);
});

test('tableau niveau par niveau : 1-2, 3-4, 5-6, 7-8', () => {
  assert.deepEqual(pairNeighbours([1, 2, 3, 4, 5, 6, 7, 8]), [[1, 2], [3, 4], [5, 6], [7, 8]]);
  assert.deepEqual([4, 2, 1].map(stageLabel), ['Quarts de finale', 'Demi-finales', 'Finale']);
});

const g = (leg, status, winner_id = null) => ({ leg, status, winner_id });

test('confrontation aller-retour : score, belle, avantage au mieux classé', () => {
  assert.deepEqual(resolveTie('a', 'b', [g(1, 'completed', 'a'), g(2, 'scheduled')]), { state: 'pending' });
  // 2-0
  const r1 = resolveTie('a', 'b', [g(1, 'completed', 'b'), g(2, 'completed', 'b')]);
  assert.equal(r1.winner, 'b');
  // 1,5-0,5
  assert.equal(resolveTie('a', 'b', [g(1, 'draw'), g(2, 'completed', 'a')]).winner, 'a');
  // 1-1 -> belle
  assert.equal(resolveTie('a', 'b', [g(1, 'completed', 'a'), g(2, 'completed', 'b')]).state, 'needs_decider');
  assert.equal(resolveTie('a', 'b', [g(1, 'draw'), g(2, 'draw')]).state, 'needs_decider');
  // belle gagnée par b
  const r2 = resolveTie('a', 'b', [g(1, 'completed', 'a'), g(2, 'completed', 'b'), g(3, 'completed', 'b')]);
  assert.equal(r2.winner, 'b');
  assert.equal(r2.byDecider, true);
  // belle nulle -> a (mieux classé)
  const r3 = resolveTie('a', 'b', [g(1, 'draw'), g(2, 'draw'), g(3, 'draw')]);
  assert.equal(r3.winner, 'a');
  assert.equal(r3.bySeed, true);
  // forfait = victoire
  assert.equal(resolveTie('a', 'b', [g(1, 'forfeit', 'b'), g(2, 'forfeit', 'b')]).winner, 'b');
});

// @ts-nocheck
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeStandings } from '../lib/standings.ts';

test('classement : victoire, nulle, forfait, bye et Buchholz', () => {
  const table = computeStandings(
    ['a', 'b', 'c', 'd'],
    [
      { player1_id: 'a', player2_id: 'b', status: 'completed', winner_id: 'a' },
      { player1_id: 'c', player2_id: 'd', status: 'draw', winner_id: null },
      { player1_id: 'a', player2_id: 'c', status: 'forfeit', winner_id: 'c' },
      { player1_id: 'b', player2_id: null, status: 'completed', winner_id: 'b' },
      { player1_id: 'd', player2_id: 'b', status: 'scheduled', winner_id: null }
    ]
  );
  const by = Object.fromEntries(table.map((s) => [s.player_id, s]));
  // bareme championnat : victoire 3, nulle 1, defaite 0
  assert.equal(by.a.points, 3);
  assert.equal(by.b.points, 3); // bye en suisse = victoire
  assert.equal(by.c.points, 4);
  assert.equal(by.d.points, 1);
  assert.equal(by.b.hadBye, true);
  assert.equal(by.c.draws, 1);
  assert.equal(by.a.losses, 1);
  // match non joue : compte comme adversaire mais pas comme partie jouee
  assert.equal(by.d.played, 1);
  // Buchholz de a = points(b) + points(c) = 3 + 4
  assert.equal(by.a.buchholz, 7);
  assert.equal(table[0].player_id, 'c');
});

test('championnat : exempt = repos (0 point), egalite departagee par les victoires', () => {
  const table = computeStandings(
    ['a', 'b', 'c'],
    [
      { player1_id: 'a', player2_id: 'b', status: 'draw', winner_id: null },
      { player1_id: 'a', player2_id: 'b', status: 'draw', winner_id: null },
      { player1_id: 'a', player2_id: 'b', status: 'draw', winner_id: null },
      { player1_id: 'c', player2_id: 'a', status: 'completed', winner_id: 'c' },
      { player1_id: 'b', player2_id: null, status: 'completed', winner_id: 'b' }
    ],
    { byeCountsAsWin: false }
  );
  const by = Object.fromEntries(table.map((s) => [s.player_id, s]));
  assert.equal(by.b.points, 3); // 3 nulles, le repos ne rapporte rien
  assert.equal(by.b.wins, 0);
  assert.equal(by.c.points, 3); // 1 victoire
  assert.equal(by.a.points, 3); // 3 nulles + 1 defaite
  // trois joueurs a 3 points : c passe devant grace a sa victoire
  assert.equal(table[0].player_id, 'c');
});

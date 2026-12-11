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
  assert.equal(by.a.points, 1);
  assert.equal(by.b.points, 1); // bye
  assert.equal(by.c.points, 1.5);
  assert.equal(by.d.points, 0.5);
  assert.equal(by.b.hadBye, true);
  assert.equal(by.c.draws, 1);
  assert.equal(by.a.losses, 1);
  // match non joue : compte comme adversaire mais pas comme partie jouee
  assert.equal(by.d.played, 1);
  // Buchholz de a = points(b) + points(c) = 1 + 1.5
  assert.equal(by.a.buchholz, 2.5);
  assert.equal(table[0].player_id, 'c');
});

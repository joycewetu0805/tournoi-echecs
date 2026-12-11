// @ts-nocheck
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankByPoints, rankByRating } from '../lib/ranking.ts';

const p = (id, wins, draws, losses, rapid = null, elo = 1200) => ({
  id, display_name: id, country: null, chesscom_username: null, chesscom_rapid: rapid, chesscom_blitz: null, chesscom_bullet: null, elo, wins, draws, losses
});

test('classement général : points (3/1/0), puis victoires, puis moins de défaites', () => {
  const ranked = rankByPoints([p('a', 2, 0, 3), p('b', 3, 0, 0), p('c', 2, 2, 0), p('d', 2, 0, 1), p('e', 0, 0, 0)]);
  assert.deepEqual(ranked.map((r) => r.id), ['b', 'c', 'd', 'a', 'e']);
  assert.equal(ranked[1].points, 8);
  assert.equal(ranked[1].played, 4);
  assert.equal(ranked[1].winRate, 50);
  assert.equal(ranked[4].winRate, 0);
});

test('classement Elo : joueurs sans Elo chess.com en bas', () => {
  const ranked = rankByRating([p('x', 0, 0, 0, null, 1500), p('y', 0, 0, 0, 900), p('z', 0, 0, 0, 1400)]);
  assert.deepEqual(ranked.map((r) => r.id), ['z', 'y', 'x']);
});

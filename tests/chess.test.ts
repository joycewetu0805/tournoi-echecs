// @ts-nocheck
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chesscomOutcome, lichessOutcome, parseTimeControl } from '../lib/chess.ts';
import { computeEloDelta } from '../lib/elo.ts';

const lichess = (status, winner, white = 'Alice', black = 'Bob') => ({
  id: 'abcd1234',
  status,
  winner,
  players: { white: { user: { id: white.toLowerCase(), name: white } }, black: { user: { id: black.toLowerCase(), name: black } } }
});

test('lichess : victoire des noirs', () => {
  assert.deepEqual(lichessOutcome(lichess('resign', 'black'), 'alice', 'BOB'), {
    winner: 'bob',
    url: 'https://lichess.org/abcd1234',
    externalId: 'abcd1234'
  });
});

test('lichess : nulle', () => {
  assert.equal(lichessOutcome(lichess('draw', undefined), 'alice', 'bob').winner, null);
});

test('lichess : partie en cours ou annulee ignoree', () => {
  assert.equal(lichessOutcome(lichess('started'), 'alice', 'bob'), null);
  assert.equal(lichessOutcome(lichess('created'), 'alice', 'bob'), null);
  assert.equal(lichessOutcome(lichess('aborted'), 'alice', 'bob'), null);
});

test('lichess : mauvais joueurs ignores', () => {
  assert.equal(lichessOutcome(lichess('mate', 'white', 'Alice', 'Carol'), 'alice', 'bob'), null);
});

const chesscom = (whiteResult, blackResult, endTime = 2_000_000_000, white = 'Alice', black = 'Bob') => ({
  url: 'https://www.chess.com/game/live/123456',
  end_time: endTime,
  rules: 'chess',
  white: { username: white, result: whiteResult },
  black: { username: black, result: blackResult }
});

test('chess.com : victoire des noirs', () => {
  const outcome = chesscomOutcome(chesscom('resigned', 'win'), 'ALICE', 'bob', 0);
  assert.equal(outcome.winner, 'bob');
  assert.equal(outcome.externalId, '123456');
});

test('chess.com : nulle', () => {
  assert.equal(chesscomOutcome(chesscom('agreed', 'agreed'), 'alice', 'bob', 0).winner, null);
});

test('chess.com : partie jouee avant le match ignoree', () => {
  assert.equal(chesscomOutcome(chesscom('win', 'timeout', 1000), 'alice', 'bob', 2_000_000), null);
});

test('chess.com : mauvais joueurs ou variante ignores', () => {
  assert.equal(chesscomOutcome(chesscom('win', 'timeout', 2e9, 'Alice', 'Carol'), 'alice', 'bob', 0), null);
  assert.equal(chesscomOutcome({ ...chesscom('win', 'timeout'), rules: 'chess960' }, 'alice', 'bob', 0), null);
});

test('cadence', () => {
  assert.deepEqual(parseTimeControl('10+5'), { limitSeconds: 600, incrementSeconds: 5 });
  assert.deepEqual(parseTimeControl('3+2'), { limitSeconds: 180, incrementSeconds: 2 });
  assert.deepEqual(parseTimeControl('n importe quoi'), { limitSeconds: 600, incrementSeconds: 5 });
});

test('elo : symetrique a K egal', () => {
  assert.equal(computeEloDelta(1200, 1200, 1, 40), 20);
  assert.equal(computeEloDelta(1200, 1200, 0, 40), -20);
  assert.equal(computeEloDelta(1200, 1200, 0.5, 20), 0);
});

test('parseChesscomStats lit les Elo rapide / blitz / bullet', async () => {
  const { parseChesscomStats } = await import('../lib/chess.ts');
  assert.deepEqual(
    parseChesscomStats({ chess_rapid: { last: { rating: 1450 } }, chess_blitz: { last: { rating: 1302 } } }),
    { rapid: 1450, blitz: 1302, bullet: null }
  );
});

test('timeControlCategory suit les seuils chess.com', async () => {
  const { timeControlCategory } = await import('../lib/chess.ts');
  assert.equal(timeControlCategory('1+0'), 'bullet');
  assert.equal(timeControlCategory('3+2'), 'blitz');
  assert.equal(timeControlCategory('5+0'), 'blitz');
  assert.equal(timeControlCategory('10+0'), 'rapid');
  assert.equal(timeControlCategory('10+5'), 'rapid');
});

import { formatTimeControl, TIME_CONTROL_GROUPS } from '../lib/timeControls.ts';
import { timeControlCategory } from '../lib/chess.ts';

test('formatTimeControl affiche comme chess.com', () => {
  assert.equal(formatTimeControl('10+0'), '10 min');
  assert.equal(formatTimeControl('10+5'), '10 | 5');
  assert.equal(formatTimeControl('bizarre'), 'bizarre');
});

test('les cadences proposées tombent dans la bonne catégorie', () => {
  const expected = ['bullet', 'blitz', 'rapid'];
  TIME_CONTROL_GROUPS.forEach((group, i) => {
    for (const option of group.options) assert.equal(timeControlCategory(option.value), expected[i], option.value);
  });
});

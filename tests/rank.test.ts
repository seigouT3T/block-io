/**
 * ランク（レート500ごとに7段階。src/game/rank.ts）。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/rank.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RANK_COUNT, RANK_STEP, rankFloor, rankOf } from '../src/game/rank.ts';
import { STRINGS } from '../src/i18n/strings.ts';

test('レート500ごとにランクが1つ上がり、3000からはレジェンドのまま', () => {
  assert.equal(RANK_STEP, 500);
  assert.equal(RANK_COUNT, 7);
  const cases: [number, number][] = [
    [0, 0], [100, 0], [499, 0], [500, 1], [999, 1], [1000, 2], [1499, 2], [1500, 3],
    [2000, 4], [2499, 4], [2500, 5], [2999, 5], [3000, 6], [5000, 6],
  ];
  for (const [rating, rank] of cases) assert.equal(rankOf(rating), rank, `レート ${rating}`);
});

test('おかしなレートはブロンズにする', () => {
  assert.equal(rankOf(-50), 0);
  assert.equal(rankOf(Number.NaN), 0);
  assert.equal(rankOf(Number.POSITIVE_INFINITY), 0);
});

test('ランクの始まりのレートは、rankOf と食い違わない', () => {
  for (let r = 0; r < RANK_COUNT; r++) {
    assert.equal(rankOf(rankFloor(r)), r);
    if (r > 0) assert.equal(rankOf(rankFloor(r) - 1), r - 1);
  }
});

test('どの言語にも、ランクの数だけ名前がある', () => {
  for (const [lang, s] of Object.entries(STRINGS)) {
    assert.equal(s.rank.names.length, RANK_COUNT, lang);
    for (const n of s.rank.names) assert.ok(n.length > 0, lang);
  }
});

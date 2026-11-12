/**
 * 通算の成績（src/hooks/matchStats.ts）。試合数・勝率・平均ターン時間・平均試合時間・最大連勝。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/stats.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { EMPTY_STATS, applyMatch, parseStats, summarize } from '../src/hooks/matchStats.ts';

test('試合数・勝率・平均時間・最大連勝を数える', () => {
  let s = EMPTY_STATS;
  const results = [true, true, false, true, true, true, false];
  results.forEach((won, i) => {
    s = applyMatch(s, { won, matchMs: 120_000 + i * 10_000, myTurns: 10, myTurnMs: 80_000 });
  });
  const sum = summarize(s);
  assert.equal(sum.games, 7);
  assert.equal(sum.winRate, 5 / 7);
  assert.equal(sum.avgTurnMs, 8000, '1ターン平均8秒');
  assert.equal(sum.avgMatchMs, 150_000, '平均2分30秒');
  assert.equal(sum.bestStreak, 3, '最大は3連勝');
  assert.equal(s.streak, 0, '最後に負けたので連勝は0');
  assert.equal(EMPTY_STATS.games, 0, '元は書き換えない');
});

test('まだ数えていない値は null。時間を数えていない対戦は平均に入れない', () => {
  const seeded = { ...EMPTY_STATS, games: 12, wins: 7 }; // 以前の記録から引き継いだぶん
  const sum = summarize(seeded);
  assert.equal(sum.avgTurnMs, null);
  assert.equal(sum.avgMatchMs, null);
  const after = summarize(applyMatch(seeded, { won: true, matchMs: 90_000, myTurns: 6, myTurnMs: 30_000 }));
  assert.equal(after.games, 13);
  assert.equal(after.avgMatchMs, 90_000, '時間を数えた1局だけで平均を出す');
  assert.equal(after.avgTurnMs, 5000);
});

test('保存を読むとき、形のおかしなものは捨てる', () => {
  const good = applyMatch(EMPTY_STATS, { won: true, matchMs: 1000, myTurns: 1, myTurnMs: 500 });
  assert.deepEqual(parseStats(JSON.stringify(good)), good);
  assert.equal(parseStats(JSON.stringify({ ...good, wins: -1 })), null);
  assert.equal(parseStats(JSON.stringify({ games: 'x' })), null);
  assert.equal(parseStats('こわれた'), null);
  assert.equal(parseStats(null), null);
});

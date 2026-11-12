/**
 * 連続プレイ日数（src/hooks/playStreak.ts の計算部分）。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/streak.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { currentStreak, dayKey, flameStage, nextStreak } from '../src/hooks/playStreak.ts';
import { tileFlameLayout } from '../src/ui/tileFlame.ts';

test('初めて遊んだ日は1日目', () => {
  assert.deepEqual(nextStreak(null, '2026-11-06'), { lastDay: '2026-11-06', days: 1 });
});

test('同じ日に何局遊んでも増えない', () => {
  const prev = { lastDay: '2026-11-06', days: 4 };
  assert.equal(nextStreak(prev, '2026-11-06'), prev);
});

test('次の日に遊ぶと1日増える（月・年・うるう年の変わり目も）', () => {
  assert.equal(nextStreak({ lastDay: '2026-11-06', days: 4 }, '2026-11-07').days, 5);
  assert.equal(nextStreak({ lastDay: '2026-11-30', days: 2 }, '2026-12-01').days, 3);
  assert.equal(nextStreak({ lastDay: '2026-12-31', days: 9 }, '2027-01-01').days, 10);
  assert.equal(nextStreak({ lastDay: '2028-02-28', days: 1 }, '2028-02-29').days, 2);
  assert.equal(nextStreak({ lastDay: '2028-02-29', days: 2 }, '2028-03-01').days, 3);
});

test('1日でもあくと1日目からやり直し。時計が戻されたときもやり直し', () => {
  assert.equal(nextStreak({ lastDay: '2026-11-04', days: 12 }, '2026-11-06').days, 1);
  assert.equal(nextStreak({ lastDay: '2026-11-08', days: 3 }, '2026-11-06').days, 1);
});

test('壊れた保存内容は1日目として扱う', () => {
  assert.equal(nextStreak({ lastDay: 'yesterday', days: 3 }, '2026-11-06').days, 1);
  assert.equal(nextStreak({ lastDay: '2026-11-05', days: 0 }, '2026-11-06').days, 1);
});

test('日付は端末の暦で数える（夜中0時の前後で別の日）', () => {
  assert.equal(dayKey(new Date(2026, 10, 6, 23, 59)), '2026-11-06');
  assert.equal(dayKey(new Date(2026, 10, 7, 0, 0)), '2026-11-07');
});

test('ホームに出す数: 今日か昨日まで遊んでいれば続いていて、それより前なら 0', () => {
  const s = { lastDay: '2026-11-05', days: 7 };
  assert.equal(currentStreak(s, '2026-11-05'), 7);
  assert.equal(currentStreak(s, '2026-11-06'), 7, '今日まだ遊んでいなくても、昨日まで続いていれば途切れていない');
  assert.equal(currentStreak(s, '2026-11-07'), 0);
  assert.equal(currentStreak(null, '2026-11-06'), 0);
});

test('火の段階: 3日までは無く、4・7・14・30・60・100日で段階が上がる', () => {
  assert.equal(flameStage(0).index, 0);
  assert.equal(flameStage(3).index, 0);
  assert.equal(flameStage(3).cols, 0);
  const starts = [4, 7, 14, 30, 60, 100];
  starts.forEach((d, i) => {
    assert.equal(flameStage(d).index, i + 1, `${d}日目で段階 ${i + 1}`);
    assert.equal(flameStage(d - 1).index, i, `${d - 1}日目はまだ段階 ${i}`);
  });
  assert.equal(flameStage(365).index, 6);
  // 段階が上がるほど、枠の熱も炎の背も弱くならない
  let prev = flameStage(1);
  for (let d = 2; d <= 200; d++) {
    const s = flameStage(d);
    assert.ok(s.heat >= prev.heat, `${d}日目で枠が冷めていない`);
    assert.ok(s.maxRows >= prev.maxRows, `${d}日目で炎が低くなっていない`);
    prev = s;
  }
});

test('火種（4〜6日）は3列・高さ2のまま伸びない', () => {
  for (const d of [4, 5, 6]) {
    assert.equal(flameStage(d).cols, 3);
    assert.equal(flameStage(d).maxRows, 2);
  }
  const layout = tileFlameLayout(flameStage(5));
  assert.equal(layout.columns.length, 3);
  for (const c of layout.columns) {
    assert.ok(c.tiles.length <= 2);
    assert.ok(c.heights.every((h) => h >= 1 && h <= 2), '揺れても高さ1〜2におさまる');
  }
});

test('タイルの炎: 金のタイルは100日からだけ。色は段階の色数の中から', () => {
  for (const d of [4, 7, 14, 30, 60, 99, 100, 150]) {
    const st = flameStage(d);
    const layout = tileFlameLayout(st);
    assert.equal(layout.columns.length, st.cols);
    const colors = new Set(layout.columns.flatMap((c) => c.tiles.map((t) => t.color)));
    assert.equal(colors.has(layout.gold), !!st.gold, `${d}日目の金のタイル`);
    const fire = [...colors].filter((c) => c !== layout.gold);
    assert.ok(fire.length <= st.colors, `${d}日目の色の数`);
    for (const c of layout.columns) assert.ok(c.heights.every((h) => h >= 1 && h <= st.maxRows));
  }
});

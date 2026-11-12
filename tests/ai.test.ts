/**
 * CPU対戦の検証。
 *
 *   1. 計画された手がすべてエンジンに受理されること（違法手を返さない）
 *   2. 1手番の計算が実機で待たされない速さで終わること
 *   3. 難易度が実際に強さの差になっていること（表示だけの飾りになっていないか）
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/ai.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import * as engine from '../src/game/engine.ts';
import { planTurn, placeableRatio } from '../src/game/ai.ts';
import { createRng } from '../src/game/rng.ts';
import type { Difficulty } from '../src/game/config.ts';

/** CPU同士で1局まるごと打たせる。戻り値は勝った席 */
function playCpuGame(seed: number, difficulty: [Difficulty, Difficulty]): {
  winner: number | null;
  turns: number;
  maxPlanMs: number;
} {
  const state = engine.createGame({ seed, playerCount: 2, handSize: 3 });
  // CPUの迷いも種から決まる乱数で回す。そうしないと勝率の測定が実行ごとにブレる
  const cpuRand = createRng(seed ^ 0x9e3779b9);
  let maxPlanMs = 0;
  let guard = 0;

  while (!state.finished && guard++ < 3000) {
    const seat = state.current;

    const t0 = performance.now();
    const plan = planTurn(state, seat, difficulty[seat], cpuRand);
    const ms = performance.now() - t0;
    if (ms > maxPlanMs) maxPlanMs = ms;

    if (plan.length === 0) {
      // 置ける手が無い。エンジンが詰みとして処理しているはず
      assert.ok(state.finished, '置ける手が無いのに対戦が続いている');
      break;
    }

    for (const move of plan) {
      if (state.finished) break;
      const result = engine.placePiece(state, seat, move.handIndex, move.row, move.col);
      assert.ok(result.ok, `CPUが違法手を返した: ${JSON.stringify(move)} / ${(result as any).error}`);
    }
  }

  assert.ok(state.finished, `seed=${seed} が ${guard} 手で決着しなかった`);
  return { winner: state.winner, turns: state.turnNumber, maxPlanMs };
}

test('CPUは違法手を返さず、対戦は必ず決着する', () => {
  for (const difficulty of [
    ['easy', 'easy'],
    ['normal', 'normal'],
    ['hard', 'hard'],
    ['hard', 'easy'],
    ['master', 'master'],
    ['master', 'easy'],
  ] as [Difficulty, Difficulty][]) {
    for (const seed of [11, 222, 3333]) {
      const r = playCpuGame(seed, difficulty);
      assert.notEqual(r.winner, null, `${difficulty.join(' vs ')} seed=${seed} の勝者が決まっていない`);
      assert.ok(r.turns > 2, `${difficulty.join(' vs ')} seed=${seed} が短すぎる（${r.turns}ターン）`);
    }
  }
});

test('1手番の計算が実機で待たされない速さで終わる', () => {
  // 実機は開発機より遅いので、ここでは 120ms を上限にしておく
  const BUDGET_MS = 120;
  let worst = 0;
  let worstAt = '';

  for (const difficulty of ['easy', 'normal', 'hard'] as Difficulty[]) {
    for (const seed of [5, 55, 555, 5555]) {
      const r = playCpuGame(seed, [difficulty, difficulty]);
      if (r.maxPlanMs > worst) { worst = r.maxPlanMs; worstAt = `${difficulty} seed=${seed}`; }
    }
  }

  console.log(`    1手番の計算の最長: ${worst.toFixed(1)}ms（${worstAt}）`);
  assert.ok(worst < BUDGET_MS, `1手番に ${worst.toFixed(1)}ms かかっている（${worstAt}）`);
});

test('master の1手番の計算も、考えている間の待ち時間に収まる', () => {
  // master は次の手札まで読むぶん重い。CPUが考えているように見せる待ち時間（680ms）より
  // 十分短ければよいので、開発機で 250ms を上限にする
  const BUDGET_MS = 250;
  let worst = 0;
  for (const seed of [5, 55, 555, 5555, 55555]) {
    const r = playCpuGame(seed, ['master', 'hard']);
    worst = Math.max(worst, r.maxPlanMs);
  }
  console.log(`    master の1手番の計算の最長: ${worst.toFixed(1)}ms`);
  assert.ok(worst < BUDGET_MS, `master が1手番に ${worst.toFixed(1)}ms かかっている`);
});

test('master は hard より強い', () => {
  // 500局では 74% だった（8×8・5つ並び）。ここでは少なめの数で、はっきり勝ち越していることだけ確かめる
  const rate = winRate('master', 'hard', 160);
  console.log(`    master vs hard  : ${(rate * 100).toFixed(0)}%`);
  assert.ok(rate > 0.56, `master が hard より強くない（${(rate * 100).toFixed(0)}%）`);
});

/** 2つの強さを総当たりで戦わせ、先に挙げた方の勝率を返す */
function winRate(a: Difficulty, b: Difficulty, games: number): number {
  let wins = 0;
  let counted = 0;
  for (let i = 0; i < games; i++) {
    // 席の有利不利が出ないよう、seed ごとに座る位置を入れ替える
    const swap = i % 2 === 1;
    const pair: [Difficulty, Difficulty] = swap ? [b, a] : [a, b];
    const seatOfA = swap ? 1 : 0;
    const r = playCpuGame(1000 + i * 37, pair);
    if (r.winner === null) continue;
    counted++;
    if (r.winner === seatOfA) wins++;
  }
  return wins / counted;
}

test('難易度が実際に強さの差になっている', () => {
  // 少ない試行数だと実行ごとにブレるので、種を固定したうえで数を多めにとる
  const GAMES = 240;

  const hardVsEasy = winRate('hard', 'easy', GAMES);
  const normalVsEasy = winRate('normal', 'easy', GAMES);
  const hardVsNormal = winRate('hard', 'normal', GAMES);

  console.log(`    hard   vs easy  : ${(hardVsEasy * 100).toFixed(0)}%`);
  console.log(`    normal vs easy  : ${(normalVsEasy * 100).toFixed(0)}%`);
  console.log(`    hard   vs normal: ${(hardVsNormal * 100).toFixed(0)}%`);

  assert.ok(normalVsEasy > 0.58, `normal が easy に勝てていない（${(normalVsEasy * 100).toFixed(0)}%）`);
  assert.ok(hardVsEasy > 0.62, `hard が easy に勝てていない（${(hardVsEasy * 100).toFixed(0)}%）`);
  assert.ok(hardVsNormal > 0.55, `hard が normal より強くない（${(hardVsNormal * 100).toFixed(0)}%）`);
  assert.ok(hardVsEasy > normalVsEasy, 'hard が normal より easy に強くない');
});

test('置ける確率の見積もりが端の盤面で正しい', () => {
  // 空の盤面なら、どのピースも置ける
  const empty = new Array<number>(engine.SIZE * engine.SIZE).fill(0);
  assert.equal(placeableRatio(empty), 1, '空の盤面で置けないピースがある');

  // 埋まりきった盤面なら、どのピースも置けない
  const full = new Array<number>(engine.SIZE * engine.SIZE).fill(1);
  assert.equal(placeableRatio(full), 0, '満杯の盤面で置けるピースがある');

  // 1マスだけ空いている盤面では、1マスのピース（重み6）だけが置ける
  const oneLeft = new Array<number>(engine.SIZE * engine.SIZE).fill(1);
  oneLeft[engine.idx(3, 4)] = 0;
  const ratio = placeableRatio(oneLeft);
  assert.ok(ratio > 0 && ratio < 0.1, `1マス空きの見積もりがおかしい（${ratio}）`);
});

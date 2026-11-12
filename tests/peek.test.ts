/**
 * 手札の先読み（src/game/peek.ts）が、実際に配られる手札と一致するか。
 * 次の手番だけでなく、その先の手番まで当たっているかも見る。
 * 先読みは engine の乱数の使い方に依存しているので、そこが変わるとここで落ちる。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/peek.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import * as engine from '../src/game/engine.ts';
import { planTurn } from '../src/game/ai.ts';
import { peekNextHands, type UpcomingHand } from '../src/game/peek.ts';
import { PIECES } from '../src/game/pieces.ts';
import { createRng } from '../src/game/rng.ts';

for (const [players, handSize] of [[2, 3], [1, 3], [4, 1]] as const) {
  test(`先読みした手札が次の手番で配られる（${players}人・${handSize}枚）`, () => {
    for (let seed = 1; seed <= 20; seed++) {
      const state = engine.createGame({ seed, playerCount: players, handSize });
      const cpuRand = createRng(seed);
      let guard = 0;
      // 先読みした手札を、手番の番号ごとに覚えておく
      const expected = new Map<number, UpcomingHand>();

      while (!state.finished && guard++ < 500) {
        peekNextHands(state, 3).forEach((u, k) => {
          expected.set(state.turnNumber + 1 + k, u);
        });
        const turn = state.turnNumber;
        const out = state.eliminated.length;
        const plan = planTurn(state, state.current, 'easy', cpuRand);
        if (plan.length === 0) break;
        for (const m of plan) {
          if (state.finished || state.turnNumber !== turn) break;
          engine.placePiece(state, state.current, m.handIndex, m.row, m.col);
        }
        if (state.finished || state.turnNumber === turn) continue;
        // 脱落した人がいると手番の回り方が変わるので、その先の予想は捨てる
        if (state.eliminated.length !== out) { expected.clear(); continue; }
        const next = expected.get(state.turnNumber);
        if (!next) continue;

        assert.equal(state.current, next.seat, `seed ${seed}: 次の手番の人`);
        assert.deepEqual(
          state.hand.map((h) => h.pieceId),
          next.hand.map((h) => h.pieceId),
          `seed ${seed}: 手番 ${state.turnNumber} の手札`
        );
      }
    }
  });
}

test('2人対戦では、組になる2手番の手札のマス数の合計が同じ', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const state = engine.createGame({ seed, playerCount: 2, handSize: 3 });
    // 1・2手番目、3・4手番目…が組。先読みで 20手番ぶん並べて確かめる
    const hands = [state.hand, ...peekNextHands(state, 19).map((u) => u.hand)];
    for (let t = 0; t + 1 < hands.length; t += 2) {
      const sum = (h: { size: number }[]) => h.reduce((n, p) => n + p.size, 0);
      assert.equal(sum(hands[t + 1]), sum(hands[t]), `seed ${seed}: ${t + 1}・${t + 2}手番目`);
    }
  }
});

test('配られるピースはすべて4マス以下', () => {
  for (let seed = 1; seed <= 300; seed++) {
    for (const playerCount of [1, 2]) {
      const state = engine.createGame({ seed, playerCount, handSize: 3 });
      const hands = [state.hand, ...peekNextHands(state, 29).map((u) => u.hand)];
      hands.forEach((hand, t) => {
        const big = hand.filter((p) => p.size >= 5).length;
        assert.equal(big, 0, `seed ${seed}・${playerCount}人: ${t + 1}手番目に5マス以上が${big}枚`);
      });
    }
  }
});

test('1回の手札に、まったく同じ形のピースは来ない（回転した形は別のもの）', () => {
  let rotatedTogether = 0;
  for (let seed = 1; seed <= 500; seed++) {
    for (const playerCount of [1, 2]) {
      const state = engine.createGame({ seed, playerCount, handSize: 3 });
      const hands = [state.hand, ...peekNextHands(state, 29).map((u) => u.hand)];
      hands.forEach((hand, t) => {
        const names = hand.map((p) => p.name);
        assert.equal(new Set(names).size, names.length, `seed ${seed}・${playerCount}人: ${t + 1}手番目が ${names.join(' ')}`);
        if (names.includes('横2') && names.includes('縦2')) rotatedTogether++;
      });
    }
  }
  assert.ok(rotatedTogether > 0, '回転した形どうしは一緒に来てよいはず');
});

test('ピースの定義に、形がまったく同じものは無い', () => {
  const shapes = PIECES.map((p) => JSON.stringify(p.cells));
  assert.equal(new Set(shapes).size, PIECES.length);
});

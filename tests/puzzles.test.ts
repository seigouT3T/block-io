/**
 * 問題（src/game/puzzles.ts）が、約束どおりに作られているかを確かめる。
 *
 *   ・盤面が SIZE×SIZE で、最初から消える並び（縦か横に5つ以上）が無い
 *   ・ピースが実在し、5マス以上は1つまで
 *   ・置き切れる
 *   ・ラインを消さないと置き切れない（既存のブロックとつなげて消すのが前提）
 *   ・易しい順に並んでいる
 * あわせて、画面が使う placeInPuzzle で解き切るとクリアになり、
 * 詰むと失敗になることも見る。
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG } from '../src/game/config.ts';
import { SIZE, clearLines } from '../src/game/engine.ts';
import {
  analyzePuzzle,
  createPuzzleState,
  findSolution,
  placeInPuzzle,
  puzzleBoard,
  puzzlePieces,
} from '../src/game/puzzle.ts';
import { PUZZLES } from '../src/game/puzzles.ts';

test('問題の盤面とピースが正しい形をしている', () => {
  assert.ok(PUZZLES.length >= 10, '問題が少なすぎる');
  PUZZLES.forEach((p, n) => {
    assert.equal(p.board.length, SIZE, `問題${n + 1}: 行の数`);
    for (const row of p.board) assert.match(row, new RegExp(`^[#.]{${SIZE}}$`), `問題${n + 1}: 行の形`);
    // 最初から消える並び（縦か横に5つ以上）は無い
    assert.equal(clearLines(puzzleBoard(p), CONFIG.CLEAR_RUN).count, 0, `問題${n + 1}: 最初から消える並びがある`);
    const pieces = puzzlePieces(p);
    assert.equal(pieces.length, 3, `問題${n + 1}: ピースは3つ`);
    assert.equal(new Set(p.pieces).size, 3, `問題${n + 1}: 同じ形のピースがある`);
  });
});

test('どの問題も置き切れて、ラインを消さないと置き切れない。易しい順に並んでいる', () => {
  let prev = Infinity;
  PUZZLES.forEach((p, n) => {
    const a = analyzePuzzle(p);
    assert.ok(a.solvable, `問題${n + 1}: 解けない`);
    assert.ok(a.needsClear, `問題${n + 1}: ラインを消さなくても置き切れてしまう`);
    assert.ok(a.randomSuccess <= prev + 1e-9, `問題${n + 1}: 前の問題より易しい`);
    prev = a.randomSuccess;
  });
});

test('手順どおりに置くとクリアになる', () => {
  PUZZLES.forEach((p, n) => {
    const state = createPuzzleState(p);
    const moves = findSolution(p);
    assert.ok(moves, `問題${n + 1}: 手順が見つからない`);
    for (const m of moves) {
      const result = placeInPuzzle(state, m.handIndex, m.row, m.col);
      assert.ok(result.ok, `問題${n + 1}: 手順の途中で置けなかった`);
    }
    assert.equal(state.finished, true, `問題${n + 1}: 終わっていない`);
    assert.equal(state.winner, 0, `問題${n + 1}: クリアになっていない`);
  });
});

test('置けなくなったら失敗で終わる', () => {
  // どれかの問題で、すぐ詰む置き方を探す（1つ目を置いた時点で残りが入らなくなるもの）
  for (const p of PUZZLES) {
    const pieces = puzzlePieces(p);
    for (let h = 0; h < pieces.length; h++) {
      for (let row = 0; row < SIZE; row++) {
        for (let col = 0; col < SIZE; col++) {
          const state = createPuzzleState(p);
          const result = placeInPuzzle(state, h, row, col);
          if (!result.ok || !state.finished) continue;
          assert.equal(state.reason, 'stuck');
          assert.equal(state.winner, null);
          assert.ok(state.stuckHand.length > 0);
          return;
        }
      }
    }
  }
  assert.fail('すぐ詰む置き方が1つも見つからなかった');
});

/**
 * ひとりで遊ぶモード（詰ませ問題・盤面おそうじ・今日の1問・せり上がりサバイバル・3分チャレンジ）の検証。
 *
 *   ・詰ませ問題と盤面おそうじは、どれも答えのとおりに置くとクリアになり、易しい順に並んでいる
 *   ・置き切っても目標を満たさなければ失敗（escaped / leftover）になる
 *   ・今日の1問は365問あり、どれも問題と同じ約束（解ける・ラインを消さないと解けない）を守り、日付で1つに決まる
 *   ・サバイバルは決まった手番でせり上がり、上まで押し上げられると終わる
 *   ・3分チャレンジは時間切れで終わる
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/challenges.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG } from '../src/game/config.ts';
import {
  analyzeTrap,
  cleanupGoal,
  createCleanupState,
  createTrapState,
  placeInCleanup,
  placeInTrap,
  replaySolution,
  trapGoal,
} from '../src/game/challenges.ts';
import { CLEANUP_PUZZLES } from '../src/game/cleanupPuzzles.ts';
import { dailyIndex, dailyPuzzle, dailyPuzzleAt, dayKey } from '../src/game/daily.ts';
import { DAILY_PUZZLES } from '../src/game/dailyPuzzles.ts';
import { SIZE, clearLines, idx, placementsFor } from '../src/game/engine.ts';
import { PIECES } from '../src/game/pieces.ts';
import { analyzePuzzle, pieceByName, puzzleBoard } from '../src/game/puzzle.ts';
import {
  JUNK,
  createSurvivalState,
  junkRow,
  placeInSurvival,
  riseInterval,
  survivedTurns,
  turnsUntilRise,
} from '../src/game/survival.ts';
import { TIME_ATTACK_MS, createTimeAttackState, endTimeAttack } from '../src/game/timeAttack.ts';
import { TRAP_PUZZLES } from '../src/game/trapPuzzles.ts';

function checkShape(name: string, p: { board: readonly string[]; pieces: readonly string[] }, n: number) {
  assert.equal(p.board.length, SIZE, `${name}${n}: 行の数`);
  for (const row of p.board) assert.match(row, new RegExp(`^[#.]{${SIZE}}$`), `${name}${n}: 行の形`);
  assert.equal(clearLines(puzzleBoard(p), CONFIG.CLEAR_RUN).count, 0, `${name}${n}: 最初から消える並びがある`);
  assert.equal(new Set(p.pieces).size, 3, `${name}${n}: ピースは違う形を3つ`);
  for (const piece of p.pieces) pieceByName(piece);
}

/* ------------------------------------------------------------------ 詰ませ問題 */

test('詰ませ問題：形が正しく、答えのとおりに置くとクリアになる', () => {
  assert.ok(TRAP_PUZZLES.length >= 20);
  TRAP_PUZZLES.forEach((p, i) => {
    checkShape('詰ませ', p, i + 1);
    assert.equal(new Set(p.opponent).size, 3, `詰ませ${i + 1}: 相手の手札は違う形を3つ`);
    assert.ok(p.solution, `詰ませ${i + 1}: 答えが無い`);
    const start = puzzleBoard(p);
    const pieces = p.pieces.map(pieceByName);
    assert.ok(replaySolution(start, pieces, p.solution!, trapGoal(p)), `詰ませ${i + 1}: 答えで詰ませられない`);
    // 最初の盤面では、相手は置き切れる（何もしなくてもクリア、にはなっていない）
    assert.equal(trapGoal(p)(start), false, `詰ませ${i + 1}: 最初から相手が置き切れない`);

    const state = createTrapState(p);
    for (const [h, r, c] of p.solution!) assert.ok(placeInTrap(state, p, h, r, c).ok);
    assert.equal(state.finished, true);
    assert.equal(state.winner, 0, `詰ませ${i + 1}: 画面の置き方でクリアにならない`);
  });
});

test('詰ませ問題：相手が置き切れる盤面で終わると escaped', () => {
  // でたらめに置いて、相手が逃げられた盤面になる手順を探す
  for (const p of TRAP_PUZZLES) {
    const state = createTrapState(p);
    let ok = true;
    for (let h = 0; h < 3 && !state.finished; h++) {
      const spot = placementsFor(state.board, PIECES[state.hand[h].pieceId])[0];
      if (!spot) { ok = false; break; }
      placeInTrap(state, p, h, spot.row, spot.col);
    }
    if (!ok || !state.finished || state.reason !== 'escaped') continue;
    assert.equal(state.winner, null);
    assert.equal(state.loser, 0);
    return;
  }
  assert.fail('逃げられる手順が1つも見つからない');
});

test('詰ませ問題：最初の数問は全部調べても解ける', () => {
  for (const p of TRAP_PUZZLES.slice(0, 3)) {
    const a = analyzeTrap(p, 200_000);
    assert.ok(a.solvable);
  }
});

/* ------------------------------------------------------------------ 盤面おそうじ */

test('盤面おそうじ：形が正しく、答えのとおりに置くと盤面が空になる', () => {
  assert.ok(CLEANUP_PUZZLES.length >= 20);
  CLEANUP_PUZZLES.forEach((p, i) => {
    checkShape('おそうじ', p, i + 1);
    assert.ok(p.solution, `おそうじ${i + 1}: 答えが無い`);
    assert.ok(
      replaySolution(puzzleBoard(p), p.pieces.map(pieceByName), p.solution!, cleanupGoal),
      `おそうじ${i + 1}: 答えで空にならない`
    );
    const state = createCleanupState(p);
    for (const [h, r, c] of p.solution!) assert.ok(placeInCleanup(state, h, r, c).ok);
    assert.equal(state.winner, 0, `おそうじ${i + 1}: 画面の置き方でクリアにならない`);
    assert.ok(state.board.every((v) => v === 0));
  });
});

test('盤面おそうじ：ブロックが残ったら leftover', () => {
  const p = CLEANUP_PUZZLES[0];
  const state = createCleanupState(p);
  // 答えと違う場所から置いていき、消えずに残る終わり方を探す
  for (let h = 0; h < 3 && !state.finished; h++) {
    const spots = placementsFor(state.board, PIECES[state.hand[h].pieceId]);
    const spot = spots[spots.length - 1];
    placeInCleanup(state, h, spot.row, spot.col);
  }
  assert.equal(state.finished, true);
  assert.notEqual(state.winner, 0);
  assert.ok(state.reason === 'leftover' || state.reason === 'stuck');
});

/* ------------------------------------------------------------------ 今日の1問 */

test('今日の1問：365問あり、どれも解けて、ラインを消さないと解けない', () => {
  assert.equal(DAILY_PUZZLES.length, 365);
  for (let i = 0; i < DAILY_PUZZLES.length; i++) {
    const p = dailyPuzzleAt(i);
    checkShape('今日の1問', p, i + 1);
    const a = analyzePuzzle(p);
    assert.ok(a.solvable, `今日の1問 ${i + 1}: 解けない`);
    assert.ok(a.needsClear, `今日の1問 ${i + 1}: ラインを消さなくても解ける`);
  }
});

test('今日の1問：日付で1問に決まり、毎日変わり、1年でひと回りする', () => {
  const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12);
  assert.equal(dailyIndex(d(2026, 1, 1)), 0);
  assert.equal(dailyIndex(d(2026, 1, 2)), 1);
  assert.equal(dailyIndex(d(2026, 12, 31)), 364);
  assert.equal(dailyIndex(d(2027, 1, 1)), 0);
  assert.equal(dailyIndex(d(2025, 12, 31)), 364);
  // 同じ日なら時刻によらず同じ問題
  assert.deepEqual(dailyPuzzle(new Date(2026, 10, 9, 0, 1)), dailyPuzzle(new Date(2026, 10, 9, 23, 59)));
  assert.equal(dayKey(d(2026, 3, 5)), '2026-03-05');
});

/* ------------------------------------------------------------------ せり上がりサバイバル */

test('サバイバル：せり上がる行は穴があり、それだけで消える並びにならない', () => {
  for (let seed = 1; seed < 50; seed++) {
    for (let turn = 1; turn < 40; turn++) {
      const row = junkRow(seed, turn);
      const holes = row.filter((f) => !f).length;
      assert.ok(holes >= 2, '穴が少ない');
      let run = 0;
      for (const f of row) { run = f ? run + 1 : 0; assert.ok(run < CONFIG.CLEAR_RUN); }
    }
  }
});

test('サバイバル：間隔は長く生き残るほど短くなり、あと何手番かが合う', () => {
  assert.equal(riseInterval(0), 4);
  assert.ok(riseInterval(60) < riseInterval(20));
  assert.equal(turnsUntilRise(0), 4);
  assert.equal(turnsUntilRise(3), 1);
  assert.equal(turnsUntilRise(4), 4);
});

/** 置ける手のうち、いちばん下の行に近いところへ置く（素直な遊び方） */
function playLow(state: ReturnType<typeof createSurvivalState>) {
  const moves: { h: number; row: number; col: number }[] = [];
  state.hand.forEach((item, h) => {
    if (item.used) return;
    for (const m of placementsFor(state.board, PIECES[item.pieceId])) moves.push({ h, ...m });
  });
  moves.sort((a, b) => b.row - a.row || a.col - b.col);
  const m = moves[0];
  return placeInSurvival(state, m.h, m.row, m.col);
}

test('サバイバル：決まった手番でいちばん下に穴あきの行が上がり、いつかは終わる', () => {
  const state = createSurvivalState(12345);
  let rose = false;
  for (let step = 0; step < 3000 && !state.finished; step++) {
    const before = state.turnNumber;
    const r = playLow(state);
    assert.ok(r.ok);
    if (state.turnNumber !== before && !state.finished && before % riseInterval(before) === 0) {
      // せり上がった直後は、いちばん下の行にせり上がりのブロックがある（消えていなければ）
      const bottom = Array.from({ length: SIZE }, (_, c) => state.board[idx(SIZE - 1, c)]);
      if (bottom.some((v) => v === JUNK)) rose = true;
    }
  }
  assert.ok(rose, 'せり上がらなかった');
  assert.equal(state.finished, true, '終わらない');
  assert.ok(state.reason === 'overflow' || state.reason === 'stuck');
  assert.ok(survivedTurns(state) > 0);
});

/* ------------------------------------------------------------------ 3分チャレンジ */

test('3分チャレンジ：3分で、対戦と同じく5つ並びで消え、時間切れで終わる', () => {
  assert.equal(TIME_ATTACK_MS, 180_000);
  const state = createTimeAttackState(42);
  assert.equal(state.clearRun, CONFIG.CLEAR_RUN);
  endTimeAttack(state);
  assert.equal(state.finished, true);
  assert.equal(state.reason, 'timeUp');
  assert.equal(state.winner, null);
  assert.equal(state.loser, null);
});

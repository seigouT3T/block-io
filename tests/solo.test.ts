/**
 * ソロ（ひとりで練習）とスコアの検証。
 *
 * web版には無かった部分なので、突き合わせる相手がいない。
 * ルールを文章で書き下したとおりに動いているかをここで確かめる。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/solo.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG } from '../src/game/config.ts';
import * as engine from '../src/game/engine.ts';
import { PIECES } from '../src/game/pieces.ts';
import type { GameState, HandItem } from '../src/game/engine.ts';

const S = CONFIG.SCORE;
const SIZE = engine.SIZE;

/** 名前でピースを引く */
function piece(name: string) {
  const found = PIECES.find((p) => p.name === name);
  assert.ok(found, `ピース「${name}」が見つからない`);
  return found;
}

/** 手札を差し替える（盤面を作り込んでスコアを確かめるため） */
function setHand(state: GameState, names: string[]): void {
  state.hand = names.map((name): HandItem => {
    const p = piece(name);
    return {
      pieceId: p.id,
      name: p.name,
      cells: p.cells,
      width: p.width,
      height: p.height,
      size: p.size,
      used: false,
    };
  });
  state.stuckHand = [];
}

/** ソロの対局を作る */
function solo(): GameState {
  return engine.createGame({ seed: 12345, playerCount: 1, handSize: CONFIG.SOLO.HAND_SIZE });
}

/* ------------------------------------------------------------------ 進行 */

test('ソロは1人で始まり、詰むまで手札が配られ続ける', () => {
  const state = solo();
  assert.equal(state.playerCount, 1);
  assert.equal(state.hand.length, CONFIG.SOLO.HAND_SIZE, '配られる枚数が3枚でない');
  assert.equal(state.current, 0, '席が0でない');
  assert.equal(state.finished, false, '開始直後に終わっている');
  assert.equal(state.alive[0], true);
});

test('ソロは3枚置き切ると次の3枚が配られる', () => {
  const state = solo();
  const firstTurn = state.turnNumber;

  // 置ける手を選んで3枚置く
  for (let n = 0; n < 3; n++) {
    const remaining = engine.remainingHand(state);
    assert.ok(remaining.length > 0, '手札が尽きている');

    let placed = false;
    for (const { index, piece: p } of remaining) {
      for (let r = 0; r <= SIZE - p.height && !placed; r++) {
        for (let c = 0; c <= SIZE - p.width; c++) {
          if (engine.canPlace(state.board, p, r, c)) {
            const result = engine.placePiece(state, 0, index, r, c);
            assert.ok(result.ok, `置けるはずの手が弾かれた: ${(result as any).error}`);
            placed = true;
            break;
          }
        }
      }
      if (placed) break;
    }
    assert.ok(placed, `${n + 1}枚目を置けなかった`);
  }

  assert.equal(state.turnNumber, firstTurn + 1, '3枚置いても次の手番に進んでいない');
  assert.equal(state.hand.filter((h) => !h.used).length, 3, '新しく3枚配られていない');
});

test('ソロは詰んだら勝者なしで終わる', () => {
  const state = solo();

  // 盤面を埋めきって、どのピースも置けない状態にする
  state.board.fill(1);
  setHand(state, ['点', '横2', '2x2']);

  // 手札を配り直したときと同じ判定を通したいので、時間切れではなく
  // 「置けるか」を見る経路を使う。ここでは詰みを直接起こす
  engine.eliminate(state, 0, 'stuck');

  assert.equal(state.finished, true, '詰んでも終わっていない');
  assert.equal(state.loser, 0, '敗者が自分になっていない');
  assert.equal(state.winner, null, 'ソロなのに勝者がいる');
  assert.equal(state.reason, 'stuck');
  assert.equal(engine.aliveCount(state), 0);
  assert.deepEqual(engine.ranking(state), [0], '順位が自分ひとりになっていない');
});

/* ------------------------------------------------------------------ スコア */

test('置いたマスの数だけ点が入る', () => {
  const state = solo();
  setHand(state, ['2x2', '点', '横3']);

  const before = state.scores[0];
  const result = engine.placePiece(state, 0, 0, 0, 0);   // 2x2 を左上へ
  assert.ok(result.ok);
  assert.equal(result.cleared.count, 0, 'この手でラインが消えてはいけない');
  assert.equal(state.scores[0] - before, 4 * S.PER_CELL, '4マスぶんの点が入っていない');
  assert.equal(state.combo[0], 0, '消していないのに連鎖が付いている');
});

test('1ライン消すと、マスの点にライン1本ぶんが加わる', () => {
  const state = solo();

  // 0行目を、右端の1マスだけ空けて埋める
  state.board.fill(0);
  for (let c = 0; c < SIZE - 1; c++) state.board[engine.idx(0, c)] = 1;
  setHand(state, ['点', '2x2', '横2']);

  const before = state.scores[0];
  const result = engine.placePiece(state, 0, 0, 0, SIZE - 1);   // 点 で 0行目を埋める
  assert.ok(result.ok);
  assert.equal(result.cleared.count, 1, '1ライン消えていない');
  assert.deepEqual(result.cleared.rows, [0]);

  // 1マス + ライン1本。初回なので連鎖ぶんは 0
  assert.equal(state.scores[0] - before, 1 * S.PER_CELL + 1 * S.PER_LINE);
  assert.equal(state.combo[0], 1, '連鎖が1になっていない');

  // 消えた行が空になっている
  for (let c = 0; c < SIZE; c++) {
    assert.equal(state.board[engine.idx(0, c)], 0, `(0,${c}) が消えていない`);
  }
});

test('行と列を同時に消すと、同時消しのボーナスが付く', () => {
  const state = solo();

  // 0行目と0列目を、交差する (0,0) だけ空けて埋める
  state.board.fill(0);
  for (let c = 1; c < SIZE; c++) state.board[engine.idx(0, c)] = 1;
  for (let r = 1; r < SIZE; r++) state.board[engine.idx(r, 0)] = 1;
  setHand(state, ['点', '2x2', '横2']);

  const before = state.scores[0];
  const result = engine.placePiece(state, 0, 0, 0, 0);
  assert.ok(result.ok);
  assert.equal(result.cleared.count, 2, '行と列の2本が消えていない');
  assert.deepEqual(result.cleared.rows, [0]);
  assert.deepEqual(result.cleared.cols, [0]);

  // 1マス + ライン2本 + 同時消し1本ぶん
  assert.equal(
    state.scores[0] - before,
    1 * S.PER_CELL + 2 * S.PER_LINE + 1 * S.MULTI_LINE_BONUS
  );
});

test('連続で消すと連鎖ぶんが増え、消さない手で途切れる', () => {
  const state = solo();

  /** 0行目を右端1マスだけ空けて埋め直す */
  const armRow = () => {
    for (let c = 0; c < SIZE - 1; c++) state.board[engine.idx(0, c)] = 1;
  };

  state.board.fill(0);

  // 1回目：連鎖1
  armRow();
  setHand(state, ['点', '点', '点']);
  let before = state.scores[0];
  assert.ok(engine.placePiece(state, 0, 0, 0, SIZE - 1).ok);
  assert.equal(state.combo[0], 1);
  assert.equal(state.scores[0] - before, S.PER_CELL + S.PER_LINE);

  // 2回目：連鎖2 → 連鎖ぶんが1段付く
  armRow();
  before = state.scores[0];
  assert.ok(engine.placePiece(state, 0, 1, 0, SIZE - 1).ok);
  assert.equal(state.combo[0], 2);
  assert.equal(state.scores[0] - before, S.PER_CELL + S.PER_LINE + 1 * S.COMBO_STEP);

  // 3枚目は消さない場所へ置く → 連鎖が切れる
  before = state.scores[0];
  assert.ok(engine.placePiece(state, 0, 2, 4, 4).ok);
  assert.equal(state.combo[0], 0, '消していないのに連鎖が残っている');
  assert.equal(state.scores[0] - before, S.PER_CELL, 'ライン無しで余計な点が入っている');
});

test('相手のスコアと自分のスコアは別々に積まれる', () => {
  const state = engine.createGame({ seed: 777, playerCount: 2, handSize: 3 });

  // 手番の人が置いたぶんだけ、その席のスコアが動くこと
  const seat = state.current;
  const other = seat === 0 ? 1 : 0;
  setHand(state, ['2x2', '点', '横3']);

  assert.ok(engine.placePiece(state, seat, 0, 0, 0).ok);
  assert.equal(state.scores[seat], 4 * S.PER_CELL, '置いた人に点が入っていない');
  assert.equal(state.scores[other], 0, '置いていない人に点が入っている');
});

test('盤面を埋めきると、全行全列がまとめて消えて盤面が空になる', () => {
  // 1マスのピースで最後の空きを埋めると、8行8列が同時に成立する。
  // ルールどおりに処理するとこうなる（実質のパーフェクトクリア）。
  const state = solo();
  state.board.fill(1);
  state.board[engine.idx(SIZE - 1, SIZE - 1)] = 0;
  setHand(state, ['点', '点', '点']);

  const result = engine.placePiece(state, 0, 0, SIZE - 1, SIZE - 1);
  assert.ok(result.ok);
  assert.equal(result.cleared.count, SIZE * 2, '8行8列の16本が消えていない');
  assert.equal(
    state.board.every((v) => v === 0),
    true,
    '埋めきったのに盤面が空になっていない'
  );
  assert.equal(state.finished, false, '盤面が空いたのに終わっている');
});

test('ソロを最後まで遊ぶと、詰みで終わり置けなかった手札が記録される', () => {
  // 詰みは「配られた手札のどれも置けない」ときにしか起きない。
  // 1マスのピースが手札にある限り、盤面が満杯でないと詰まないので、
  // 作り込んだ盤面ではなく実際に最後まで遊ばせて確かめる。
  let stuckSeen = 0;

  for (const seed of [1, 2, 3, 7, 11, 23, 42, 99, 1234, 55555]) {
    const state = engine.createGame({
      seed,
      playerCount: 1,
      handSize: CONFIG.SOLO.HAND_SIZE,
    });
    let guard = 0;

    // 置ける手があるかぎり置き続ける（選び方は先に見つかったもの）
    while (!state.finished && guard++ < 5000) {
      const remaining = engine.remainingHand(state);
      let placed = false;

      for (const { index, piece: p } of remaining) {
        for (let r = 0; r <= SIZE - p.height && !placed; r++) {
          for (let c = 0; c <= SIZE - p.width; c++) {
            if (engine.canPlace(state.board, p, r, c)) {
              assert.ok(
                engine.placePiece(state, 0, index, r, c).ok,
                '置けるはずの手が弾かれた'
              );
              placed = true;
              break;
            }
          }
        }
        if (placed) break;
      }

      // 置ける手が無いなら、エンジンが詰みとして終わらせているはず
      if (!placed) {
        assert.equal(state.finished, true, `seed=${seed} で置けないのに続行している`);
        break;
      }
    }

    assert.equal(state.finished, true, `seed=${seed} が ${guard} 手で終わらなかった`);
    assert.equal(state.winner, null, `seed=${seed} でソロなのに勝者がいる`);
    assert.equal(state.loser, 0, `seed=${seed} の敗者が自分になっていない`);
    assert.ok(state.scores[0] > 0, `seed=${seed} でスコアが入っていない`);

    if (state.reason !== 'stuck') continue;
    stuckSeen++;

    // 記録された手札は、本当にどこにも置けないものだけであること
    assert.ok(state.stuckHand.length > 0, `seed=${seed} で詰み手札が記録されていない`);
    for (const index of state.stuckHand) {
      const item = state.hand[index];
      assert.ok(item, `seed=${seed} の詰み手札 ${index} が存在しない`);
      assert.equal(item.used, false, `seed=${seed} で使ったピースが詰み扱い`);
      assert.equal(
        engine.hasAnyPlacement(state.board, PIECES[item.pieceId]),
        false,
        `seed=${seed}「${item.name}」は置けるのに詰み扱いになっている`
      );
    }
  }

  assert.ok(stuckSeen > 0, 'どの種でも詰みに至らなかった（想定と違う）');
});

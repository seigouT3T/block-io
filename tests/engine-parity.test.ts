/**
 * 移植の突き合わせテスト。
 *
 * web版（web_task_02/game/engine.js）と、アプリ版（src/game/engine.ts）に
 * 同じシード・同じ手順を与えて、盤面・手札・手番・決着が完全に一致することを確かめる。
 *
 * オンライン対戦を足したときにサーバとアプリで判定が食い違うと、
 * 「自分の画面では置けたのに弾かれる」という直しにくい不具合になるので、
 * ここで一致を固定しておく。
 *
 *   node --experimental-strip-types --test tests/
 */
import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

import * as app from '../src/game/engine.ts';
import { PIECES } from '../src/game/pieces.ts';
import { createRng } from '../src/game/rng.ts';

const require = createRequire(import.meta.url);
const WEB_ENGINE = '/home/seigou0628/projects/web_task_02/game/engine.js';
const WEB_PIECES = '/home/seigou0628/projects/web_task_02/game/pieces.js';

const web = require(WEB_ENGINE);
const webPieces = require(WEB_PIECES);

/** 両エンジンの状態が同じか確かめる */
function assertSameState(a: any, b: any, where: string) {
  assert.deepEqual(a.board, b.board, `盤面が違う（${where}）`);
  assert.equal(a.current, b.current, `手番が違う（${where}）`);
  assert.equal(a.turnNumber, b.turnNumber, `ターン数が違う（${where}）`);
  assert.equal(a.finished, b.finished, `決着状態が違う（${where}）`);
  assert.equal(a.winner, b.winner, `勝者が違う（${where}）`);
  assert.equal(a.loser, b.loser, `敗者が違う（${where}）`);
  assert.equal(a.reason, b.reason, `決着理由が違う（${where}）`);
  assert.deepEqual(a.alive, b.alive, `生存状況が違う（${where}）`);
  assert.deepEqual(a.stuckHand, b.stuckHand, `詰み手札が違う（${where}）`);
  assert.deepEqual(a.order, b.order, `手番順が違う（${where}）`);
  assert.equal(a.drawCount, b.drawCount, `配った枚数が違う（${where}）`);

  // 手札は、どのピースがどの順で配られ、どれを使ったかが一致していればよい
  assert.equal(a.hand.length, b.hand.length, `手札枚数が違う（${where}）`);
  for (let i = 0; i < a.hand.length; i++) {
    assert.equal(a.hand[i].pieceId, b.hand[i].pieceId, `手札${i}の形が違う（${where}）`);
    assert.equal(a.hand[i].used, b.hand[i].used, `手札${i}の使用状況が違う（${where}）`);
  }
}

test('ピース定義がweb版と完全に一致する', () => {
  assert.equal(PIECES.length, webPieces.PIECES.length, 'ピースの数が違う');
  for (let i = 0; i < PIECES.length; i++) {
    const mine = PIECES[i];
    const theirs = webPieces.PIECES[i];
    assert.equal(mine.id, theirs.id, `ピース${i}のidが違う`);
    assert.equal(mine.name, theirs.name, `ピース${i}の名前が違う`);
    assert.equal(mine.weight, theirs.weight, `ピース${i}の重みが違う`);
    assert.equal(mine.width, theirs.width, `ピース${i}の幅が違う`);
    assert.equal(mine.height, theirs.height, `ピース${i}の高さが違う`);
    assert.equal(mine.size, theirs.size, `ピース${i}のマス数が違う`);
    assert.deepEqual(
      mine.cells.map((c) => [...c]),
      theirs.cells,
      `ピース${i}（${mine.name}）の形が違う`
    );
  }
});

test('乱数列がweb版と完全に一致する', () => {
  const webRng = require('/home/seigou0628/projects/web_task_02/game/rng.js');
  for (const seed of [0, 1, 12345, 0xdeadbeef, 0xffffffff]) {
    const a = createRng(seed);
    const b = webRng.createRng(seed);
    for (let i = 0; i < 500; i++) {
      assert.equal(a(), b(), `seed=${seed} の ${i} 番目の乱数が違う`);
    }
  }
});

test('盤面サイズがweb版と一致する', () => {
  assert.equal(app.SIZE, web.SIZE, '盤面サイズが違う');
});

/**
 * 同じシードで2人対戦を最後まで進め、毎手ごとに状態を突き合わせる。
 * 「どこに置くか」は手番ごとに決まった乱数で選ぶので、両エンジンで同じ手順になる。
 */
test('2人対戦を決着まで進めても状態が一致し続ける', () => {
  const seeds = [1, 7, 42, 1337, 98765, 0xabcdef, 0x13572468];

  for (const seed of seeds) {
    const mine = app.createGame({ seed, playerCount: 2, handSize: 3 });
    const theirs = web.createGame({ seed, playerCount: 2, handSize: 3 });

    assertSameState(mine, theirs, `seed=${seed} 開始直後`);

    // 手の選び方そのものは、対戦の中身とは別の乱数で決める
    const choose = createRng(seed ^ 0x5bf03635);
    let steps = 0;

    while (!mine.finished && steps < 4000) {
      steps++;

      // 残っている手札の中から、置ける場所があるものを集める
      const options: { handIndex: number; row: number; col: number }[] = [];
      mine.hand.forEach((item: any, handIndex: number) => {
        if (item.used) return;
        const piece = PIECES[item.pieceId];
        for (let r = 0; r <= app.SIZE - piece.height; r++) {
          for (let c = 0; c <= app.SIZE - piece.width; c++) {
            if (app.canPlace(mine.board, piece, r, c)) {
              options.push({ handIndex, row: r, col: c });
            }
          }
        }
      });

      // 置ける手が無い状態はエンジンが詰みとして処理するので、ここには来ない
      assert.ok(options.length > 0, `seed=${seed} で置ける手が無いのに続行している`);

      const pick = options[Math.floor(choose() * options.length)];
      const seat = mine.current;

      const ra = app.placePiece(mine, seat, pick.handIndex, pick.row, pick.col);
      const rb = web.placePiece(theirs, seat, pick.handIndex, pick.row, pick.col);

      assert.equal(ra.ok, rb.ok, `seed=${seed} ${steps}手目の受理/却下が違う`);
      if (ra.ok && rb.ok) {
        assert.deepEqual(ra.cleared, rb.cleared, `seed=${seed} ${steps}手目の消えたラインが違う`);
        assert.equal(ra.remaining, rb.remaining, `seed=${seed} ${steps}手目の残り枚数が違う`);
      }

      assertSameState(mine, theirs, `seed=${seed} ${steps}手目のあと`);
    }

    assert.ok(mine.finished, `seed=${seed} が ${steps} 手で決着しなかった`);
    assert.equal(mine.reason, 'stuck', `seed=${seed} は詰みで終わるはず`);
    // 2人対戦なので、必ず勝者と敗者がそろう
    assert.notEqual(mine.winner, null, `seed=${seed} の勝者が決まっていない`);
    assert.notEqual(mine.loser, null, `seed=${seed} の敗者が決まっていない`);
    assert.notEqual(mine.winner, mine.loser, `seed=${seed} の勝者と敗者が同じ`);
  }
});

test('パーティーマッチ（10人・1枚配り）でも状態が一致し続ける', () => {
  for (const seed of [3, 555, 0x2468ace]) {
    const mine = app.createGame({ seed, playerCount: 10, handSize: 1 });
    const theirs = web.createGame({ seed, playerCount: 10, handSize: 1 });

    assertSameState(mine, theirs, `seed=${seed} 開始直後`);

    const choose = createRng(seed ^ 0x1234);
    let steps = 0;

    while (!mine.finished && steps < 4000) {
      steps++;
      const options: { handIndex: number; row: number; col: number }[] = [];
      mine.hand.forEach((item: any, handIndex: number) => {
        if (item.used) return;
        const piece = PIECES[item.pieceId];
        for (let r = 0; r <= app.SIZE - piece.height; r++) {
          for (let c = 0; c <= app.SIZE - piece.width; c++) {
            if (app.canPlace(mine.board, piece, r, c)) options.push({ handIndex, row: r, col: c });
          }
        }
      });
      assert.ok(options.length > 0, `seed=${seed} で置ける手が無いのに続行している`);

      const pick = options[Math.floor(choose() * options.length)];
      const seat = mine.current;
      app.placePiece(mine, seat, pick.handIndex, pick.row, pick.col);
      web.placePiece(theirs, seat, pick.handIndex, pick.row, pick.col);
      assertSameState(mine, theirs, `seed=${seed} ${steps}手目のあと`);
    }

    assert.ok(mine.finished, `seed=${seed} が決着しなかった`);
    // 10人のうち9人が脱落して1人が残る
    assert.equal(mine.eliminated.length, 9, `seed=${seed} の脱落者数が9人ではない`);
    assert.equal(app.aliveCount(mine), 1, `seed=${seed} で生存者が1人になっていない`);
    assert.deepEqual(app.ranking(mine), web.ranking(theirs), `seed=${seed} の順位が違う`);
  }
});

test('時間切れと投了の扱いがweb版と一致する', () => {
  // 時間切れ：手番の人が脱落する
  {
    const mine = app.createGame({ seed: 99, playerCount: 2, handSize: 3 });
    const theirs = web.createGame({ seed: 99, playerCount: 2, handSize: 3 });
    app.timeout(mine);
    web.timeout(theirs);
    assertSameState(mine, theirs, '時間切れ');
    assert.equal(mine.reason, 'timeout');
    assert.equal(mine.finished, true);
  }

  // 投了：指定した人が脱落する
  {
    const mine = app.createGame({ seed: 99, playerCount: 2, handSize: 3 });
    const theirs = web.createGame({ seed: 99, playerCount: 2, handSize: 3 });
    app.forfeit(mine, 1, 'resign');
    web.forfeit(theirs, 1, 'resign');
    assertSameState(mine, theirs, '投了');
    assert.equal(mine.reason, 'resign');
    assert.equal(mine.winner, 0);
    assert.equal(mine.loser, 1);
  }

  // パーティーマッチの投了は、その人だけ抜けて対戦は続く
  {
    const mine = app.createGame({ seed: 99, playerCount: 4, handSize: 1 });
    const theirs = web.createGame({ seed: 99, playerCount: 4, handSize: 1 });
    app.forfeit(mine, mine.order[1], 'resign');
    web.forfeit(theirs, theirs.order[1], 'resign');
    assertSameState(mine, theirs, 'パーティー投了');
    assert.equal(mine.finished, false, '4人のうち1人抜けただけで終わってはいけない');
    assert.equal(app.aliveCount(mine), 3);
  }
});

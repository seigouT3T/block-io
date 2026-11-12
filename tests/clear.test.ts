/**
 * ブロックが消える決まり（src/game/engine.ts の clearLines と、対局ごとの clearRun）。
 *
 *   2人対戦と問題 … 縦か横に5つ以上並んだら消える（色は問わない）
 *   ソロとパーティー … 1列（8マス）そろったら消える（5つだと置き場所が空き続けて終わらないため）
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/clear.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG } from '../src/game/config.ts';
import * as engine from '../src/game/engine.ts';
import { clearsIfPlaced } from '../src/game/hint.ts';
import { PIECES } from '../src/game/pieces.ts';

const { SIZE, idx } = engine;

function board(rows: string[]): number[] {
  // '1' '2' はその席のブロック、'.' は空き
  const b = new Array<number>(SIZE * SIZE).fill(0);
  rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') b[idx(r, c)] = Number(ch); }));
  return b;
}

test('盤面は8×8で、2人対戦は5つ並んだら消える', () => {
  assert.equal(SIZE, 8);
  assert.equal(CONFIG.CLEAR_RUN, 5);
  assert.equal(engine.createGame({ seed: 1, playerCount: 2 }).clearRun, 5);
});

test('横に5つ並ぶと消え、4つでは消えない。色が混ざっていても消える', () => {
  const b = board(['12212...', '1111....']);
  const r = engine.clearLines(b, 5);
  assert.equal(r.count, 1);
  assert.deepEqual(r.runs, [{ dir: 'row', line: 0, start: 0, end: 4 }]);
  assert.deepEqual(r.cells, [0, 1, 2, 3, 4]);
  assert.deepEqual(b.slice(0, 8), [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(b.slice(8, 12), [1, 1, 1, 1], '4つの並びは残る');
});

test('6つ以上並んでいれば、その並びがまるごと消える', () => {
  const b = board(['.111111.']);
  const r = engine.clearLines(b, 5);
  assert.deepEqual(r.runs, [{ dir: 'row', line: 0, start: 1, end: 6 }]);
  assert.equal(r.cells.length, 6);
});

test('縦と横が交わっていれば両方消え、交わるマスは1つとして数える', () => {
  const b = board(['..1.....', '..1.....', '11111...', '..1.....', '..1.....']);
  const r = engine.clearLines(b, 5);
  assert.equal(r.count, 2);
  assert.equal(r.cells.length, 9);
  assert.ok(b.every((v) => v === 0));
});

test('ソロとパーティーは1列そろったら消える（5つ並んだだけでは消えない）', () => {
  assert.equal(engine.createGame({ seed: 1, playerCount: 1 }).clearRun, SIZE);
  assert.equal(engine.createGame({ seed: 1, playerCount: 4, handSize: 1 }).clearRun, SIZE);

  const five = board(['11111...']);
  assert.equal(engine.clearLines(five, SIZE).count, 0);
  const full = board(['11111111']);
  assert.equal(engine.clearLines(full, SIZE).count, 1);
});

test('対局中に置いたときも、その対局の決まりで消える', () => {
  const s = engine.createGame({ seed: 7, playerCount: 2, handSize: 3 });
  const seat = s.current;
  // 横4つを用意して、点（1マス）で5つ目を置く
  s.board = board(['1111....']);
  const dot = PIECES.find((p) => p.name === '点')!;
  s.hand[0] = { pieceId: dot.id, name: dot.name, cells: dot.cells, width: dot.width, height: dot.height, size: dot.size, used: false };
  const r = engine.placePiece(s, seat, 0, 0, 4);
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.cleared.count, 1);
  assert.equal(s.board[idx(0, 0)], 0, '並んでいた4つも一緒に消える');
});

/* ------------------------------------------------------------ 置く前の予告 */


test('置く前の予告：置いたら消えるマスを、置くピースのマスも含めて返し、盤面は変えない', () => {
  const b = new Array(SIZE * SIZE).fill(0);
  // 4行目の 1・2・5 列目と、4列目の 3・5・6・7 行目にブロック
  for (const c of [1, 2, 5]) b[4 * SIZE + c] = 2;
  for (const r of [3, 5, 6, 7]) b[r * SIZE + 4] = 1;
  const before = b.slice();
  const hits = clearsIfPlaced(b, [[4, 3], [4, 4]], 5).sort((x, y) => x - y);
  // 置く2マス（4,3）（4,4）も、そろった並びに入るので含む
  assert.deepEqual(hits, [3 * SIZE + 4, 4 * SIZE + 1, 4 * SIZE + 2, 4 * SIZE + 3, 4 * SIZE + 4, 4 * SIZE + 5, 5 * SIZE + 4, 6 * SIZE + 4, 7 * SIZE + 4]);
  assert.deepEqual(b, before, '盤面を書き換えない');
  // そろわない場所なら何も返さない
  assert.deepEqual(clearsIfPlaced(b, [[0, 0], [0, 1]], 5), []);
});

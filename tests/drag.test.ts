/**
 * 指の位置とマスの対応の検証。
 *
 * 実機のタップで確かめられないので、描画側の式と逆向きに突き合わせる。
 *   「このマスに置きたいなら指はここ」を描画の式から作り、
 *   その座標を boardTargetFor に渡して、元のマスが返ってくるか見る。
 *
 * ここが1マスずれると「見えている場所と違うところに置かれる」という
 * 気づきにくい不具合になるので、全マス・全掴み位置で確かめる。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/drag.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { SIZE } from '../src/game/engine.ts';
import { PIECES } from '../src/game/pieces.ts';
import { boardTargetFor, cellOffset, cellSizeFor, ghostPosition, previewCells, type BoardMetrics, DEFAULT_DRAG_GAIN, DRAG_GAIN_MAX, DRAG_GAIN_MIN, amplifiedPoint, normalizeDragGain } from '../src/ui/dragMath.ts';
import { CELL_GAP } from '../src/ui/theme.ts';

const LIFT = 64;

/** iPhone のよくある画面幅から作った、現実的な盤面の寸法 */
function metricsFor(boardSize: number, pageX = 16, pageY = 220): BoardMetrics {
  return { pageX, pageY, size: boardSize, cellSize: cellSizeFor(boardSize) };
}

/**
 * 「このマスの中心に指がある」ときの画面座標。
 * 盤面の描画（Board.tsx が使う cellOffset）から逆算している。
 */
function fingerOverCell(rect: BoardMetrics, row: number, col: number): { x: number; y: number } {
  return {
    x: rect.pageX + cellOffset(col, rect.cellSize) + rect.cellSize / 2,
    // 指はピースより lift 分だけ下にある
    y: rect.pageY + LIFT + cellOffset(row, rect.cellSize) + rect.cellSize / 2,
  };
}

test('盤面の寸法の計算が矛盾していない', () => {
  for (const boardSize of [300, 320, 343, 358, 390, 420]) {
    const cell = cellSizeFor(boardSize);
    // 最後のマスの右端＋ふち が、ちょうど盤面の幅になる
    const rightEdge = cellOffset(SIZE - 1, cell) + cell + CELL_GAP;
    assert.ok(
      Math.abs(rightEdge - boardSize) < 1e-9,
      `boardSize=${boardSize} でマスが収まっていない（右端 ${rightEdge}）`
    );
    assert.ok(cell > 0, `boardSize=${boardSize} でマスの大きさが 0 以下`);
  }
});

test('全マス・全掴み位置で、狙ったマスがそのまま返る', () => {
  for (const boardSize of [320, 358, 390]) {
    const rect = metricsFor(boardSize);

    for (const piece of PIECES) {
      // ピースの左上が来るマスを総当たりする（盤内に収まる範囲）
      for (let row = 0; row <= SIZE - piece.height; row++) {
        for (let col = 0; col <= SIZE - piece.width; col++) {
          // 掴む位置はピースの埋まっているマスのどれか
          for (const [gr, gc] of piece.cells) {
            // 掴んだマスが盤面上のどこに来るか
            const page = fingerOverCell(rect, row + gr, col + gc);
            const target = boardTargetFor(page, { row: gr, col: gc }, rect, LIFT);

            assert.ok(
              target !== null,
              `${piece.name} を (${row},${col}) に置くとき、盤外と判定された`
            );
            assert.equal(
              target.row, row,
              `${piece.name} (${row},${col}) 掴み(${gr},${gc}) で行がずれた → ${target.row}`
            );
            assert.equal(
              target.col, col,
              `${piece.name} (${row},${col}) 掴み(${gr},${gc}) で列がずれた → ${target.col}`
            );
          }
        }
      }
    }
  }
});

test('マスの中心から少しずれても、同じマスに収まる', () => {
  const rect = metricsFor(358);
  const cell = rect.cellSize;

  // マスの中心から上下左右に1/4マスずらしても、同じマスと判定されること
  for (const [dx, dy] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3], [0.3, 0.3], [-0.3, -0.3]]) {
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        const base = fingerOverCell(rect, row, col);
        const page = { x: base.x + dx * cell, y: base.y + dy * cell };
        const target = boardTargetFor(page, { row: 0, col: 0 }, rect, LIFT);
        assert.ok(target !== null, `(${row},${col}) ずれ(${dx},${dy}) が盤外になった`);
        assert.equal(target.row, row, `(${row},${col}) ずれ(${dx},${dy}) で行がずれた`);
        assert.equal(target.col, col, `(${row},${col}) ずれ(${dx},${dy}) で列がずれた`);
      }
    }
  }
});

test('盤面から大きく離して離したときは、置く場所として扱わない', () => {
  const rect = metricsFor(358);
  const far = rect.cellSize * 3;

  const outside = [
    { x: rect.pageX - far, y: rect.pageY + LIFT + 50 },            // 左
    { x: rect.pageX + rect.size + far, y: rect.pageY + LIFT + 50 }, // 右
    { x: rect.pageX + 50, y: rect.pageY + LIFT - far },             // 上
    { x: rect.pageX + 50, y: rect.pageY + LIFT + rect.size + far }, // 下
  ];

  for (const page of outside) {
    assert.equal(
      boardTargetFor(page, { row: 0, col: 0 }, rect, LIFT),
      null,
      `(${page.x},${page.y}) が盤面上と判定された`
    );
  }
});

test('盤面のすぐ外（1マス以内）は、はみ出したマスとして返す', () => {
  // ふちを狙ったときに反応しないと置きにくいので、少しだけ外は拾う。
  // 盤外の座標が返るのは正しい（置けるかどうかは canPlace が弾く）
  const rect = metricsFor(358);
  const page = {
    x: rect.pageX - rect.cellSize * 0.5,
    y: rect.pageY + LIFT + rect.cellSize * 0.5,
  };
  const target = boardTargetFor(page, { row: 0, col: 0 }, rect, LIFT);
  assert.ok(target !== null, 'ふちのすぐ外が拾われなかった');
  assert.ok(target.col < 0, `はみ出しが盤内として返った（col=${target.col}）`);
});

test('仮表示は盤面の中のマスだけを返す', () => {
  // 3×3のピースは配られないが、はみ出し方を数えやすいので形だけ使う
  const piece = {
    cells: [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => [r, c] as const)),
  };

  // 盤内におさまる位置なら、9マスぶん全部返る
  assert.equal(previewCells(piece.cells, { row: 2, col: 2 }).length, 9);

  // 左上にはみ出した位置なら、はみ出したぶんは落ちる
  const clipped = previewCells(piece.cells, { row: -1, col: -1 });
  assert.equal(clipped.length, 4, '左上にはみ出したときの残りマス数が合わない');
  for (const [r, c] of clipped) {
    assert.ok(r >= 0 && r < SIZE && c >= 0 && c < SIZE, `盤外のマス (${r},${c}) が残っている`);
  }

  // 右下にはみ出した場合も同じ
  const clippedBR = previewCells(piece.cells, { row: SIZE - 1, col: SIZE - 1 });
  assert.equal(clippedBR.length, 1, '右下にはみ出したときの残りマス数が合わない');
});

test('ドラッグ中のピースは、掴んだマスが指の位置に来る', () => {
  const cell = 40;
  const step = cell + CELL_GAP;

  for (const grab of [{ row: 0, col: 0 }, { row: 1, col: 2 }, { row: 4, col: 0 }]) {
    const page = { x: 200, y: 500 };
    const { left, top } = ghostPosition(page, grab, cell, LIFT);

    // PieceView は掴んだマスを (col*step, row*step) に描くので、その中心を出す
    const grabbedCenterX = left + grab.col * step + cell / 2;
    const grabbedCenterY = top + grab.row * step + cell / 2;

    // 指の位置（lift 分だけ上）とのずれが、隙間の半分以内であること
    assert.ok(
      Math.abs(grabbedCenterX - page.x) <= CELL_GAP,
      `掴んだマスが指から横にずれている（${grabbedCenterX - page.x}px）`
    );
    assert.ok(
      Math.abs(grabbedCenterY - (page.y - LIFT)) <= CELL_GAP,
      `掴んだマスが指から縦にずれている（${grabbedCenterY - (page.y - LIFT)}px）`
    );
  }
});

test('感度：指が動いた量に倍率をかけてピースを動かす（掴んだ場所では動かない）', () => {
  const start = { x: 200, y: 700 };
  assert.deepEqual(amplifiedPoint(start, start, DEFAULT_DRAG_GAIN), start, '掴んだ瞬間は指の位置のまま');
  assert.deepEqual(amplifiedPoint(start, { x: 260, y: 500 }, 1), { x: 260, y: 500 }, '1倍なら指と同じ');
  const moved = amplifiedPoint(start, { x: 260, y: 500 }, 1.3);
  assert.ok(Math.abs(moved.x - 278) < 1e-9 && Math.abs(moved.y - 440) < 1e-9, '1.3倍');
});

test('感度は1〜2倍を0.1刻みで、標準は1.3倍。おかしな値は標準にする', () => {
  assert.equal(DEFAULT_DRAG_GAIN, 1.3);
  assert.equal(DRAG_GAIN_MIN, 1);
  assert.equal(DRAG_GAIN_MAX, 2);
  assert.equal(normalizeDragGain(1.47), 1.5);
  assert.equal(normalizeDragGain('1.7'), 1.7);
  assert.equal(normalizeDragGain(0.4), 1, '1倍より下にはしない');
  assert.equal(normalizeDragGain(9), 2, '2倍より上にはしない');
  for (const bad of [undefined, null, 'abc', '', Number.NaN]) assert.equal(normalizeDragGain(bad), 1.3);
  // 0.1 刻みにそろえたあとに小数の誤差が残らない
  for (let i = 10; i <= 20; i++) assert.equal(String(normalizeDragGain(i / 10 + 0.0001)), String(i / 10));
});

test('感度を上げると、同じ指の動きでも盤面の先のマスまで届く', () => {
  const rect = { pageX: 16, pageY: 120, size: 358, cellSize: cellSizeFor(358) };
  const grab = { row: 0, col: 0 };
  const start = { x: 190, y: 640 };
  // 指を上へ 300 動かす
  const finger = { x: 190, y: 340 };
  const plain = boardTargetFor(amplifiedPoint(start, finger, DRAG_GAIN_MIN), grab, rect, 64);
  const quick = boardTargetFor(amplifiedPoint(start, finger, 1.6), grab, rect, 64);
  assert.ok(plain && quick);
  assert.ok(quick!.row < plain!.row, `感度が高い方が上のマスに届く（${quick!.row} < ${plain!.row}）`);
});

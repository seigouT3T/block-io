/**
 * 遊び方の台本（src/game/tutorial.ts）が、本物のエンジンの判定どおりに進むか。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/tutorial.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG } from '../src/game/config.ts';
import { canPlace, clearLines, idx, placementsFor } from '../src/game/engine.ts';
import { pieceByName } from '../src/game/puzzle.ts';
import { END_OPP_HAND, ME, SCRIPT, START, THEM, cellsOf } from '../src/game/tutorial.ts';

test('遊び方の台本は、どの手も置けて、消えるのは「消す」の手だけで、最後は相手の手札がどこにも入らない', () => {
  const board = START.slice();
  assert.equal(clearLines(board.slice(), CONFIG.CLEAR_RUN).count, 0, '始めの盤面に、そろった並びが無い');
  for (const turn of SCRIPT) {
    if (turn.kind === 'end') break;
    const moves = turn.kind === 'me' ? turn.targets : turn.moves;
    for (const m of moves) {
      assert.ok(canPlace(board, pieceByName(m.name), m.row, m.col), `${m.name} を (${m.row},${m.col}) に置けない`);
      for (const [r, c] of cellsOf(m)) board[idx(r, c)] = turn.kind === 'me' ? ME : THEM;
      const cleared = clearLines(board, CONFIG.CLEAR_RUN);
      const shouldClear: boolean = turn.kind === 'me' && turn.message === 'clear';
      assert.equal(cleared.count > 0, shouldClear, `${m.name} で消える・消えないが台本と違う`);
    }
  }
  for (const name of END_OPP_HAND) {
    assert.equal(placementsFor(board, pieceByName(name)).length, 0, `最後に ${name} が入ってしまう`);
  }
});

/**
 * せり上がりサバイバル（ひとりで遊ぶモード）。
 *
 * 消える決まりは対戦と同じ（縦か横に CONFIG.CLEAR_RUN 個以上並んだら消える）。
 * 手札を置き切るたびに1手番と数え、決まった手番ごとに、下から穴あきのブロックが1行せり上がる。
 * せり上がる間隔は、長く生き残るほど短くなる（riseInterval）。
 * 置けなくなるか、いちばん上の行にブロックがあるときにせり上がったら終わり。何手番生き残れたかが記録。
 *
 * 手札の配り方は対局と同じ（engine の dealHand と state.rand）なので、次の手札の先読み（peek.ts）もそのまま合う。
 * せり上がる行の穴の位置は、乱数を使わず種と手番から決める（先読みをずらさないため）。
 * React Native を import しない。
 */
import { CONFIG } from './config';
import {
  canPlace,
  clearLines,
  createGame,
  dealHand,
  idx,
  placementsFor,
  SIZE,
  type Board,
  type ClearResult,
  type GameState,
  type HandItem,
  type PlaceResult,
} from './engine';
import { PIECES, type Piece } from './pieces';

/** せり上がってくるブロックのマスの値（自分 = 1 とも相手 = 2 とも違う色で描く） */
export const JUNK = 9;
const MINE = 1;

/** 何手番ごとにせり上がるか。completed はここまでに置き切った手番の数 */
export function riseInterval(completed: number): number {
  if (completed < 12) return 4;
  if (completed < 30) return 3;
  if (completed < 50) return 2;
  return 1;
}

/** 次にせり上がるまで、あと何手番か（今の手番を置き切ったときを1と数える） */
export function turnsUntilRise(completed: number): number {
  let n = completed + 1;
  while (n % riseInterval(n) !== 0) n++;
  return n - completed;
}

export function createSurvivalState(seed: number): GameState {
  return createGame({ seed, playerCount: 1, handSize: CONFIG.SOLO.HAND_SIZE, clearRun: CONFIG.CLEAR_RUN });
}

/** これまでに置き切った手番の数（記録に使う） */
export function survivedTurns(state: GameState): number {
  // 押し出されて終わったときは、その手番は置き切っている
  return state.reason === 'overflow' ? state.turnNumber : state.turnNumber - 1;
}

/** 種と手番から決まる 0〜1 の値 */
function noise(seed: number, turn: number, k: number): number {
  const v = Math.sin(seed * 12.9898 + turn * 78.233 + k * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * せり上がる1行。穴を2つ（ときどき3つ）あけ、横に CONFIG.CLEAR_RUN 個以上続かないようにする
 * （せり上がった瞬間に消えてしまわないように）。
 */
export function junkRow(seed: number, turn: number): boolean[] {
  for (let attempt = 0; attempt < 50; attempt++) {
    const holes = new Set<number>();
    const count = noise(seed, turn, 100 + attempt) < 0.7 ? 2 : 3;
    for (let k = 0; holes.size < count; k++) holes.add(Math.floor(noise(seed, turn, attempt * 10 + k) * SIZE));
    const row = Array.from({ length: SIZE }, (_, c) => !holes.has(c));
    let run = 0, longest = 0;
    for (const filled of row) { run = filled ? run + 1 : 0; longest = Math.max(longest, run); }
    if (longest < CONFIG.CLEAR_RUN) return row;
  }
  // まず来ないが、来たら1つおきに穴をあける
  return Array.from({ length: SIZE }, (_, c) => c % 2 === 0);
}

function toHandItem(piece: Piece): HandItem {
  return { pieceId: piece.id, name: piece.name, cells: piece.cells, width: piece.width, height: piece.height, size: piece.size, used: false };
}

function finish(state: GameState, reason: 'stuck' | 'overflow', stuck: number[] = []) {
  state.finished = true;
  state.winner = null;
  state.loser = 0;
  state.reason = reason;
  state.stuckHand = stuck;
  state.alive[0] = false;
}

/** 1行せり上げる。いちばん上の行にブロックがあったら押し出されて終わり（false） */
function rise(state: GameState): boolean {
  const b = state.board;
  for (let c = 0; c < SIZE; c++) if (b[idx(0, c)] !== 0) return false;
  for (let r = 0; r < SIZE - 1; r++) for (let c = 0; c < SIZE; c++) b[idx(r, c)] = b[idx(r + 1, c)];
  const row = junkRow(state.seed, state.turnNumber);
  for (let c = 0; c < SIZE; c++) b[idx(SIZE - 1, c)] = row[c] ? JUNK : 0;
  return true;
}

const mergeClears = (a: ClearResult, b: ClearResult): ClearResult => ({
  runs: [...a.runs, ...b.runs],
  cells: [...new Set([...a.cells, ...b.cells])].sort((x, y) => x - y),
  count: a.count + b.count,
});

/** 1つ置く。置き切ったら、必要ならせり上げてから次の手札を配る */
export function placeInSurvival(state: GameState, handIndex: number, row: number, col: number): PlaceResult {
  if (state.finished) return { ok: false, error: 'finished' };
  if (!Number.isInteger(handIndex) || handIndex < 0 || handIndex >= state.hand.length) return { ok: false, error: 'badHandIndex' };
  const item = state.hand[handIndex];
  if (item.used) return { ok: false, error: 'alreadyUsed' };
  if (!Number.isInteger(row) || !Number.isInteger(col)) return { ok: false, error: 'badPosition' };
  const piece = PIECES[item.pieceId];
  if (!canPlace(state.board, piece, row, col)) return { ok: false, error: 'cannotPlace' };

  for (const [dr, dc] of piece.cells) state.board[idx(row + dr, col + dc)] = MINE;
  item.used = true;
  let cleared = clearLines(state.board, state.clearRun);

  const left = state.hand.flatMap((h, i) => (h.used ? [] : [i]));
  if (left.length > 0) {
    if (!left.some((i) => placementsFor(state.board, PIECES[state.hand[i].pieceId]).length > 0)) finish(state, 'stuck', left);
    state.lastClear = cleared;
    return { ok: true, cleared, remaining: left.length };
  }

  // 置き切った。間隔が来ていればせり上がる（せり上がって並んだぶんも消える）
  const completed = state.turnNumber;
  if (completed % riseInterval(completed) === 0) {
    if (!rise(state)) {
      finish(state, 'overflow');
      state.lastClear = cleared;
      return { ok: true, cleared, remaining: 0 };
    }
    cleared = mergeClears(cleared, clearLines(state.board, state.clearRun));
  }

  // 次の手番（engine の startTurn と同じ乱数の使い方）
  state.turnNumber += 1;
  state.hand = dealHand(state.rand, state.handSize, null).map(toHandItem);
  state.drawCount += state.hand.length;
  state.stuckHand = [];
  if (!state.hand.some((h) => placementsFor(state.board, PIECES[h.pieceId]).length > 0)) {
    finish(state, 'stuck', state.hand.map((_, i) => i));
  }
  state.lastClear = cleared;
  return { ok: true, cleared, remaining: 0 };
}

export type { Board };

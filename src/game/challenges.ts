/**
 * ひとりで遊ぶ問題のうち、「詰ませ問題」と「盤面おそうじ」。
 *
 *   詰ませ問題 … 自分の手札3つを置き切ったあと、相手の次の手札3つがどうやっても置き切れない盤面にすればクリア
 *   盤面おそうじ … 手札3つを置き切ったときに、盤面のブロックが1つも残っていなければクリア
 *
 * どちらも消える決まりは対戦と同じ（縦か横に CONFIG.CLEAR_RUN 個以上並んだら消える）。
 * 問題そのものは tools/make-challenges.ts が作り、tests/challenges.test.ts が「解ける」「易しい順」を確かめる。
 * React Native を import しない（Node のテストとツールからも使う）。
 */
import { CONFIG } from './config';
import { canPlace, clearLines, idx, placementsFor, SIZE, type Board, type GameState, type PlaceResult } from './engine';
import { canFitAll } from './fit';
import { createPuzzleState, pieceByName, puzzleBoard } from './puzzle';
import type { Piece } from './pieces';
import { PIECES } from './pieces';

/** 盤面は SIZE 行の文字列（'#' が最初から置いてあるマス） */
export interface TrapPuzzle {
  readonly board: readonly string[];
  /** 自分の手札 */
  readonly pieces: readonly string[];
  /** 相手の次の手札（これを置き切れなくさせる） */
  readonly opponent: readonly string[];
  /** 答えの1つ（[手札の番号, 行, 列] を置く順に）。テストで解けることを確かめるのに使う */
  readonly solution?: readonly (readonly [number, number, number])[];
}

export interface CleanupPuzzle {
  readonly board: readonly string[];
  readonly pieces: readonly string[];
  readonly solution?: readonly (readonly [number, number, number])[];
}

const MINE = 1;
const RUN = CONFIG.CLEAR_RUN;

const isEmpty = (board: Board) => board.every((v) => v === 0);

/* ------------------------------------------------------------------ 遊ぶとき */

export function createTrapState(puzzle: TrapPuzzle): GameState {
  return createPuzzleState({ board: puzzle.board, pieces: puzzle.pieces });
}

export function createCleanupState(puzzle: CleanupPuzzle): GameState {
  return createPuzzleState({ board: puzzle.board, pieces: puzzle.pieces });
}

/** 1つ置く。置き切ったら判定して終わる。残りがどこにも置けなくなったら失敗 */
function placeAndJudge(
  state: GameState,
  handIndex: number,
  row: number,
  col: number,
  judge: (board: Board) => boolean,
  failReason: 'escaped' | 'leftover'
): PlaceResult {
  if (state.finished) return { ok: false, error: 'finished' };
  if (!Number.isInteger(handIndex) || handIndex < 0 || handIndex >= state.hand.length) {
    return { ok: false, error: 'badHandIndex' };
  }
  const item = state.hand[handIndex];
  if (item.used) return { ok: false, error: 'alreadyUsed' };
  if (!Number.isInteger(row) || !Number.isInteger(col)) return { ok: false, error: 'badPosition' };
  const piece = PIECES[item.pieceId];
  if (!canPlace(state.board, piece, row, col)) return { ok: false, error: 'cannotPlace' };

  for (const [dr, dc] of piece.cells) state.board[idx(row + dr, col + dc)] = MINE;
  item.used = true;
  const cleared = clearLines(state.board, state.clearRun);
  state.lastClear = cleared;

  const left = state.hand.flatMap((h, i) => (h.used ? [] : [i]));
  if (left.length === 0) {
    state.finished = true;
    if (judge(state.board)) {
      state.winner = 0;
    } else {
      state.winner = null;
      state.loser = 0;
      state.reason = failReason;
    }
  } else if (!left.some((i) => placementsFor(state.board, PIECES[state.hand[i].pieceId]).length > 0)) {
    state.stuckHand = left;
    state.finished = true;
    state.winner = null;
    state.loser = 0;
    state.reason = 'stuck';
    state.alive[0] = false;
  }
  return { ok: true, cleared, remaining: left.length };
}

/** 詰ませ問題で1つ置く。置き切ったとき、相手の手札がどうやっても置き切れなければクリア */
export function placeInTrap(state: GameState, puzzle: TrapPuzzle, handIndex: number, row: number, col: number): PlaceResult {
  const opp = puzzle.opponent.map(pieceByName);
  return placeAndJudge(state, handIndex, row, col, (board) => !canFitAll(board, opp, RUN), 'escaped');
}

/** 盤面おそうじで1つ置く。置き切ったとき、盤面が空ならクリア */
export function placeInCleanup(state: GameState, handIndex: number, row: number, col: number): PlaceResult {
  return placeAndJudge(state, handIndex, row, col, isEmpty, 'leftover');
}

/* ------------------------------------------------------------------ 作るときと確かめるとき */

export interface GoalAnalysis {
  /** 置き切って目標を満たす手順がある */
  solvable: boolean;
  /** 置ける場所からでたらめに選んで置いたとき、目標を満たす確率。小さいほど難しい */
  randomSuccess: number;
  /** 目標を満たす手順の数（調べた範囲で） */
  solutions: number;
  /** 調べる局面が多すぎて途中で打ち切った */
  truncated: boolean;
}

/**
 * 手札を置き切る手順をすべて調べ、置き切った盤面が goal を満たすものを数える。
 * goal が重いとき（詰ませ問題）のために、同じ盤面の判定は1回にまとめる。
 */
export function analyzeGoal(
  start: Board,
  pieces: readonly Piece[],
  goal: (board: Board) => boolean,
  nodeLimit = 400_000
): GoalAnalysis {
  const memo = new Map<string, boolean>();
  let nodes = 0;
  let truncated = false;
  const judge = (board: Board) => {
    const key = board.join('');
    let v = memo.get(key);
    if (v === undefined) { v = goal(board); memo.set(key, v); }
    return v;
  };
  const walk = (board: Board, left: readonly Piece[]): { rate: number; solutions: number } => {
    if (left.length === 0) return judge(board) ? { rate: 1, solutions: 1 } : { rate: 0, solutions: 0 };
    if (++nodes > nodeLimit) { truncated = true; return { rate: 0, solutions: 0 }; }
    let moves = 0, rateSum = 0, solutions = 0;
    for (let i = 0; i < left.length; i++) {
      const piece = left[i];
      const rest = left.filter((_, j) => j !== i);
      for (const { row, col } of placementsFor(board, piece)) {
        const next = board.slice();
        for (const [dr, dc] of piece.cells) next[idx(row + dr, col + dc)] = MINE;
        clearLines(next, RUN);
        const r = walk(next, rest);
        moves += 1;
        rateSum += r.rate;
        solutions += r.solutions;
      }
    }
    return { rate: moves === 0 ? 0 : rateSum / moves, solutions };
  };
  const r = walk(start, pieces);
  return { solvable: r.solutions > 0, randomSuccess: r.rate, solutions: r.solutions, truncated };
}

export function analyzeTrap(puzzle: TrapPuzzle, nodeLimit?: number): GoalAnalysis {
  const opp = puzzle.opponent.map(pieceByName);
  return analyzeGoal(puzzleBoard(puzzle), puzzle.pieces.map(pieceByName), (b) => !canFitAll(b, opp, RUN), nodeLimit);
}

export function analyzeCleanup(puzzle: CleanupPuzzle, nodeLimit?: number): GoalAnalysis {
  return analyzeGoal(puzzleBoard(puzzle), puzzle.pieces.map(pieceByName), isEmpty, nodeLimit);
}

/**
 * でたらめに置いてみる（置ける場所から1つずつ選ぶ）のを samples 回くり返し、目標を満たした割合を返す。
 * 空きの多い盤面では手順をすべて調べると終わらないので、難しさはこれで見積もる。
 */
export function sampleGoal(
  start: Board,
  pieces: readonly Piece[],
  goal: (board: Board) => boolean,
  samples: number,
  rand: () => number
): number {
  let ok = 0;
  for (let s = 0; s < samples; s++) {
    const board = start.slice();
    let left = pieces.slice();
    let stuck = false;
    while (left.length > 0) {
      const moves: { i: number; row: number; col: number }[] = [];
      left.forEach((piece, i) => { for (const m of placementsFor(board, piece)) moves.push({ i, ...m }); });
      if (moves.length === 0) { stuck = true; break; }
      const m = moves[Math.floor(rand() * moves.length)];
      for (const [dr, dc] of left[m.i].cells) board[idx(m.row + dr, m.col + dc)] = MINE;
      clearLines(board, RUN);
      left = left.filter((_, j) => j !== m.i);
    }
    if (!stuck && goal(board)) ok++;
  }
  return ok / samples;
}

/** 答えの手順どおりに置いてみて、目標を満たすか */
export function replaySolution(
  start: Board,
  pieces: readonly Piece[],
  solution: readonly (readonly [number, number, number])[],
  goal: (board: Board) => boolean
): boolean {
  const board = start.slice();
  const used = new Set<number>();
  for (const [h, row, col] of solution) {
    if (used.has(h) || !pieces[h] || !canPlace(board, pieces[h], row, col)) return false;
    used.add(h);
    for (const [dr, dc] of pieces[h].cells) board[idx(row + dr, col + dc)] = MINE;
    clearLines(board, RUN);
  }
  return used.size === pieces.length && goal(board);
}

/** 答えの手順を1つ探す。無いか、調べる局面が nodeLimit を超えたら null */
export function findGoalSolution(
  start: Board,
  pieces: readonly Piece[],
  goal: (board: Board) => boolean,
  nodeLimit = Infinity
): { handIndex: number; row: number; col: number }[] | null {
  let nodes = 0;
  const walk = (board: Board, left: readonly number[]): { handIndex: number; row: number; col: number }[] | null => {
    if (left.length === 0) return goal(board) ? [] : null;
    if (++nodes > nodeLimit) return null;
    for (const handIndex of left) {
      for (const { row, col } of placementsFor(board, pieces[handIndex])) {
        const next = board.slice();
        for (const [dr, dc] of pieces[handIndex].cells) next[idx(row + dr, col + dc)] = MINE;
        clearLines(next, RUN);
        const rest = walk(next, left.filter((i) => i !== handIndex));
        if (rest) return [{ handIndex, row, col }, ...rest];
      }
    }
    return null;
  };
  return walk(start, pieces.map((_, i) => i));
}

export const cleanupGoal = isEmpty;

export const trapGoal = (puzzle: TrapPuzzle) => {
  const opp = puzzle.opponent.map(pieceByName);
  return (board: Board) => !canFitAll(board, opp, RUN);
};

export { SIZE };

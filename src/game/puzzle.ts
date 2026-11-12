/**
 * 問題（ひとりで解くパズル）。
 *
 * 決まった盤面と3つのピースが渡され、3つとも置ければクリア。
 * どの問題も「そのままでは3つ入らず、既存のブロックとつなげてラインを消さないと置き切れない」
 * ように作ってある（tools/make-puzzles.ts が作り、tests/puzzles.test.ts が確かめる）。
 *
 * 対戦用のエンジン（engine.ts）は手札を置き切ると次の手札を配るので、
 * 問題では置く処理だけをここで持つ。盤面の判定（置けるか・ラインが消えるか）は engine と同じものを使う。
 * React Native を import しない（Node のテストとツールからも使う）。
 */
import { CONFIG } from './config';
import {
  canPlace,
  clearLines,
  createGame,
  eliminate,
  hasAnyPlacement,
  idx,
  placementsFor,
  SIZE,
  type Board,
  type GameState,
  type HandItem,
  type PlaceResult,
} from './engine';
import { PIECES, type Piece } from './pieces';

/** 問題1つ。board は SIZE 行の文字列で、'#' が最初から置いてあるマス */
export interface Puzzle {
  readonly board: readonly string[];
  /** 渡すピース（pieces.ts の name） */
  readonly pieces: readonly string[];
}

/** 最初から置いてあるブロックの値。相手の色（桃色）で見せる */
export const PUZZLE_BLOCK = 2;
/** 自分が置いたブロックの値 */
const MINE = 1;

export function puzzleBoard(puzzle: Puzzle): Board {
  const board: Board = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) board.push(puzzle.board[r]?.[c] === '#' ? PUZZLE_BLOCK : 0);
  }
  return board;
}

export function pieceByName(name: string): Piece {
  const piece = PIECES.find((p) => p.name === name);
  if (!piece) throw new Error(`ピース「${name}」が pieces.ts に無い`);
  return piece;
}

export function puzzlePieces(puzzle: Puzzle): Piece[] {
  return puzzle.pieces.map(pieceByName);
}

function toHandItem(piece: Piece): HandItem {
  return {
    pieceId: piece.id,
    name: piece.name,
    cells: piece.cells,
    width: piece.width,
    height: piece.height,
    size: piece.size,
    used: false,
  };
}

/** 問題を解くための状態を作る。対局と同じ GameState の形にして、画面をそのまま使う */
export function createPuzzleState(puzzle: Puzzle): GameState {
  const pieces = puzzlePieces(puzzle);
  // 問題は対戦と同じく、5つ並んだら消える（createGame は1人だと1列そろいを選ぶので、渡して変える）
  const state = createGame({ seed: 1, playerCount: 1, handSize: pieces.length, clearRun: CONFIG.CLEAR_RUN });
  state.board = puzzleBoard(puzzle);
  state.hand = pieces.map(toHandItem);
  state.stuckHand = [];
  state.lastClear = { runs: [], cells: [], count: 0 };
  return state;
}

/**
 * 問題で1つ置く。3つとも置けたらクリア（winner = 0）、
 * 残りのピースがどこにも置けなくなったら失敗（stuck）で終わる。
 */
export function placeInPuzzle(state: GameState, handIndex: number, row: number, col: number): PlaceResult {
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
    state.winner = 0;
  } else if (!left.some((i) => hasAnyPlacement(state.board, PIECES[state.hand[i].pieceId]))) {
    state.stuckHand = left;
    eliminate(state, 0, 'stuck');
  }
  return { ok: true, cleared, remaining: left.length };
}

/* ------------------------------------------------------------------ 問題の分析（作るときと確かめるとき） */

export interface PuzzleAnalysis {
  /** 置き切る手順が1つ以上ある */
  solvable: boolean;
  /** ラインを消さずに（最後の1つを置く前に1度も消さずに）置き切る手順が無い */
  needsClear: boolean;
  /** 置ける場所からでたらめに選んで置いたとき、置き切れる確率。小さいほど難しい */
  randomSuccess: number;
  /** 置き切る手順の数（ピースの順番と置く場所の組み合わせ） */
  solutions: number;
}

interface SearchResult {
  rate: number;
  solutions: number;
  /** 最後の1つより前に消さずに置き切れる手順がある */
  noClearSolution: boolean;
}

function search(board: Board, remaining: readonly Piece[], clearedBefore: boolean): SearchResult {
  if (remaining.length === 0) return { rate: 1, solutions: 1, noClearSolution: !clearedBefore };

  let moves = 0;
  let rateSum = 0;
  let solutions = 0;
  let noClearSolution = false;
  for (let i = 0; i < remaining.length; i++) {
    const piece = remaining[i];
    const rest = remaining.filter((_, j) => j !== i);
    for (const { row, col } of placementsFor(board, piece)) {
      const next = board.slice();
      for (const [dr, dc] of piece.cells) next[idx(row + dr, col + dc)] = MINE;
      const cleared = clearLines(next, CONFIG.CLEAR_RUN);
      const result = search(next, rest, clearedBefore || (rest.length > 0 && cleared.count > 0));
      moves += 1;
      rateSum += result.rate;
      solutions += result.solutions;
      if (result.noClearSolution) noClearSolution = true;
    }
  }
  return { rate: moves === 0 ? 0 : rateSum / moves, solutions, noClearSolution };
}

export function analyzePuzzle(puzzle: Puzzle): PuzzleAnalysis {
  const result = search(puzzleBoard(puzzle), puzzlePieces(puzzle), false);
  return {
    solvable: result.solutions > 0,
    needsClear: !result.noClearSolution,
    randomSuccess: result.rate,
    solutions: result.solutions,
  };
}

/** 置き切る手順を1つ探す（手札の番号と置く場所）。無ければ null */
export function findSolution(puzzle: Puzzle): { handIndex: number; row: number; col: number }[] | null {
  const pieces = puzzlePieces(puzzle);
  const walk = (board: Board, left: readonly number[]): { handIndex: number; row: number; col: number }[] | null => {
    if (left.length === 0) return [];
    for (const handIndex of left) {
      const piece = pieces[handIndex];
      for (const { row, col } of placementsFor(board, piece)) {
        const next = board.slice();
        for (const [dr, dc] of piece.cells) next[idx(row + dr, col + dc)] = MINE;
        clearLines(next, CONFIG.CLEAR_RUN);
        const rest = walk(next, left.filter((i) => i !== handIndex));
        if (rest) return [{ handIndex, row, col }, ...rest];
      }
    }
    return null;
  };
  return walk(puzzleBoard(puzzle), pieces.map((_, i) => i));
}

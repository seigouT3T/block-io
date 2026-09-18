/**
 * ドラッグした指の位置を、盤面のマスに直す計算。
 *
 * 実機のタップで確かめられない部分なので、UIから切り離して
 * そのままテストできる純粋な関数にしてある（tests/drag.test.ts）。
 */
import { SIZE } from '../game/engine';
import { CELL_GAP } from './theme';

export interface BoardMetrics {
  /** 画面上での盤面の左上 */
  pageX: number;
  pageY: number;
  /** 盤面の一辺の長さ */
  size: number;
  /** マス1つの大きさ */
  cellSize: number;
}

/** ピースのどのマスを掴んだか */
export interface Grab {
  row: number;
  col: number;
}

export interface Point {
  x: number;
  y: number;
}

/**
 * 指の位置から、ピースの左上が来るマスを求める。
 * 盤面から大きく外れているときは null（置く気がないものとして扱う）。
 *
 *   lift … 指より上にピースを出している分。指で盤面が隠れないようにしている
 */
export function boardTargetFor(
  page: Point,
  grab: Grab,
  rect: BoardMetrics,
  lift: number
): { row: number; col: number } | null {
  const localX = page.x - rect.pageX;
  const localY = page.y - lift - rect.pageY;

  // マス1.5個分より外に出たら、狙っていないものとみなす
  const slack = rect.cellSize * 1.5;
  if (
    localX < -slack || localX > rect.size + slack ||
    localY < -slack || localY > rect.size + slack
  ) {
    return null;
  }

  // 盤面の中はふち（CELL_GAP）から始まり、マスと隙間が交互に並んでいる
  const step = rect.cellSize + CELL_GAP;
  const col = Math.floor((localX - CELL_GAP) / step) - grab.col;
  const row = Math.floor((localY - CELL_GAP) / step) - grab.row;
  return { row, col };
}

/**
 * 仮表示するマス。盤外にはみ出したぶんは落とす
 * （はみ出していても canPlace が弾くので、表示だけの都合）。
 */
export function previewCells(
  cells: readonly (readonly [number, number])[],
  target: { row: number; col: number }
): [number, number][] {
  const list: [number, number][] = [];
  for (const [dr, dc] of cells) {
    const r = target.row + dr;
    const c = target.col + dc;
    if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) list.push([r, c]);
  }
  return list;
}

/** ドラッグ中のピースを画面のどこに描くか（掴んだマスの中心が指に来るように） */
export function ghostPosition(
  page: Point,
  grab: Grab,
  cellSize: number,
  lift: number
): { left: number; top: number } {
  const step = cellSize + CELL_GAP;
  return {
    left: page.x - (grab.col + 0.5) * step,
    top: page.y - lift - (grab.row + 0.5) * step,
  };
}

/** マスの左上が盤面の中のどこに来るか（Board の描画と同じ式） */
export function cellOffset(index: number, cellSize: number): number {
  return CELL_GAP + index * (cellSize + CELL_GAP);
}

/** 盤面の一辺の長さから、マス1つの大きさを出す */
export function cellSizeFor(boardSize: number): number {
  return (boardSize - CELL_GAP * (SIZE + 1)) / SIZE;
}

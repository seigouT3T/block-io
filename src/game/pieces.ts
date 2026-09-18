/**
 * ピースの形の定義。
 * '#' が埋まっているマス、'.' が空きマス。見たままの形が定義になる。
 * weight は出やすさ。数字が大きいほどよく出る。
 *
 * web版（web_task_02/game/pieces.js）から形・重みをそのまま移植している。
 * ここを変えるとオンライン対戦で配られる並びがサーバとずれるので、
 * 変更するときは必ずサーバ側も同じ内容にすること。
 */
import type { Rng } from './rng';

export type Cell = readonly [number, number];

export interface Piece {
  readonly id: number;
  readonly name: string;
  readonly weight: number;
  readonly cells: readonly Cell[];
  readonly height: number;
  readonly width: number;
  readonly size: number;
}

interface Pattern {
  name: string;
  weight: number;
  rows: string[];
}

const PATTERNS: Pattern[] = [
  // --- 1マス・線 ---
  { name: '点',     weight: 6, rows: ['#'] },
  { name: '横2',    weight: 8, rows: ['##'] },
  { name: '縦2',    weight: 8, rows: ['#', '#'] },
  { name: '横3',    weight: 7, rows: ['###'] },
  { name: '縦3',    weight: 7, rows: ['#', '#', '#'] },
  { name: '横4',    weight: 4, rows: ['####'] },
  { name: '縦4',    weight: 4, rows: ['#', '#', '#', '#'] },
  { name: '横5',    weight: 2, rows: ['#####'] },
  { name: '縦5',    weight: 2, rows: ['#', '#', '#', '#', '#'] },

  // --- 四角 ---
  { name: '2x2',    weight: 7, rows: ['##', '##'] },
  { name: '2x3',    weight: 3, rows: ['###', '###'] },
  { name: '3x2',    weight: 3, rows: ['##', '##', '##'] },
  { name: '3x3',    weight: 2, rows: ['###', '###', '###'] },

  // --- 小さいカギ形（3マス）---
  { name: 'カギ↖',  weight: 5, rows: ['##', '#.'] },
  { name: 'カギ↗',  weight: 5, rows: ['##', '.#'] },
  { name: 'カギ↙',  weight: 5, rows: ['#.', '##'] },
  { name: 'カギ↘',  weight: 5, rows: ['.#', '##'] },

  // --- 大きいカギ形（5マス）---
  { name: 'L大↖',   weight: 2, rows: ['###', '#..', '#..'] },
  { name: 'L大↗',   weight: 2, rows: ['###', '..#', '..#'] },
  { name: 'L大↙',   weight: 2, rows: ['#..', '#..', '###'] },
  { name: 'L大↘',   weight: 2, rows: ['..#', '..#', '###'] },

  // --- T字（4マス）---
  { name: 'T↑',     weight: 3, rows: ['###', '.#.'] },
  { name: 'T↓',     weight: 3, rows: ['.#.', '###'] },
  { name: 'T←',     weight: 3, rows: ['.#', '##', '.#'] },
  { name: 'T→',     weight: 3, rows: ['#.', '##', '#.'] },

  // --- L字テトロミノ（4マス）---
  { name: 'L1',     weight: 3, rows: ['#.', '#.', '##'] },
  { name: 'L2',     weight: 3, rows: ['.#', '.#', '##'] },
  { name: 'L3',     weight: 3, rows: ['##', '#.', '#.'] },
  { name: 'L4',     weight: 3, rows: ['##', '.#', '.#'] },

  // --- S/Z（4マス）---
  { name: 'S',      weight: 2, rows: ['.##', '##.'] },
  { name: 'Z',      weight: 2, rows: ['##.', '.##'] },
  { name: 'S縦',    weight: 2, rows: ['#.', '##', '.#'] },
  { name: 'Z縦',    weight: 2, rows: ['.#', '##', '#.'] },
];

/** 'rows' の見た目を、埋まっているマスの座標リストに変換する */
function build(pattern: Pattern, index: number): Piece {
  const cells: Cell[] = [];
  pattern.rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '#') cells.push([r, c] as const);
    }
  });
  return {
    id: index,
    name: pattern.name,
    weight: pattern.weight,
    cells,
    height: pattern.rows.length,
    width: Math.max(...pattern.rows.map((r) => r.length)),
    size: cells.length,
  };
}

export const PIECES: readonly Piece[] = PATTERNS.map(build);

/** 出やすさを考慮した抽選用のテーブル（重みの数だけIDを並べたもの） */
const WEIGHTED_IDS: number[] = [];
PIECES.forEach((p) => {
  for (let i = 0; i < p.weight; i++) WEIGHTED_IDS.push(p.id);
});

/** 重みの合計。相手が置けない確率を見積もるときに使う */
export const TOTAL_WEIGHT: number = PIECES.reduce((n, p) => n + p.weight, 0);

/** 乱数からピースを1つ選ぶ */
export function pickPiece(rand: Rng): Piece {
  const id = WEIGHTED_IDS[Math.floor(rand() * WEIGHTED_IDS.length)];
  return PIECES[id];
}

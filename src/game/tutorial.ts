/**
 * 遊び方（src/screens/TutorialPlayScreen.tsx）の台本。1つの試合を途中から最後まで、案内つきで進める。
 * 置く場所はどれも決めてあり、tests/tutorial.test.ts が本物のエンジンの判定どおりに進むかを確かめる
 * （置ける・消えるのは2つ目だけ・最後に相手の次の手札がどこにも入らない）。
 * React Native を import しない。
 */
import { SIZE } from './engine';
import { pieceByName } from './puzzle';

export const ME = 1;
export const THEM = 2;

/** 盤面を文字で書いたもの（a = 自分、b = 相手） */
function boardFrom(rows: readonly string[]): number[] {
  const b: number[] = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    const ch = rows[r]?.[c];
    b.push(ch === 'a' ? ME : ch === 'b' ? THEM : 0);
  }
  return b;
}

/**
 * 1つの試合を、途中から最後まで案内つきで進める。盤面は最初から最後までつながっている。
 * 最後の盤面は、どの空きも1マスずつ離れていて、相手の次の手札（2x2・横2・縦2）がどこにも入らない。
 * 置く場所はどれも決めてあり、点滅して知らせる（ほかの場所には置けない）。
 */
export const START = boardFrom([
  '.abba.ab',
  'a...ab..',
  'a..aab.a',
  'bbaa.baa',
  'ba.baba.',
  '.b....aa',
  'aa.aa.ab',
  'a.abba.a',
]);

export type Move = { name: string; row: number; col: number };
export type Turn =
  /** 自分の番。hand を targets の場所に置いてもらう（どの順でもよい） */
  | { kind: 'me'; message: 'place' | 'clear' | 'finish'; targets: Move[] }
  /** 相手の番。moves を順に、浮かせて運んでから置く */
  | { kind: 'opp'; moves: Move[] }
  /** 相手の次の手札がどこにも入らない。勝ち */
  | { kind: 'end' };

export const SCRIPT: Turn[] = [
  { kind: 'me', message: 'place', targets: [{ name: '横2', row: 1, col: 6 }] },
  // 6行目の 0〜4 列がそろって消える
  { kind: 'me', message: 'clear', targets: [{ name: '点', row: 6, col: 2 }] },
  { kind: 'opp', moves: [{ name: 'カギ↗', row: 1, col: 1 }, { name: 'カギ↙', row: 5, col: 4 }] },
  { kind: 'me', message: 'finish', targets: [{ name: '横3', row: 6, col: 0 }, { name: '横2', row: 5, col: 2 }] },
  { kind: 'end' },
];
export const END_OPP_HAND = ['2x2', '横2', '縦2'];
export const cellsOf = (m: Move): [number, number][] =>
  pieceByName(m.name).cells.map(([dr, dc]) => [m.row + dr, m.col + dc] as [number, number]);


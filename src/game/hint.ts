/**
 * 置く前の予告：ピースをそこに置いたら、どのブロックが消えるか（すでにあるブロックと、置くピース自身）。
 * 対局画面がドラッグ中に使い、消えるブロックを光らせる（board3d.ts）。
 * 判定はエンジンの clearLines そのもの（写しの盤面に置いてみる）なので、実際に置いたときと必ず一致する。
 * React Native を import しない。
 */
import { clearLines, idx, type Board } from './engine';

/**
 * cells（[行, 列]。置けることは呼び出し側で確かめてある）に置いたとき消えるマスの番号。
 * すでにあるブロックと、置くピース自身のマスの両方を含む（どちらも光らせる）
 */
export function clearsIfPlaced(board: Board, cells: readonly (readonly [number, number])[], run: number): number[] {
  const copy = board.slice();
  const placed = new Set<number>();
  for (const [r, c] of cells) {
    const i = idx(r, c);
    copy[i] = 1;
    placed.add(i);
  }
  return clearLines(copy, run).cells.filter((i) => placed.has(i) || board[i] !== 0);
}

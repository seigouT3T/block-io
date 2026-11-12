/**
 * ピースを（順番は自由に）すべて置き切れるか。置くたびに消える分も計算に入れる。
 *
 * マスターCPU（ai.ts）が「相手の次の手札が置き切れるか」を読むのと、
 * 詰ませ問題（challenges.ts）の判定に使う。見つかった時点で打ち切る。
 * 調べる局面の数に上限を設け、上限に達したら「置ける」とみなす（空きの多い盤面は、ほぼ必ず置けるため）。
 *
 * React Native を import しない。
 */
import { canPlace, clearLines, idx, SIZE, type Board } from './engine';
import type { Piece } from './pieces';

export function canFitAll(start: Board, pieces: readonly Piece[], run: number, nodeLimit = 30_000): boolean {
  let nodes = 0;
  const walk = (board: Board, left: readonly Piece[]): boolean => {
    if (left.length === 0) return true;
    if (++nodes > nodeLimit) return true;
    const tried = new Set<string>();
    for (let i = 0; i < left.length; i++) {
      const piece = left[i];
      if (tried.has(piece.name)) continue;   // 同じ形が2つあれば片方だけ試せばよい
      tried.add(piece.name);
      const rest = left.filter((_, j) => j !== i);
      for (let r = 0; r <= SIZE - piece.height; r++) {
        for (let c = 0; c <= SIZE - piece.width; c++) {
          if (!canPlace(board, piece, r, c)) continue;
          const next = board.slice();
          for (const [dr, dc] of piece.cells) next[idx(r + dr, c + dc)] = 1;
          clearLines(next, run);
          if (walk(next, rest)) return true;
        }
      }
    }
    return false;
  };
  return walk(start, pieces);
}

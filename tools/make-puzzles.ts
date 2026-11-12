/**
 * 問題（src/game/puzzles.ts）を作る。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs tools/make-puzzles.ts > src/game/puzzles.ts
 *
 * 盤面と3つのピースをでたらめに作り、次の条件を満たすものだけを残す。
 *   ・置き切れる
 *   ・ラインを消さないと置き切れない（既存のブロックとつなげて消すのが前提）
 *   ・最初から消える並び（縦か横に5つ以上）が無い
 *   ・3つのピースに、まったく同じ形が無い（対戦の手札と同じ）
 * 残ったものを「でたらめに置いて解ける確率」で並べ、易しい順に COUNT 問を選ぶ。
 * 種を固定しているので、何度実行しても同じ問題になる。
 */
import { CONFIG } from '../src/game/config.ts';
import { SIZE, clearLines } from '../src/game/engine.ts';
import { PIECES, type Piece } from '../src/game/pieces.ts';
import { analyzePuzzle, puzzleBoard, type Puzzle, type PuzzleAnalysis } from '../src/game/puzzle.ts';
import { createRng } from '../src/game/rng.ts';

const COUNT = 30;
const CANDIDATES_WANTED = Number(process.env.WANT ?? 1500);
const rand = createRng(20261105);

/** 盤面をでたらめに作る。行ごと・列ごとに埋まり方を変えて、そろいかけのラインを作る */
function randomBoard(): string[] {
  const rowP = Array.from({ length: SIZE }, () => [0.15, 0.45, 0.75, 0.9][Math.floor(rand() * 4)]);
  const colP = Array.from({ length: SIZE }, () => [0.2, 0.5, 0.8][Math.floor(rand() * 3)]);
  const rows: string[] = [];
  for (let r = 0; r < SIZE; r++) {
    let line = '';
    for (let c = 0; c < SIZE; c++) line += rand() < (rowP[r] + colP[c]) / 2 ? '#' : '.';
    rows.push(line);
  }
  return rows;
}

/** 最初から消える並び（縦か横に CONFIG.CLEAR_RUN 個以上）がある盤面か */
function hasClearableRun(rows: string[]): boolean {
  return clearLines(puzzleBoard({ board: rows, pieces: [] }), CONFIG.CLEAR_RUN).count > 0;
}

/** 3つのピースを選ぶ。対戦の手札と同じく、まったく同じ形は重ねない */
function randomPieces(): Piece[] {
  const pieces: Piece[] = [];
  while (pieces.length < 3) {
    const piece = PIECES[Math.floor(rand() * PIECES.length)];
    if (!pieces.includes(piece)) pieces.push(piece);
  }
  return pieces;
}

const found: { puzzle: Puzzle; analysis: PuzzleAnalysis }[] = [];
const seen = new Set<string>();
let tries = 0;
while (found.length < CANDIDATES_WANTED && tries < 400_000) {
  tries += 1;
  const board = randomBoard();
  if (hasClearableRun(board)) continue;
  const puzzle: Puzzle = { board, pieces: randomPieces().map((p) => p.name) };
  const analysis = analyzePuzzle(puzzle);
  if (!analysis.solvable || !analysis.needsClear) continue;
  const key = board.join('') + puzzle.pieces.join();
  if (seen.has(key)) continue;
  seen.add(key);
  found.push({ puzzle, analysis });
}

// 易しい（でたらめでも解けやすい）順に並べ、その幅から等間隔に COUNT 問を選ぶ
found.sort((a, b) => b.analysis.randomSuccess - a.analysis.randomSuccess);
// 「でたらめに置いて解ける確率」が、いちばん易しいものからいちばん難しいものまで
// 等比で下がっていくように選ぶ（易しい問題ばかりが多く見つかるので、数の順に選ぶと難しい問題が少なくなる）
const easiest = found[0].analysis.randomSuccess;
const hardest = Math.max(1e-4, found[found.length - 1].analysis.randomSuccess);
const picked: typeof found = [];
let from = 0;
for (let i = 0; i < COUNT; i++) {
  const target = easiest * Math.pow(hardest / easiest, i / (COUNT - 1));
  // まだ選んでいないもののうち、目標にいちばん近いもの（並びは易しい順のまま保つ）
  let best = from;
  for (let j = from; j <= found.length - (COUNT - i); j++) {
    if (Math.abs(found[j].analysis.randomSuccess - target) < Math.abs(found[best].analysis.randomSuccess - target)) best = j;
  }
  picked.push(found[best]);
  from = best + 1;
}

const lines: string[] = [];
lines.push('/**');
lines.push(' * 問題の一覧。tools/make-puzzles.ts が作ったもの（手で書き換えない）。');
lines.push(' * 易しい順に並んでいる。難しさは「でたらめに置いて解ける確率」で測っている。');
lines.push(' */');
lines.push("import type { Puzzle } from './puzzle';");
lines.push('');
lines.push('export const PUZZLES: readonly Puzzle[] = [');
picked.forEach(({ puzzle, analysis }, i) => {
  lines.push(`  // ${i + 1}: でたらめで解ける確率 ${(analysis.randomSuccess * 100).toFixed(2)}%・解き方 ${analysis.solutions} 通り`);
  lines.push('  {');
  lines.push('    board: [');
  for (const row of puzzle.board) lines.push(`      '${row}',`);
  lines.push('    ],');
  lines.push(`    pieces: [${puzzle.pieces.map((n) => `'${n}'`).join(', ')}],`);
  lines.push('  },');
});
lines.push('];');
process.stdout.write(lines.join('\n') + '\n');
process.stderr.write(`試した盤面 ${tries}・条件を満たした問題 ${found.length}\n`);

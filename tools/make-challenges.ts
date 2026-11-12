/**
 * ひとりで遊ぶモードの問題を作る。
 *
 *   MODE=trap    … 詰ませ問題（src/game/trapPuzzles.ts）
 *   MODE=cleanup … 盤面おそうじ（src/game/cleanupPuzzles.ts）
 *   MODE=daily   … 今日の1問（src/game/dailyPuzzles.ts。365問、日付で選ぶ）
 *
 *   MODE=trap node --experimental-strip-types --import ./tests/ts-resolve.mjs tools/make-challenges.ts > src/game/trapPuzzles.ts
 *
 * 種を固定しているので、何度実行しても同じ問題になる。
 * 難しさは「置ける場所からでたらめに置いたとき、目標を満たす確率」で測る（小さいほど難しい）。
 */
import { CONFIG } from '../src/game/config.ts';
import { clearLines, placementsFor, SIZE, type Board } from '../src/game/engine.ts';
import { cleanupGoal, findGoalSolution, replaySolution, sampleGoal, type CleanupPuzzle, type TrapPuzzle } from '../src/game/challenges.ts';
import { canFitAll } from '../src/game/fit.ts';
import { analyzePuzzle, pieceByName, puzzleBoard, type Puzzle } from '../src/game/puzzle.ts';
import { PIECES, type Piece } from '../src/game/pieces.ts';
import { createRng } from '../src/game/rng.ts';

const MODE = process.env.MODE ?? 'trap';
const RUN = CONFIG.CLEAR_RUN;
const rand = createRng(MODE === 'trap' ? 20261110 : MODE === 'cleanup' ? 20261111 : 20261112);

const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];

/** 形の違うピースを count 個（対戦の手札と同じく、同じ形は重ねない） */
function distinctPieces(count: number, avoid: readonly Piece[] = []): Piece[] {
  const out: Piece[] = [];
  while (out.length < count) {
    const p = pick(PIECES);
    if (!out.includes(p) && !avoid.includes(p)) out.push(p);
  }
  return out;
}

function hasRun(rows: string[]): boolean {
  return clearLines(puzzleBoard({ board: rows, pieces: [] }), RUN).count > 0;
}

/** 行ごと・列ごとに埋まり方を変えた盤面 */
function randomBoard(levels: readonly number[]): string[] {
  const rowP = Array.from({ length: SIZE }, () => pick(levels));
  const colP = Array.from({ length: SIZE }, () => pick(levels));
  return Array.from({ length: SIZE }, (_, r) =>
    Array.from({ length: SIZE }, (_, c) => (rand() < (rowP[r] + colP[c]) / 2 ? '#' : '.')).join('')
  );
}

const asBoard = (rows: string[]): Board => puzzleBoard({ board: rows, pieces: [] });

/** 等比で下がる難しさの目標に近いものを、易しい順に count 問選ぶ */
function pickByDifficulty<T extends { a: { randomSuccess: number } }>(found: T[], count: number): T[] {
  found.sort((x, y) => y.a.randomSuccess - x.a.randomSuccess);
  const easiest = found[0].a.randomSuccess;
  const hardest = Math.max(1e-4, found[found.length - 1].a.randomSuccess);
  const picked: T[] = [];
  let from = 0;
  for (let i = 0; i < count; i++) {
    const target = easiest * Math.pow(hardest / easiest, i / (count - 1));
    let best = from;
    for (let j = from; j <= found.length - (count - i); j++) {
      if (Math.abs(found[j].a.randomSuccess - target) < Math.abs(found[best].a.randomSuccess - target)) best = j;
    }
    picked.push(found[best]);
    from = best + 1;
  }
  return picked;
}

const rowsLiteral = (rows: readonly string[], indent: string) => rows.map((r) => `${indent}'${r}',`).join('\n');
const names = (list: readonly string[]) => list.map((n) => `'${n}'`).join(', ');
let tries = 0;

/* ------------------------------------------------------------------ 詰ませ問題 */

type Step = readonly [number, number, number];
const stepsLiteral = (steps: readonly Step[]) => steps.map((x) => `[${x.join(', ')}]`).join(', ');

function makeTraps(count: number, want: number): string {
  const found: { p: TrapPuzzle; a: { randomSuccess: number } }[] = [];
  const seen = new Set<string>();
  while (found.length < want && tries < 300_000) {
    tries++;
    const board = randomBoard([0.35, 0.5, 0.6, 0.7]);
    if (hasRun(board)) continue;
    const mine = distinctPieces(3);
    const opp = distinctPieces(3);
    const b = asBoard(board);
    // 自分が置き切れて、何もしなければ相手も置き切れる盤面だけ（何をしても勝てる問題は外す）
    if (!canFitAll(b, mine, RUN, 200_000) || !canFitAll(b, opp, RUN, 200_000)) continue;
    const key = board.join('') + mine.map((x) => x.name).join() + opp.map((x) => x.name).join();
    if (seen.has(key)) continue;
    seen.add(key);
    const goal = (x: Board) => !canFitAll(x, opp, RUN, 200_000);
    const rate = sampleGoal(b, mine, goal, 1000, rand);
    if (rate > 0.7) continue;
    const found1 = findGoalSolution(b, mine, goal, 60_000);
    if (!found1) continue;
    const p: TrapPuzzle = {
      board, pieces: mine.map((x) => x.name), opponent: opp.map((x) => x.name),
      solution: found1.map((m) => [m.handIndex, m.row, m.col] as const),
    };
    found.push({ p, a: { randomSuccess: rate } });
    if (found.length % 50 === 0) process.stderr.write(`詰ませ問題の候補 ${found.length}（${tries}盤面）\n`);
  }
  const picked = pickByDifficulty(found, count);
  const out = ["/**", " * 詰ませ問題の一覧。tools/make-challenges.ts（MODE=trap）が作ったもの（手で書き換えない）。", " * 易しい順。難しさは「でたらめに置いて相手を詰ませられる確率」（1000回ためした割合）で測っている。", " * solution は答えの1つ（[手札の番号, 行, 列]）。tests/challenges.test.ts がこのとおりに置いて確かめる。", " */", "import type { TrapPuzzle } from './challenges';", "", "export const TRAP_PUZZLES: readonly TrapPuzzle[] = ["];
  picked.forEach(({ p, a }, i) => {
    out.push(`  // ${i + 1}: でたらめで詰ませられる確率 ${(a.randomSuccess * 100).toFixed(1)}%`);
    out.push('  {', '    board: [', rowsLiteral(p.board, '      '), '    ],');
    out.push(`    pieces: [${names(p.pieces)}],`, `    opponent: [${names(p.opponent)}],`, `    solution: [${stepsLiteral(p.solution!)}],`, '  },');
  });
  out.push('];');
  return out.join('\n') + '\n';
}

/* ------------------------------------------------------------------ 盤面おそうじ */

/**
 * 縦か横に5マスの並びを1〜2本選び、その上に3つのピースを置く。残りのマスが最初の盤面になる。
 * 置いたピースの位置と順番が答えになる（順番は、消え方がうまくいくものを探す）
 */
function constructCleanup(): CleanupPuzzle | null {
  const runs = Math.floor(rand() * 2) + 1;
  const target = new Set<number>();
  for (let k = 0; k < runs; k++) {
    const horizontal = rand() < 0.5;
    const line = Math.floor(rand() * SIZE);
    const start = Math.floor(rand() * (SIZE - RUN + 1));
    for (let i = 0; i < RUN; i++) target.add(horizontal ? line * SIZE + start + i : (start + i) * SIZE + line);
  }
  const used = new Set<number>();
  const placed: { piece: Piece; row: number; col: number }[] = [];
  for (let attempt = 0; attempt < 400 && placed.length < 3; attempt++) {
    const piece = pick(PIECES);
    if (placed.some((x) => x.piece === piece)) continue;
    const row = Math.floor(rand() * (SIZE - piece.height + 1));
    const col = Math.floor(rand() * (SIZE - piece.width + 1));
    const cells = piece.cells.map(([dr, dc]) => (row + dr) * SIZE + col + dc);
    if (cells.every((i) => target.has(i) && !used.has(i))) {
      placed.push({ piece, row, col });
      cells.forEach((i) => used.add(i));
    }
  }
  if (placed.length < 3) return null;
  const board = Array.from({ length: SIZE }, (_, r) =>
    Array.from({ length: SIZE }, (_, c) => (target.has(r * SIZE + c) && !used.has(r * SIZE + c) ? '#' : '.')).join('')
  );
  if (!board.join('').includes('#') || hasRun(board)) return null;
  const pieces = placed.map((x) => x.piece);
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const steps = order.map((i) => [i, placed[i].row, placed[i].col] as const);
    if (replaySolution(asBoard(board), pieces, steps, cleanupGoal)) {
      return { board, pieces: pieces.map((p) => p.name), solution: steps };
    }
  }
  return null;
}

/**
 * 盤面おそうじの難しさ。ブロックのある行か列の中だけに置く人が、でたらめに置いて盤面を空にできる確率。
 * （どこにでも置くでたらめだと、ほぼ必ず失敗して差が出ないため、人の置き方に近づけて測る）
 * 手順をすべて調べる。多すぎるときは null（その問題は使わない）
 */
function zoneSuccess(start: Board, pieces: readonly Piece[]): number | null {
  const rows = new Set<number>(), cols = new Set<number>();
  start.forEach((v, i) => { if (v) { rows.add(Math.floor(i / SIZE)); cols.add(i % SIZE); } });
  const inZone = (i: number) => rows.has(Math.floor(i / SIZE)) || cols.has(i % SIZE);
  let nodes = 0;
  const walk = (board: Board, left: readonly Piece[]): number | null => {
    if (left.length === 0) return board.every((v) => v === 0) ? 1 : 0;
    if (++nodes > 300_000) return null;
    let moves = 0, sum = 0;
    for (let k = 0; k < left.length; k++) {
      const piece = left[k];
      const rest = left.filter((_, j) => j !== k);
      for (const { row, col } of placementsFor(board, piece)) {
        const cells = piece.cells.map(([dr, dc]) => (row + dr) * SIZE + col + dc);
        if (!cells.every(inZone)) continue;
        const next = board.slice();
        for (const i of cells) next[i] = 1;
        clearLines(next, RUN);
        const r = walk(next, rest);
        if (r === null) return null;
        moves += 1;
        sum += r;
      }
    }
    return moves === 0 ? 0 : sum / moves;
  };
  return walk(start, pieces);
}

function makeCleanups(count: number, want: number): string {
  const found: { p: CleanupPuzzle; a: { randomSuccess: number } }[] = [];
  const seen = new Set<string>();
  while (found.length < want && tries < 400_000) {
    tries++;
    const p = constructCleanup();
    if (!p) continue;
    const key = p.board.join('') + p.pieces.join();
    if (seen.has(key)) continue;
    seen.add(key);
    const rate = zoneSuccess(asBoard(p.board), p.pieces.map(pieceByName));
    if (rate === null) continue;
    found.push({ p, a: { randomSuccess: rate } });
  }
  const picked = pickByDifficulty(found, count);
  const out = ["/**", " * 盤面おそうじの一覧。tools/make-challenges.ts（MODE=cleanup）が作ったもの（手で書き換えない）。", " * 易しい順。難しさは「ブロックのある行か列の中だけにでたらめに置いて、盤面を空にできる確率」で測っている。", " * solution は答えの1つ（[手札の番号, 行, 列]）。", " */", "import type { CleanupPuzzle } from './challenges';", "", "export const CLEANUP_PUZZLES: readonly CleanupPuzzle[] = ["];
  picked.forEach(({ p, a }, i) => {
    out.push(`  // ${i + 1}: でたらめで空にできる確率 ${(a.randomSuccess * 100).toFixed(2)}%`);
    out.push('  {', '    board: [', rowsLiteral(p.board, '      '), '    ],', `    pieces: [${names(p.pieces)}],`, `    solution: [${stepsLiteral(p.solution!)}],`, '  },');
  });
  out.push('];');
  return out.join('\n') + '\n';
}

/* ------------------------------------------------------------------ 今日の1問 */

/** 今の「問題」と同じ決まり（置き切ればクリア・消さないと置き切れない）で、ほどほどの難しさのものを365問 */
function makeDaily(count: number): string {
  const found: { p: Puzzle; a: { randomSuccess: number } }[] = [];
  const seen = new Set<string>();
  while (found.length < count && tries < 600_000) {
    tries++;
    const board = randomBoard([0.15, 0.45, 0.75, 0.9]);
    if (hasRun(board)) continue;
    const p: Puzzle = { board, pieces: distinctPieces(3).map((x) => x.name) };
    const a = analyzePuzzle(p);
    if (!a.solvable || !a.needsClear || a.randomSuccess > 0.5 || a.randomSuccess < 0.03) continue;
    const key = board.join('') + p.pieces.join();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ p, a });
    if (found.length % 50 === 0) process.stderr.write(`今日の1問の候補 ${found.length}（${tries}盤面）\n`);
  }
  // 小さく書く（盤面は64文字を1つの文字列に）
  const out = ["/**", " * 今日の1問。tools/make-challenges.ts（MODE=daily）が作ったもの（手で書き換えない）。", ` * ${found.length}問を、日付から順に1問ずつ選ぶ（daily.ts）。決まりは「問題」と同じ。`, " * b は盤面（左上から1行ずつ64文字。'#' が最初から置いてあるマス）、p は渡すピース。", " */", "export const DAILY_PUZZLES: readonly { b: string; p: readonly [string, string, string] }[] = ["];
  for (const { p } of found) out.push(`  { b: '${p.board.join('')}', p: [${names(p.pieces)}] },`);
  out.push('];');
  return out.join('\n') + '\n';
}

const text = MODE === 'trap' ? makeTraps(30, Number(process.env.WANT ?? 600))
  : MODE === 'cleanup' ? makeCleanups(30, Number(process.env.WANT ?? 2000))
  : makeDaily(365);
process.stdout.write(text);
process.stderr.write(`試した盤面 ${tries}\n`);
void pieceByName;

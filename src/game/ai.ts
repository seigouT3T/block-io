/**
 * CPU対戦の相手。
 *
 * このゲームは盤面を2人で共有するので、ふつうのブロックパズルとは
 * 考え方が逆になるところがある。
 *
 *   ・ラインを消すと盤面が空く。それは「次に置く相手」も楽にしてしまう
 *   ・負けるのは「自分が置けなくなったとき」だけ
 *   ・つまり強い手は「自分は置き切れるが、相手が置きにくい盤面を残す手」
 *
 * なので hard の評価は「相手が次に引くピースを置けない確率」を最大化する。
 * 1手番に配られる枚数（ランクは3枚・パーティーは1枚）をまとめて計画し、
 * UI側が1枚ずつ間を置いて実行する。
 */
import { CONFIG, type Difficulty } from './config';
import {
  SIZE,
  canPlace,
  clearLines,
  idx,
  remainingHand,
  type Board,
  type GameState,
} from './engine';
import { PIECES, TOTAL_WEIGHT, type Piece } from './pieces';
import type { Rng } from './rng';

/** 1枚を置く指示 */
export interface Placement {
  handIndex: number;
  row: number;
  col: number;
}

/** 探索中の盤面候補 */
interface Candidate {
  board: Board;
  /** まだ置いていない手札の番号 */
  left: number[];
  plan: Placement[];
  /** この手番でここまでに消したライン数 */
  cleared: number;
  score: number;
}

/** 難易度ごとの読みの設定。beam = 並行して読む手の数、topPick = 上位いくつから選ぶか */
const SEARCH: Record<Exclude<Difficulty, 'easy'>, { beam: number; topPick: number }> = {
  normal: { beam: 3,  topPick: 6 },
  hard:   { beam: 16, topPick: 1 },
};

/* ------------------------------------------------------------------ 盤面の評価 */

/** 盤面を複製する */
function cloneBoard(board: Board): Board {
  return board.slice();
}

/** 複製した盤面にピースを置いて、消えたライン数を返す */
function applyTo(board: Board, piece: Piece, row: number, col: number, value: number): number {
  for (const [dr, dc] of piece.cells) {
    board[idx(row + dr, col + dc)] = value;
  }
  return clearLines(board).count;
}

/** 埋まっているマスの数 */
function filledCount(board: Board): number {
  let n = 0;
  for (let i = 0; i < board.length; i++) if (board[i] !== 0) n++;
  return n;
}

/**
 * 空きマスのかたまりを数える（上下左右でつながっているものを1つと見る）。
 * かたまりが多くて小さいほど、大きなピースが入らない＝置きにくい盤面。
 */
function emptyRegions(board: Board): { count: number; largest: number } {
  const seen = new Uint8Array(board.length);
  const stack: number[] = [];
  let count = 0;
  let largest = 0;

  for (let start = 0; start < board.length; start++) {
    if (board[start] !== 0 || seen[start]) continue;
    count++;
    let size = 0;
    stack.length = 0;
    stack.push(start);
    seen[start] = 1;

    while (stack.length) {
      const i = stack.pop()!;
      size++;
      const r = Math.floor(i / SIZE);
      const c = i % SIZE;
      if (r > 0)        { const j = i - SIZE; if (!seen[j] && board[j] === 0) { seen[j] = 1; stack.push(j); } }
      if (r < SIZE - 1) { const j = i + SIZE; if (!seen[j] && board[j] === 0) { seen[j] = 1; stack.push(j); } }
      if (c > 0)        { const j = i - 1;    if (!seen[j] && board[j] === 0) { seen[j] = 1; stack.push(j); } }
      if (c < SIZE - 1) { const j = i + 1;    if (!seen[j] && board[j] === 0) { seen[j] = 1; stack.push(j); } }
    }
    if (size > largest) largest = size;
  }
  return { count, largest };
}

/**
 * 次に1枚引いたとき、それを置ける確率。
 * ピースごとの出やすさ（weight）で重みづけしている。
 * 0 に近いほど「相手が詰みやすい盤面」。
 *
 * 33種類ぶん調べるので、探索の途中では使わず、最後の絞り込みだけに使う。
 */
export function placeableRatio(board: Board): number {
  let ok = 0;
  for (const piece of PIECES) {
    let found = false;
    for (let r = 0; r <= SIZE - piece.height && !found; r++) {
      for (let c = 0; c <= SIZE - piece.width; c++) {
        if (canPlace(board, piece, r, c)) { found = true; break; }
      }
    }
    if (found) ok += piece.weight;
  }
  return ok / TOTAL_WEIGHT;
}

/**
 * 自分の首が危なくなる埋まり具合。
 * これを超えたら、相手を詰ませるより先に自分の置き場所を確保する。
 */
const SURVIVAL_FILLED = 44;   // 64マスのうち

/**
 * 探索中に使う軽い評価。1マスずつ数えるだけで、33種類の判定はしない。
 *
 * 盤面を2人で共有するので、ふつうのパズルの「上手さ」＝盤面を綺麗に保つことは
 * そのまま相手も楽にしてしまい、勝ちに繋がらない（CPU同士で戦わせて確認済み）。
 * なので基本方針は「空きを細かく散らして相手を詰ませる」。
 * ただし自分が置けなくなったら負けなので、埋まってきたら消しに切り替える。
 */
function quickScore(board: Board, cleared: number): number {
  const { count, largest } = emptyRegions(board);
  const filled = filledCount(board);
  const tight = filled >= SURVIVAL_FILLED;

  let score = 0;

  // 消したライン：詰まってきたら自分の生き残りに必要なので大きく加点する
  score += cleared * (tight ? 30 : 8);

  if (tight) {
    // 自分が置けるように、空きを大きな1かたまりに戻す
    score += largest * 1.2;
    score -= count * 4;
  } else {
    // 余裕があるうちは、空きを細かく散らして相手を詰ませにいく
    score += count * 7;
    score -= largest * 1.6;
    score += filled * 1.2;
  }
  return score;
}

/* ------------------------------------------------------------------ 手の列挙 */

/** その盤面で、残っている手札が置けるすべての手 */
function movesFor(
  board: Board,
  left: number[],
  hand: GameState['hand']
): { handIndex: number; piece: Piece; row: number; col: number }[] {
  const moves: { handIndex: number; piece: Piece; row: number; col: number }[] = [];
  for (const handIndex of left) {
    const piece = PIECES[hand[handIndex].pieceId];
    for (let r = 0; r <= SIZE - piece.height; r++) {
      for (let c = 0; c <= SIZE - piece.width; c++) {
        if (canPlace(board, piece, r, c)) moves.push({ handIndex, piece, row: r, col: c });
      }
    }
  }
  return moves;
}

/* ------------------------------------------------------------------ 各強さの手番計画 */

/** easy：置ける手からランダムに選ぶだけ */
function planEasy(state: GameState, seat: number, rand: Rng): Placement[] {
  const board = cloneBoard(state.board);
  const left = remainingHand(state).map((h) => h.index);
  const plan: Placement[] = [];

  while (left.length) {
    const moves = movesFor(board, left, state.hand);
    if (moves.length === 0) break;      // 詰み。エンジンが脱落として処理する
    const pick = moves[Math.floor(rand() * moves.length)];
    applyTo(board, pick.piece, pick.row, pick.col, seat + 1);
    plan.push({ handIndex: pick.handIndex, row: pick.row, col: pick.col });
    left.splice(left.indexOf(pick.handIndex), 1);
  }
  return plan;
}

/**
 * ビーム探索で手番ぶんをまとめて計画する。
 * 途中は軽い評価で候補を絞り、手札を置き切れた候補だけを
 * 「相手が次のピースを置ける確率」で本評価する。
 *
 *   beamWidth … 何手を並行して読むか
 *   topPick   … 最後に残った良手のうち、上から何番目までをランダムに選ぶか。
 *               1 なら常に最善手。大きくすると読み違いが混ざり、弱くなる。
 *
 * CPU同士で戦わせて分かったこと：強さを決めているのは探索の深さより
 * placeableRatio（相手の置ける確率）を見ているかどうかで、
 * これを使わない妨害は自分が置き切れなくなって自滅し、ランダムと差が出ない。
 * なので normal も hard と同じ評価を使い、読む幅と選び方の甘さで差をつけている。
 */
function planSearch(
  state: GameState,
  seat: number,
  beamWidth: number,
  topPick: number,
  rand: Rng
): Placement[] {
  const startLeft = remainingHand(state).map((h) => h.index);
  if (startLeft.length === 0) return [];

  let beam: Candidate[] = [
    { board: cloneBoard(state.board), left: startLeft, plan: [], cleared: 0, score: 0 },
  ];
  // 置き切れずに終わった候補の中でいちばんマシなもの（詰みでも最後まで粘る）
  let bestPartial: Candidate | null = null;

  for (let depth = 0; depth < startLeft.length; depth++) {
    const next: Candidate[] = [];

    for (const cand of beam) {
      const moves = movesFor(cand.board, cand.left, state.hand);

      if (moves.length === 0) {
        // この先どこにも置けない。置けた枚数が多いものを控えとして覚えておく
        if (!bestPartial || cand.plan.length > bestPartial.plan.length) bestPartial = cand;
        continue;
      }

      for (const move of moves) {
        const board = cloneBoard(cand.board);
        const cleared = applyTo(board, move.piece, move.row, move.col, seat + 1);
        const left = cand.left.filter((i) => i !== move.handIndex);
        next.push({
          board,
          left,
          plan: [...cand.plan, { handIndex: move.handIndex, row: move.row, col: move.col }],
          cleared: cand.cleared + cleared,
          score: quickScore(board, cand.cleared + cleared),
        });
      }
    }

    if (next.length === 0) break;
    next.sort((a, b) => b.score - a.score);
    beam = next.slice(0, beamWidth);
  }

  // 全部置き切れた候補を、相手の置きにくさで本評価する
  const complete = beam.filter((c) => c.left.length === 0);
  if (complete.length === 0) {
    const fallback = bestPartial ?? beam[0];
    return fallback ? fallback.plan : [];
  }

  // ここが本命：相手が次に引くピースを置けない確率が高いほど高評価
  const scored = complete
    .map((cand) => ({
      cand,
      value: (1 - placeableRatio(cand.board)) * 1000 + cand.score * 0.4,
    }))
    .sort((a, b) => b.value - a.value);

  // topPick が 1 より大きいときは、上位のうちから適当に選んで読み違いを混ぜる
  const choices = scored.slice(0, Math.max(1, Math.min(topPick, scored.length)));
  return choices[Math.floor(rand() * choices.length)].cand.plan;
}

/**
 * この手番に置くピースを、置く順に並べて返す。
 * 返ってきた枚数が手札より少ない場合は、CPUが詰んでいる（エンジンが脱落させる）。
 */
export function planTurn(
  state: GameState,
  seat: number,
  difficulty: Difficulty = 'normal',
  rand: Rng = Math.random
): Placement[] {
  if (state.finished || !state.alive[seat] || state.current !== seat) return [];

  switch (difficulty) {
    case 'easy':
      return planEasy(state, seat, rand);
    case 'hard':
      return planSearch(state, seat, SEARCH.hard.beam, SEARCH.hard.topPick, rand);
    case 'normal':
    default:
      return planSearch(state, seat, SEARCH.normal.beam, SEARCH.normal.topPick, rand);
  }
}

/** CPUが1枚置くまでの待ち時間（考えているように見せる） */
export function thinkDelayMs(difficulty: Difficulty): number {
  switch (difficulty) {
    case 'easy':   return 420;
    case 'hard':   return 620;
    case 'normal':
    default:       return 520;
  }
}

/** 難易度の表示名 */
export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'やさしい',
  normal: 'ふつう',
  hard: 'てごわい',
};

/** 難易度の説明 */
export const DIFFICULTY_NOTE: Record<Difficulty, string> = {
  easy: '置ける場所から適当に選ぶ',
  normal: '盤面を整えながら置いてくる',
  hard: 'あなたが置けなくなる形を狙ってくる',
};

/** 手番あたりの持ち時間（秒）。ソロは時間制限なし */
export const TURN_SECONDS = CONFIG.TURN_SECONDS;

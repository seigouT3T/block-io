/**
 * ゲームエンジン。
 * 盤面の判定はすべてここで行う。UIは「置きたい場所」を渡すだけ。
 *
 * web版（web_task_02/game/engine.js）からの移植。
 * 判定の流れ（置けるか・ラインが消えるか・詰みか・脱落か）は変えていない。
 * オンライン対戦を足すときは、このファイルをそのままサーバでも動かせる
 * （React Native にも Node にも依存していない、純粋なロジックにしてある）。
 *
 * web版から足したのは scores / combo（スコア計算）だけ。
 */
import { CONFIG } from './config';
import { PIECES, pickPiece, type Piece } from './pieces';
import { createRng, type Rng } from './rng';

export const SIZE = CONFIG.BOARD_SIZE;
const CELLS = SIZE * SIZE;

/** 盤面。0 = 空き、1以上 = 置いた人の席番号+1（色分けに使う） */
export type Board = number[];

export type EndReason = 'stuck' | 'timeout' | 'disconnect' | 'resign';

export interface HandItem {
  pieceId: number;
  name: string;
  cells: readonly (readonly [number, number])[];
  width: number;
  height: number;
  size: number;
  used: boolean;
}

export interface ClearResult {
  rows: number[];
  cols: number[];
  count: number;
}

export interface EliminationRecord {
  seat: number;
  reason: EndReason;
  turn: number;
}

export interface GameState {
  seed: number;
  playerCount: number;
  handSize: number;
  board: Board;
  /** 手番が回る順番。最初にランダムで決める */
  order: number[];
  turnIndex: number;
  current: number;
  alive: boolean[];
  /** 脱落した順に入る */
  eliminated: EliminationRecord[];
  hand: HandItem[];
  turnNumber: number;
  finished: boolean;
  winner: number | null;
  loser: number | null;
  reason: EndReason | null;
  lastClear: ClearResult;
  /** 詰んだときに、置けなかった手札の番号 */
  stuckHand: number[];
  drawCount: number;
  /** 席ごとのスコア */
  scores: number[];
  /** 席ごとの連続ライン消し回数 */
  combo: number[];
  /** 直前の1手で入った点（演出に使う） */
  lastGain: number;
  rand: Rng;
}

export interface CreateGameOptions {
  seed: number;
  playerCount?: number;
  handSize?: number;
}

export interface PlaceOk {
  ok: true;
  cleared: ClearResult;
  remaining: number;
  gained: number;
}

/**
 * 置けなかった理由。
 * 表示する文言はここには置かない（src/game は日本語・英語の切り替えを持たない）。
 * 文言は src/i18n が対応表を持つ。
 */
export type PlaceError =
  | 'finished'        // 対戦がすでに終わっている
  | 'eliminated'      // その人は脱落済み
  | 'notYourTurn'     // 手番ではない
  | 'badHandIndex'    // 手札の指定が不正
  | 'alreadyUsed'     // そのピースは置かれている
  | 'badPosition'     // 座標の指定が不正
  | 'cannotPlace';    // そのマスには置けない

export interface PlaceFail {
  ok: false;
  error: PlaceError;
}

export type PlaceResult = PlaceOk | PlaceFail;

/** 盤面の (row, col) が配列の何番目にあたるか */
export function idx(row: number, col: number): number {
  return row * SIZE + col;
}

/** ピースを (row, col) を左上として置けるか */
export function canPlace(board: Board, piece: Piece, row: number, col: number): boolean {
  for (const [dr, dc] of piece.cells) {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return false;
    if (board[idx(r, c)] !== 0) return false;
  }
  return true;
}

/** そのピースを盤面のどこかに置けるか */
export function hasAnyPlacement(board: Board, piece: Piece): boolean {
  for (let r = 0; r <= SIZE - piece.height; r++) {
    for (let c = 0; c <= SIZE - piece.width; c++) {
      if (canPlace(board, piece, r, c)) return true;
    }
  }
  return false;
}

/** そのピースを置けるすべての位置 */
export function placementsFor(board: Board, piece: Piece): { row: number; col: number }[] {
  const list: { row: number; col: number }[] = [];
  for (let r = 0; r <= SIZE - piece.height; r++) {
    for (let c = 0; c <= SIZE - piece.width; c++) {
      if (canPlace(board, piece, r, c)) list.push({ row: r, col: c });
    }
  }
  return list;
}

/** 埋まった行と列を探して消す */
export function clearLines(board: Board): ClearResult {
  const fullRows: number[] = [];
  const fullCols: number[] = [];

  for (let r = 0; r < SIZE; r++) {
    let full = true;
    for (let c = 0; c < SIZE; c++) if (board[idx(r, c)] === 0) { full = false; break; }
    if (full) fullRows.push(r);
  }
  for (let c = 0; c < SIZE; c++) {
    let full = true;
    for (let r = 0; r < SIZE; r++) if (board[idx(r, c)] === 0) { full = false; break; }
    if (full) fullCols.push(c);
  }

  // 行と列をすべて判定してから消す（先に消すと交差部分の判定が狂う）
  for (const r of fullRows) for (let c = 0; c < SIZE; c++) board[idx(r, c)] = 0;
  for (const c of fullCols) for (let r = 0; r < SIZE; r++) board[idx(r, c)] = 0;

  return { rows: fullRows, cols: fullCols, count: fullRows.length + fullCols.length };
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

/** 配列を混ぜる（手番の順番を決めるのに使う） */
function shuffle<T>(list: T[], rand: Rng): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 対局を作る。
 *   playerCount … 参加人数（ソロは1、ランクマッチは2、パーティーマッチは最大10）
 *   handSize    … 1手番に配るピース数（ランク・ソロは3、パーティーは1）
 * seed が同じなら毎回まったく同じ展開になる。
 */
export function createGame(options: CreateGameOptions): GameState {
  const seed = options.seed >>> 0;
  const playerCount = options.playerCount ?? 2;
  const handSize = options.handSize ?? CONFIG.HAND_SIZE;

  const rand = createRng(seed);
  const seats: number[] = [];
  for (let i = 0; i < playerCount; i++) seats.push(i);

  const state: GameState = {
    seed,
    playerCount,
    handSize,
    board: new Array<number>(CELLS).fill(0),
    order: shuffle(seats, rand),
    turnIndex: 0,
    current: 0,
    alive: new Array<boolean>(playerCount).fill(true),
    eliminated: [],
    hand: [],
    turnNumber: 0,
    finished: false,
    winner: null,
    loser: null,
    reason: null,
    lastClear: { rows: [], cols: [], count: 0 },
    stuckHand: [],
    drawCount: 0,
    scores: new Array<number>(playerCount).fill(0),
    combo: new Array<number>(playerCount).fill(0),
    lastGain: 0,
    rand,
  };
  state.current = state.order[0];
  startTurn(state);
  return state;
}

/** 生き残っている人数 */
export function aliveCount(state: GameState): number {
  return state.alive.reduce((n, ok) => n + (ok ? 1 : 0), 0);
}

/** 手番の開始。ピースを配り、置けなければその場で脱落させる */
function startTurn(state: GameState): void {
  if (state.finished) return;
  state.turnNumber += 1;
  state.hand = [];
  for (let i = 0; i < state.handSize; i++) {
    state.hand.push(toHandItem(pickPiece(state.rand)));
    state.drawCount += 1;
  }
  state.lastClear = { rows: [], cols: [], count: 0 };
  state.stuckHand = [];
  checkStuck(state);
}

/** 次に手番が回る人へ進める。脱落した人は飛ばす */
function advanceTurn(state: GameState): void {
  if (state.finished) return;
  for (let step = 1; step <= state.playerCount; step++) {
    const next = (state.turnIndex + step) % state.order.length;
    const seat = state.order[next];
    if (state.alive[seat]) {
      state.turnIndex = next;
      state.current = seat;
      startTurn(state);
      return;
    }
  }
}

/**
 * 残った手札が「どれも」置けなくなったら、その人は脱落。
 * 1枚でも置けるなら続行させる（置いた結果ラインが消えて隙間が生まれることがあるため）。
 */
function checkStuck(state: GameState): void {
  if (state.finished) return;

  const remaining: number[] = [];
  let playable = false;
  state.hand.forEach((item, index) => {
    if (item.used) return;
    remaining.push(index);
    if (hasAnyPlacement(state.board, PIECES[item.pieceId])) playable = true;
  });

  if (remaining.length && !playable) {
    state.stuckHand = remaining;
    eliminate(state, state.current, 'stuck');
  }
}

/**
 * ひとりを脱落させる。
 * 残りが1人になったらそこで決着。2人対戦なら、相手が脱落した時点で勝ちになる。
 * ソロ（1人）の場合は、詰んだ時点で winner が無いまま終了する。
 */
export function eliminate(state: GameState, seat: number | null, reason: EndReason): void {
  if (state.finished) return;
  if (seat == null || !state.alive[seat]) return;

  state.alive[seat] = false;
  state.eliminated.push({ seat, reason, turn: state.turnNumber });

  if (aliveCount(state) <= 1) {
    state.finished = true;
    state.loser = seat;
    state.reason = reason;
    const survivor = state.alive.findIndex((ok) => ok);
    state.winner = survivor === -1 ? null : survivor;
    return;
  }

  // まだ続くので、脱落したのが手番の人なら次の人へ回す
  if (seat === state.current) advanceTurn(state);
}

/** 置いた1手で入る点を計算する */
function gainFor(state: GameState, seat: number, piece: Piece, cleared: ClearResult): number {
  const S = CONFIG.SCORE;
  let gain = piece.size * S.PER_CELL;

  if (cleared.count > 0) {
    gain += cleared.count * S.PER_LINE;
    gain += (cleared.count - 1) * S.MULTI_LINE_BONUS;   // 同時消しのボーナス
    state.combo[seat] += 1;
    gain += (state.combo[seat] - 1) * S.COMBO_STEP;     // 連続消しのボーナス
  } else {
    state.combo[seat] = 0;
  }
  return gain;
}

/** ピースを置く。検証はすべてここで行う（UIを信用しない） */
export function placePiece(
  state: GameState,
  seat: number,
  handIndex: number,
  row: number,
  col: number
): PlaceResult {
  if (state.finished) return { ok: false, error: 'finished' };
  if (!state.alive[seat]) return { ok: false, error: 'eliminated' };
  if (seat !== state.current) return { ok: false, error: 'notYourTurn' };
  if (!Number.isInteger(handIndex) || handIndex < 0 || handIndex >= state.hand.length) {
    return { ok: false, error: 'badHandIndex' };
  }
  const item = state.hand[handIndex];
  if (item.used) return { ok: false, error: 'alreadyUsed' };
  if (!Number.isInteger(row) || !Number.isInteger(col)) {
    return { ok: false, error: 'badPosition' };
  }

  const piece = PIECES[item.pieceId];
  if (!canPlace(state.board, piece, row, col)) {
    return { ok: false, error: 'cannotPlace' };
  }

  // マスの値は「置いた人の席番号+1」。誰のブロックかを色で表せるようにする
  for (const [dr, dc] of piece.cells) {
    state.board[idx(row + dr, col + dc)] = seat + 1;
  }
  item.used = true;

  const cleared = clearLines(state.board);
  state.lastClear = cleared;

  const gained = gainFor(state, seat, piece, cleared);
  state.scores[seat] += gained;
  state.lastGain = gained;

  const remaining = state.hand.filter((h) => !h.used).length;
  if (remaining === 0) {
    advanceTurn(state);   // 配られた分を置き切ったので次の人へ
  } else {
    checkStuck(state);
  }

  return { ok: true, cleared, remaining, gained };
}

/** 時間切れ。手番の人が脱落する */
export function timeout(state: GameState): void {
  if (state.finished) return;
  eliminate(state, state.current, 'timeout');
}

/** 切断・投了。指定した人が脱落する */
export function forfeit(state: GameState, seat: number, reason: EndReason = 'disconnect'): void {
  if (state.finished) return;
  eliminate(state, seat, reason);
}

/**
 * 最終順位。勝った人が1位、以降は脱落した順の逆。
 * 決着していない間は空を返す。
 */
export function ranking(state: GameState): number[] {
  if (!state.finished) return [];
  const order: number[] = [];
  if (state.winner !== null) order.push(state.winner);
  for (let i = state.eliminated.length - 1; i >= 0; i--) {
    order.push(state.eliminated[i].seat);
  }
  return order;
}

/** 今どのピースが残っているか（UIとCPUが使う） */
export function remainingHand(state: GameState): { index: number; piece: Piece }[] {
  const list: { index: number; piece: Piece }[] = [];
  state.hand.forEach((item, index) => {
    if (!item.used) list.push({ index, piece: PIECES[item.pieceId] });
  });
  return list;
}

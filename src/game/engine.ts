/**
 * ゲームエンジン。
 * 盤面の判定はすべてここで行う。UIは「置きたい場所」を渡すだけ。
 *
 * web版（web_task_02/game/engine.js）からの移植。
 * 判定の流れ（置けるか・ラインが消えるか・詰みか・脱落か）は変えていない。
 * オンライン対戦を足すときは、このファイルをそのままサーバでも動かせる
 * （React Native にも Node にも依存していない、純粋なロジックにしてある）。
 *
 * 手札の配り方（2人対戦で、組になる2手番のマス数の合計をそろえる）は web版にも同じ変更を入れてある。
 */
import { CONFIG } from './config';
import { PIECES, pickPiece, pickPieceOfSize, type Piece } from './pieces';
import { createRng, type Rng } from './rng';

export const SIZE = CONFIG.BOARD_SIZE;
const CELLS = SIZE * SIZE;

/** 盤面。0 = 空き、1以上 = 置いた人の席番号+1（色分けに使う） */
export type Board = number[];

/**
 * 終わった理由。escaped 以降はアプリのひとりで遊ぶモードだけで使う（Web版には無い）。
 *   escaped … 詰ませ問題で、相手の手札が置き切れてしまった
 *   leftover … 盤面おそうじで、置き切ってもブロックが残った
 *   overflow … せり上がりサバイバルで、いちばん上の行のブロックが押し出された
 *   timeUp … 3分チャレンジで、時間が来た
 */
export type EndReason = 'stuck' | 'timeout' | 'disconnect' | 'resign' | 'escaped' | 'leftover' | 'overflow' | 'timeUp';

export interface HandItem {
  pieceId: number;
  name: string;
  cells: readonly (readonly [number, number])[];
  width: number;
  height: number;
  size: number;
  used: boolean;
}

/** 消えた並び1つ。dir の向きに、line 本目の start〜end マス目（end を含む） */
export interface ClearRun {
  dir: 'row' | 'col';
  line: number;
  start: number;
  end: number;
}

export interface ClearResult {
  /** 消えた並び。縦と横で同じマスを含むこともある */
  runs: ClearRun[];
  /** 消えたマス（重なりなし・小さい順） */
  cells: number[];
  /** 消えた並びの数 */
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
  /** 縦か横に何個並んだら消えるか。2人対戦は CONFIG.CLEAR_RUN、ソロとパーティーは盤面の一辺（1列そろったら） */
  clearRun: number;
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
  rand: Rng;
}

export interface CreateGameOptions {
  seed: number;
  playerCount?: number;
  handSize?: number;
  /** 消える並びの長さ。省くと、2人対戦は CONFIG.CLEAR_RUN、それ以外は1列まるごと */
  clearRun?: number;
}

export interface PlaceOk {
  ok: true;
  cleared: ClearResult;
  remaining: number;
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

/** 縦か横に run 個以上並んだブロックを消す（色は問わない）。run = 盤面の一辺なら、1列そろったら消える */
export function clearLines(board: Board, run: number = CONFIG.CLEAR_RUN): ClearResult {
  const runs: ClearRun[] = [];
  const hit = new Set<number>();

  // 1行（1列）を端から見ていき、埋まったマスが run 個以上続いたところを記録する
  const scan = (dir: 'row' | 'col', line: number) => {
    const at = (i: number) => (dir === 'row' ? idx(line, i) : idx(i, line));
    let start = -1;
    for (let i = 0; i <= SIZE; i++) {
      const filled = i < SIZE && board[at(i)] !== 0;
      if (filled && start < 0) start = i;
      if (!filled && start >= 0) {
        if (i - start >= run) {
          runs.push({ dir, line, start, end: i - 1 });
          for (let k = start; k < i; k++) hit.add(at(k));
        }
        start = -1;
      }
    }
  };
  for (let r = 0; r < SIZE; r++) scan('row', r);
  for (let c = 0; c < SIZE; c++) scan('col', c);

  // 縦と横をすべて調べてから消す（先に消すと交差しているところの判定が狂う）
  const cells = [...hit].sort((a, b) => a - b);
  for (const i of cells) board[i] = 0;

  return { runs, cells, count: runs.length };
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
 *   clearRun    … 縦か横に何個並んだら消えるか。2人対戦は5つ（CONFIG.CLEAR_RUN）。
 *                 ソロとパーティーは5つだと置き場所が空き続けて終わらないので、1列そろったら消える
 * seed が同じなら毎回まったく同じ展開になる。
 */
export function createGame(options: CreateGameOptions): GameState {
  const seed = options.seed >>> 0;
  const playerCount = options.playerCount ?? 2;
  const handSize = options.handSize ?? CONFIG.HAND_SIZE;
  const clearRun = options.clearRun ?? (playerCount === 2 ? CONFIG.CLEAR_RUN : SIZE);

  const rand = createRng(seed);
  const seats: number[] = [];
  for (let i = 0; i < playerCount; i++) seats.push(i);

  const state: GameState = {
    seed,
    playerCount,
    handSize,
    clearRun,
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
    lastClear: { runs: [], cells: [], count: 0 },
    stuckHand: [],
    drawCount: 0,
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

/** 合わせる手札を引くのを、あきらめるまでに試す回数 */
const DEAL_ATTEMPTS = 1000;

/** 同じ形が重ならないように、ピースを count 枚引く */
function pickDistinct(rand: Rng, count: number): Piece[] {
  const pieces: Piece[] = [];
  while (pieces.length < count) {
    const piece = pickPiece(rand);
    if (!pieces.some((p) => p.id === piece.id)) pieces.push(piece);
  }
  return pieces;
}

/**
 * 1手番ぶんの手札を引く。
 *
 * 1回の手札に、まったく同じ形のピースは入れない（重なったら引き直す）。
 * 回転した形は別のピースとして定義してあるので、横2 と 縦2 のように一緒に来ることはある。
 *
 * matchSizes を渡すと、マス数の合計がそれと同じになるように引く
 * （2人対戦で、後の人の手札を先の人と同じ量にするため）。
 * 最後の1枚以外はふつうに引き、最後の1枚を残りのマス数ちょうどのピースから選ぶ。
 * ちょうどのピースが無ければ引き直す。引いた並びは混ぜて、
 * 「最後の枠だけ数合わせ」と見えないようにする。
 *
 * 先読み（src/game/peek.ts）も同じ乱数の使い方で手札を再現するので、
 * ここを変えたら peek.ts も合わせる（tests/peek.test.ts が確かめる）。
 */
export function dealHand(rand: Rng, handSize: number, matchSizes: readonly number[] | null): Piece[] {
  if (!matchSizes) return pickDistinct(rand, handSize);

  const target = matchSizes.reduce((n, s) => n + s, 0);
  for (let attempt = 0; attempt < DEAL_ATTEMPTS; attempt++) {
    const pieces = pickDistinct(rand, handSize - 1);
    const sum = pieces.reduce((n, p) => n + p.size, 0);
    const last = pickPieceOfSize(rand, target - sum);
    if (last && !pieces.some((p) => p.id === last.id)) {
      pieces.push(last);
      return shuffle(pieces, rand);
    }
  }

  // ここまで来ることはまず無いが、来たら先の人と同じマス数のピースを1枚ずつ選ぶ
  // （先の人の手札に同じ形は無いので、同じマス数でも重ならない選び方が必ずある）
  const pieces: Piece[] = [];
  for (const size of matchSizes) {
    let piece: Piece;
    do {
      piece = pickPieceOfSize(rand, size) ?? pickPiece(rand);
    } while (pieces.some((p) => p.id === piece.id));
    pieces.push(piece);
  }
  return pieces;
}

/** 手番の開始。ピースを配り、置けなければその場で脱落させる */
function startTurn(state: GameState): void {
  if (state.finished) return;
  state.turnNumber += 1;
  // 2人対戦では、1・2手番目、3・4手番目…を組にして、後の人の手札を
  // 先の人とマス数の合計が同じになるように配る（引きの運で差がつかないように）
  const matchSizes =
    state.playerCount === 2 && state.turnNumber % 2 === 0 ? state.hand.map((h) => h.size) : null;
  state.hand = [];
  for (const piece of dealHand(state.rand, state.handSize, matchSizes)) {
    state.hand.push(toHandItem(piece));
    state.drawCount += 1;
  }
  state.lastClear = { runs: [], cells: [], count: 0 };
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

  const cleared = clearLines(state.board, state.clearRun);
  state.lastClear = cleared;

  const remaining = state.hand.filter((h) => !h.used).length;
  if (remaining === 0) {
    advanceTurn(state);   // 配られた分を置き切ったので次の人へ
  } else {
    checkStuck(state);
  }

  return { ok: true, cleared, remaining };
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

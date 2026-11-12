/**
 * レート。勝てば増え、負ければ減る。はじめたては0、うまい人は3000くらいになる幅にしてある。
 *
 * 中身は Elo 方式で、Web版（../web_task_02/models/userModel.js の calcRating）と同じ形の式を、
 * 数字の幅だけ5.5倍に広げて使っている（Web版の 400・K=16 を、2200・K=88 にしたのと同じ）:
 *   勝つ見込み = 1 / (1 + 10^((相手 - 自分) / 2200))
 *   増減 = round(88 × (1 - 勝った側の見込み))   … 勝った側は +増減、負けた側は −増減（0 未満にはしない）
 * 格上に勝つほど大きく増え、格下に負けるほど大きく減る。同じレートどうしなら ±44。
 *
 * Web版のレート（1500始まり）とは別の物差し。Web版の users には使わない。
 * サーバーのアプリ用アカウント（models/appAccountModel.js）は、この数字と同じものを使う。
 *
 * React Native を import しない（Node のテストからも使う）。
 */
import type { Difficulty } from './config';

/** はじめたてのレート。0 から始めて、勝ちを積み上げていく（いちばん弱い CPU は 100） */
export const RATING_START = 0;
/** 1局での増減の大きさ。同じレートどうしなら半分の ±44 */
export const RATING_K = 88;
/** 「この差があると勝つ見込みが10倍違う」幅。Elo の 400 を5.5倍にしたもの */
export const RATING_SCALE = 2200;

/**
 * CPU の強さごとのレート。CPU どうしを打たせた勝率から決めた
 * （8×8・5つ並びで消えるルールで、normal 対 easy が 71.1%、hard 対 normal が 68.5%（各1000局）、
 *  master 対 hard が 74.4%（500局）。400 の物差しでの差はそれぞれ約 +156・+135・+185 で、5.5倍してこの数字にした）。
 * ピースの種類を変えると強さの差も変わるので、そのときは測り直す。
 * easy（置ける場所に適当に置くだけ）を 100 にしている（はじめたての 0 より少し上）。
 * master に 58% 勝つ人が 3000 くらいになる。
 */
export const CPU_RATINGS: Record<Difficulty, number> = {
  easy: 100,
  normal: 950,
  hard: 1700,
  master: 2700,
};

/**
 * 相手にする CPU の強さを、自分のレートに一番近いものにする（CPU対戦と、相手が見つからなかったときのボット）。
 * 境目はとなりどうしの CPU のレートの真ん中（525・1325・2200）。
 * master より上のレートの人は、いちばん強い master と打ち続ける。
 */
export function cpuForRating(rating: number): { difficulty: Difficulty; rating: number } {
  const levels = (Object.keys(CPU_RATINGS) as Difficulty[]).sort((a, b) => CPU_RATINGS[a] - CPU_RATINGS[b]);
  let best = levels[0];
  for (const d of levels) {
    if (Math.abs(CPU_RATINGS[d] - rating) < Math.abs(CPU_RATINGS[best] - rating)) best = d;
  }
  return { difficulty: best, rating: CPU_RATINGS[best] };
}

/** 送られてきたレートとして受け付ける範囲（相手のアプリを信用しない） */
export const RATING_MAX = 9999;

/** 勝った側と負けた側の、対戦後のレート */
export function calcRating(winnerRating: number, loserRating: number): { winner: number; loser: number } {
  const expected = 1 / (1 + Math.pow(10, (loserRating - winnerRating) / RATING_SCALE));
  const delta = Math.round(RATING_K * (1 - expected));
  return {
    winner: winnerRating + delta,
    loser: Math.max(0, loserRating - delta),
  };
}

/** 自分から見た、対戦後のレート */
export function nextRating(mine: number, theirs: number, won: boolean): number {
  return won ? calcRating(mine, theirs).winner : calcRating(theirs, mine).loser;
}

/** 保存されていた値・送られてきた値をレートとして使えるものにする */
export function sanitizeRating(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= RATING_MAX
    ? value
    : RATING_START;
}

/**
 * 以前の物差し（1500始まり・400の幅）で保存されたレートを、今の物差しに直す。
 * 以前の easy（1400）が今の easy（100）に、1 点の差が 5.5 点になる。
 * はじめたての値を 0 に変えても、すでに打っていた人のレートが動かないよう、easy の 100 を基準にしている。
 */
export function convertOldRating(old: number): number {
  return Math.max(0, Math.min(RATING_MAX, Math.round((old - 1400) * 5.5 + CPU_RATINGS.easy)));
}

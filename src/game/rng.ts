/**
 * 種（シード）から決まった順番の乱数を作る。
 * 同じ種を渡せば必ず同じ並びになるので、対戦する2人に同じピース順を配ったり、
 * リプレイを再現したりできる。
 *
 * web版（web_task_02/game/rng.js）からの移植。オンライン対戦を足したときに
 * サーバとアプリで同じ並びを作れるよう、計算方法は1ビットも変えていない。
 */
export type Rng = () => number;

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 文字列から数値の種を作る（対戦IDや日付から種を決めるときに使う） */
export function seedFromString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 毎回ちがう種を作る（ソロプレイの開始時に使う） */
export function randomSeed(): number {
  return (Math.random() * 0x100000000) >>> 0;
}

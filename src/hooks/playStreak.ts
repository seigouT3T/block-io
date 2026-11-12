/**
 * 連続プレイ日数。1局でも遊んだ日が何日続いているか（端末の暦の日付で数える）。
 * モードは問わない（CPU対戦・オンライン・ひとりで遊ぶどのモードでも、1局終えたらその日を数える）。
 *
 *   同じ日にもう1局遊んだ → そのまま
 *   前の日にも遊んでいた   → 1日増える
 *   1日以上あいた          → 1日目からやり直し
 *
 * ホームに出す数（currentStreak）は、今日か昨日まで続いていればその日数、途切れていれば 0。
 * 端末にだけ保存する（ログインしていなくても数える）。
 * 計算（nextStreak）は React Native に依存しないので、Node のテストから確かめる。
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'block.io/playStreak';

export interface Streak {
  /** 最後に遊んだ日（端末の暦で YYYY-MM-DD） */
  lastDay: string;
  days: number;
}

/** 端末の暦での日付（YYYY-MM-DD） */
export function dayKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

/** 日付どうしの差（日数）。時差や夏時間に左右されないよう、暦の日付だけで比べる */
function daysBetween(from: string, to: string): number {
  const toUtc = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

const VALID_DAY = /^\d{4}-\d{2}-\d{2}$/;

const isValid = (s: Streak | null): s is Streak =>
  s !== null && VALID_DAY.test(s.lastDay) && Number.isInteger(s.days) && s.days >= 1;

/** 今日1局遊んだときの、新しい連続日数 */
export function nextStreak(prev: Streak | null, today: string): Streak {
  if (!isValid(prev)) {
    return { lastDay: today, days: 1 };
  }
  const gap = daysBetween(prev.lastDay, today);
  if (gap === 0) return prev;
  if (gap === 1) return { lastDay: today, days: prev.days + 1 };
  // 1日以上あいた。端末の時計が戻された（gap < 0）ときも、やり直しにする
  return { lastDay: today, days: 1 };
}

/** 今の連続日数。今日か昨日まで遊んでいれば続いている（今日まだ遊んでいなくても途切れていない） */
export function currentStreak(prev: Streak | null, today: string): number {
  if (!isValid(prev)) return 0;
  const gap = daysBetween(prev.lastDay, today);
  return gap === 0 || gap === 1 ? prev.days : 0;
}

async function load(): Promise<Streak | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Streak) : null;
  } catch {
    return null;
  }
}

/** ホームに出す数を読む（数は増やさない） */
export async function readStreak(now: Date = new Date()): Promise<number> {
  return currentStreak(await load(), dayKey(now));
}

/** 1局終えたときに呼ぶ。今日の分を数えて保存し、連続日数を返す */
export async function recordPlay(now: Date = new Date()): Promise<number> {
  const prev = await load();
  const next = nextStreak(prev, dayKey(now));
  if (next !== prev) {
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // 残せなくても、今日の表示はできる
    }
  }
  return next.days;
}

/* ------------------------------------------------------------------ 火の段階 */

/**
 * 連続日数で決まる、タイルの炎（StreakFlame）の段階。日数がしきい値を超えるたびに見た目がはっきり変わる。
 * 試作は .expo/streak-flame/tile-flame-stages.html。
 *
 *   cols / rows … 炎の幅（列）と背（行）。fixed でなければ、同じ段階の中で次の段階に向けて少し伸びる
 *   colors     … 使う炎の色の数（多いほど芯が明るい。tileFlame.ts の FIRE の先頭から）
 *   speed      … 揺れる速さ
 *   embers     … 上がるタイルの火の粉の数
 *   heat       … 枠が熱を帯びる強さ（0〜1）
 *   gold       … 100日：炎のふちに金のタイルが混ざり、金の火の粉が弾ける。枠も金色に光る
 */
export interface FlameStageDef {
  from: number;
  cols: number;
  rows: number;
  colors: number;
  speed: number;
  embers: number;
  heat: number;
  fixed?: boolean;
  gold?: boolean;
}

export const FLAME_STAGES: readonly FlameStageDef[] = [
  { from: 1, cols: 0, rows: 0, colors: 0, speed: 0, embers: 0, heat: 0 },                       // 0 まだ火はない
  { from: 4, cols: 3, rows: 2, colors: 2, speed: 3, embers: 0, heat: 0.12, fixed: true },      // 1 火種
  { from: 7, cols: 5, rows: 5, colors: 3, speed: 4, embers: 0, heat: 0.25 },                   // 2 小さな火
  { from: 14, cols: 7, rows: 7, colors: 4, speed: 5, embers: 2, heat: 0.42 },                  // 3 たき火
  { from: 30, cols: 9, rows: 10, colors: 5, speed: 6.5, embers: 4, heat: 0.62 },               // 4 大きな炎
  { from: 60, cols: 11, rows: 13, colors: 6, speed: 8, embers: 6, heat: 0.82 },                // 5 業火
  { from: 100, cols: 11, rows: 15, colors: 6, speed: 9, embers: 8, heat: 1, gold: true },      // 6 100日の炎
];

export interface FlameStage extends FlameStageDef {
  /** 何段階目か（0 = 火はない） */
  index: number;
  /** この日数での炎の背（行の数） */
  maxRows: number;
}

/** 連続日数から炎の段階を出す */
export function flameStage(days: number): FlameStage {
  const d = Number.isFinite(days) ? days : 0;
  let index = 0;
  for (let k = 0; k < FLAME_STAGES.length; k++) if (d >= FLAME_STAGES[k].from) index = k;
  const s = FLAME_STAGES[index];
  const next = FLAME_STAGES[index + 1];
  let maxRows = s.rows;
  if (!s.fixed && s.cols > 0) {
    // 段階の中でどこまで進んだか（0〜1）。最後の段階は50日かけて少しだけ伸びる
    const p = Math.min(1, (d - s.from) / (next ? next.from - s.from : 50));
    maxRows += next ? Math.round((next.rows - s.rows) * 0.5 * p) : Math.round(2 * p);
  }
  return { ...s, index, maxRows };
}

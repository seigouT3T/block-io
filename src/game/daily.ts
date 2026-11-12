/**
 * 今日の1問。dailyPuzzles.ts の365問から、日付で1問を選ぶ。
 * 端末の日付（その地域の暦）で決めるので、同じ日なら誰でも同じ問題になる（時差の分はずれる）。
 * React Native を import しない。
 */
import { DAILY_PUZZLES } from './dailyPuzzles';
import { SIZE } from './engine';
import type { Puzzle } from './puzzle';

/** 数え始めの日（2026年1月1日） */
const EPOCH = Date.UTC(2026, 0, 1);
const DAY = 24 * 60 * 60 * 1000;

/** その日の「YYYY-MM-DD」（端末の暦で） */
export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 数え始めから何日目か（端末の暦で） */
export function dayNumber(date: Date): number {
  return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - EPOCH) / DAY);
}

export function dailyIndex(date: Date): number {
  const n = DAILY_PUZZLES.length;
  return ((dayNumber(date) % n) + n) % n;
}

export function dailyPuzzleAt(index: number): Puzzle {
  const { b, p } = DAILY_PUZZLES[index];
  const board = Array.from({ length: SIZE }, (_, r) => b.slice(r * SIZE, (r + 1) * SIZE));
  return { board, pieces: p };
}

export function dailyPuzzle(date: Date): Puzzle {
  return dailyPuzzleAt(dailyIndex(date));
}

/**
 * ひとりで遊ぶモードの記録（端末に保存する）。
 *
 *   ・問題・詰ませ問題・盤面おそうじ … 解いた問題の番号（0始まり）
 *   ・今日の1問 … 解いた日（「YYYY-MM-DD」）
 *   ・せり上がりサバイバル … 生き残った手番の最高
 *   ・3分チャレンジ … 消したブロックの数の最高
 *
 * 保存は useGame が1局終えたときに行い、一覧の画面（SoloScreen・PuzzleListScreen）が開くたびに読み直す。
 */
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { CLEANUP_PUZZLES } from '../game/cleanupPuzzles';
import { PUZZLES } from '../game/puzzles';
import { TRAP_PUZZLES } from '../game/trapPuzzles';

/** 番号つきの問題の組 */
export type PuzzleSet = 'puzzle' | 'trap' | 'cleanup';

/** 解いた番号を残す場所（問題の場所は以前の版から変えない） */
export const CLEARED_KEYS: Record<PuzzleSet, string> = {
  puzzle: 'block.io/puzzles/cleared',
  trap: 'block.io/trap/cleared',
  cleanup: 'block.io/cleanup/cleared',
};

export const PUZZLE_COUNTS: Record<PuzzleSet, number> = {
  puzzle: PUZZLES.length,
  trap: TRAP_PUZZLES.length,
  cleanup: CLEANUP_PUZZLES.length,
};

export const DAILY_CLEARED_KEY = 'block.io/daily/cleared';
export const SURVIVAL_BEST_KEY = 'block.io/survival/best';
export const TIME_ATTACK_BEST_KEY = 'block.io/timeAttack/best';

/** 今日の1問を解いた日は、この数だけ新しい順に残す（際限なく増やさない） */
const DAILY_KEEP = 400;

function parseList(raw: string | null): unknown[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function loadCleared(set: PuzzleSet): Promise<Set<number>> {
  const raw = await AsyncStorage.getItem(CLEARED_KEYS[set]);
  return new Set(parseList(raw).filter((n): n is number => Number.isInteger(n)));
}

export async function addCleared(set: PuzzleSet, index: number): Promise<void> {
  const cleared = await loadCleared(set);
  cleared.add(index);
  await AsyncStorage.setItem(CLEARED_KEYS[set], JSON.stringify([...cleared].sort((a, b) => a - b)));
}

export async function loadDailyCleared(): Promise<Set<string>> {
  const raw = await AsyncStorage.getItem(DAILY_CLEARED_KEY);
  return new Set(parseList(raw).filter((d): d is string => typeof d === 'string'));
}

export async function addDailyCleared(day: string): Promise<void> {
  const days = await loadDailyCleared();
  days.add(day);
  const kept = [...days].sort().slice(-DAILY_KEEP);
  await AsyncStorage.setItem(DAILY_CLEARED_KEY, JSON.stringify(kept));
}

export async function loadBest(key: string): Promise<number> {
  const raw = await AsyncStorage.getItem(key);
  const n = raw === null ? 0 : Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** 今回の記録。best は今回を含めた最高、isNew は今回で最高を更新したか */
export interface SoloScore {
  value: number;
  best: number;
  isNew: boolean;
}

/** 記録を比べ、最高を更新していれば残す */
export async function submitBest(key: string, value: number): Promise<SoloScore> {
  const before = await loadBest(key);
  if (value > before) {
    await AsyncStorage.setItem(key, String(value));
    return { value, best: value, isNew: true };
  }
  return { value, best: before, isNew: false };
}

/** 解いた番号を読む。画面を開くたびに読み直す（解いて戻ってきたときに反映させるため） */
export function useCleared(set: PuzzleSet): ReadonlySet<number> {
  const [cleared, setCleared] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => {
    let alive = true;
    loadCleared(set).then((s) => { if (alive) setCleared(s); }).catch(() => {});
    return () => { alive = false; };
  }, [set]);
  return cleared;
}

export interface SoloProgress {
  cleared: Record<PuzzleSet, number>;
  /** 今日の1問を解いた日 */
  dailyDays: ReadonlySet<string>;
  survivalBest: number;
  timeAttackBest: number;
}

const EMPTY_PROGRESS: SoloProgress = {
  cleared: { puzzle: 0, trap: 0, cleanup: 0 },
  dailyDays: new Set(),
  survivalBest: 0,
  timeAttackBest: 0,
};

/** 「ひとりで」の一覧に出す進み具合をまとめて読む */
export function useSoloProgress(): SoloProgress {
  const [progress, setProgress] = useState<SoloProgress>(EMPTY_PROGRESS);
  useEffect(() => {
    let alive = true;
    (async () => {
      const [puzzle, trap, cleanup, dailyDays, survivalBest, timeAttackBest] = await Promise.all([
        loadCleared('puzzle'), loadCleared('trap'), loadCleared('cleanup'),
        loadDailyCleared(), loadBest(SURVIVAL_BEST_KEY), loadBest(TIME_ATTACK_BEST_KEY),
      ]);
      if (!alive) return;
      setProgress({
        cleared: { puzzle: puzzle.size, trap: trap.size, cleanup: cleanup.size },
        dailyDays, survivalBest, timeAttackBest,
      });
    })().catch(() => {});
    return () => { alive = false; };
  }, []);
  return progress;
}

/**
 * 対戦の通算の成績（CPU対戦・オンライン対戦。レートが動かない対戦も含む）。端末に保存し、プロフィールの戦績に出す。
 *
 *   試合数・勝率・最大連勝 … 決着した対戦をすべて数える
 *   平均ターン時間 … 自分のターン1回にかけた時間の平均（持ち時間の減り方から数える）
 *   平均試合時間 … 対局画面が出てから決着までの平均
 *
 * この仕組みを入れる前の対戦は、勝ち負けの数だけ端末の記録（record.ts）から引き継ぐ。
 * 時間はその前の分が無いので、時間を数えた対戦だけで平均を出す（timedGames）。
 * React Native を import しない部分（applyMatch・parseStats）はテストから使う。
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { loadRecord } from './record';

export const STATS_KEY = 'block.io/stats';

export interface MatchStats {
  games: number;
  wins: number;
  /** 時間を数えた対戦の数と、その合計 */
  timedGames: number;
  totalMatchMs: number;
  /** 自分のターンの回数と、かけた時間の合計 */
  myTurns: number;
  myTurnMs: number;
  /** いまの連勝と、最大の連勝 */
  streak: number;
  bestStreak: number;
}

export const EMPTY_STATS: MatchStats = {
  games: 0, wins: 0, timedGames: 0, totalMatchMs: 0, myTurns: 0, myTurnMs: 0, streak: 0, bestStreak: 0,
};

/** 1局の結果 */
export interface MatchResultInfo {
  won: boolean;
  matchMs: number;
  myTurns: number;
  myTurnMs: number;
}

/** 1局ぶん足した成績を返す（元は書き換えない） */
export function applyMatch(stats: MatchStats, m: MatchResultInfo): MatchStats {
  const streak = m.won ? stats.streak + 1 : 0;
  const timed = m.matchMs > 0;
  return {
    games: stats.games + 1,
    wins: stats.wins + (m.won ? 1 : 0),
    timedGames: stats.timedGames + (timed ? 1 : 0),
    totalMatchMs: stats.totalMatchMs + (timed ? m.matchMs : 0),
    myTurns: stats.myTurns + Math.max(0, m.myTurns),
    myTurnMs: stats.myTurnMs + Math.max(0, m.myTurnMs),
    streak,
    bestStreak: Math.max(stats.bestStreak, streak),
  };
}

const KEYS = Object.keys(EMPTY_STATS) as (keyof MatchStats)[];

export function parseStats(raw: string | null): MatchStats | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const out = { ...EMPTY_STATS };
    for (const k of KEYS) {
      const n = v[k];
      if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return null;
      out[k] = n;
    }
    return out;
  } catch {
    return null;
  }
}

/** 読む。まだ無ければ、端末の記録の勝ち負けから始める */
export async function loadStats(): Promise<MatchStats> {
  const saved = parseStats(await AsyncStorage.getItem(STATS_KEY));
  if (saved) return saved;
  const record = await loadRecord();
  return { ...EMPTY_STATS, games: record.wins + record.losses, wins: record.wins };
}

export async function addMatchStats(m: MatchResultInfo): Promise<MatchStats> {
  const next = applyMatch(await loadStats(), m);
  await AsyncStorage.setItem(STATS_KEY, JSON.stringify(next));
  return next;
}

/** 表示用の値。数えられていなければ null */
export function summarize(s: MatchStats) {
  return {
    games: s.games,
    winRate: s.games > 0 ? s.wins / s.games : null,
    avgTurnMs: s.myTurns > 0 ? s.myTurnMs / s.myTurns : null,
    avgMatchMs: s.timedGames > 0 ? s.totalMatchMs / s.timedGames : null,
    bestStreak: s.bestStreak,
  };
}

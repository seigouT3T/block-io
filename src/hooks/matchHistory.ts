/**
 * 対戦履歴（CPU対戦・オンライン対戦）。新しい順に直近 HISTORY_MAX 件だけ端末に残し、プロフィール画面で見せる。
 *
 * 決着した対局だけを残す（useGame が保存する）。レートが動かない対戦（フリーマッチ・フレンドマッチ）も残し、
 * そのときは rating を持たない。相手の見せ方（名前・アイコン）は、見せるときに players.ts の historyCard が作る。
 *
 * 読むときは形を確かめ、おかしな行は捨てる（以前の版や壊れた保存でも画面が落ちないように）。
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Difficulty } from '../game/config';
import type { EndReason } from '../game/engine';

export const HISTORY_KEY = 'block.io/history';
export const HISTORY_MAX = 20;

export type HistoryOpponent =
  | { kind: 'cpu'; level: Difficulty }
  /** オンラインの相手。名前とアイコンは相手が送ってきたもの（無ければ「対戦相手」として出す） */
  | { kind: 'online'; name?: string; avatar?: string; rating?: number };

export interface HistoryEntry {
  /** 決着した時刻（ISO 8601） */
  at: string;
  won: boolean;
  reason: EndReason | null;
  turns: number;
  opponent: HistoryOpponent;
  /** レートが動いた対戦だけ。前と後 */
  rating?: { before: number; after: number };
}

const LEVELS: Difficulty[] = ['easy', 'normal', 'hard', 'master'];

function isEntry(v: unknown): v is HistoryEntry {
  if (!v || typeof v !== 'object') return false;
  const e = v as Record<string, unknown>;
  if (typeof e.at !== 'string' || Number.isNaN(Date.parse(e.at))) return false;
  if (typeof e.won !== 'boolean' || !Number.isInteger(e.turns)) return false;
  const o = e.opponent as Record<string, unknown> | undefined;
  if (!o || (o.kind === 'cpu' ? !LEVELS.includes(o.level as Difficulty) : o.kind !== 'online')) return false;
  if (e.rating !== undefined) {
    const r = e.rating as Record<string, unknown>;
    if (!r || !Number.isFinite(r.before) || !Number.isFinite(r.after)) return false;
  }
  return true;
}

export function parseHistory(raw: string | null): HistoryEntry[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? list.filter(isEntry).slice(0, HISTORY_MAX) : [];
  } catch {
    return [];
  }
}

export async function loadHistory(): Promise<HistoryEntry[]> {
  return parseHistory(await AsyncStorage.getItem(HISTORY_KEY));
}

/** 先頭に足し、HISTORY_MAX 件を超えた古いものは捨てる */
export function pushHistory(list: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...list].slice(0, HISTORY_MAX);
}

export async function addHistory(entry: HistoryEntry): Promise<void> {
  const next = pushHistory(await loadHistory(), entry);
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next));
}

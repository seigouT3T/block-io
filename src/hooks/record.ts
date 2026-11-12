/**
 * 対戦の戦績（勝ち・負け・レート）。端末に1つだけ保存する。
 *
 * レートは CPU対戦・オンライン対戦の両方で動く（src/game/rating.ts）。
 * レートが無い記録（初期のバージョン）は初期値から、以前の物差し（1500始まり）のレートは今の物差しに直して読む。
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { RATING_START, convertOldRating, sanitizeRating } from '../game/rating';

export const RECORD_KEY = 'block.io/record';

export interface GameRecord {
  wins: number;
  losses: number;
  rating: number;
}

/**
 * レートの物差しの版。2 = 100始まり・3200の幅（src/game/rating.ts）。
 * 版が無い記録は以前の物差し（1500始まり）なので、読むときに直す。
 */
const SCALE_VERSION = 2;

export const EMPTY_RECORD: GameRecord = { wins: 0, losses: 0, rating: RATING_START };

const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);

/** 保存されていた文字列を戦績にする。壊れていれば最初からにする */
export function parseRecord(raw: string | null | undefined): GameRecord {
  if (!raw) return EMPTY_RECORD;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const wins = count(data.wins);
    const losses = count(data.losses);
    let rating = sanitizeRating(data.rating);
    if (data.scale !== SCALE_VERSION && typeof data.rating === 'number') {
      // 以前の物差しのレート。まだ1局も打っていなければ、はじめたての値にする
      rating = wins + losses === 0 ? RATING_START : convertOldRating(rating);
    }
    return { wins, losses, rating };
  } catch {
    return EMPTY_RECORD;
  }
}

export async function loadRecord(): Promise<GameRecord> {
  try {
    return parseRecord(await AsyncStorage.getItem(RECORD_KEY));
  } catch {
    return EMPTY_RECORD;
  }
}

/** 保存する形にする（物差しの版を付ける） */
export function serializeRecord(record: GameRecord): string {
  return JSON.stringify({ ...record, scale: SCALE_VERSION });
}

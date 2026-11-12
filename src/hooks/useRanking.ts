/**
 * ホームに出すランキング（サーバーの /api/ranking）。
 *
 * サーバーが使えるビルド（EXPO_PUBLIC_API_URL を入れた iOS）でだけ出す。使えないビルドでは出さない
 * （動かない項目は出さない。ガイドライン2.1）。ただし開発中（__DEV__）でサーバーが無いときは、
 * 見た目を確かめられるように見本のランキング（プレビュー）を出す。
 *
 * ホームを開くたびと、アプリが前に戻ってきたときに読み直す。
 */
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { RankEntry, Ranking } from '../account/api';
import { RATING_START } from '../game/rating';
import { TEMPLATES } from '../ui/avatars';
import { useAccount } from './useAccount';
import { useProfile } from './useProfile';

export interface RankingState {
  /** ランキングを出すか */
  available: boolean;
  /** 開発中の見本で動いている */
  preview: boolean;
  /** まだ読めていなければ null */
  data: Ranking | null;
}

const PREVIEW_NAMES = [
  'ブロックパズル大好きマン', 'ゆうき', 'Ken', 'そらとうみとやま', 'mika', 'たろう', 'はると', 'りん', 'Alexander_99', 'みお',
  'ひなた', 'Leo', 'さくら', 'こうた', 'Yui', 'あおい', 'Max', 'つむぎ', 'れん', 'Nana',
  'ゆうと', 'Mia', 'かえで', 'そうた', 'Emma', 'ことは', 'Noah', 'いつき', 'ゆい', 'Sam',
  'ひろと', 'Lily', 'みなと', 'あかり', 'Ryan', 'はるか', 'Zoe', 'だいち', 'ゆうな', 'Tom',
  'しおり', 'Ben', 'けんた', 'まお', 'Ivy', 'たくみ', 'Kai', 'ひまり', 'りく', 'Ella',
];

function previewRanking(myName: string, myAvatar: string, myRating: number, limit: number, query: string): Ranking {
  const all: RankEntry[] = PREVIEW_NAMES.map((nickname, i) => ({
    rank: i + 1,
    nickname,
    avatar: TEMPLATES[i % TEMPLATES.length],
    rating: Math.round(2980 - i * 52 - (i % 3) * 11),
    me: false,
  }));
  const top = all.slice(0, Math.min(limit, all.length));
  // 自分はレートに見合った順位に入れる（上位に入らなければ、下に別に出す）
  const at = top.findIndex((r) => r.rating < myRating);
  const me: RankEntry = { rank: at >= 0 ? at + 1 : 128, nickname: myName, avatar: myAvatar, rating: myRating, me: true };
  if (at >= 0) {
    top.splice(at, 0, me);
    top.pop();
    top.forEach((r, i) => { r.rank = i + 1; });
  }
  if (query.trim()) {
    const q = query.trim().toLowerCase();
    return { top: [...all, ...(at >= 0 ? [] : [me])].filter((r) => r.nickname.toLowerCase().includes(q)), me, players: 1234 };
  }
  return { top, me, players: 1234 };
}

/** limit 人まで読む。query を渡すとニックネームで絞る（変わるたびに読み直す） */
export function useRanking(limit = 20, query = ''): RankingState {
  const account = useAccount();
  const { profile } = useProfile();
  const { fetchRanking } = account;
  const preview = __DEV__ && account.status === 'unavailable';
  const available = preview || (account.status !== 'unavailable' && account.status !== 'loading');
  const [data, setData] = useState<Ranking | null>(null);

  const load = useCallback(async () => {
    if (preview) return;
    try {
      const r = await fetchRanking(limit, query);
      if (r) setData(r);
    } catch {
      // 電波が無いときは前のまま
    }
  }, [preview, fetchRanking, limit, query]);

  useEffect(() => {
    if (!available || preview) return;
    void load();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void load(); });
    return () => sub.remove();
  }, [available, preview, load]);

  if (preview) {
    return {
      available: true,
      preview: true,
      data: previewRanking(profile?.nickname ?? '', profile?.avatar ?? TEMPLATES[0], profile?.rating ?? RATING_START, limit, query),
    };
  }
  return { available, preview: false, data };
}

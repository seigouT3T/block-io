/**
 * 対戦前（VersusIntro）と結果（VersusResult）の画面に出す、プレイヤー1人ぶんの見せ方。
 *
 *   自分   … 端末かアカウントのプロフィール（useProfile）
 *   CPU    … 桃色のロボットのアイコンと強さ。レートはその強さのもの
 *   オンライン … 相手が送ってきたニックネームとアイコン（送ってこなければ「対戦相手」）
 */
import type { Difficulty } from '../game/config';
import { CPU_RATINGS } from '../game/rating';
import type { DisplayProfile } from '../hooks/useProfile';
import type { Strings } from '../i18n/strings';
import type { OnlineSession } from '../online/session';
import type { HistoryOpponent } from '../hooks/matchHistory';
import { CPU_AVATAR, OPPONENT_AVATAR, TEMPLATES } from '../ui/avatars';

export interface PlayerCard {
  avatar: string;
  name: string;
  /** 名前の下の小さな文字（「あなた」「つよい」など） */
  sub: string;
  /** 分からなければ null */
  rating: number | null;
  /** フレンドコード（オンラインの相手がサインインしていて送ってきたときだけ。対戦中のフレンド申請に使う） */
  code?: string | null;
}

export function myCard(profile: DisplayProfile | null, t: Strings): PlayerCard {
  return {
    avatar: profile?.avatar ?? TEMPLATES[0],
    name: profile?.nickname ?? t.game.you,
    sub: t.game.you,
    rating: profile?.rating ?? null,
  };
}

export function opponentCard(cpu: Difficulty | null, session: OnlineSession | null, t: Strings): PlayerCard {
  if (cpu) {
    return { avatar: CPU_AVATAR, name: t.result.cpuName, sub: t.result.cpuLevel(cpu), rating: CPU_RATINGS[cpu] };
  }
  const p = session?.opponentProfile ?? null;
  return {
    avatar: p?.a ?? OPPONENT_AVATAR,
    name: p?.n ?? t.result.onlineOpponent,
    sub: p ? t.result.onlineOpponent : '',
    rating: session ? session.opponentRating : null,
    code: p?.f ?? null,
  };
}

/** 対戦履歴の相手（matchHistory.ts）の見せ方 */
export function historyCard(opponent: HistoryOpponent, t: Strings): PlayerCard {
  if (opponent.kind === 'cpu') {
    return {
      avatar: CPU_AVATAR,
      name: t.result.cpuName,
      sub: t.result.cpuLevel(opponent.level),
      rating: CPU_RATINGS[opponent.level],
    };
  }
  return {
    avatar: opponent.avatar ?? OPPONENT_AVATAR,
    name: opponent.name ?? t.result.onlineOpponent,
    sub: opponent.name ? t.result.onlineOpponent : '',
    rating: opponent.rating ?? null,
  };
}

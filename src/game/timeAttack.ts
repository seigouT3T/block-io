/**
 * 3分チャレンジ（ひとりで遊ぶモード）。
 *
 * 3分のあいだに、消したブロックの数を競う。消える決まりは対戦と同じ（縦か横に CONFIG.CLEAR_RUN 個以上並んだら消える）。
 * 置き方と手札の配り方はエンジン（engine.placePiece）そのまま。時間を数えるのは useGame。
 * 時間切れの前に置けなくなったら、そこで終わり（それまでに消した数が記録）。
 * React Native を import しない。
 */
import { CONFIG } from './config';
import { createGame, type GameState } from './engine';

/** 持ち時間（ミリ秒） */
export const TIME_ATTACK_MS = 180_000;

export function createTimeAttackState(seed: number): GameState {
  return createGame({ seed, playerCount: 1, handSize: CONFIG.SOLO.HAND_SIZE, clearRun: CONFIG.CLEAR_RUN });
}

/** 時間切れで終える（勝ち負けは無い） */
export function endTimeAttack(state: GameState): void {
  if (state.finished) return;
  state.finished = true;
  state.winner = null;
  state.loser = null;
  state.reason = 'timeUp';
  state.stuckHand = [];
}

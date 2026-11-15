/**
 * Game Center（サインイン・ランキング）。サーバーを持たずに、全世界のランキングを出すために使う。
 *
 * ランキングは App Store Connect で作った1つ（ID: tiledown.rating、高い順）。スコアにはレートをそのまま送る
 * （端末で計算した自己申告の値。Game Center 側で、おかしな値の人を外せる）。
 *
 * 状態はここに1つだけ持ち、画面は useGameCenter で読む。
 *   unavailable … Game Center のモジュールが無いビルド（Expo Go・これを足す前のビルド・Android）
 *   loading     … サインインの結果を待っている
 *   signedOut   … サインインしていない（断った・設定でオフ）。iOS はもう一度サインインの画面を出せないので、設定アプリへ案内する
 *   ready       … サインイン済み。ランキングを読める
 * 開発中（__DEV__）でモジュールが無いときは、見本のランキングで見た目を確かめられるようにする（preview）。
 *
 * ここは React を使わない（ゲームの処理 useGame からもスコアを送るため）。
 */
import { Platform } from 'react-native';

import GameCenter, { type GameCenterBoard } from '../../modules/gamecenter';

export const LEADERBOARD_ID = 'tiledown.rating';
/** モード選択の欄に出す上位の人数 */
export const TOP_COUNT = 5;

export type GameCenterStatus = 'unavailable' | 'loading' | 'signedOut' | 'ready';

export interface GameCenterState {
  status: GameCenterStatus;
  /** 開発中の見本（モジュールが無いとき） */
  preview: boolean;
  board: GameCenterBoard | null;
}

const native = Platform.OS === 'ios' ? GameCenter : null;

let state: GameCenterState = {
  status: native ? 'loading' : 'unavailable',
  preview: !native && __DEV__,
  board: null,
};
const listeners = new Set<(s: GameCenterState) => void>();
let started = false;

function set(next: Partial<GameCenterState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l(state));
}

export function getGameCenter(): GameCenterState {
  return state;
}

export function subscribeGameCenter(listener: (s: GameCenterState) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 見本のランキング（開発中にモジュールが無いとき） */
function previewBoard(myRating: number): GameCenterBoard {
  const people: [string, number][] = [['Haruki_88', 3120], ['tile_master', 2740], ['Nagi', 2310], ['mocha', 1880], ['Sora.K', 1460]];
  return {
    total: 4210,
    me: { rank: 128, score: myRating, name: 'あなた', playerId: 'me', photo: null },
    entries: people.map(([name, score], i) => ({ rank: i + 1, score, name, playerId: `p${i}`, photo: null })),
  };
}

/** サインインして（1回だけ）、今のレートを送り、ランキングを読む */
export async function startGameCenter(myRating: number): Promise<void> {
  if (!native) {
    if (state.preview) set({ board: previewBoard(myRating) });
    return;
  }
  if (!started) {
    started = true;
    try {
      const auth = await native.authenticate();
      set({ status: auth.authenticated ? 'ready' : 'signedOut' });
    } catch {
      set({ status: 'signedOut' });
    }
  }
  if (state.status !== 'ready') return;
  await submitRating(myRating);
  await refreshBoard();
}

/** レートをランキングに送る（サインインしていなければ何もしない） */
export async function submitRating(rating: number): Promise<void> {
  if (!native || state.status !== 'ready') return;
  try {
    await native.submitScore(LEADERBOARD_ID, Math.max(0, Math.round(rating)));
  } catch {
    // 送れなくても遊ぶのには困らない（次の対局のあとにまた送る）
  }
}

/** ランキングを読み直す */
export async function refreshBoard(): Promise<void> {
  if (!native || state.status !== 'ready') return;
  try {
    set({ board: await native.loadTop(LEADERBOARD_ID, TOP_COUNT) });
  } catch {
    // 読めなければ前のままにする
  }
}

/** Game Center のランキングの画面を開く */
export function openLeaderboard(): void {
  if (!native || state.status !== 'ready') return;
  native.showLeaderboard(LEADERBOARD_ID).catch(() => {});
}

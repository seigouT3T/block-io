/**
 * Game Center（GameKit）のネイティブモジュール（iOSのみ）。中身は modules/gamecenter/ios/GameCenterModule.swift。
 *
 * Expo Go・Android・Web と、これを足す前のビルド（JS だけが EAS Update で新しくなったもの）にはモジュールが無いので null。
 * 呼び出し側（src/gamecenter/gameCenter.ts）は null のとき「Game Center は使えない」として扱う。
 */
import { requireOptionalNativeModule, type NativeModule } from 'expo';

export interface GameCenterEntry {
  rank: number;
  score: number;
  name: string;
  playerId: string;
  /** 小さな写真（data:image/png;base64,...）。無ければ null */
  photo: string | null;
}

export interface GameCenterBoard {
  /** ランキングに載っている人数 */
  total: number;
  /** 自分（まだスコアを送っていなければ null） */
  me: GameCenterEntry | null;
  /** 上位の人（1位から） */
  entries: GameCenterEntry[];
}

export interface GameCenterAuth {
  authenticated: boolean;
  playerId: string | null;
  displayName: string | null;
  error: string | null;
}

declare class GameCenterModule extends NativeModule<Record<string, never>> {
  isAuthenticated(): boolean;
  /** サインインする（まだなら iOS のサインインの画面を出す） */
  authenticate(): Promise<GameCenterAuth>;
  /** ランキングにスコアを送る */
  submitScore(leaderboardId: string, score: number): Promise<void>;
  /** 全世界の上位 count 人（1〜50）と、自分の順位・参加人数を読む */
  loadTop(leaderboardId: string, count: number): Promise<GameCenterBoard>;
  /** Game Center のランキングの画面を開く */
  showLeaderboard(leaderboardId: string): Promise<void>;
}

export default requireOptionalNativeModule<GameCenterModule>('GameCenter');

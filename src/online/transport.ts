/**
 * マッチングと対局が使う通信の窓口。
 *
 * 実体は EOS（Epic Online Services）の Lobby と P2P（src/online/eosTransport.ts）。
 * ここを差し替えられるようにしてあるのは、
 *   ・Node のテストで、偽の通信（tests/fakeTransport.ts）を使って総当たりで確かめるため
 *   ・Expo Go など EOS が入っていない環境でも、同じコードがそのまま動く（使えないと分かる）ため
 *
 * React Native に依存しない。
 */

export interface LobbyInfo {
  id: string;
  ownerId: string;
}

export type Unsubscribe = () => void;

/**
 * 待ち合わせの部屋の種類。同じ種類の部屋どうししか見つけ合わない
 *   rank … ランクマッチ（レートが動く） / free … フリーマッチ（レートは動かない）
 *   friend-1234 … フレンドマッチ（4桁の番号を知っている人だけが入れる）
 */
export type RoomKind = 'rank' | 'free' | `friend-${string}`;

/** フレンドマッチの部屋の種類 */
export const friendRoom = (code: string): RoomKind => `friend-${code}`;

/** onMemberLeft の userId がこれのときは、誰が抜けたかではなく部屋そのものが閉じた */
export const LOBBY_CLOSED = '*';

export interface MatchTransport {
  /** ログインして、自分の利用者ID（EOS の ProductUserId）を返す。2回目以降は同じIDを返す */
  login(): Promise<string>;

  /**
   * 空きのある、同じ版・同じ種類の部屋を探す。
   * ratingRange を渡すと、部屋に付いたレートがその範囲（両端を含む）のものだけ。対応していない通信では範囲は見ない
   */
  searchLobbies(room: RoomKind, ratingRange?: { min: number; max: number }): Promise<LobbyInfo[]>;
  /** その種類の2人部屋を作って、その部屋のIDを返す。rating を渡すと部屋にレートを付ける */
  createLobby(room: RoomKind, rating?: number): Promise<string>;
  /** 部屋に入る。満員・解散済みなら失敗する（reject） */
  joinLobby(lobbyId: string): Promise<void>;
  /** 部屋を出る。自分が部屋主なら部屋ごと閉じる */
  leaveLobby(lobbyId: string): Promise<void>;

  /** 相手に送る。届く順番は送った順（EOS の ReliableOrdered） */
  send(peerId: string, data: string): void;
  /**
   * 届かなくても、順番が入れ替わってもよいものを送る（ドラッグ中の位置など、新しいものだけ使うもの）。
   * send の後ろに並ばない別の通り道。使えない通信（古いビルドなど）では無い
   */
  sendUnreliable?: (peerId: string, data: string) => void;

  onPacket(cb: (peerId: string, data: string) => void): Unsubscribe;
  /** 自分のいる部屋に誰かが入った */
  onMemberJoined(cb: (lobbyId: string, userId: string) => void): Unsubscribe;
  /** 自分のいる部屋から誰かが抜けた（userId は抜けた人）。部屋が閉じたときは userId が LOBBY_CLOSED */
  onMemberLeft(cb: (lobbyId: string, userId: string) => void): Unsubscribe;
}

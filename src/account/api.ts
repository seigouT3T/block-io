/**
 * アカウントの API（サーバーは ../web_task_02 の routes/api.js）。
 *
 * サーバーの場所はビルド時の環境変数 EXPO_PUBLIC_API_URL（例: https://blockio.example.com）。
 * 入れずにビルドしたときは API_URL が null になり、ログインの入口そのものを出さない。
 *
 * React Native を import しない（Node のテストからも使う）。
 */

export interface Profile {
  nickname: string;
  /** アイコン。9×9 のブロックを81文字で表したもの（src/ui/avatars.ts） */
  avatar: string;
  rating: number;
  wins: number;
  losses: number;
}

/** フレンドやフレンド申請の相手。code はフレンドコード（相手を指すのはこれだけ） */
export interface Friend {
  code: string;
  nickname: string;
  avatar: string;
  rating: number;
}

export interface FriendsOverview {
  /** 自分のフレンドコード */
  code: string;
  /** 新しくやり取りした順。unread は相手から届いて読んでいない数 */
  friends: (Friend & { unread: number })[];
  /** 届いた申請 */
  incoming: Friend[];
  /** 出した申請 */
  outgoing: Friend[];
}

/** text は自由入力、stamp はスタンプの番号（src/social/stamps.ts）、invite はフレンドマッチの部屋番号 */
export type MessageKind = 'text' | 'stamp' | 'invite';

export interface ChatMessage {
  id: number;
  mine: boolean;
  kind: MessageKind;
  body: string;
  /** 送った時刻（ISO 8601） */
  at: string;
}

export type ReportReason = 'abuse' | 'sexual' | 'spam' | 'other';

/** ランキングの1行。me は自分か */
export interface RankEntry {
  rank: number;
  nickname: string;
  avatar: string;
  rating: number;
  me: boolean;
}

export interface Ranking {
  top: RankEntry[];
  /** 自分の順位（ログインしていて、1局以上遊んでいれば） */
  me: RankEntry | null;
  /** 載っている人の数（1局以上遊んだ人） */
  players: number;
}

export interface RatingResult {
  profile: Profile;
  change: { before: number; after: number };
}

/** サーバーが返すエラーのコード。文言は src/i18n が作る */
export type ApiErrorCode =
  | 'unauthorized'
  | 'appleRejected'
  | 'badNickname'
  | 'badAvatar'
  | 'badResult'
  | 'tooManyRequests'
  | 'friendNotFound'
  | 'friendSelf'
  | 'alreadyFriends'
  | 'tooManyFriends'
  | 'badMessage'
  | 'ngWord'
  | 'noLinks'
  | 'badReport'
  | 'server'
  | 'network';

// Node の型ストリッピング（テスト）でも読めるように、引数プロパティは使わない
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  constructor(code: ApiErrorCode, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const rawUrl = process.env.EXPO_PUBLIC_API_URL;
export const API_URL: string | null = rawUrl ? rawUrl.replace(/\/+$/, '') : null;

export interface AppleSignIn {
  identityToken: string;
  authorizationCode: string | null;
  /** Apple には SHA-256 したものを渡し、サーバーには元の値を送る */
  rawNonce: string;
}

const enc = encodeURIComponent;

export function createApi(baseUrl: string, fetchImpl: typeof fetch = fetch) {
  async function call<T>(method: string, path: string, token: string | null, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}/api${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError('network', 0);
    }
    if (res.status === 204) return undefined as T;
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      // 本文が JSON でない（途中の中継が返したエラーなど）
    }
    if (!res.ok) {
      const code = (data as { error?: string } | null)?.error;
      const known: ApiErrorCode[] = [
        'unauthorized', 'appleRejected', 'badNickname', 'badAvatar', 'badResult', 'tooManyRequests',
        'friendNotFound', 'friendSelf', 'alreadyFriends', 'tooManyFriends', 'badMessage', 'ngWord', 'noLinks', 'badReport',
      ];
      throw new ApiError(known.includes(code as ApiErrorCode) ? (code as ApiErrorCode) : 'server', res.status);
    }
    return data as T;
  }

  return {
    signIn: (apple: AppleSignIn) =>
      // created は、このサインインで新しくアカウントができたとき true
      call<{ token: string; profile: Profile; created?: boolean }>('POST', '/apple/signin', null, apple),
    me: (token: string) => call<{ profile: Profile }>('GET', '/me', token).then((r) => r.profile),
    updateProfile: (token: string, changes: { nickname?: string; avatar?: string }) =>
      call<{ profile: Profile }>('PATCH', '/me', token, changes).then((r) => r.profile),
    reportResult: (token: string, result: { won: boolean; opponentRating: number }) =>
      call<RatingResult>('POST', '/me/results', token, result),
    signOut: (token: string) => call<void>('POST', '/signout', token),
    deleteAccount: (token: string) => call<void>('DELETE', '/me', token),

    /** ランキング。token があれば自分の順位も返る（無くても見られる）。query でニックネームを検索 */
    ranking: (token: string | null, limit = 50, query = '') =>
      call<Ranking>('GET', `/ranking?limit=${limit}${query.trim() ? `&q=${enc(query.trim())}` : ''}`, token),

    /* ---------------------------------------------- フレンドとチャット */
    friends: (token: string) => call<FriendsOverview>('GET', '/friends', token),
    requestFriend: (token: string, code: string) =>
      call<{ status: 'requested' | 'friends' }>('POST', '/friends/requests', token, { code }).then((r) => r.status),
    acceptFriend: (token: string, code: string) => call<void>('POST', `/friends/${enc(code)}/accept`, token),
    declineFriend: (token: string, code: string) => call<void>('POST', `/friends/${enc(code)}/decline`, token),
    removeFriend: (token: string, code: string) => call<void>('DELETE', `/friends/${enc(code)}`, token),
    messages: (token: string, code: string, after = 0) =>
      call<{ messages: ChatMessage[]; friend: Friend }>(
        'GET', `/friends/${enc(code)}/messages${after > 0 ? `?after=${after}` : ''}`, token
      ),
    sendMessage: (token: string, code: string, message: { kind: MessageKind; body: string }) =>
      call<{ message: ChatMessage }>('POST', `/friends/${enc(code)}/messages`, token, message).then((r) => r.message),
    blocks: (token: string) => call<{ blocks: Friend[] }>('GET', '/blocks', token).then((r) => r.blocks),
    block: (token: string, code: string) => call<void>('POST', '/blocks', token, { code }),
    unblock: (token: string, code: string) => call<void>('DELETE', `/blocks/${enc(code)}`, token),
    report: (token: string, report: { code: string; reason: ReportReason; messageId?: number }) =>
      call<void>('POST', '/reports', token, report),
  };
}

export type Api = ReturnType<typeof createApi>;

/** ニックネームの長さの上限（サーバーの NICKNAME_MAX と同じ） */
export const NICKNAME_MAX = 12;

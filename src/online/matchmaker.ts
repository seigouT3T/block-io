/**
 * 相手を探す。見つからなければ時間切れを返す（呼び出し側がボット対戦に切り替える）。
 *
 * サーバーを持たないので、EOS のロビー（2人部屋）を待ち合わせ場所に使う。
 *
 *   1. 空きのある部屋を探して、あれば入る（参加した側＝席1）
 *        入ったら部屋主に hello を送り続け、start（対局の種）が返ってきたら決まり
 *   2. 無ければ自分で部屋を作って待つ（部屋主＝席0）
 *        hello が届いたら種を決めて start を返し、その時点で決まり
 *   3. 待っている間も一定間隔で探し直す
 *        2人が同時に部屋を作ると、互いに相手の部屋を見つけて入れ違うおそれがある。
 *        部屋IDの小さいほうへ寄せる（大きいほうの部屋主が自分の部屋を閉じて入る）と決めて、
 *        どちらか一方だけが動くようにしている
 *
 * 時間切れの直前に部屋へ入れた場合は、start を待つぶんだけ少し延ばす
 * （入れたのに捨てると、相手側だけが対局を始めてしまうため）。
 *
 * ランクマッチでは、レートの近い相手から当たるようにする。作る部屋に自分のレートを付け、
 * 探すときはレートの範囲で絞る。範囲は探している時間に合わせて広げていき（RATING_WINDOWS）、
 * 最後は誰とでも当たる（人が少ないうちに、待ち時間を延ばさないため）。
 *
 * React Native に依存しない。
 */
import { randomSeed } from '../game/rng';
import { decode, encode, type WireProfile } from './protocol';
import { createSession, type OnlineSession, type SessionOptions } from './session';
import { LOBBY_CLOSED, type LobbyInfo, type MatchTransport, type RoomKind, type Unsubscribe } from './transport';

export type MatchResult =
  | { kind: 'matched'; session: OnlineSession }
  /** 時間内に相手が見つからなかった */
  | { kind: 'timeout' }
  /** ログインできなかった（通信できない・設定が無いなど） */
  | { kind: 'failed'; error: unknown }
  | { kind: 'cancelled' };

export interface MatchOptions {
  /** どの種類の部屋で待ち合わせるか（標準はランクマッチ） */
  room?: RoomKind;
  /**
   * auto … 部屋があれば入り、無ければ作る（ランクマッチ・フリーマッチ）
   * host … 自分の部屋を作って待つだけ / join … ある部屋に入るだけ（フレンドマッチ）
   */
  role?: 'auto' | 'host' | 'join';
  /** 探す時間。過ぎたらボット対戦に切り替える */
  timeoutMs?: number;
  /** 部屋を作って待っている間に、探し直す間隔 */
  researchMs?: number;
  /** 部屋に入ったあと、hello を送り直す間隔 */
  helloMs?: number;
  /** 部屋に入ったのに start が来ないとき、あきらめて探し直すまでの時間 */
  joinStaleMs?: number;
  signal?: AbortSignal;
  /** 自分のレート。相手に送り、相手のレートを受け取る（対局後のレートの計算に使う） */
  rating?: number;
  /** ランクマッチのレートの範囲の広げ方（テスト用に短くできる）。無ければ RATING_WINDOWS */
  ratingWindows?: readonly { untilMs: number; spread: number }[];
  /** 自分のプロフィール。相手に送り、相手のものを受け取る（対戦前と結果の画面で見せる） */
  profile?: WireProfile;
  makeSeed?: () => number;
  session?: SessionOptions;
}

export const MATCH_TIMEOUT_MS = 20_000;

/**
 * ランクマッチで、探し始めてからの時間ごとのレートの範囲（自分のレート ± spread）。
 * 最後の段を過ぎたら、範囲なしで探す
 */
export const RATING_WINDOWS: readonly { untilMs: number; spread: number }[] = [
  { untilMs: 5_000, spread: 200 },
  { untilMs: 10_000, spread: 500 },
  { untilMs: 15_000, spread: 1_000 },
];

/** いま探すレートの範囲。範囲なしで探すときは undefined */
export function ratingRangeAt(
  rating: number | undefined,
  elapsedMs: number,
  windows: readonly { untilMs: number; spread: number }[] = RATING_WINDOWS
): { min: number; max: number } | undefined {
  if (rating === undefined) return undefined;
  const w = windows.find((x) => elapsedMs < x.untilMs);
  return w ? { min: Math.max(0, rating - w.spread), max: rating + w.spread } : undefined;
}

export async function findMatch(
  transport: MatchTransport,
  options: MatchOptions = {}
): Promise<MatchResult> {
  const timeoutMs = options.timeoutMs ?? MATCH_TIMEOUT_MS;
  const researchMs = options.researchMs ?? 3000;
  const helloMs = options.helloMs ?? 700;
  const joinStaleMs = options.joinStaleMs ?? 5000;
  const makeSeed = options.makeSeed ?? randomSeed;
  const room = options.room ?? 'rank';
  const role = options.role ?? 'auto';
  const { signal } = options;

  const startedAt = Date.now();
  const deadline = startedAt + timeoutMs;
  // レートで絞るのはランクマッチだけ（フリーマッチ・フレンドマッチは誰とでも）
  const matchRating = room === 'rank' ? options.rating : undefined;
  if (signal?.aborted) return { kind: 'cancelled' };

  let myId: string;
  try {
    myId = await transport.login();
  } catch (error) {
    return { kind: 'failed', error };
  }
  if (signal?.aborted) return { kind: 'cancelled' };
  if (Date.now() >= deadline) return { kind: 'timeout' };

  return new Promise<MatchResult>((resolve) => {
    let done = false;
    /** 自分が部屋主として待っている部屋 */
    let ownLobby: string | null = null;
    /** 参加して start を待っている部屋 */
    let joined: { lobbyId: string; hostId: string; at: number } | null = null;
    /** 入ったが start が返ってこなかった部屋。落ちた部屋主の部屋が残っていることがあるので、二度と選ばない */
    const deadLobbies = new Set<string>();

    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (fn: () => void, ms: number) => {
      const id = setTimeout(() => { timers.delete(id); fn(); }, Math.max(0, ms));
      timers.add(id);
    };
    let helloTimer: ReturnType<typeof setInterval> | null = null;
    const stopHello = () => {
      if (helloTimer !== null) clearInterval(helloTimer);
      helloTimer = null;
    };
    const leave = (lobbyId: string) => { void transport.leaveLobby(lobbyId).catch(() => {}); };

    const subs: Unsubscribe[] = [];

    /** 決着。対局に使う部屋（keep）以外は出る */
    const finish = (result: MatchResult, keep: string | null = null) => {
      if (done) return;
      done = true;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      stopHello();
      for (const off of subs) off();
      signal?.removeEventListener('abort', onAbort);
      if (ownLobby && ownLobby !== keep) leave(ownLobby);
      if (joined && joined.lobbyId !== keep) leave(joined.lobbyId);
      resolve(result);
    };

    const onAbort = () => finish({ kind: 'cancelled' });
    signal?.addEventListener('abort', onAbort);

    /** 対局を始める。部屋のやり取りを受け持つ購読を、マッチングの購読より先に張る */
    const matched = (
      lobbyId: string, peerId: string, mySeat: 0 | 1, seed: number,
      opponentRating?: number, opponentProfile?: WireProfile,
    ) => {
      const session = createSession(
        { transport, lobbyId, peerId, mySeat, seed, opponentRating, opponentProfile: opponentProfile ?? null },
        options.session
      );
      finish({ kind: 'matched', session }, lobbyId);
    };

    subs.push(
      transport.onPacket((from, data) => {
        if (done) return;
        const message = decode(data);
        if (!message) return;

        if (message.t === 'hello' && ownLobby) {
          const seed = makeSeed() >>> 0;
          transport.send(from, encode({ t: 'start', seed, r: options.rating, p: options.profile }));
          matched(ownLobby, from, 0, seed, message.r, message.p);
          return;
        }
        if (message.t === 'start' && joined && from === joined.hostId) {
          matched(joined.lobbyId, from, 1, message.seed, message.r, message.p);
        }
      }),
      transport.onMemberLeft((lobbyId, userId) => {
        if (done || !joined || lobbyId !== joined.lobbyId) return;
        if (userId !== joined.hostId && userId !== LOBBY_CLOSED) return;
        // 入った部屋の主がいなくなった。探し直す
        abandonJoin();
        later(step, 0);
      })
    );

    const abandonJoin = () => {
      if (!joined) return;
      stopHello();
      leave(joined.lobbyId);
      joined = null;
    };

    /* ------------------------------------------------ 時間切れ */

    const onDeadline = () => {
      if (done) return;
      // 部屋に入って start を待っている最中なら、そのぶんだけ待つ
      if (joined) {
        const until = joined.at + joinStaleMs;
        if (until > Date.now()) {
          later(() => finish({ kind: 'timeout' }), until - Date.now());
          return;
        }
      }
      finish({ kind: 'timeout' });
    };
    later(onDeadline, deadline - Date.now());

    /* ------------------------------------------------ 探す・入る・作る */

    let stepping = false;

    const tryJoin = async (lobby: LobbyInfo): Promise<boolean> => {
      try {
        await transport.joinLobby(lobby.id);
      } catch {
        return false;   // 満員・解散済み。次の候補へ
      }
      if (done) { leave(lobby.id); return true; }

      // 自分の部屋は閉じる（入れ違いを防ぐ）
      if (ownLobby) { leave(ownLobby); ownLobby = null; }

      const entry = { lobbyId: lobby.id, hostId: lobby.ownerId, at: Date.now() };
      joined = entry;
      const sayHello = () => transport.send(entry.hostId, encode({ t: 'hello', r: options.rating, p: options.profile }));
      sayHello();
      helloTimer = setInterval(sayHello, helloMs);

      // start が来ないまま時間が過ぎたら、その部屋はあきらめる
      later(() => {
        if (done || joined !== entry) return;
        deadLobbies.add(entry.lobbyId);
        abandonJoin();
        step();
      }, joinStaleMs);
      return true;
    };

    const step = async () => {
      if (done || joined || stepping) return;
      stepping = true;
      try {
        let lobbies: LobbyInfo[] = [];
        try {
          // 部屋を作って待つだけのときは、探さない
          if (role !== 'host') {
            lobbies = await transport.searchLobbies(
              room,
              ratingRangeAt(matchRating, Date.now() - startedAt, options.ratingWindows)
            );
          }
        } catch {
          // 一時的な失敗とみなして、次の探し直しに任せる
        }
        if (done || joined) return;

        const candidates = lobbies
          .filter((l) => l.ownerId !== myId && l.id !== ownLobby && !deadLobbies.has(l.id))
          // 部屋を持っているなら、自分より小さいIDの部屋にだけ移る
          .filter((l) => ownLobby === null || l.id < ownLobby)
          .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

        for (const lobby of candidates) {
          if (done || joined) return;
          if (await tryJoin(lobby)) return;
        }

        if (!ownLobby && role !== 'join') {
          try {
            const id = await transport.createLobby(room, matchRating);
            if (done) { leave(id); return; }
            if (joined) { leave(id); return; }
            ownLobby = id;
          } catch {
            // 作れなかった。次の探し直しで作り直す
          }
        }
      } finally {
        stepping = false;
      }
      if (!done && !joined) later(step, researchMs);
    };

    void step();
  });
}

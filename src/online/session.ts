/**
 * マッチした相手との対局中のやり取り。
 *
 * 送る・受け取る・相手がいなくなったことに気づく、の3つだけを受け持つ。
 * 受け取った手をどう盤面に反映するかは src/hooks/useGame.ts 側。
 *
 * 相手がいなくなったことは2通りで気づく。
 *   ・EOS のロビーから相手が抜けた（アプリを閉じた・部屋を出た）
 *   ・一定時間なにも届かない（電波が切れた・アプリが裏に回って止まった）
 * どちらも 'disconnected' として1回だけ知らせる。
 *
 * React Native に依存しない。
 */
import { RATING_START } from '../game/rating';
import { decode, encode, type Message, type WireProfile } from './protocol';
import { LOBBY_CLOSED, type MatchTransport, type Unsubscribe } from './transport';

export type SessionEvent =
  | { type: 'message'; message: Message }
  | { type: 'disconnected' };

export interface OnlineSession {
  /** エンジン上の自分の席（部屋主が0、参加した側が1） */
  readonly mySeat: 0 | 1;
  readonly seed: number;
  /** 相手のレート（マッチしたときに受け取る。送ってこなければ初期値） */
  readonly opponentRating: number;
  /** 相手のプロフィール（送ってこなかった・おかしな値なら null） */
  readonly opponentProfile: WireProfile | null;
  send(message: Message): void;
  /**
   * 届かなくてもよいもの（ドラッグ中の位置）を送る。置いた手とは別の通り道で、後ろに並ばせない。
   * 通信が対応していなければ何もしない（canSendLatest が false）
   */
  sendLatest(message: Message): void;
  readonly canSendLatest: boolean;
  /** 届いたもの・切断を受け取る。受け取り手がつく前に届いた分は、ついた時点でまとめて渡す */
  subscribe(handler: (event: SessionEvent) => void): Unsubscribe;
  /** 対局を終えて部屋を出る。何度呼んでもよい */
  close(): void;
}

export interface SessionOptions {
  /** 生存確認を送る間隔 */
  pingMs?: number;
  /** これだけ何も届かなければ切断とみなす */
  silenceMs?: number;
}

export interface SessionParams {
  transport: MatchTransport;
  lobbyId: string;
  peerId: string;
  mySeat: 0 | 1;
  seed: number;
  opponentRating?: number;
  opponentProfile?: WireProfile | null;
}

export function createSession(params: SessionParams, options: SessionOptions = {}): OnlineSession {
  const { transport, lobbyId, peerId, mySeat, seed } = params;
  const opponentRating = params.opponentRating ?? RATING_START;
  const opponentProfile = params.opponentProfile ?? null;
  const pingMs = options.pingMs ?? 2000;
  const silenceMs = options.silenceMs ?? 12000;

  let handler: ((event: SessionEvent) => void) | null = null;
  const queue: SessionEvent[] = [];
  let closed = false;
  let disconnected = false;
  let lastHeard = Date.now();
  // ドラッグの位置は順番が入れ替わって届くことがあるので、手番ごとに一番新しい通し番号だけ使う
  let lastDrag = { n: -1, s: -1 };

  const emit = (event: SessionEvent) => {
    if (closed) return;
    if (handler) handler(event);
    else queue.push(event);
  };

  const lose = () => {
    if (disconnected) return;
    disconnected = true;
    emit({ type: 'disconnected' });
  };

  const subs: Unsubscribe[] = [
    transport.onPacket((from, data) => {
      if (from !== peerId) return;
      lastHeard = Date.now();
      const message = decode(data);
      // ping は届いたこと自体が用件。hello/start はマッチング時の名残（再送の重複）なので捨てる
      if (!message || message.t === 'ping' || message.t === 'hello' || message.t === 'start') return;
      if (message.t === 'drag') {
        // 古い手番・古い通し番号のものは捨てる（新しいものだけ使う）
        if (message.n < lastDrag.n || (message.n === lastDrag.n && message.s <= lastDrag.s)) return;
        lastDrag = { n: message.n, s: message.s };
      }
      emit({ type: 'message', message });
    }),
    transport.onMemberLeft((lobby, user) => {
      if (lobby === lobbyId && (user === peerId || user === LOBBY_CLOSED)) lose();
    }),
  ];

  const pinger = setInterval(() => {
    if (closed) return;
    transport.send(peerId, encode({ t: 'ping' }));
    if (Date.now() - lastHeard > silenceMs) lose();
  }, pingMs);

  return {
    mySeat,
    seed,
    opponentRating,
    opponentProfile,
    send(message) {
      if (closed) return;
      transport.send(peerId, encode(message));
    },
    canSendLatest: transport.sendUnreliable !== undefined,
    sendLatest(message) {
      if (closed || !transport.sendUnreliable) return;
      transport.sendUnreliable(peerId, encode(message));
    },
    subscribe(next) {
      handler = next;
      while (queue.length > 0 && handler === next) next(queue.shift()!);
      return () => {
        if (handler === next) handler = null;
      };
    },
    close() {
      if (closed) return;
      closed = true;
      clearInterval(pinger);
      for (const off of subs) off();
      void transport.leaveLobby(lobbyId).catch(() => {});
    },
  };
}

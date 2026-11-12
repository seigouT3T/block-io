/**
 * src/online/transport.ts の窓口を、EOS のネイティブモジュール（modules/eos）でつなぐ。
 *
 * EOS が使えない環境（Expo Go・Android・認証情報を入れていないビルド）では
 * getOnlineTransport() が null を返し、呼び出し側は「プレイ」で直接ボット対戦を始める。
 * 20秒待たせてから「つながらなかった」と言うより、最初から出さないほうがよい。
 *
 * このファイルだけはネイティブモジュールを import するので、Node のテストからは読まない。
 */
import Eos from '../../modules/eos';
import { PROTOCOL_VERSION } from './protocol';
import type { MatchTransport, RoomKind } from './transport';

/**
 * ロビーに付ける属性。版が違うアプリどうし・部屋の種類が違うものどうしは、そもそも見つけ合わない
 * （ランクマッチの値は以前の版と同じ `rank-v1` の形）
 */
const LOBBY_KEY = 'BLOCKIO';
const lobbyValue = (room: RoomKind) => `${room}-v${PROTOCOL_VERSION}`;

let cached: MatchTransport | null | undefined;

export function getOnlineTransport(): MatchTransport | null {
  if (cached !== undefined) return cached;
  cached = Eos && Eos.isConfigured() ? createEosTransport(Eos) : null;
  return cached;
}

function createEosTransport(eos: NonNullable<typeof Eos>): MatchTransport {
  let loginPromise: Promise<string> | null = null;

  return {
    login() {
      // 1回ログインしたら使い回す。失敗したときは次に押したときにやり直す
      if (!loginPromise) {
        loginPromise = eos.login().catch((e: unknown) => {
          loginPromise = null;
          throw e;
        });
      }
      return loginPromise;
    },
    // レートの範囲で探す・レートを付けて作るのは、それを足したビルドだけ（古いビルドでは今までどおり）
    searchLobbies: (room, range) =>
      range && eos.searchLobbiesInRange
        ? eos.searchLobbiesInRange(LOBBY_KEY, lobbyValue(room), 10, Math.max(0, Math.floor(range.min)), Math.floor(range.max))
        : eos.searchLobbies(LOBBY_KEY, lobbyValue(room), 10),
    createLobby: (room, rating) =>
      rating !== undefined && eos.createLobbyWithRating
        ? eos.createLobbyWithRating(LOBBY_KEY, lobbyValue(room), 2, Math.max(0, Math.round(rating)))
        : eos.createLobby(LOBBY_KEY, lobbyValue(room), 2),
    joinLobby: (id) => eos.joinLobby(id),
    leaveLobby: (id) => eos.leaveLobby(id),
    send: (peerId, data) => eos.send(peerId, data),
    // これを足す前のネイティブには無い（JS だけ新しく届いたとき）。無ければドラッグの位置は送らない
    sendUnreliable: eos.sendUnreliable ? (peerId, data) => eos.sendUnreliable?.(peerId, data) : undefined,
    onPacket(cb) {
      const sub = eos.addListener('onPacket', (e) => cb(e.peerId, e.data));
      return () => sub.remove();
    },
    onMemberJoined(cb) {
      const sub = eos.addListener('onMemberJoined', (e) => cb(e.lobbyId, e.userId));
      return () => sub.remove();
    },
    onMemberLeft(cb) {
      const sub = eos.addListener('onMemberLeft', (e) => cb(e.lobbyId, e.userId));
      return () => sub.remove();
    },
  };
}

/**
 * フレンドマッチの画面を確かめるための、何もしない通信（開発中だけ）。
 *
 * Expo Go には EOS が入らないので、フレンドマッチの画面を開けない。開発中（__DEV__）だけ、これでつないで
 * 「部屋を作る（番号が出て待つ）」「番号で入る（見つからない）」の画面を見られるようにする。
 * 相手は来ないので、対局にはならない。公開ビルドでは使わない（App.tsx が切り替える）。
 * React Native を import しない。
 */
import type { MatchTransport } from './transport';

export function createPreviewTransport(): MatchTransport {
  let next = 1;
  const wait = <T,>(value: T) => new Promise<T>((r) => setTimeout(() => r(value), 300));
  return {
    login: () => wait('preview-user'),
    searchLobbies: () => wait([]),
    createLobby: () => wait(`preview-lobby-${next++}`),
    joinLobby: () => Promise.reject(new Error('preview')),
    leaveLobby: () => Promise.resolve(),
    send: () => {},
    onPacket: () => () => {},
    onMemberJoined: () => () => {},
    onMemberLeft: () => () => {},
  };
}

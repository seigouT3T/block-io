/**
 * フレンドマッチの部屋番号（4桁）。
 *
 * 部屋を作る側がまだ使われていない番号を選んで見せ、相手はその番号を入れて入る。
 * 待ち合わせそのものは matchmaker の findMatch（role: 'host' / 'join'）。
 * React Native に依存しない。
 */
import { friendRoom, type MatchTransport } from './transport';

export const FRIEND_CODE_LENGTH = 4;

/** 部屋を作った側が相手を待つ時間 */
export const FRIEND_HOST_TIMEOUT_MS = 10 * 60_000;
/** 番号を入れた側が部屋を探す時間 */
export const FRIEND_JOIN_TIMEOUT_MS = 15_000;

export function isFriendCode(code: string): boolean {
  return new RegExp(`^[0-9]{${FRIEND_CODE_LENGTH}}$`).test(code);
}

export function randomFriendCode(rand: () => number = Math.random): string {
  return String(Math.floor(rand() * 10 ** FRIEND_CODE_LENGTH)).padStart(FRIEND_CODE_LENGTH, '0');
}

/** まだ使われていない番号を選ぶ（何度か試して、空いていなければ最後の候補を使う） */
export async function pickFriendCode(transport: MatchTransport, rand: () => number = Math.random): Promise<string> {
  await transport.login();
  let code = randomFriendCode(rand);
  for (let i = 0; i < 5; i++) {
    let used = false;
    try {
      used = (await transport.searchLobbies(friendRoom(code))).length > 0;
    } catch {
      return code;
    }
    if (!used) return code;
    code = randomFriendCode(rand);
  }
  return code;
}

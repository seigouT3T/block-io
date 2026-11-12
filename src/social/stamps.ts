/**
 * チャットのスタンプ。送るのは番号（id）だけで、絵と言葉はアプリが出す（言葉は src/i18n の stamps）。
 * サーバーの STAMPS（../web_task_02/models/appSocialModel.js）と同じ並びにしておく。
 * 足すときは末尾に足し、サーバーにも足す（tests/social.test.ts が食い違いを見つける）。
 * React Native を import しない。
 */
export const STAMPS = ['hello', 'gg', 'again', 'thanks', 'nice', 'sorry', 'wow', 'bye'] as const;

export type StampId = (typeof STAMPS)[number];

/** スタンプの絵（文字の絵。画像ファイルは使わない） */
export const STAMP_ICONS: Record<StampId, string> = {
  hello: '👋',
  gg: '🤝',
  again: '🔁',
  thanks: '🙏',
  nice: '👍',
  sorry: '🙇',
  wow: '😲',
  bye: '🌙',
};

export function isStamp(id: string): id is StampId {
  return (STAMPS as readonly string[]).includes(id);
}

/** 招待（フレンドマッチの部屋番号）が使えるのは、送ってからこの時間まで（部屋を作った側が待つ時間に合わせる） */
export const INVITE_TTL_MS = 10 * 60_000;

export function inviteAlive(at: string, now = Date.now()): boolean {
  const sent = Date.parse(at);
  return Number.isFinite(sent) && now - sent < INVITE_TTL_MS;
}

/** チャットの1通の長さの上限（サーバーの MESSAGE_MAX と同じ） */
export const MESSAGE_MAX = 200;

/** フレンドコードを入力から整える（小文字・区切り・空白を許す）。形が違えば null */
export function normalizeFriendCode(input: string): string | null {
  const code = input.normalize('NFKC').toUpperCase().replace(/[\s-]/g, '');
  return /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/.test(code) ? code : null;
}

/** 見せるときは4文字ずつに区切る（ABCD-EFGH） */
export function formatFriendCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

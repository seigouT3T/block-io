/**
 * 対戦相手とやり取りするメッセージ。
 *
 * 2人とも同じ種（seed）から src/game/engine を動かし、
 * 「どの手札を・どこに置いたか」だけを送り合う（ロックステップ）。
 * 盤面そのものは送らない。エンジンは種と手順が同じなら必ず同じ結果になる。
 *
 * React Native に依存しない（Nodeのテストからそのまま使う）。
 */
import { RATING_MAX } from '../game/rating';

/** 形式を変えたら上げる。違う版どうしはマッチさせない（ロビーの属性にも載せる） */
export const PROTOCOL_VERSION = 1;

export type Message =
  /** 参加した側 → 部屋主。「つながった」の合図。部屋主はこれを受けて start を返す。r は自分のレート、p はプロフィール */
  | { t: 'hello'; r?: number; p?: WireProfile }
  /** 部屋主 → 参加した側。対局の種。これを受け取った時点で対局が決まる。r・p は部屋主のレートとプロフィール */
  | { t: 'start'; seed: number; r?: number; p?: WireProfile }
  /** ピースを1枚置いた。n は置く前の手番番号（取り違えの検出用） */
  | { t: 'move'; n: number; h: number; r: number; c: number }
  /** 自分の手番で時間切れになった */
  | { t: 'timeout'; n: number }
  | { t: 'resign' }
  /** 生存確認。中身は無い */
  | { t: 'ping' }
  /**
   * 手番の人がピースをドラッグしている（相手の画面に薄い影で見せる）。届かなくてもよい送り方で送る。
   * n は手番番号、s は送った順の通し番号（新しいものだけ使う）。h は掴んでいる手札の番号、r・c は置こうとしているマス。
   * 離した・盤面の外に出たときは h = -1
   */
  | { t: 'drag'; n: number; s: number; h: number; r: number; c: number };

/**
 * 対戦前に相手へ見せるプロフィール。n はニックネーム（1〜12文字）、a はアイコン（9×9 を81文字 + 背景の色1文字。'0'〜'7'）。
 * 決まりはアプリの src/ui/avatars.ts と src/hooks/localProfile.ts と同じ。
 */
export interface WireProfile {
  n: string;
  a: string;
  /** フレンドコード（サインインしている人だけ。対戦中に「フレンド申請」できるように送る） */
  f?: string;
}

/** フレンドコードの形（サーバーの CODE_CHARS と同じ文字で8文字） */
const FRIEND_CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;

const NICKNAME_MAX = 12;
// 81文字の模様 + 背景の色1文字（無くてもよい）
const AVATAR_PATTERN = /^[0-7]{81}[0-7]?$/;

/** 送られてきたプロフィールを確かめる。おかしなところがあれば null（相手のアプリを信用しない） */
export function readProfile(value: unknown): WireProfile | null {
  if (typeof value !== 'object' || value === null) return null;
  const { n, a } = value as Record<string, unknown>;
  if (typeof n !== 'string' || typeof a !== 'string') return null;
  // 改行などの制御文字は落とし、前後の空白を除く
  const name = n.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  const length = [...name].length;
  if (length < 1 || length > NICKNAME_MAX || !AVATAR_PATTERN.test(a)) return null;
  // フレンドコードは無くてもよい。おかしな値なら付けない（プロフィールそのものは使う）
  const f = (value as Record<string, unknown>).f;
  return typeof f === 'string' && FRIEND_CODE_PATTERN.test(f) ? { n: name, a, f } : { n: name, a };
}

export function encode(message: Message): string {
  return JSON.stringify({ v: PROTOCOL_VERSION, ...message });
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** 形が正しくないもの・版が違うものは null（相手のアプリを信用しない） */
export function decode(raw: string): Message | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const m = data as Record<string, unknown>;
  if (m.v !== PROTOCOL_VERSION) return null;

  // レートは無くてもよい（無ければ相手は初期値として扱う）。おかしな値は捨てる
  const r = isInt(m.r) && m.r >= 0 && m.r <= RATING_MAX ? { r: m.r } : {};
  // プロフィールも無くてよい（無ければ「対戦相手」として見せる）
  const profile = readProfile(m.p);
  const p = profile ? { p: profile } : {};

  switch (m.t) {
    case 'hello':
      return { t: 'hello', ...r, ...p };
    case 'resign':
    case 'ping':
      return { t: m.t };
    case 'start':
      return isInt(m.seed) && m.seed >= 0 && m.seed <= 0xffffffff ? { t: 'start', seed: m.seed, ...r, ...p } : null;
    case 'move':
      return isInt(m.n) && isInt(m.h) && isInt(m.r) && isInt(m.c)
        ? { t: 'move', n: m.n, h: m.h, r: m.r, c: m.c }
        : null;
    case 'timeout':
      return isInt(m.n) ? { t: 'timeout', n: m.n } : null;
    case 'drag':
      return isInt(m.n) && isInt(m.s) && m.s >= 0 && isInt(m.h) && m.h >= -1 && m.h <= 8 &&
        isInt(m.r) && isInt(m.c) && m.r >= -8 && m.r <= 16 && m.c >= -8 && m.c <= 16
        ? { t: 'drag', n: m.n, s: m.s, h: m.h, r: m.r, c: m.c }
        : null;
    default:
      return null;
  }
}

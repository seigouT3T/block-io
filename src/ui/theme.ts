/**
 * 見た目の定義。
 *
 * 色づかいは意図的に「対戦の場」に寄せている。
 * 同じジャンルの既存アプリ（明るいキャンディ調のソロパズル）と
 * 見分けがつくようにしておきたい、という理由もある。
 *
 * 盤面は2人で共有するので、どのブロックを誰が置いたかが色で分かることが
 * このゲームの分かりやすさの中心になる。自分＝青緑、相手＝桃色で固定する。
 */
export const COLORS = {
  bg: '#0E1116',
  surface: '#171C23',
  surfaceRaised: '#1E242D',
  border: '#2A323D',

  cellEmpty: '#1B212A',
  cellEmptyEdge: '#232B36',

  text: '#E8EDF4',
  textMuted: '#8A94A6',
  textFaint: '#5C6675',

  /** 席ごとの色。0 = 自分、1 = 相手。3人目以降はパーティーマッチ用 */
  seats: [
    '#35D0BA', // 青緑（自分）
    '#FF5D8F', // 桃色（相手）
    '#FFB020',
    '#7C8CFF',
    '#8BE04E',
    '#FF8A3D',
    '#4FC3F7',
    '#C77DFF',
    '#FF6B6B',
    '#4DD0A7',
  ] as const,

  ok: '#35D0BA',
  ng: '#FF5D5D',
  warn: '#FFB020',
  gold: '#FFC94A',
} as const;

/** 席の色を取る（範囲外でも落ちないようにする） */
export function seatColor(seat: number): string {
  return COLORS.seats[seat % COLORS.seats.length];
}

/** 盤面のマスの値（0 = 空き、1以上 = 席番号+1）から色を取る */
export function cellColor(value: number): string {
  return value === 0 ? COLORS.cellEmpty : seatColor(value - 1);
}

export const RADIUS = {
  cell: 5,
  piece: 4,
  card: 16,
  button: 14,
  pill: 999,
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

/** マスの間の隙間（盤面と手札で同じ見た目にする） */
export const CELL_GAP = 3;

/**
 * 見た目の定義。
 *
 * 色づかいは意図的に「対戦の場」に寄せている。
 * 同じジャンルの既存アプリ（明るいキャンディ調のソロパズル）と
 * 見分けがつくようにしておきたい、という理由もある。
 *
 * 盤面は2人で共有するので、どのブロックを誰が置いたかが色で分かることが
 * このゲームの分かりやすさの中心になる。自分＝青緑、相手＝桃色で固定する。
 *
 * 画面の地は灰色よりの白。盤面（3D）だけは暗い色のまま残している。
 * ブロックの色の見分けと、消える演出の光（加算合成なので明るい地では見えなくなる）のため。
 */
export const COLORS = {
  bg: '#ECEEF1',
  surface: '#FFFFFF',
  surfaceRaised: '#E3E7EC',
  border: '#D3D9E1',

  /** ホームの背景の盤面など、明るい地の上の空きマス */
  cellEmpty: '#DCE0E6',
  cellEmptyEdge: '#CBD2DB',

  /** 対局の盤面（3D）。明るい地の上に置いた暗い盤 */
  boardBg: '#171C23',
  boardCell: '#1B212A',

  text: '#1A1F27',
  textMuted: '#566070',
  textFaint: '#8A94A6',
  /** 青緑・金などの色の上に載せる文字 */
  onAccent: '#0E1116',
  /** 明るい地の上で文字に使うときの、少し濃い青緑と金 */
  okText: '#12927F',
  goldText: '#B07D00',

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

  /** せり上がりサバイバルで下から上がってくるブロック（src/game/survival.ts の JUNK） */
  junk: '#8A94A6',

  ok: '#35D0BA',
  ng: '#FF5D5D',
  warn: '#FFB020',
  gold: '#FFC94A',
} as const;

/**
 * 自分と相手の色の組み合わせ。対局ごとに、ここからランダムに1つ選ぶ（pickColorPair）。
 * 試作は .expo/color-pairs/color-pairs.html（「白 × 紅」「シルバー × オレンジ」は外した）。足すときは末尾に足す。
 * どの組み合わせも、暗い盤面の上で2色がはっきり分かれ、色覚の違いがあっても見分けやすいものにしてある
 */
export const COLOR_PAIRS: readonly { me: string; them: string }[] = [
  { me: '#35D0BA', them: '#FF5D8F' }, // 青緑 × 桃色（はじめの色）
  { me: '#4FB3FF', them: '#FF8A3D' }, // 空色 × 橙
  { me: '#8BE04E', them: '#A97BFF' }, // 黄緑 × 紫
  { me: '#FFC94A', them: '#5B7CFF' }, // 金 × 青
  { me: '#57D3FF', them: '#FFD23F' }, // 水色 × 黄
  { me: '#FF7A6B', them: '#4C6FFF' }, // 珊瑚 × 紺青
  { me: '#C6F432', them: '#FF4FD8' }, // ライム × マゼンタ
  { me: '#FF9F1C', them: '#2EC4E6' }, // オレンジ × シアン
  { me: '#B79CFF', them: '#5EE6B5' }, // ラベンダー × ミント
  { me: '#FFB38A', them: '#6C63FF' }, // ピーチ × インディゴ
  { me: '#FF3D7F', them: '#F7E733' }, // チェリー × レモン
  { me: '#7FD8FF', them: '#C2457A' }, // スカイ × ワイン
  { me: '#2ECC71', them: '#FF7EB6' }, // エメラルド × コーラルピンク
  { me: '#FFA8D2', them: '#3D7BFF' }, // さくら × ディープブルー
];

/** いま使っている組み合わせの番号。対局が始まるときに pickColorPair が選び直す */
let activePair = 0;

/**
 * 次の対局の色の組み合わせをランダムに選ぶ（前回と同じものは続けて出さない）。
 * 対戦前の画面（VersusIntro）と対局画面は、ここで決めた色を使う
 */
export function pickColorPair(rand: () => number = Math.random): number {
  if (COLOR_PAIRS.length > 1) {
    let next = activePair;
    while (next === activePair) next = Math.floor(rand() * COLOR_PAIRS.length);
    activePair = next;
  }
  return activePair;
}

export function activeColorPair(): { me: string; them: string } {
  return COLOR_PAIRS[activePair];
}

/**
 * 席の色を取る。0 = 自分、1 = 相手はいまの組み合わせ（対局ごとに変わる）、2 以降はパーティーマッチ用の固定の色。
 * 対局の外（メニュー・チャット・設定）で決まった色を使いたいときは、COLORS.seats を直接使う
 */
export function seatColor(seat: number): string {
  if (seat === 0) return COLOR_PAIRS[activePair].me;
  if (seat === 1) return COLOR_PAIRS[activePair].them;
  return COLORS.seats[seat % COLORS.seats.length];
}

/**
 * 明るい地の上に文字として置ける濃さにした席の色（黄やライムのような明るい色は、そのままだと文字が読めない）。
 * 地との明るさの比が 3 以上になるまで暗くする
 */
export function seatTextColor(seat: number): string {
  return readableOnLight(seatColor(seat));
}

function luminance(rgb: number[]): number {
  const l = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
}

const BG_LUMINANCE = luminance([0xec, 0xee, 0xf1]);

export function readableOnLight(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  let rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  for (let i = 0; i < 20 && (BG_LUMINANCE + 0.05) / (luminance(rgb) + 0.05) < 3; i++) {
    rgb = rgb.map((v) => v * 0.9);
  }
  return `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

const toRgb = (hex: string): number[] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb: number[]): string =>
  `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

/** 2つの色の明るさの比（読みやすさの目安。WCAG の contrast ratio） */
export function contrastRatio(a: string, b: string): number {
  const x = luminance(toRgb(a));
  const y = luminance(toRgb(b));
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** bg の地の上に文字として置ける濃さ（明るさの比 ratio 以上）まで、色を暗くする */
export function readableOn(hex: string, bg: string, ratio = 3.5): string {
  const bgL = luminance(toRgb(bg));
  let rgb = toRgb(hex);
  for (let i = 0; i < 30 && (bgL + 0.05) / (luminance(rgb) + 0.05) < ratio; i++) {
    rgb = rgb.map((v) => v * 0.9);
  }
  return toHex(rgb);
}

/**
 * 対戦画面の地を、いまのターンの人の色で染める濃さ（試作 .expo/game-look/turn-tint.html の段階3）。
 * ターンが替わると、タイルがめくれて切り替わる（GameScreen の TurnBackdrop。試作は turn-change.html の案C）
 */
export const TURN_TINT = 0.45;

/** 明るい地（COLORS.bg）に、席の色を amount の割合で混ぜた色 */
export function tintedBg(color: string, amount = TURN_TINT): string {
  const bg = toRgb(COLORS.bg);
  const c = toRgb(color);
  return toHex(bg.map((v, i) => v + (c[i] - v) * amount));
}

/** せり上がってくるブロックのマスの値（src/game/survival.ts の JUNK と同じ） */
const JUNK_VALUE = 9;

/** 盤面のマスの値（0 = 空き、1以上 = 席番号+1、9 = せり上がったブロック）から色を取る */
export function cellColor(value: number): string {
  if (value === JUNK_VALUE) return COLORS.junk;
  return value === 0 ? COLORS.cellEmpty : seatColor(value - 1);
}

/**
 * ボタンの飾り（試作 .expo/buttons/button-deco.html の案A「下にずらした影」）。
 * ボタンの真下に、同じ色を濃くした影をぼかさずに少しずらして落とし、ほんの少し厚みがあるように見せる。
 * 影はボタンの後ろに描かれる（iOS の shadow）。押すと影の方へ沈む（BUTTON_SUNK）。
 * 影は overflow: 'hidden' のボタンでは切れてしまうので、ボタン自体は切り抜かない
 * （中を切り抜きたいときは、内側に別の入れ物を置く。MenuButtons のプレイの光など）。
 * 色付きのボタン（青緑）は BUTTON_RAISED、白いボタンは BUTTON_RAISED_PLAIN を、ボタンの style に足す
 */
export const BUTTON_DEPTH = 4;
export const BUTTON_RAISED = {
  shadowColor: '#1F9E8B',
  shadowOpacity: 1,
  shadowRadius: 0,
  shadowOffset: { width: 0, height: BUTTON_DEPTH },
} as const;
export const BUTTON_RAISED_PLAIN = {
  shadowColor: '#BCC4CF',
  shadowOpacity: 1,
  shadowRadius: 0,
  shadowOffset: { width: 0, height: BUTTON_DEPTH },
} as const;
/** 押しているあいだ：影の方（下）へ沈め、影を短くする */
export const BUTTON_SUNK = {
  shadowOffset: { width: 0, height: 1 },
  transform: [{ translateY: BUTTON_DEPTH - 1 }],
} as const;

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

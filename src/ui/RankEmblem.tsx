/**
 * ランクの印。真ん中に厚みのある立体のタイル、左右にタイルの羽根、上に冠のタイル、まわりに光。
 * ランク（0 = ブロンズ 〜 6 = レジェンド。src/game/rank.ts）が上がるほど、羽根が増えて広がり、光が強くなる。
 * 試作は .expo/rank/rank-tile-glow.html。
 *
 *   0 ブロンズ    … 小さなタイル＋短い羽根1枚
 *   1 シルバー    … タイルにふちの線、羽根2枚、ふちを光が走る、うっすら後光
 *   2 ゴールド    … 羽根3枚が上へ反る、冠のタイル1枚、光る芯、面を光が流れる
 *   3 プラチナ    … 後ろにもう1組の暗い羽根、冠のタイル3枚、芯が脈打つ
 *   4 ダイヤモンド … 下にも小さな羽根、結晶のとげ、後光が脈打つ
 *   5 マスター    … 長く反り上がる羽根、浮かぶ光の粒
 *   6 レジェンド  … 金と赤の2色、羽根4段、冠
 *
 * 描画は react-native-svg。SVG のぼかし（filter）は React Native では試験段階なので使わず、
 * 光はぼかしの代わりに円形のグラデーションで出す。動き（光が走る・流れる・脈打つ・粒が昇る）は Animated。
 * 「動きを減らす」がオンなら動かさない。
 *
 * react-native-svg はネイティブの部品なので、入る前のビルドに EAS Update で JS が届くと描けない。
 * そのときは、ランクの色のタイルだけを View で描く（落ちないようにする）。
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, UIManager, View } from 'react-native';
import type * as SvgModule from 'react-native-svg';

/* ------------------------------------------------------------------ 色 */

interface Metal {
  /** つや・地・影・ふち */
  hi: string;
  mid: string;
  lo: string;
  edge: string;
}
interface RankLook extends Metal {
  /** まわりの光と、芯の宝石の色 */
  glow: string;
  core: string;
  /** まわりの光の強さ（0〜1） */
  glowA: number;
  /** 2色目（レジェンドの赤） */
  accent?: Metal;
}

export const RANK_LOOKS: readonly RankLook[] = [
  { hi: '#F7CFAE', mid: '#B9784A', lo: '#5E3216', edge: '#2E1708', glow: '#FF9A5A', core: '#FFB98A', glowA: 0 },
  { hi: '#FFFFFF', mid: '#AEB9C8', lo: '#525D6E', edge: '#232A35', glow: '#9EC8FF', core: '#E6F1FF', glowA: 0.35 },
  { hi: '#FFF3C2', mid: '#E0A93A', lo: '#7A4E0A', edge: '#3A2400', glow: '#FFC24A', core: '#FFF0B0', glowA: 0.45 },
  { hi: '#E8FFFB', mid: '#55C8BA', lo: '#155C56', edge: '#0A2E2B', glow: '#3FE6D2', core: '#C8FFF6', glowA: 0.6 },
  { hi: '#EAF4FF', mid: '#6A9BFF', lo: '#22389C', edge: '#0E1A4E', glow: '#5AA8FF', core: '#E4F2FF', glowA: 0.75 },
  { hi: '#F7EAFF', mid: '#B276FF', lo: '#4A1696', edge: '#220748', glow: '#C36BFF', core: '#F3D6FF', glowA: 0.85 },
  {
    hi: '#FFF4D6', mid: '#E9B13E', lo: '#7A3E0A', edge: '#3A1600', glow: '#FF5A6A', core: '#FFFFFF', glowA: 1,
    accent: { hi: '#FFE1E6', mid: '#FF5A6A', lo: '#8A1020', edge: '#3E0008' },
  },
];

/** 印の下に出すランク名の色（白い地の上で読める、ランクの金属の濃い色） */
export const rankNameColor = (rank: number) => RANK_LOOKS[clampRank(rank)].lo;
const clampRank = (r: number) => Math.max(0, Math.min(RANK_LOOKS.length - 1, Math.round(r)));

/* ------------------------------------------------------------------ react-native-svg をあとから読む */

let svg: typeof SvgModule | null | undefined;
export function loadSvg(): typeof SvgModule | null {
  if (svg !== undefined) return svg;
  try {
    // ネイティブの部品が入っていないビルドでは描けないので、登録されているかを先に確かめる
    const has = (UIManager as { hasViewManagerConfig?: (n: string) => boolean }).hasViewManagerConfig;
    // iOS は RNSVGSvgView、Android は RNSVGSvgViewAndroid という名前で登録される
    if (has && !has('RNSVGSvgView') && !has('RNSVGSvgViewAndroid')) { svg = null; return svg; }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    svg = require('react-native-svg') as typeof SvgModule;
  } catch {
    svg = null;
  }
  return svg;
}

/* ------------------------------------------------------------------ 形（120×100 の中。真ん中 60） */

const CX = 60;
const CY = 54;

/** 角丸の四角（タイル）の形 */
function tileD(size: number, cy: number, cx = CX): string {
  const h = size / 2;
  const r = size * 0.24;
  const x0 = cx - h, y0 = cy - h, x1 = cx + h, y1 = cy + h;
  return `M${x0 + r} ${y0} L${x1 - r} ${y0} Q${x1} ${y0} ${x1} ${y0 + r} L${x1} ${y1 - r} Q${x1} ${y1} ${x1 - r} ${y1} L${x0 + r} ${y1} Q${x0} ${y1} ${x0} ${y1 - r} L${x0} ${y0 + r} Q${x0} ${y0} ${x0 + r} ${y0} Z`;
}
/** 角丸の四角の周りの長さ（ふちを走る光の点線に使う） */
const tilePerimeter = (size: number) => 4 * (size - 2 * size * 0.24) + 2 * Math.PI * size * 0.24;

/** 羽根1枚（先が細く尖った細長いタイル）の形。根元が原点、右へ長さ len */
function bladeD(len: number, w: number): string {
  const r = w * 0.45;
  return `M0 ${-w / 2 + r} Q0 ${-w / 2} ${r} ${-w / 2} L${len - w * 0.9} ${-w * 0.36} Q${len} ${-w * 0.1} ${len} 0 Q${len} ${w * 0.1} ${len - w * 0.9} ${w * 0.36} L${r} ${w / 2} Q0 ${w / 2} 0 ${w / 2 - r} Z`;
}

/** ランクごとの組み立て方 */
const SCALE = [0.78, 0.84, 0.9, 0.92, 0.95, 0.98, 1.0];
const DEPTH = [4, 5, 6, 6, 7, 7, 8];
const BLADES = [1, 2, 3, 3, 3, 3, 4];
const LIFT = [0, 4, 10, 12, 14, 18, 18];
const LEN = [12, 16, 20, 22, 24, 30, 32];

/* ------------------------------------------------------------------ 動き */

function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setReduce(v); });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduce;
}

/** 0→1 をくり返す値（JS で動かす。SVG の属性はネイティブ側では動かせないため） */
function useCycle(ms: number, run: boolean, delay = 0): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) { v.setValue(0); return; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: false }),
        Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [ms, run, delay, v]);
  return v;
}

let idSeq = 0;

/* ------------------------------------------------------------------ 印 */

interface Props {
  /** 0 = ブロンズ 〜 6 = レジェンド */
  rank: number;
  /** 幅（高さは幅の 100/120） */
  width: number;
  /** 光を走らせたり脈打たせたりするか（ランキングの行のようにたくさん並べるときは false） */
  animated?: boolean;
}

// 同じランク・大きさなら描き直さない（レートの画面で数字を数えている間など、親が毎フレーム描き直すため）
export const RankEmblem = React.memo(function RankEmblem({ rank, width, animated = true }: Props) {
  const S = loadSvg();
  const i = clampRank(rank);
  const height = (width * 100) / 120;
  if (!S) return <FallbackTile rank={i} width={width} height={height} />;
  return <SvgEmblem S={S} i={i} width={width} height={height} animated={animated} />;
});

/** react-native-svg が無いビルド向け：ランクの色のタイルだけ */
function FallbackTile({ rank, width, height }: { rank: number; width: number; height: number }) {
  const m = RANK_LOOKS[rank];
  const s = Math.min(width, height) * 0.5;
  return (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: s, height: s, borderRadius: s * 0.24, backgroundColor: m.mid, borderWidth: 2, borderColor: m.hi }} />
    </View>
  );
}

function SvgEmblem({ S, i, width, height, animated }: { S: typeof SvgModule; i: number; width: number; height: number; animated: boolean }) {
  const { Svg, Defs, LinearGradient, RadialGradient, Stop, Path, Rect, Circle, Ellipse, G, ClipPath } = S;
  const AnimatedRect = useMemo(() => Animated.createAnimatedComponent(Rect), [Rect]);
  const AnimatedPath = useMemo(() => Animated.createAnimatedComponent(Path), [Path]);
  const AnimatedCircle = useMemo(() => Animated.createAnimatedComponent(Circle), [Circle]);
  const AnimatedEllipse = useMemo(() => Animated.createAnimatedComponent(Ellipse), [Ellipse]);

  const reduce = useReduceMotion();
  const run = animated && !reduce;
  // 動き：ふちを走る光・面を流れる光・脈打つ光・昇る粒
  const rim = useCycle(i >= 5 ? 2200 : 3400, run && i >= 1);
  const sweep = useCycle(i >= 5 ? 2400 : 3200, run && i >= 2);
  const pulse = useCycle(2400, run && i >= 3);
  const rise = useCycle(2200, run && i >= 5);

  const m = RANK_LOOKS[i];
  const acc = m.accent ?? m;
  const uid = useMemo(() => `re${idSeq++}`, []);
  const gid = (name: string) => `${uid}${name}`;

  const s = SCALE[i];
  const size = 40 * s;
  const depth = DEPTH[i];
  const inner = size * 0.7;
  const dark: Metal = { hi: m.mid, mid: m.lo, lo: m.edge, edge: m.edge };

  /** 金属のつやの帯（上が明るく、真ん中で一度暗くなる） */
  const metalStops = (k: Metal) => [
    <Stop key="0" offset="0" stopColor={k.hi} />,
    <Stop key="1" offset="0.35" stopColor={k.mid} />,
    <Stop key="2" offset="0.55" stopColor={k.lo} />,
    <Stop key="3" offset="0.78" stopColor={k.mid} />,
    <Stop key="4" offset="1" stopColor={k.hi} stopOpacity={0.85} />,
  ];

  /** 羽根1枚。影・金属の面・上のふちの光の線 */
  const blade = (key: string, k: Metal, grad: string, x: number, y: number, angle: number, len: number, w: number, lineA = 0.75) => {
    const d = bladeD(len, w);
    const r = w * 0.45;
    return (
      <G key={key} transform={`translate(${x} ${y}) rotate(${angle})`}>
        <Path d={d} transform="translate(0 1.6)" fill={k.edge} fillOpacity={0.85} />
        <Path d={d} fill={`url(#${grad})`} stroke={k.edge} strokeWidth={0.9} strokeLinejoin="round" />
        <Path d={`M${r} ${-w / 2 + 1.1} L${len - w * 1.1} ${-w * 0.3}`} stroke="#FFFFFF" strokeOpacity={lineA} strokeWidth={0.9} strokeLinecap="round" />
      </G>
    );
  };
  /** 小さなタイル（冠・芯）。面取り＋上のつや */
  const smallTile = (key: string, k: Metal, grad: string, cx: number, cy: number, sz: number) => (
    <G key={key}>
      <Rect x={cx - sz / 2} y={cy - sz / 2 + sz * 0.12} width={sz} height={sz} rx={sz * 0.28} fill={k.edge} />
      <Rect x={cx - sz / 2} y={cy - sz / 2} width={sz} height={sz} rx={sz * 0.28} fill={`url(#${grad})`} stroke={k.edge} strokeWidth={0.8} />
      <Rect x={cx - sz / 2 + sz * 0.16} y={cy - sz / 2 + sz * 0.13} width={sz * 0.5} height={sz * 0.2} rx={sz * 0.1} fill="#FFFFFF" fillOpacity={0.6} />
    </G>
  );
  /** 光る芯（ひし形の宝石） */
  const gem = (key: string, color: string, cx: number, cy: number, sz: number) => (
    <G key={key}>
      <Path d={`M${cx} ${cy - sz} L${cx + sz * 0.75} ${cy} L${cx} ${cy + sz} L${cx - sz * 0.75} ${cy} Z`} fill={color} stroke="rgba(0,0,0,0.3)" strokeWidth={0.6} />
      <Path d={`M${cx} ${cy - sz} L${cx + sz * 0.75} ${cy} L${cx} ${cy}`} fill="#FFFFFF" fillOpacity={0.7} />
    </G>
  );

  /* ---------------- 後ろ ---------------- */
  const back: React.ReactNode[] = [];
  // 後ろの光（ダイヤから脈打つ）
  if (m.glowA > 0) {
    const rx = 40 + i * 4, ry = 30 + i * 3;
    back.push(
      <AnimatedEllipse
        key="halo"
        cx={CX}
        cy={CY - 4}
        rx={rx}
        ry={ry}
        fill={`url(#${gid('halo')})`}
        opacity={i >= 4 ? pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.75, 1, 0.75] }) : 1}
      />
    );
  }
  // 後ろの暗い羽根の組（プラチナから。奥行き）
  if (i >= 3) {
    const n = i >= 5 ? 3 : 2;
    for (let k = 0; k < n; k++) for (const side of [-1, 1]) {
      const a = side > 0 ? -28 - k * 13 : 180 + 28 + k * 13;
      back.push(blade(`bb${k}${side}`, dark, gid('dark'), CX + side * 14, CY - 14 + k * 2, a, 26 + k * 4 + (i >= 5 ? 8 : 0), 6, 0.35));
    }
  }
  // 結晶のとげ（ダイヤから）
  if (i >= 4) {
    const n = i === 6 ? 7 : 5;
    for (let k = 0; k < n; k++) {
      const f = k / (n - 1) - 0.5;
      const a = -Math.PI / 2 + f * 1.5;
      const len = 26 + (1 - Math.abs(f) * 1.6) * (8 + i * 2);
      const tx = CX + Math.cos(a) * len, ty = CY - 4 + Math.sin(a) * len;
      const bx = CX + Math.cos(a + 1.5) * 3, by = CY - 4 + Math.sin(a + 1.5) * 3;
      const ex = CX + Math.cos(a - 1.5) * 3, ey = CY - 4 + Math.sin(a - 1.5) * 3;
      back.push(<Path key={`sh${k}`} d={`M${bx} ${by} L${tx} ${ty} L${ex} ${ey} Z`} fill={`url(#${gid('shard')})`} fillOpacity={0.85} stroke={m.edge} strokeWidth={0.5} />);
    }
  }

  /* ---------------- 羽根 ---------------- */
  const wings: React.ReactNode[] = [];
  for (let k = 0; k < BLADES[i]; k++) {
    const len = LEN[i] - k * 3;
    const w = 7.2 - k * 0.9;
    for (const side of [-1, 1]) {
      const a0 = -6 - LIFT[i] - k * (11 + i);
      const a = side > 0 ? a0 : 180 - a0;
      const useAcc = i === 6 && k % 2 === 1;
      wings.push(blade(`w${k}${side}`, useAcc ? acc : m, useAcc ? gid('accMetal') : gid('metal'), CX + side * 15, CY - 6 - k * 4, a, len, w));
    }
  }
  if (i >= 4) for (const side of [-1, 1]) {
    wings.push(blade(`lw${side}`, m, gid('metal'), CX + side * 12, CY + 12, side > 0 ? 34 : 146, 14 + (i - 4) * 2, 4.6, 0.5));
  }

  /* ---------------- 真ん中の立体のタイル ---------------- */
  const tile: React.ReactNode[] = [];
  tile.push(<Path key="shadow" d={tileD(size + 4, CY + depth + 4)} fill="#000000" fillOpacity={0.35} />);
  for (let d = depth; d >= 1; d--) tile.push(<Path key={`side${d}`} d={tileD(size, CY + d, CX + d * 0.55)} fill={`url(#${gid('side')})`} />);
  tile.push(<Path key="sideEdge" d={tileD(size, CY + depth, CX + depth * 0.55)} fill="none" stroke={m.mid} strokeOpacity={0.6} strokeWidth={0.8} />);
  tile.push(<Path key="top" d={tileD(size, CY)} fill={`url(#${gid('topMetal')})`} stroke={m.edge} strokeWidth={1.2} />);
  tile.push(<Path key="rimLine" d={tileD(size * 0.9, CY)} fill="none" stroke={m.hi} strokeOpacity={0.75} strokeWidth={0.8} />);
  tile.push(<Path key="face" d={tileD(inner, CY)} fill={`url(#${gid('face')})`} />);
  tile.push(<Path key="faceShade" d={tileD(inner, CY - 0.8)} fill="none" stroke="#000000" strokeOpacity={0.35} strokeWidth={1.2} clipPath={`url(#${gid('clip')})`} />);
  tile.push(<Path key="faceEdge" d={tileD(inner, CY)} fill="none" stroke={m.edge} strokeOpacity={0.7} strokeWidth={0.8} />);
  // へこんだ面のつやと、流れる光
  tile.push(
    <G key="faceLight" clipPath={`url(#${gid('clip')})`}>
      <Path d={`M${CX - size} ${CY - size} L${CX + 2} ${CY - size} L${CX - size * 0.5} ${CY + size * 0.4} Z`} fill="#FFFFFF" fillOpacity={0.16} />
      {i >= 2 ? (
        <AnimatedRect
          x={sweep.interpolate({ inputRange: [0, i >= 5 ? 0.35 : 0.45, 1], outputRange: [20, 110, 110] })}
          y={CY - 40}
          width={9}
          height={90}
          fill="#FFFFFF"
          fillOpacity={0.5}
          transform={`rotate(20 ${CX} ${CY})`}
        />
      ) : null}
    </G>
  );
  // 外枠の左上のつや
  tile.push(
    <Path
      key="gloss"
      d={`M${CX - size / 2 + 3} ${CY - size / 2 + 6} Q${CX - size / 2 + 3} ${CY - size / 2 + 3} ${CX - size / 2 + 7} ${CY - size / 2 + 3} L${CX + size * 0.1} ${CY - size / 2 + 3}`}
      fill="none"
      stroke="#FFFFFF"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeOpacity={0.85}
    />
  );
  // 外枠のふちを走る光（シルバーから）
  if (i >= 1) {
    const per = tilePerimeter(size);
    const dash = per * 0.065;
    tile.push(
      <AnimatedPath
        key="runner"
        d={tileD(size, CY)}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={i >= 4 ? 1.6 : 1.1}
        strokeLinecap="round"
        strokeOpacity={0.9}
        strokeDasharray={[dash, per]}
        strokeDashoffset={rim.interpolate({ inputRange: [0, 1], outputRange: [0, -(per + dash)] })}
      />
    );
  }

  /* ---------------- 前（冠・芯・粒） ---------------- */
  const front: React.ReactNode[] = [];
  if (i >= 2 && i < 6) {
    const n = i === 2 ? 1 : 3;
    for (let k = 0; k < n; k++) {
      const off = n === 1 ? 0 : (k - 1) * 9;
      const sz = n === 1 || k === 1 ? 9 : 7;
      front.push(smallTile(`crest${k}`, m, gid('small'), CX + off, CY - 20 * s - 7 + Math.abs(off) * 0.4, sz));
    }
  }
  if (i === 6) {
    front.push(
      <Path
        key="crown"
        d={`M${CX - 13} ${CY - 20} L${CX - 14} ${CY - 34} L${CX - 7} ${CY - 27} L${CX} ${CY - 40} L${CX + 7} ${CY - 27} L${CX + 14} ${CY - 34} L${CX + 13} ${CY - 20} Z`}
        fill={`url(#${gid('metal')})`}
        stroke={m.edge}
        strokeWidth={1}
        strokeLinejoin="round"
      />
    );
    front.push(<Circle key="crownHalo" cx={CX} cy={CY - 27} r={6.8} fill={`url(#${gid('crownHalo')})`} />);
    front.push(gem('crownGem', '#FF5A6A', CX, CY - 27, 2.6));
  }
  // 芯（ブロンズ・シルバーはタイル、ゴールドからは光る宝石）
  if (i <= 1) {
    front.push(smallTile('core', { hi: '#FFFFFF', mid: m.hi, lo: m.lo, edge: m.edge }, gid('coreTile'), CX, CY, 10));
  } else {
    const cs = 5 + i * 0.6;
    front.push(
      <AnimatedCircle
        key="coreHalo"
        cx={CX}
        cy={CY}
        r={i >= 3 ? pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [cs * 2.2, cs * 3, cs * 2.2] }) : cs * 2.6}
        fill={`url(#${gid('coreHalo')})`}
      />
    );
    front.push(gem('core', m.core, CX, CY, cs));
  }
  // 浮かぶ光の粒（マスターから）
  if (i >= 5) {
    const n = i === 6 ? 9 : 6;
    for (let k = 0; k < n; k++) {
      const x = CX + Math.cos(k * 2.3) * (34 + (k % 3) * 6);
      const y0 = CY + 6 + Math.sin(k * 1.7) * 10;
      const shift = (k % n) / n; // 粒ごとに時間をずらす
      const p = Animated.modulo(Animated.add(rise, shift), 1);
      front.push(
        <AnimatedCircle
          key={`p${k}`}
          cx={x}
          cy={p.interpolate({ inputRange: [0, 1], outputRange: [y0, y0 - 22] })}
          r={1 + (k % 2) * 0.6}
          fill={k % 3 === 0 ? '#FFFFFF' : m.glow}
          opacity={p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] })}
        />
      );
    }
  }

  return (
    <Svg width={width} height={height} viewBox="0 0 120 100">
      <Defs>
        <LinearGradient id={gid('metal')} x1="0" y1="0" x2="0" y2="1">{metalStops(m)}</LinearGradient>
        <LinearGradient id={gid('accMetal')} x1="0" y1="0" x2="0" y2="1">{metalStops(acc)}</LinearGradient>
        <LinearGradient id={gid('dark')} x1="0" y1="0" x2="0" y2="1">{metalStops(dark)}</LinearGradient>
        <LinearGradient id={gid('topMetal')} x1="0" y1="0" x2="1" y2="1">{metalStops(m)}</LinearGradient>
        <LinearGradient id={gid('side')} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={m.lo} />
          <Stop offset="1" stopColor={m.edge} />
        </LinearGradient>
        <LinearGradient id={gid('face')} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={i === 6 ? acc.mid : m.mid} />
          <Stop offset="1" stopColor={i === 6 ? acc.lo : m.lo} />
        </LinearGradient>
        <LinearGradient id={gid('shard')} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={m.core} />
          <Stop offset="1" stopColor={m.mid} />
        </LinearGradient>
        <LinearGradient id={gid('small')} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={m.hi} />
          <Stop offset="1" stopColor={m.mid} />
        </LinearGradient>
        <LinearGradient id={gid('coreTile')} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="1" stopColor={m.hi} />
        </LinearGradient>
        <RadialGradient id={gid('halo')} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={m.glow} stopOpacity={m.glowA * 0.75} />
          <Stop offset="0.5" stopColor={m.glow} stopOpacity={m.glowA * 0.26} />
          <Stop offset="1" stopColor={m.glow} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={gid('coreHalo')} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={m.core} stopOpacity={0.55 + m.glowA * 0.45} />
          <Stop offset="0.5" stopColor={m.core} stopOpacity={(0.55 + m.glowA * 0.45) * 0.35} />
          <Stop offset="1" stopColor={m.core} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={gid('crownHalo')} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FF5A6A" stopOpacity={0.9} />
          <Stop offset="1" stopColor="#FF5A6A" stopOpacity={0} />
        </RadialGradient>
        <ClipPath id={gid('clip')}>
          <Path d={tileD(inner, CY)} />
        </ClipPath>
      </Defs>
      {back}
      {wings}
      {tile}
      {front}
    </Svg>
  );
}

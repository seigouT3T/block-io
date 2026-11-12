/**
 * 試合が終わったときの演出（3D）。盤面のブロックを全部消す。
 * 今は「色の波で塗り替えてから、はじける／崩れる」（waveBurst）の1種類。足すときは END_FX と EFFECTS に並べる。
 * 試作は .expo/end-fx/end-fx-combo.html。
 *
 *   勝ったとき … 最後に置いたピースから自分の色の波が広がり、ブロックがくるっと裏返って全部自分の色になる。
 *                空いていたマスも薄く染まる。そのあと盤面がはじけて、ブロックが盤面を飛び出して画面の上の方まで
 *                跳ね上がり、くるくる回って落ちてくる（盤面の外は burst3d.ts / WinBurst.tsx が描く）
 *   負けたとき … 相手の色の波が上の行から押し寄せ、自分のブロックが裏返される。そのあと盤面が灰色にくすみ、
 *                下の行からブロックが崩れ落ちる
 *   引き分け   … 勝ったときと同じ動きを金色で
 *
 * ライン消し（clearFx.ts）と同じ道具一式（FxKit）を使い、start(c, end) が
 * p（0→1）を受け取って1コマ描く関数を返す。
 * 最初の INTRO のあいだは、最後に置いたピースを光らせる。
 *
 * React Native を import しない。
 */
import * as THREE from 'three';

import { COL, clamp01, easeOut, type FxKit, type FxMesh, type FxUpdate, type GhostCell } from './clearFx';

/** 演出の種類と1回の長さ（ミリ秒） */
export const END_FX = {
  waveBurst: 3600, // 色の波で塗り替えてから、はじける（勝ち）／崩れる（負け）
} as const;
export type EndFxKind = keyof typeof END_FX;
export const END_FX_KINDS = Object.keys(END_FX) as EndFxKind[];

/** 盤面に残っていたブロック1つ */
export interface EndCell extends GhostCell {
  row: number;
  /** 最後に置いたピースのマス */
  last: boolean;
  /** 自分（1）か相手（2）か。相手の色を勝者の色に染めるのに使う */
  value: number;
  rand: number;
  /** 最後に置いたピース（無ければ盤面の真ん中）からの距離と、その 0〜1 */
  distO: number;
  distON: number;
  /** 盤面の真ん中からの近さ（0 = 真ん中、1 = いちばん外） */
  distMN: number;
}

export interface EndInfo {
  cells: readonly EndCell[];
  /** 勝った人のマスの値（1 = 自分、2 = 相手）。勝ち負けが無ければ 0 */
  winner: number;
  /** 勝った人の色（勝ち負けが無ければ金色） */
  winColor: THREE.Color;
  /** 空いているマス（勝ったとき、波で薄く染める） */
  empties: readonly { x: number; y: number; row: number; col: number }[];
  /** 最後に置いたピース（無ければ盤面の真ん中）の位置と、盤面の一番遠いマスまでの距離 */
  origin: { x: number; y: number };
  maxDist: number;
  /**
   * 勝ったとき、はじけたブロックを盤面の外まで飛ばすための受け渡し先（WinBurst.tsx）。
   * 盤面の絵は盤面の大きさで切れるので、はじけたあとは画面いっぱいの重ね絵に任せる。
   * ready が true になっていなければ（重ね絵がまだ・無い）、今までどおり盤面の中で描く
   */
  burst?: WinBurst;
}

/** はじけたあとを盤面の外で描くための情報。座標は盤面の左上が原点（board3d と同じ。下向きが -y） */
export interface WinBurst {
  cs: number;
  restZ: number;
  midX: number;
  winColor: number;
  pieces: { x: number; y: number; rand: number; gold: boolean }[];
  fills: { x: number; y: number; row: number; col: number }[];
  /** はじけ始める時刻と、演出が終わる時刻（performance.now()） */
  splitAt: number;
  endAt: number;
  /** 重ね絵が描けるようになった（盤面の中では描かない） */
  ready: boolean;
}

/** 色が塗り替わってから、はじける／崩れるに切り替わるまで（秒） */
export const WIN_SPLIT = 1.65;

export interface BurstPose {
  dx: number; dy: number; lift: number; scale: number; ry: number; rz: number; opacity: number;
}

/**
 * はじけたブロックの、はじけてから t 秒後の姿。盤面の中（endFx）と外（burst3d）で同じ式を使う。
 * 画面の上の方まで跳ね上がってから、くるくる回って落ちてくる
 */
export function burstPose(x: number, rand: number, t: number, cs: number, midX: number): BurstPose {
  const vx = (rand - 0.5) * cs * 9 + (x - midX) * 1.1;
  const vy = cs * (12 + rand * 8);
  return {
    dx: vx * t,
    dy: vy * t - cs * 19 * t * t,
    lift: 3 * t,
    scale: 1 - 0.4 * clamp01(t * 3),
    ry: t * 9 + rand * 3,
    rz: t * (6 + rand * 8),
    opacity: 1 - clamp01((t - 1.25) / 0.45),
  };
}

/** 空いていたマスの薄いブロックの、はじけてから u 秒後の姿 */
export function fillBurstPose(x: number, row: number, col: number, u: number, cs: number, midX: number): BurstPose & { r: number } {
  const r = ((row * 13 + col * 7) % 17) / 17;
  return { ...burstPose(x, r, u, cs, midX), r, opacity: 0.7 * (1 - clamp01((u - 1.1) / 0.5)) };
}

/** 空いていたマスの薄いブロックが、はじけ始めるまでの遅れ（秒） */
export const fillDelay = (row: number, col: number) => ((row * 7 + col * 3) % 10) / 50;

/** 最後に置いたピースを光らせる時間（演出全体に対する割合） */
const INTRO = 0.15;

function intro(c: FxKit, ghosts: readonly { k: EndCell; m: FxMesh }[], p: number) {
  const pulse = Math.sin(Math.PI * clamp01(p / INTRO));
  for (const { k, m } of ghosts) {
    c.pose(m, k.last ? { white: 0.8 * pulse, lift: 0.35 * pulse, scale: 1 + 0.12 * pulse } : {});
  }
}

const WHITE = new THREE.Color(0xffffff);
const GRAY = new THREE.Color(0x59606c);
const GOLD = new THREE.Color(COL.gold);
const easeBack = (x: number) => {
  const k = 1.7;
  return 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2;
};

const EFFECTS: Record<EndFxKind, (c: FxKit, end: EndInfo) => FxUpdate> = {
  waveBurst(c, end) {
    const { cs } = c;
    const total = END_FX.waveBurst / 1000;
    // 勝った（引き分けを含む）か。負けは、勝った相手の色の波が上から来る
    const iWon = end.winner !== 2;
    const ghosts = end.cells.map((k) => ({ k, m: c.ghost(k) }));
    // 勝ったときだけ、空いていたマスにも薄いブロックを出す
    const fills = iWon
      ? end.empties.map((e) => ({ e, m: c.mesh(c.geo.quarter, end.winColor, 0.15) }))
      : [];
    const light = c.light(end.winColor);
    light.position.set(c.mid.x, c.mid.y, cs * 3);

    /** 波がそのマスに届くまでの近さ（0〜1）。勝ちは最後のピースから、負けは上の行から */
    const reach = (x: number, y: number, row: number) =>
      iWon ? Math.hypot(x - end.origin.x, y - end.origin.y) / end.maxDist : row / 7;
    const WAVE_AT = 0.5;     // 波が始まる（秒）
    const WAVE_SPAN = 0.6;   // 波が盤面を渡りきるまで
    const FLIP = 0.32;       // 1マスが裏返る長さ
    const SPLIT = WIN_SPLIT; // はじける／崩れるに切り替わる
    const col = new THREE.Color();

    return (p) => {
      const s = p * total;
      if (p < INTRO) { intro(c, ghosts, p); return; }
      const away = iWon && !!end.burst?.ready;

      for (const { k, m } of ghosts) {
        const hitAt = WAVE_AT + reach(k.x, k.y, k.row) * WAVE_SPAN;
        const q = clamp01((s - hitAt) / FLIP);
        const flipped = q >= 0.5;
        const glow = q > 0.5 && q < 1 ? 0.35 : 0;
        if (s < SPLIT) {
          // 裏返る（縦の軸でくるっと回り、半分回ったところで色が変わる）
          c.pose(m, { ry: Math.PI * q, white: glow, lift: 0.25 * Math.sin(Math.PI * q) });
          col.copy(flipped ? end.winColor : k.color);
          m.material.color.copy(col).lerp(WHITE, glow * 0.5);
          continue;
        }
        const u = s - SPLIT;
        if (iWon) {
          // はじけて、盤面を飛び出して跳ね上がる
          const t = u - k.rand * 0.2;
          if (t <= 0) { c.pose(m, {}); m.material.color.copy(end.winColor); continue; }
          // 画面いっぱいの重ね絵が描いているあいだは、盤面の中では描かない（二重に見えないように）
          if (away) { c.pose(m, { opacity: 0 }); continue; }
          c.pose(m, { ...burstPose(k.x, k.rand, t, cs, c.mid.x), white: 0.15 });
          m.material.color.copy(k.index % 3 === 0 ? GOLD : end.winColor);
        } else {
          // 灰色にくすんで、下の行から崩れ落ちる
          const gray = easeOut(clamp01(u / 0.5));
          const t = u - (0.4 + (7 - k.row) * 0.09 + k.rand * 0.1);
          c.pose(m, t <= 0 ? {} : {
            dx: k.rand * cs * 0.3 * t,
            dy: -cs * 18 * t * t,
            rz: (k.rand - 0.5) * t * 4,
            opacity: 1 - clamp01(t / 0.8),
          });
          m.material.color.copy(end.winColor).lerp(GRAY, gray);
        }
      }

      // 勝ったとき：空いていたマスが波のあとから薄く染まり、いっしょにはじける
      for (const { e, m } of fills) {
        const hitAt = WAVE_AT + reach(e.x, e.y, e.row) * WAVE_SPAN + 0.35;
        const q = clamp01((s - hitAt) / 0.3);
        const u = s - SPLIT - fillDelay(e.row, e.col);
        if (q <= 0 || (away && u > 0)) { m.visible = false; continue; }
        m.visible = true;
        if (s < SPLIT || u <= 0) {
          const sc = Math.max(0.01, easeBack(q));
          m.position.set(e.x, e.y, c.restZ);
          m.scale.set(2 * sc, 2 * sc, 0.32 * sc);
          m.rotation.set(0, 0, 0);
          m.material.opacity = 0.55 * q;
          continue;
        }
        const f = fillBurstPose(e.x, e.row, e.col, u, cs, c.mid.x);
        m.position.set(e.x + f.dx, e.y + f.dy, c.restZ + cs * f.lift);
        m.scale.set(2 * f.scale, 2 * f.scale, 0.32 * f.scale);
        m.rotation.set(0, f.ry, f.rz);
        m.material.opacity = f.opacity;
        if (m.material.opacity <= 0.01) m.visible = false;
      }

      // 塗り替わりきったところで盤面が一瞬明るくなる。はじけたら消す
      const flash = iWon ? Math.max(0, 1 - Math.abs(s - (SPLIT - 0.1)) / 0.18) : 0;
      const waveGlow = s > WAVE_AT && s < SPLIT ? 1.2 * Math.sin(Math.PI * clamp01((s - WAVE_AT) / (SPLIT - WAVE_AT))) : 0;
      light.intensity = waveGlow + 4 * flash;
    };
  },
};

export function startEndFx(kind: EndFxKind, kit: FxKit, end: EndInfo): FxUpdate {
  return EFFECTS[kind](kit, end);
}

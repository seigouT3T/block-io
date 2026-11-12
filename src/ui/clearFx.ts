/**
 * ブロックが消えるときの演出（3D）。
 * 1列（8マス）まるごと消えたら派手な4種類から、それ以外（5〜7つ並び）は静かな8種類からランダムに出す。
 *
 * 1つの演出は start(c) で部品を用意し、p（0→1）を受け取って1コマ描く関数を返す。
 * c（FxKit）は盤面側（board3d.ts）が用意する道具一式で、演出のあいだだけ置く部品を作り、
 * 終わったら盤面側がまとめて片付ける。
 *
 * React Native を import しない（ブラウザの canvas でも動かせるようにしておく）。
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** 演出の種類と1回の長さ（ミリ秒） */
export const CLEAR_FX = {
  // 1列（8マス）まるごと消えたときの、派手な演出
  explode: 950,      // 爆発
  fireworks: 1150,   // 花火
  flipGold: 1300,    // パタパタ反転
  melt: 1250,        // 溶けて沈む
  // それ以外（5〜7つ並び）で消えたときの、静かな演出。破片・光・揺れを使わず、その場で短く消える
  shrink: 300,       // 縮んで消える
  shrinkOut: 460,    // 順番に縮む（置いた場所から端へ）
  twist: 400,        // くるっと消える
  split: 440,        // 4つに分かれて消える
  pop: 320,          // ポンと縮む
  shrinkIn: 460,     // 外側から縮む（端から置いた場所へ）
  gather: 420,       // 寄せて消える
  slide: 380,        // ずれて消える
} as const;
export type ClearFxKind = keyof typeof CLEAR_FX;

/** 1列（盤面の一辺ぶん）まるごと消えたときに出す演出 */
export const BIG_CLEAR_FX: readonly ClearFxKind[] = ['explode', 'fireworks', 'flipGold', 'melt'];
/** それ以外で消えたときに出す演出 */
export const QUIET_CLEAR_FX: readonly ClearFxKind[] = ['shrink', 'shrinkOut', 'twist', 'split', 'pop', 'shrinkIn', 'gather', 'slide'];

/** 消えた並びから、出す演出の候補を選ぶ。どれか1つでも盤面の一辺ぶん（1列まるごと）なら派手な演出 */
export function clearFxPool(runs: readonly { start: number; end: number }[], boardSize: number): readonly ClearFxKind[] {
  return runs.some((r) => r.end - r.start + 1 >= boardSize) ? BIG_CLEAR_FX : QUIET_CLEAR_FX;
}

/** 演出で動かすブロック1つ（盤面のマスの番号・中心・元の色） */
export interface GhostCell {
  index: number;
  x: number;
  y: number;
  color: THREE.Color;
}

/** 消えるマス1つぶんの、演出に使う値 */
export interface FxCell extends GhostCell {
  /** 行として消えたか、列として消えたか（交わるマスは行） */
  line: 'row' | 'col';
  /** ラインに沿った位置（行なら列番号、列なら行番号）と、そのラインでの置いた場所 */
  along: number;
  alongOrigin: number;
  /** 置いた場所からの近さ（0 = 置いた場所、1 = いちばん遠い） */
  distN: number;
  /** マスごとに決まった乱数（毎回同じ動きにする） */
  rand: number;
}

/** 消えたライン1本。pos は行なら中心の y、列なら中心の x */
export interface FxLine {
  kind: 'row' | 'col';
  /** 横なら並びの中心の y、縦なら x */
  pos: number;
  /** 並びの端から端（横なら x、縦なら y） */
  from: number;
  to: number;
}

export type FxBasic = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
export type FxMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** 消えたマスの代わりのブロックを、元の位置からの差分で動かす */
export interface GhostPose {
  dx?: number;
  dy?: number;
  /** 盤面から浮かせる量（マスの大きさに対する比） */
  lift?: number;
  scale?: number;
  /** 白に寄せる割合 */
  white?: number;
  opacity?: number;
  rx?: number;
  ry?: number;
  rz?: number;
}

export interface FxGeometries {
  mini: RoundedBoxGeometry;
  /** 4つに分かれる演出の、マスの4分の1のブロック */
  quarter: RoundedBoxGeometry;
  spark: RoundedBoxGeometry;
  star: RoundedBoxGeometry;
  shard: THREE.TetrahedronGeometry;
  ring: THREE.RingGeometry;
  disc: THREE.CircleGeometry;
  beam: THREE.BoxGeometry;
}

export function createFxGeometries(cs: number): FxGeometries {
  return {
    mini: new RoundedBoxGeometry(cs * 0.42, cs * 0.42, cs * 0.32, 2, cs * 0.08),
    quarter: new RoundedBoxGeometry(cs * 0.47, cs * 0.47, cs * 0.45, 2, cs * 0.08),
    spark: new RoundedBoxGeometry(cs * 0.2, cs * 0.2, cs * 0.2, 2, cs * 0.05),
    star: new RoundedBoxGeometry(cs * 0.24, cs * 0.24, cs * 0.24, 2, cs * 0.06),
    shard: new THREE.TetrahedronGeometry(cs * 0.26),
    ring: new THREE.RingGeometry(0.86, 1, 96),
    disc: new THREE.CircleGeometry(1, 64),
    beam: new THREE.BoxGeometry(1, 1, 1),
  };
}

/** 演出が使う道具一式（board3d.ts が用意する。試合終了の演出 endFx.ts も同じものを使う） */
export interface FxKit {
  /** マスの大きさと盤面の一辺 */
  cs: number;
  size: number;
  /** 盤面に置いたブロックの中心の高さ */
  restZ: number;
  /** 置いた場所の中心 */
  origin: { x: number; y: number };
  cells: readonly FxCell[];
  lines: readonly FxLine[];
  geo: FxGeometries;
  /** 盤面の真ん中 */
  mid: { x: number; y: number };
  /** 消えたマスの代わりに動かすブロック（元の色） */
  ghost(k: GhostCell): FxMesh;
  pose(m: FxMesh, o: GhostPose): void;
  /** 破片・火花など。glow は自分で光る強さ。最初は隠してある */
  mesh(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, glow?: number): FxMesh;
  /** やわらかい光の玉（いつもカメラを向く） */
  glow(x: number, y: number, color: THREE.ColorRepresentation): THREE.Sprite;
  /** 光の輪（中心を省くと置いた場所） */
  ring(color: THREE.ColorRepresentation, opacity: number, x?: number, y?: number): FxBasic;
  /** 光の帯（大きさと向きは演出側で決める） */
  beam(color: THREE.ColorRepresentation, opacity: number): FxBasic;
  /** 盤面を照らす点光源（置いた場所の上） */
  light(color: THREE.ColorRepresentation): THREE.PointLight;
  /** 盤面を揺らす（カメラを少しずらす） */
  shake(amp: number, p: number): void;
}

export type FxUpdate = (p: number) => void;

/* ---------------------------------------------------------------- 共通 */

export const COL = { me: 0x35d0ba, opp: 0xff5d8f, gold: 0xffc94a, white: 0xffffff };
export const PARTY = [COL.me, COL.opp, COL.gold, COL.white];

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const easeOut = (x: number) => 1 - (1 - x) ** 3;
export const easeIn = (x: number) => x * x * x;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export function hash(a: number, b: number): number {
  const v = Math.sin(a * 91.17 + b * 47.53) * 24634.6345;
  return v - Math.floor(v);
}

/* ---------------------------------------------------------------- 演出 */

const EFFECTS: Record<ClearFxKind, (c: FxKit) => FxUpdate> = {
  /** K そろった列が白く膨らんでから爆発し、小さなブロックが回転しながら飛び散る */
  explode(c) {
    const { cs, size, restZ, origin } = c;
    const ghosts = c.cells.map((k) => c.ghost(k));
    const debris = c.cells.flatMap((k) =>
      Array.from({ length: 8 }, (_, j) => {
        const color = j % 3 === 0 ? COL.white : j % 3 === 1 ? k.color : COL.gold;
        const a = (j / 8) * Math.PI * 2 + k.rand * 6;
        const sp = cs * (2.6 + hash(k.index, j) * 4.5);
        return {
          k,
          m: c.mesh(c.geo.mini, color, j % 3 !== 1 ? 0.6 : 0.15),
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          vz: cs * (3 + hash(k.index, j + 9) * 6),
          spin: (hash(k.index, j + 3) - 0.5) * 14,
        };
      })
    );
    const light = c.light(COL.white);
    const flash = c.glow(origin.x, origin.y, COL.white);
    return (p) => {
      if (p < 0.12) {
        const f = p / 0.12;
        ghosts.forEach((g) => c.pose(g, { lift: 0.4 * f, scale: 1 + 0.18 * f, white: 0.9 * f }));
      } else {
        ghosts.forEach((g) => (g.visible = false));
        const t = (p - 0.12) / 0.88;
        for (const d of debris) {
          d.m.visible = true;
          d.m.position.set(d.k.x + d.vx * easeOut(t), d.k.y + d.vy * easeOut(t), restZ + d.vz * t - cs * 9 * t * t);
          d.m.rotation.set(d.spin * t, d.spin * 0.7 * t, d.spin * 0.4 * t);
          d.m.scale.setScalar(1 - t * 0.55);
          d.m.material.opacity = 1 - easeIn(t);
        }
      }
      const burst = clamp01((p - 0.1) / 0.3);
      light.intensity = p < 0.1 ? 0 : 9 * (1 - burst) ** 2;
      flash.material.opacity = p < 0.1 ? 0 : 0.9 * (1 - burst);
      flash.scale.setScalar(size * (0.3 + 0.9 * burst));
      c.shake(p < 0.12 ? 0 : cs * 0.35 * (1 - clamp01((p - 0.12) / 0.4)), p);
    };
  },

  /** N 光りながら手前へ打ち上がり、色とりどりの小さな光るブロックになって球状に開く */
  fireworks(c) {
    const { cs, restZ } = c;
    const shells = c.cells.map((k) => ({ k, m: c.ghost(k) }));
    const stars = c.cells.flatMap((k) =>
      Array.from({ length: 12 }, (_, j) => {
        // 球の上に散らばる向き（フィボナッチ球）
        const yv = 1 - (j / 11) * 2;
        const rad = Math.sqrt(1 - yv * yv);
        const th = j * 2.399963 + k.rand * 6;
        return { k, m: c.mesh(c.geo.star, PARTY[(j + k.index) % 4], 1), dir: [Math.cos(th) * rad, yv, Math.sin(th) * rad] };
      })
    );
    const pops = c.cells.map((k) => ({ k, g: c.glow(k.x, k.y, COL.white) }));
    const light = c.light(COL.gold);
    return (p) => {
      let bright = 0;
      for (const { k, m } of shells) {
        const local = clamp01((p - k.distN * 0.25) / 0.75);
        if (local <= 0) { c.pose(m, {}); continue; }
        if (local < 0.3) {
          const a = easeOut(local / 0.3);
          c.pose(m, { dy: cs * 2.4 * a, lift: 4 * a, scale: 1 - 0.55 * a, white: 0.8, rz: a * 6, rx: a * 3 });
        } else m.visible = false;
      }
      for (const { k, g } of pops) {
        const local = clamp01((p - k.distN * 0.25) / 0.75);
        const u = clamp01((local - 0.3) / 0.7);
        g.position.set(k.x, k.y + cs * 2.4, restZ + cs * 4);
        g.material.opacity = local < 0.3 ? 0 : 0.8 * (1 - clamp01(u / 0.25));
        g.scale.setScalar(cs * (1 + 3 * u) + 0.01);
        if (local >= 0.3) bright = Math.max(bright, 1 - u);
      }
      for (const s of stars) {
        const { k, dir } = s;
        const local = clamp01((p - k.distN * 0.25) / 0.75);
        if (local < 0.3) { s.m.visible = false; continue; }
        const u = (local - 0.3) / 0.7;
        const rr = cs * 2 * easeOut(u);
        s.m.visible = true;
        s.m.position.set(k.x + dir[0] * rr, k.y + cs * 2.4 + dir[1] * rr - cs * 1.4 * u * u, restZ + cs * 4 + dir[2] * rr);
        s.m.rotation.set(u * 5, u * 7, 0);
        s.m.scale.setScalar(1 - u * 0.6);
        s.m.material.opacity = 1 - easeIn(u);
      }
      light.intensity = 5 * bright;
    };
  },

  /** U 置いた場所から両端へパタパタ裏返って金色になり、一斉に弾ける */
  flipGold(c) {
    const { cs, restZ } = c;
    const GOLD = new THREE.Color(COL.gold);
    const ghosts = c.cells.map((k) => ({ k, m: c.ghost(k) }));
    const stars = c.cells.flatMap((k) =>
      Array.from({ length: 5 }, (_, j) => ({ k, j, m: c.mesh(c.geo.star, j % 2 ? COL.gold : COL.white, 1) }))
    );
    const pops = c.cells.map((k) => c.glow(k.x, k.y, COL.gold));
    const light = c.light(COL.gold);
    const POP = 0.72;
    return (p) => {
      let flipped = 0;
      for (const { k, m } of ghosts) {
        if (p >= POP + 0.06) { m.visible = false; continue; }
        const local = clamp01((p - (Math.abs(k.along - k.alongOrigin) / 6) * 0.42) / 0.2);
        const rot = Math.PI * easeInOut(local);
        const swell = clamp01((p - POP) / 0.06);
        c.pose(m, {
          lift: 1.3 * Math.sin(Math.PI * local) + 0.3 * swell,
          rx: k.line === 'col' ? rot : 0, ry: k.line === 'row' ? rot : 0,
          scale: 1 + 0.3 * swell, white: 0.6 * swell,
        });
        if (local > 0.5) {
          m.material.color.lerp(GOLD, 0.9);
          m.material.emissive.set(COL.gold).multiplyScalar(0.35 + 0.5 * swell);
          flipped += 1;
        }
      }
      const u = clamp01((p - POP - 0.06) / (1 - POP - 0.06));
      const on = p >= POP + 0.06;
      for (const s of stars) {
        if (!on) { s.m.visible = false; continue; }
        const { k, j } = s;
        const a = (j / 5) * Math.PI * 2 + k.rand * 6, h = hash(k.index, j);
        const sp = cs * (0.8 + h * 1.6) * easeOut(u);
        s.m.visible = true;
        s.m.position.set(k.x + Math.cos(a) * sp, k.y + Math.sin(a) * sp, restZ + cs * (3 + h * 4) * easeOut(u));
        s.m.rotation.set(u * 6, u * 8, 0);
        s.m.scale.setScalar(1.2 - u * 0.8);
        s.m.material.opacity = 1 - easeIn(u);
      }
      for (const g of pops) {
        g.material.opacity = on ? 0.9 * (1 - u) ** 2 : 0;
        g.scale.setScalar(cs * (1.2 + 2.5 * easeOut(u)) + 0.01);
      }
      light.intensity = on ? 8 * (1 - clamp01(u / 0.4)) ** 2 : 2.5 * (flipped / c.cells.length);
      c.shake(on ? cs * 0.22 * (1 - clamp01(u / 0.35)) : 0, p);
    };
  },

  /** V 赤く熱せられ、平たく溶けて盤面に沈む。火の粉が立ちのぼる */
  melt(c) {
    const { cs, restZ } = c;
    const HOT1 = new THREE.Color(0xff5a1f), HOT2 = new THREE.Color(0xffd25a);
    const ghosts = c.cells.map((k) => ({ k, m: c.ghost(k), g: c.glow(k.x, k.y, 0xff7a2e) }));
    const embers = c.cells.flatMap((k) =>
      Array.from({ length: 6 }, (_, j) => ({ k, j, h: hash(k.index, j), m: c.mesh(c.geo.spark, j % 2 ? 0xff7a2e : COL.gold, 1) }))
    );
    const light = c.light(0xff7a2e);
    light.position.z = cs * 1.5;
    return (p) => {
      let heatSum = 0;
      for (const { k, m, g } of ghosts) {
        const d = k.distN * 0.15;
        const heat = clamp01((p - d) / 0.3);
        const melt = clamp01((p - 0.25 - d) / 0.55);
        heatSum += heat * (1 - melt);
        if (melt >= 1) { m.visible = false; g.material.opacity = 0; continue; }
        c.pose(m, {});
        const sz = 1 - 0.9 * easeIn(melt);
        const sxy = 1 + 0.28 * easeOut(melt) + 0.03 * Math.sin(p * 50 + k.rand * 9) * heat;
        m.scale.set(sxy, sxy, sz);
        m.position.z = restZ * sz - cs * 0.35 * easeIn(melt);
        m.material.color.lerp(HOT1, heat * 0.9).lerp(HOT2, clamp01(melt * 1.5) * 0.7);
        m.material.emissive.copy(HOT1).lerp(HOT2, melt).multiplyScalar(0.25 + 0.75 * heat);
        m.material.opacity = 1 - clamp01((melt - 0.75) / 0.25);
        g.position.z = restZ + cs * 0.5;
        g.material.opacity = 0.55 * heat * (1 - melt);
        g.scale.setScalar(cs * (1.4 + 0.8 * melt) + 0.01);
      }
      for (const e of embers) {
        const { k, j, h } = e;
        const local = clamp01((p - 0.2 - k.distN * 0.15 - h * 0.25) / 0.5);
        e.m.visible = local > 0 && local < 1;
        if (!e.m.visible) continue;
        e.m.position.set(
          k.x + (h - 0.5) * cs * 0.8 + Math.sin(local * 8 + j) * cs * 0.3,
          k.y + (hash(k.index, j + 7) - 0.5) * cs * 0.8 + cs * 1.2 * local,
          restZ + cs * 6 * local
        );
        e.m.rotation.set(local * 6, local * 4, 0);
        e.m.scale.setScalar(0.9 - local * 0.6);
        e.m.material.opacity = 1 - local;
      }
      light.intensity = 6 * (heatSum / c.cells.length);
    };
  },

  /* ---------------------------------------------------------------- 静かな演出（5〜7つ並びで消えたとき） */

  /** 各ブロックが自分の中心へ小さくなって消える */
  shrink(c) {
    const ghosts = c.cells.map((k) => c.ghost(k));
    return (p) => { for (const m of ghosts) c.pose(m, { scale: 1 - easeIn(p) }); };
  },

  /** 置いた場所から並びの端へ、1マスずつ順に小さくなる */
  shrinkOut(c) {
    const ghosts = c.cells.map((k) => ({ k, m: c.ghost(k) }));
    return (p) => {
      for (const { k, m } of ghosts) c.pose(m, { scale: 1 - easeIn(clamp01((p - k.distN * 0.44) / 0.56)) });
    };
  },

  /** 4分の1回転しながら小さくなって消える */
  twist(c) {
    const ghosts = c.cells.map((k) => c.ghost(k));
    return (p) => { for (const m of ghosts) c.pose(m, { rz: (Math.PI / 2) * easeOut(p), scale: 1 - easeIn(p) }); };
  },

  /** 小さな4つに分かれ、その場で少し離れながら小さくなって消える（飛び散らない） */
  split(c) {
    const { cs, restZ } = c;
    const ghosts = c.cells.map((k) => c.ghost(k));
    const parts = c.cells.flatMap((k) =>
      Array.from({ length: 4 }, (_, i) => ({ k, m: c.mesh(c.geo.quarter, k.color), dx: i % 2 ? 1 : -1, dy: i < 2 ? 1 : -1 }))
    );
    return (p) => {
      for (const m of ghosts) c.pose(m, { opacity: p < 0.12 ? 1 : 0 });
      const t = clamp01((p - 0.12) / 0.88);
      for (const q of parts) {
        q.m.visible = p >= 0.12 && t < 1;
        const off = cs * (0.25 + 0.12 * easeOut(t));
        q.m.position.set(q.k.x + q.dx * off, q.k.y + q.dy * off, restZ);
        q.m.scale.setScalar(Math.max(0.001, 1 - easeIn(t)));
      }
    };
  },

  /** 一瞬だけ少しふくらんでから、すっと小さくなって消える */
  pop(c) {
    const ghosts = c.cells.map((k) => c.ghost(k));
    return (p) => {
      const up = Math.sin(Math.PI * clamp01(p / 0.35)) * 0.1;
      const down = easeIn(clamp01((p - 0.25) / 0.75));
      for (const m of ghosts) c.pose(m, { scale: (1 + up) * (1 - down) });
    };
  },

  /** 並びの端から、置いた場所に向かって1マスずつ小さくなる（置いたピースが最後に消える） */
  shrinkIn(c) {
    const ghosts = c.cells.map((k) => ({ k, m: c.ghost(k) }));
    return (p) => {
      for (const { k, m } of ghosts) c.pose(m, { scale: 1 - easeIn(clamp01((p - (1 - k.distN) * 0.44) / 0.56)) });
    };
  },

  /** 置いた場所へ少しずつ寄りながら小さくなり、1か所にまとまって消える */
  gather(c) {
    const { origin } = c;
    const ghosts = c.cells.map((k) => ({ k, m: c.ghost(k) }));
    return (p) => {
      const e = easeInOut(p);
      for (const { k, m } of ghosts) {
        c.pose(m, { dx: (origin.x - k.x) * 0.6 * e, dy: (origin.y - k.y) * 0.6 * e, scale: 1 - easeIn(p) });
      }
    };
  },

  /** 並びの端の方向へ半マスほどすべりながら、薄くなって消える */
  slide(c) {
    const { cs } = c;
    const ghosts = c.cells.map((k) => ({ k, m: c.ghost(k) }));
    return (p) => {
      for (const { k, m } of ghosts) {
        const side = Math.abs(k.along - k.alongOrigin) < 0.5 ? 0 : Math.sign(k.along - k.alongOrigin);
        const shift = cs * 0.5 * easeOut(p) * side;
        // 横の並びは左右へ、縦の並びは上下へ（画面の下向きが -y）
        c.pose(m, { dx: k.line === 'row' ? shift : 0, dy: k.line === 'col' ? -shift : 0, opacity: 1 - easeIn(p) });
      }
    };
  },
};

export function startClearFx(kind: ClearFxKind, kit: FxKit): FxUpdate {
  return EFFECTS[kind](kit);
}

/**
 * タイルの炎（連続プレイ日数の火）の並び。どのタイルを何色で置き、列ごとにどう背が揺れるかを決める。
 * 描くのは StreakFlame.tsx。ここは React Native を import しない（Node のテストから確かめる）。
 *
 * 列は真ん中ほど高く、芯（真ん中の根元）ほど明るい色になる。
 * 揺れは「列の背の高さ」を決まった順に行き来させて出す（heights を順にたどってくり返す）。
 * 背が低くなった列は、上のタイルから消える。
 */
import type { FlameStage } from '../hooks/playStreak';

/** 炎の色（外 → 芯）。段階の colors の数だけ先頭から使う */
export const FIRE = ['#C92A1E', '#FF3B2F', '#FF7A2E', '#FFB238', '#FFE27A', '#FFF8E1'] as const;
export const GOLD = '#FFD45A';

/** タイル1枚の大きさとすき間（連続プレイの枠 92×76 の中での pt） */
export const FLAME_CELL = 6;
export const FLAME_GAP = 1.2;
export const FLAME_STEP = FLAME_CELL + FLAME_GAP;
/** 1つの列が背の高さを行き来する回数（これをくり返す） */
export const FLICKER_STEPS = 10;

export interface FlameTile {
  /** 下から何段目か（0 = 根元） */
  row: number;
  color: string;
}

export interface FlameColumn {
  /** 炎の左端から何列目か */
  col: number;
  tiles: FlameTile[];
  /** 揺れるあいだにたどる背の高さ（行の数。1〜maxRows） */
  heights: number[];
}

export interface TileFlameLayout {
  columns: FlameColumn[];
  /** 金のタイルの色（テストで見分けるため） */
  gold: string;
  /** 炎の幅（pt） */
  width: number;
}

/** 0〜1 の決まった乱数 */
export function flameHash(n: number): number {
  const v = Math.sin(n * 91.17) * 24634.6345;
  return v - Math.floor(v);
}

/** なめらかに揺れる値（-1〜1 くらい） */
function noise(x: number): number {
  return Math.sin(x) * 0.5 + Math.sin(x * 2.3 + 1.7) * 0.3 + Math.sin(x * 5.1 + 0.4) * 0.2;
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

export function tileFlameLayout(stage: FlameStage): TileFlameLayout {
  const { cols, maxRows } = stage;
  const palette = FIRE.slice(0, Math.max(1, stage.colors));
  const columns: FlameColumn[] = [];

  for (let c = 0; c < cols; c++) {
    const u = (c + 0.5) / cols - 0.5;               // -0.5〜0.5
    const shape = Math.cos(u * Math.PI) ** 1.3;      // 真ん中が高い
    const core = 1 - Math.abs(u) * 2;                // 1 = 真ん中

    const heights = Array.from({ length: FLICKER_STEPS }, (_, k) =>
      Math.max(1, Math.min(maxRows, Math.round(maxRows * clamp01(shape + noise(k * 0.9 + c * 1.9) * 0.2))))
    );
    const tallest = Math.max(...heights);
    const usual = Math.round(maxRows * shape);

    const tiles: FlameTile[] = [];
    for (let r = 0; r < tallest; r++) {
      const h = r / Math.max(1, maxRows - 1);       // 0 = 根元、1 = 一番上
      const heat = clamp01(core * 0.95 - h * 0.6 + 0.25);
      let color: string = palette[Math.min(palette.length - 1, Math.floor(heat * palette.length))];
      // 100日：炎のふち（列の上の方と、外側の列）に金のタイルが混ざる
      if (stage.gold && (r >= usual - 2 || Math.abs(u) > 0.38) && flameHash(c * 31 + r * 7) > 0.55) color = GOLD;
      tiles.push({ row: r, color });
    }
    columns.push({ col: c, tiles, heights });
  }

  return { columns, gold: GOLD, width: cols * FLAME_STEP - FLAME_GAP };
}

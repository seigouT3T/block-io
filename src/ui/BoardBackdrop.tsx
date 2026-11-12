/**
 * 背景に薄く敷く、対局の途中のような盤面。ゆっくりブロックが置かれたり、行がそろって消えたりする。
 * 「2色で1つの盤面を取り合うゲーム」だと、開いた瞬間に分かるようにする。
 * 2人の色の組み合わせ（theme の COLOR_PAIRS）は、画面を開くたびにランダムに決まる。
 * ホーム・「ひとりで」の一覧・マッチ選択画面・ランキング画面・設定・プロフィールで使う。親の後ろいっぱいに敷く（触れない）。
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';

import { COLORS, COLOR_PAIRS, RADIUS } from './theme';

/* ------------------------------------------------------------------ 背景の盤面 */

/** 対局の途中のような並び（固定）。a = 自分、b = 相手 */
const PATTERN = [
  '..aa....bb', '..aa...bbb', 'a......b..', 'aaa...bb..', '....bb...a',
  '.a..b...aa', '.aa.b....a', '.a....bb..', 'bbb..aaa..', 'b....a....',
  '..bb...aa.', '..b....a..', 'aa...bb...', 'a....b..bb', '....aaa..b',
  '.bb......b', '.b..aa....', '...aa..bbb', 'bb.....b..', 'b..aa.....',
];
const COLS = 10;
const GAP = 4;
const SIDE = 7;

/** 文字1つをマスの値（0 = 空き、1 = 自分、2 = 相手）にする */
function cellValue(ch: string): number {
  return ch === 'a' ? 1 : ch === 'b' ? 2 : 0;
}

/** 何ミリ秒ごとに1つ置くか */
const PLACE_EVERY_MS = 650;
/** 行がそろってから消え始めるまでと、消えるのにかける時間 */
const CLEAR_WAIT_MS = 220;
const CLEAR_MS = 380;

/**
 * 次に置く場所を決める。埋まっている行ほど選ばれやすくして、ときどき行がそろうようにする。
 * 置ける場所が無ければ null。clearing の行（消えている途中）には置かない
 */
function pickPlacement(cells: readonly number[], rowCount: number, clearing: ReadonlySet<number>): number[] | null {
  const rows: { row: number; weight: number }[] = [];
  for (let r = 0; r < rowCount; r++) {
    if (clearing.has(r)) continue;
    let filled = 0;
    for (let c = 0; c < COLS; c++) if (cells[r * COLS + c] !== 0) filled += 1;
    if (filled < COLS) rows.push({ row: r, weight: (filled + 1) ** 2 });
  }
  if (rows.length === 0) return null;

  let pick = Math.random() * rows.reduce((n, x) => n + x.weight, 0);
  const { row } = rows.find((x) => (pick -= x.weight) < 0) ?? rows[rows.length - 1];
  const empty = [];
  for (let c = 0; c < COLS; c++) if (cells[row * COLS + c] === 0) empty.push(c);
  const col = empty[Math.floor(Math.random() * empty.length)];

  // ときどき縦2マス。それ以外は空いているぶんだけ横に1〜3マス
  const below = (row + 1) * COLS + col;
  if (Math.random() < 0.25 && row + 1 < rowCount && !clearing.has(row + 1) && cells[below] === 0) {
    return [row * COLS + col, below];
  }
  const length = 1 + Math.floor(Math.random() * 3);
  const placed = [row * COLS + col];
  for (let c = col + 1; c < COLS && placed.length < length && cells[row * COLS + c] === 0; c++) {
    placed.push(row * COLS + c);
  }
  return placed;
}

/**
 * 背景の盤面。ゆっくり自分と相手が交互にブロックを置き、行がそろうと消える。
 * 「視差効果を減らす」がオンのときは動かさない
 */
export function BoardBackdrop() {
  const { width, height } = useWindowDimensions();
  // 2人の色の組み合わせは、画面を開くたびにランダムに選ぶ（対局の色とは別）
  const [pair] = useState(() => COLOR_PAIRS[Math.floor(Math.random() * COLOR_PAIRS.length)]);
  const colorOf = (value: number) => (value === 1 ? pair.me : value === 2 ? pair.them : COLORS.cellEmpty);
  const size = (width - SIDE * 2 - GAP * (COLS - 1)) / COLS;
  // 画面の高さぶん並べる。足りなければ並びを繰り返す
  const rowCount = Math.ceil(height / (size + GAP));

  const initial = useMemo(
    () => Array.from({ length: rowCount * COLS }, (_, i) =>
      cellValue(PATTERN[Math.floor(i / COLS) % PATTERN.length][i % COLS])),
    [rowCount]
  );
  const [cells, setCells] = useState(initial);
  const cellsRef = useRef(cells);
  cellsRef.current = cells;

  // マスごとの出方（0 = 見えない、1 = 置いてある）。大きさと濃さを一緒に動かす
  const anims = useMemo(
    () => initial.map(() => {
      const value = new Animated.Value(1);
      const scale = value.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });
      return { value, scale };
    }),
    [initial]
  );

  useEffect(() => {
    setCells(initial);
    cellsRef.current = initial;

    let alive = true;
    let reduceMotion = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => { reduceMotion = on; })
      .catch(() => {});

    let owner = 1;
    const clearing = new Set<number>();
    const timers: ReturnType<typeof setTimeout>[] = [];

    const clearRow = (row: number) => {
      const at = Array.from({ length: COLS }, (_, c) => row * COLS + c);
      Animated.parallel(
        at.map((i) => Animated.timing(anims[i].value, {
          toValue: 0, duration: CLEAR_MS, easing: Easing.in(Easing.cubic), useNativeDriver: true,
        }))
      ).start(() => {
        if (!alive) return;
        const next = cellsRef.current.slice();
        for (const i of at) next[i] = 0;
        cellsRef.current = next;
        setCells(next);
        clearing.delete(row);
      });
    };

    const id = setInterval(() => {
      if (reduceMotion) return;
      const placed = pickPlacement(cellsRef.current, rowCount, clearing);
      if (!placed) return;

      const next = cellsRef.current.slice();
      for (const i of placed) {
        next[i] = owner;
        anims[i].value.setValue(0);
        Animated.spring(anims[i].value, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }).start();
      }
      owner = owner === 1 ? 2 : 1;
      cellsRef.current = next;
      setCells(next);

      // そろった行を少し見せてから消す
      for (const row of new Set(placed.map((i) => Math.floor(i / COLS)))) {
        if (clearing.has(row)) continue;
        let full = true;
        for (let c = 0; c < COLS; c++) if (next[row * COLS + c] === 0) full = false;
        if (!full) continue;
        clearing.add(row);
        timers.push(setTimeout(() => { if (alive) clearRow(row); }, CLEAR_WAIT_MS));
      }
    }, PLACE_EVERY_MS);

    return () => {
      alive = false;
      clearInterval(id);
      for (const t of timers) clearTimeout(t);
    };
  }, [initial, anims, rowCount]);

  return (
    <View pointerEvents="none" style={styles.backdrop}>
      {Array.from({ length: rowCount }, (_, r) => (
        <View key={r} style={styles.backdropRow}>
          {Array.from({ length: COLS }, (_, c) => {
            const i = r * COLS + c;
            const value = cells[i] ?? 0;
            return (
              <View key={c} style={[styles.backdropCell, { width: size, height: size }]}>
                {value !== 0 ? (
                  <Animated.View
                    style={[
                      styles.backdropBlock,
                      {
                        backgroundColor: colorOf(value),
                        opacity: anims[i].value,
                        transform: [{ scale: anims[i].scale }],
                      },
                    ]}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: SIDE,
    right: SIDE,
    gap: GAP,
    opacity: 0.35,
  },
  backdropRow: { flexDirection: 'row', gap: GAP },
  backdropCell: { borderRadius: RADIUS.cell + 1, backgroundColor: COLORS.cellEmpty },
  backdropBlock: { flex: 1, borderRadius: RADIUS.cell + 1 },
});

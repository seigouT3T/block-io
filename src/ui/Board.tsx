/**
 * 盤面（8x8）。
 *
 * 置いたブロックは「誰が置いたか」の色で残る。2人で1つの盤面を共有するので、
 * 盤面を見ただけで取り合いの状況が分かるようにしている。
 *
 * ドラッグ中の仮表示（置ける＝緑・置けない＝赤）と、
 * ラインが消えたときの光らせる演出もここが持つ。
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { SIZE } from '../game/engine';
import type { ClearResult } from '../game/engine';
import { cellOffset, cellSizeFor } from './dragMath';
import { CELL_GAP, COLORS, RADIUS, cellColor } from './theme';

/** 画面上での盤面の位置と大きさ。ドラッグした指の位置をマスに直すのに使う */
export interface BoardRect {
  pageX: number;
  pageY: number;
  size: number;
  cellSize: number;
}

export interface BoardPreview {
  /** 仮表示するマス（盤外にはみ出したぶんは呼び出し側で除いてある） */
  cells: [number, number][];
  valid: boolean;
}

interface Props {
  board: number[];
  size: number;
  preview: BoardPreview | null;
  /** 直前に消えたライン。変わるたびに光らせる */
  clearing: ClearResult | null;
  /** 詰んだときに、置けなかったことを示すため盤面を赤く縁取る */
  stuck?: boolean;
  /**
   * 今の手番の色。ふちをこの色にして、誰の番かを示す。
   * 対局画面から文字の表示を減らしたぶん、ここで伝えている。
   */
  turnColor?: string;
  onMeasured?: (rect: BoardRect) => void;
}

// マスの位置の計算は dragMath と共有する。
// ここと指の位置の計算がずれると「見た目と置ける場所が1マスずれる」ので、
// 式を2か所に書かないようにしている。
export { cellOffset, cellSizeFor } from './dragMath';

function BoardComponent({ board, size, preview, clearing, stuck, turnColor, onMeasured }: Props) {
  const ref = useRef<View>(null);
  const flash = useRef(new Animated.Value(0)).current;
  const cellSize = cellSizeFor(size);

  // 消えたラインを一瞬光らせる
  useEffect(() => {
    if (!clearing || clearing.count === 0) return;
    flash.setValue(0);
    Animated.sequence([
      Animated.timing(flash, { toValue: 1, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(flash, { toValue: 0, duration: 340, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [clearing, flash]);

  const handleLayout = (_e: LayoutChangeEvent) => {
    // 指の位置（画面座標）とマスを対応づけるので、画面上の絶対位置が必要になる
    ref.current?.measureInWindow((pageX, pageY, width) => {
      onMeasured?.({ pageX, pageY, size: width, cellSize: cellSizeFor(width) });
    });
  };

  // 仮表示するマスを引きやすい形にしておく
  const previewAt = new Set<number>();
  if (preview) for (const [r, c] of preview.cells) previewAt.add(r * SIZE + c);

  // 光らせるマス（消えた行と列）
  const flashAt = new Set<number>();
  if (clearing) {
    for (const r of clearing.rows) for (let c = 0; c < SIZE; c++) flashAt.add(r * SIZE + c);
    for (const c of clearing.cols) for (let r = 0; r < SIZE; r++) flashAt.add(r * SIZE + c);
  }

  const cells = [];
  for (let i = 0; i < SIZE * SIZE; i++) {
    const row = Math.floor(i / SIZE);
    const col = i % SIZE;
    const value = board[i];
    const isPreview = previewAt.has(i);

    // 仮表示は、置ける／置けないで色を変える。置いたブロックより上に見せる
    let background = cellColor(value);
    if (isPreview) background = preview!.valid ? COLORS.ok : COLORS.ng;

    cells.push(
      <View
        key={i}
        style={[
          styles.cell,
          {
            left: cellOffset(col, cellSize),
            top: cellOffset(row, cellSize),
            width: cellSize,
            height: cellSize,
            backgroundColor: background,
            opacity: isPreview ? (preview!.valid ? 0.85 : 0.6) : 1,
          },
          value === 0 && !isPreview && styles.cellEmpty,
        ]}
      />
    );
  }

  const flashes = [];
  for (const i of flashAt) {
    const row = Math.floor(i / SIZE);
    const col = i % SIZE;
    flashes.push(
      <Animated.View
        key={`f${i}`}
        pointerEvents="none"
        style={[
          styles.cell,
          {
            left: cellOffset(col, cellSize),
            top: cellOffset(row, cellSize),
            width: cellSize,
            height: cellSize,
            backgroundColor: '#FFFFFF',
            opacity: flash,
          },
        ]}
      />
    );
  }

  return (
    <View
      ref={ref}
      onLayout={handleLayout}
      style={[
        styles.board,
        { width: size, height: size },
        turnColor ? { borderColor: turnColor, borderWidth: 2 } : null,
        stuck && styles.boardStuck,
      ]}
    >
      {cells}
      {flashes}
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    position: 'relative',
    overflow: 'hidden',
  },
  boardStuck: {
    borderColor: COLORS.ng,
    borderWidth: 2,
  },
  cell: {
    position: 'absolute',
    borderRadius: RADIUS.cell,
  },
  cellEmpty: {
    borderWidth: 1,
    borderColor: COLORS.cellEmptyEdge,
  },
});

export const Board = React.memo(BoardComponent);

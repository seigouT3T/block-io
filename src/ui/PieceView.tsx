/**
 * ピース1枚の見た目。手札の表示と、ドラッグ中に指について来る影の両方で使う。
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { CELL_GAP, RADIUS } from './theme';

interface Props {
  cells: readonly (readonly [number, number])[];
  width: number;
  height: number;
  cellSize: number;
  color: string;
  /** マスの間の隙間。盤面と合わせたいときに指定する */
  gap?: number;
  opacity?: number;
}

function PieceViewComponent({ cells, width, height, cellSize, color, gap = CELL_GAP, opacity = 1 }: Props) {
  const blocks = cells.map(([r, c], i) => (
    <View
      key={i}
      style={[
        styles.block,
        {
          left: c * (cellSize + gap),
          top: r * (cellSize + gap),
          width: cellSize,
          height: cellSize,
          backgroundColor: color,
        },
      ]}
    />
  ));

  return (
    // 触ったときの座標をピース全体からの相対で取りたいので、
    // 中のブロックには触らせない（手札のドラッグ開始位置の計算に使う）
    <View
      pointerEvents="none"
      style={{
        width: width * cellSize + (width - 1) * gap,
        height: height * cellSize + (height - 1) * gap,
        opacity,
      }}
    >
      {blocks}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    position: 'absolute',
    borderRadius: RADIUS.piece,
  },
});

export const PieceView = React.memo(PieceViewComponent);

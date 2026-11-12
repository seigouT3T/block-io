/**
 * 小さな盤面（「ひとりで」の一覧のプレビュー）。触れないので、View を並べて描くだけ。
 * 対局の盤面（3D）と同じく暗い地に、マスの値の色（theme.cellColor）でブロックを置く。
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { SIZE } from '../game/engine';
import { COLORS, cellColor } from './theme';

interface Props {
  /** SIZE×SIZE のマスの値（0 = 空き） */
  board: readonly number[];
  size: number;
  children?: React.ReactNode;
}

export function MiniBoard({ board, size, children }: Props) {
  const pad = Math.max(3, Math.round(size * 0.05));
  const gap = 1;
  const cell = (size - pad * 2 - gap * (SIZE - 1)) / SIZE;
  const rows = [];
  for (let r = 0; r < SIZE; r++) {
    const cells = [];
    for (let c = 0; c < SIZE; c++) {
      const value = board[r * SIZE + c] ?? 0;
      cells.push(
        <View
          key={c}
          style={{
            width: cell,
            height: cell,
            borderRadius: cell * 0.2,
            backgroundColor: value === 0 ? COLORS.boardCell : cellColor(value),
          }}
        />
      );
    }
    rows.push(<View key={r} style={[styles.row, { gap }]}>{cells}</View>);
  }
  return (
    <View
      style={[styles.root, { width: size, height: size, padding: pad, gap, borderRadius: size * 0.12 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {rows}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: COLORS.boardBg, overflow: 'hidden' },
  row: { flexDirection: 'row' },
});

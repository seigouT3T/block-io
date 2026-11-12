/**
 * プロフィールのアイコン（9×9 のブロック）。画像ファイルは使わず、View で描く。
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AVATAR_SIZE, BACKGROUNDS, avatarBackground, avatarCellColor, avatarOrDefault } from './avatars';

interface Props {
  /** 81文字のアイコン（avatars.ts） */
  avatar: string;
  size: number;
}

export function Avatar({ avatar, size }: Props) {
  const value = avatarOrDefault(avatar);
  const pad = size * 0.08;
  // 小さく出すときはすき間を詰める（つぶれて見えないように）
  const gap = size >= 60 ? 1 : 0;
  const cell = (size - pad * 2 - gap * (AVATAR_SIZE - 1)) / AVATAR_SIZE;
  const rows = [];
  for (let r = 0; r < AVATAR_SIZE; r++) {
    const cells = [];
    for (let c = 0; c < AVATAR_SIZE; c++) {
      const color = avatarCellColor(value, r * AVATAR_SIZE + c);
      cells.push(
        <View
          key={c}
          style={{
            width: cell,
            height: cell,
            borderRadius: gap ? cell * 0.22 : 0,
            backgroundColor: color ?? 'transparent',
          }}
        />
      );
    }
    rows.push(<View key={r} style={[styles.row, { gap }]}>{cells}</View>);
  }
  return (
    <View
      style={[styles.root, { width: size, height: size, borderRadius: size * 0.24, padding: pad, gap, backgroundColor: BACKGROUNDS[avatarBackground(value)].color }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {rows}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  row: { flexDirection: 'row' },
});

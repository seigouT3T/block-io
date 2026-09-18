/**
 * ホーム。表題と「プレイ」だけ。
 *
 * 遊び方・難易度・戦績はすべて他のタブへ移した。
 * このゲームは起動してすぐ1局始められることが一番大事なので、
 * ここに置くのは押すべきボタン1つにしている。
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { COLORS, RADIUS, SPACING, seatColor } from '../ui/theme';

interface Props {
  onPlay: () => void;
}

export function HomeScreen({ onPlay }: Props) {
  const { t } = useI18n();

  return (
    <View style={styles.root}>
      <View style={styles.titleBlock}>
        <View style={styles.logoRow}>
          <View style={[styles.logoBlock, { backgroundColor: seatColor(0) }]} />
          <View style={[styles.logoBlock, { backgroundColor: seatColor(0) }]} />
          <View style={styles.logoGap} />
          <View style={[styles.logoBlock, { backgroundColor: seatColor(1) }]} />
          <View style={[styles.logoBlock, { backgroundColor: seatColor(1) }]} />
        </View>
        <Text style={styles.title}>
          BLOCK<Text style={styles.titleAccent}>.io</Text>
        </Text>
      </View>

      <Pressable
        onPress={onPlay}
        style={({ pressed }) => [styles.playButton, pressed && styles.playButtonPressed]}
      >
        <Text style={styles.playText}>{t.home.play}</Text>
      </Pressable>

      {/* 下に余白をとって、ボタンを画面のやや上に置く */}
      <View style={styles.spacer} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },

  titleBlock: { alignItems: 'center', gap: SPACING.md },
  logoRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  logoBlock: { width: 16, height: 16, borderRadius: 4 },
  logoGap: { width: 6 },
  title: {
    color: COLORS.text,
    fontSize: 52,
    fontWeight: '800',
    letterSpacing: -1.5,
  },
  titleAccent: { color: COLORS.ok },

  playButton: {
    marginTop: SPACING.xxl + SPACING.lg,
    backgroundColor: COLORS.ok,
    borderRadius: RADIUS.card,
    paddingVertical: SPACING.lg,
    width: '68%',
    alignItems: 'center',
  },
  playButtonPressed: { opacity: 0.8 },
  playText: { color: COLORS.bg, fontSize: 20, fontWeight: '800' },

  spacer: { height: '18%' },
});

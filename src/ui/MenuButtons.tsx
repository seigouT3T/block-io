/**
 * ホームのボタン。大きな「プレイ」を1つ、その下に「ひとりで」「チュートリアル」「設定」をアイコン付きの小さな四角で横に並べる。
 * 下には theme の BUTTON_RAISED（下にずらした影）で厚みを出し、プレイの上をときどき光がすっと流れる。試作は .expo/buttons/buttons.html の案D（並べ方）と案C（つや）。
 * アイコンは Ionicons（なめらかな線のアイコン）。
 */
import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ButtonShine } from './ButtonShine';
import { COLORS, RADIUS, SPACING, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from './theme';

/**
 * アイコン。Ionicons（@expo/vector-icons。フォントで描くので、ネイティブの部品は増えない）を使う。
 * play = 再生、solo = 人、book = 本（チュートリアル）、gear = 歯車（設定）
 */
const ICONS = {
  play: 'play',
  solo: 'person',
  book: 'book',
  gear: 'settings-sharp',
} as const satisfies Record<string, keyof typeof Ionicons.glyphMap>;
type IconName = keyof typeof ICONS;

function MenuIcon({ name, size, color }: { name: IconName; size: number; color: string }) {
  return <Ionicons name={ICONS[name]} size={size} color={color} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}


interface Props {
  labels: { play: string; solo: string; tutorial: string; settings: string };
  onPlay: () => void;
  onSolo: () => void;
  onTutorial: () => void;
  onSettings: () => void;
}

export function MenuButtons({ labels, onPlay, onSolo, onTutorial, onSettings }: Props) {
  return (
    <View style={styles.root}>
      <PlayButton label={labels.play} onPress={onPlay} />
      <View style={styles.row}>
        <SmallButton icon="solo" label={labels.solo} onPress={onSolo} />
        <SmallButton icon="book" label={labels.tutorial} onPress={onTutorial} />
        <SmallButton icon="gear" label={labels.settings} onPress={onSettings} />
      </View>
    </View>
  );
}

function PlayButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.play, pressed && BUTTON_SUNK]}
    >
      {/* ときどき光がすっと流れる（ButtonShine。ランクマッチのボタンと同じ） */}
      <ButtonShine radius={RADIUS.card} />
      <MenuIcon name="play" size={38} color={COLORS.onAccent} />
      <Text style={styles.playText}>{label}</Text>
    </Pressable>
  );
}

function SmallButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.small, pressed && BUTTON_SUNK]}
    >
      <MenuIcon name={icon} size={24} color={COLORS.textMuted} />
      <Text style={styles.smallText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 盤面の背景の上でも読めるように、まとめて地の色の台に載せる
  // 高さは中身で決める（flex: 1 にすると、高さの決まっていない入れ物の中でつぶれてしまう）
  root: {
    alignSelf: 'stretch',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.card + 8,
    padding: SPACING.sm,
    gap: SPACING.sm,
  },
  play: {
    ...BUTTON_RAISED,
    // 4つを縦に並べていたときと同じくらいの高さにする（左のランキングもこの高さになる）
    height: 172,
    // アイコンを文字の上に置く
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.ok,
  },
  playText: { color: COLORS.onAccent, fontSize: 28, fontWeight: '900', letterSpacing: 1 },
  row: { flexDirection: 'row', gap: SPACING.sm },
  small: {
    ...BUTTON_RAISED_PLAIN,
    flex: 1,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 4,
    borderRadius: RADIUS.card,
    backgroundColor: '#F4F6F9',
  },
  smallText: { color: COLORS.text, fontSize: 12, fontWeight: '800' },
  pressedDown: { transform: [{ translateY: 1 }, { scale: 0.98 }], opacity: 0.92 },
});

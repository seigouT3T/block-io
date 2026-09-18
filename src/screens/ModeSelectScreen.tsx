/**
 * 「プレイ」を押したあとのモード選択。
 *
 * ランクマッチとプライベートマッチはサーバーが要るので、
 * FEATURES.online が false の間はこの画面自体を出さない
 * （「プレイ」から直接CPU対戦が始まる。App.tsx 側で分岐している）。
 *
 * 画面は先に作ってある。サーバーが決まったらフラグを true にするだけで出る。
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { COLORS, RADIUS, SPACING, seatColor } from '../ui/theme';

export type PlayMode = 'rank' | 'cpu' | 'private';

interface Props {
  onPick: (mode: PlayMode) => void;
  onBack: () => void;
}

export function ModeSelectScreen({ onPick, onBack }: Props) {
  const { t } = useI18n();

  return (
    <View style={styles.root}>
      <Pressable onPress={onBack} hitSlop={12} style={styles.back}>
        <Text style={styles.backText}>{t.common.back}</Text>
      </Pressable>

      <Text style={styles.title}>{t.modes.title}</Text>

      <View style={styles.list}>
        <ModeButton
          label={t.modes.rank}
          note={t.modes.rankNote}
          color={seatColor(0)}
          onPress={() => onPick('rank')}
        />
        <ModeButton
          label={t.modes.cpu}
          note={t.modes.cpuNote}
          color={seatColor(1)}
          onPress={() => onPick('cpu')}
        />
        <ModeButton
          label={t.modes.private}
          note={t.modes.privateNote}
          color={COLORS.gold}
          onPress={() => onPick('private')}
        />
      </View>
    </View>
  );
}

function ModeButton({
  label, note, color, onPress,
}: { label: string; note: string; color: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.mode, pressed && styles.modePressed]}
    >
      <View style={[styles.stripe, { backgroundColor: color }]} />
      <View style={styles.modeText}>
        <Text style={styles.modeLabel}>{label}</Text>
        <Text style={styles.modeNote}>{note}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: SPACING.lg, gap: SPACING.lg },
  back: { alignSelf: 'flex-start' },
  backText: { color: COLORS.textMuted, fontSize: 15, fontWeight: '600' },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '800' },

  list: { gap: SPACING.md },
  mode: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  modePressed: { backgroundColor: COLORS.surfaceRaised },
  stripe: { width: 5, alignSelf: 'stretch' },
  modeText: { flex: 1, padding: SPACING.lg, gap: 3 },
  modeLabel: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  modeNote: { color: COLORS.textFaint, fontSize: 12 },
});

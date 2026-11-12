/**
 * 設定。言語・振動・ドラッグの感度。ホームの「設定」から開く。
 * 戦績はプロフィール画面に移した（src/ui/RecordSummary.tsx）。
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { useSettings } from '../hooks/useSettings';
import { DEFAULT_DRAG_GAIN, DRAG_GAIN_MAX, DRAG_GAIN_MIN, DRAG_GAIN_STEP } from '../ui/dragMath';
import { BoardBackdrop } from '../ui/BoardBackdrop';
import { GainSlider } from '../ui/GainSlider';
import { LANGS, useI18n } from '../i18n';
import { COLORS, RADIUS, SPACING } from '../ui/theme';

export function SettingsScreen() {
  const { t, lang, setLang } = useI18n();
  const { haptics, setHaptics, dragGain, setDragGain } = useSettings();

  return (
    <View style={styles.root}>
      {/* 後ろにホームと同じ、ゆっくり動く盤面を敷く */}
      <BoardBackdrop />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <Text style={styles.screenTitle}>{t.settings.title}</Text>

        {/* ------------------------------------------------ 言語 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t.settings.language}</Text>
          <View style={styles.choiceRow}>
            {LANGS.map((code) => (
              <Choice
                key={code}
                label={code === 'ja' ? '日本語' : 'English'}
                selected={code === lang}
                onPress={() => setLang(code)}
              />
            ))}
          </View>
        </View>

        {/* ------------------------------------------------ 振動 */}
        <View style={styles.section}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.sectionTitle}>{t.settings.haptics}</Text>
              <Text style={styles.note}>{t.settings.hapticsNote}</Text>
            </View>
            <Switch
              value={haptics}
              onValueChange={setHaptics}
              trackColor={{ false: COLORS.border, true: COLORS.ok }}
              thumbColor={COLORS.text}
            />
          </View>
        </View>

        {/* ------------------------------------------------ ドラッグの感度（1〜2倍） */}
        <View style={styles.section}>
          <View style={styles.gainHead}>
            <Text style={styles.sectionTitle}>{t.settings.dragSensitivity}</Text>
            <Text style={styles.gainValue}>{t.settings.dragGainValue(dragGain.toFixed(1))}</Text>
          </View>
          <GainSlider
            value={dragGain}
            min={DRAG_GAIN_MIN}
            max={DRAG_GAIN_MAX}
            step={DRAG_GAIN_STEP}
            mark={DEFAULT_DRAG_GAIN}
            onChange={setDragGain}
            accessibilityLabel={t.settings.dragSensitivity}
            valueText={t.settings.dragGainValue(dragGain.toFixed(1))}
          />
          <View style={styles.gainScale}>
            <Text style={styles.note}>{t.settings.dragGainValue(DRAG_GAIN_MIN.toFixed(1))}</Text>
            <Text style={styles.note}>{t.settings.dragGainValue(DRAG_GAIN_MAX.toFixed(1))}</Text>
          </View>
          <Text style={styles.note}>{t.settings.dragSensitivityNote}</Text>
          {dragGain !== DEFAULT_DRAG_GAIN ? (
            <Pressable onPress={() => setDragGain(DEFAULT_DRAG_GAIN)} accessibilityRole="button" style={styles.resetGain}>
              <Text style={styles.resetGainText}>
                {t.settings.dragGainStandard}（{t.settings.dragGainValue(DEFAULT_DRAG_GAIN.toFixed(1))}）
              </Text>
            </Pressable>
          ) : null}
        </View>

      </ScrollView>
    </View>
  );
}

function Choice({
  label, selected, onPress,
}: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.choice, selected && styles.choiceOn]}>
      <Text style={[styles.choiceLabel, selected && styles.choiceLabelOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  scroll: { flex: 1 },
  content: { padding: SPACING.lg, gap: SPACING.lg },

  screenTitle: { color: COLORS.text, fontSize: 24, fontWeight: '800' },

  section: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  sectionTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  note: { color: COLORS.textFaint, fontSize: 12, lineHeight: 17 },

  choiceRow: { flexDirection: 'row', gap: SPACING.sm },
  choice: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.surfaceRaised,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  choiceOn: { borderColor: COLORS.ok, backgroundColor: 'rgba(53,208,186,0.12)' },
  choiceLabel: { color: COLORS.textMuted, fontSize: 14, fontWeight: '700' },
  choiceLabelOn: { color: COLORS.okText },

  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  switchText: { flex: 1, gap: 2 },

  gainHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  gainValue: { color: COLORS.okText, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  gainScale: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  resetGain: { alignSelf: 'flex-start', paddingVertical: 6 },
  resetGainText: { color: COLORS.okText, fontSize: 13, fontWeight: '700' },
});

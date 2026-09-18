/**
 * 設定タブ。言語・CPUの強さ・振動。
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import type { Difficulty } from '../game/config';
import { useSettings } from '../hooks/useSettings';
import { LANGS, useI18n } from '../i18n';
import { COLORS, RADIUS, SPACING } from '../ui/theme';

const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard'];

export function SettingsScreen() {
  const { t, lang, setLang } = useI18n();
  const { difficulty, setDifficulty, haptics, setHaptics } = useSettings();

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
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

      {/* ------------------------------------------------ CPUの強さ */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t.settings.difficulty}</Text>
        <View style={styles.choiceRow}>
          {DIFFICULTIES.map((d) => (
            <Choice
              key={d}
              label={t.difficulty[d]}
              selected={d === difficulty}
              onPress={() => setDifficulty(d)}
            />
          ))}
        </View>
        <Text style={styles.note}>{t.difficultyNote[difficulty]}</Text>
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
    </ScrollView>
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
  root: { flex: 1 },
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
  choiceLabelOn: { color: COLORS.ok },

  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  switchText: { flex: 1, gap: 2 },
});

/**
 * 問題・詰ませ問題・盤面おそうじの一覧。ホームの「ひとりで」から開く。
 *
 * 番号を押すとその問題が始まる。解いた問題は自分の色で塗り、
 * まだ解いていない中でいちばん若い番号を縁取って「次はここ」と分かるようにする。
 * どの番号からでも始められる（順番に解かないと開かない、という制限は付けていない）。
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PUZZLE_COUNTS, useCleared, type PuzzleSet } from '../hooks/soloRecords';
import { useI18n } from '../i18n';
import { COLORS, RADIUS, SPACING } from '../ui/theme';

interface Props {
  set: PuzzleSet;
  onPick: (index: number) => void;
}

export function PuzzleListScreen({ set, onPick }: Props) {
  const { t } = useI18n();
  const cleared = useCleared(set);
  const count = PUZZLE_COUNTS[set];
  const indexes = Array.from({ length: count }, (_, i) => i);
  const nextIndex = indexes.findIndex((i) => !cleared.has(i));
  const title = set === 'trap' ? t.challenge.trapTitle : set === 'cleanup' ? t.challenge.cleanupTitle : t.puzzles.title;
  const lead = set === 'trap' ? t.challenge.trapLead : set === 'cleanup' ? t.challenge.cleanupLead : t.puzzles.lead;
  const label = set === 'puzzle' ? t.puzzles.itemLabel : t.challenge.itemLabel;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.screenTitle}>{title}</Text>
      <Text style={styles.lead}>{lead}</Text>

      <View style={styles.grid}>
        {indexes.map((i) => {
          const done = cleared.has(i);
          const next = i === nextIndex;
          return (
            <Pressable
              key={i}
              onPress={() => onPick(i)}
              accessibilityRole="button"
              accessibilityLabel={label(i + 1, done)}
              style={({ pressed }) => [
                styles.item,
                done && styles.itemDone,
                next && styles.itemNext,
                pressed && styles.itemPressed,
              ]}
            >
              <Text style={[styles.itemText, done && styles.itemTextDone]}>{i + 1}</Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: SPACING.lg, gap: SPACING.lg },

  screenTitle: { color: COLORS.text, fontSize: 24, fontWeight: '800' },
  lead: { color: COLORS.textMuted, fontSize: 13, lineHeight: 20 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  item: {
    width: '18.4%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.button,
  },
  itemDone: { backgroundColor: COLORS.ok, borderColor: COLORS.ok },
  itemNext: { borderColor: COLORS.ok, borderWidth: 2 },
  itemPressed: { opacity: 0.7 },
  itemText: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  itemTextDone: { color: COLORS.onAccent },
});

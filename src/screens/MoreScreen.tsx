/**
 * 「さらに表示」タブ。遊び方・ひとりで練習・戦績・ランキング。
 *
 * 一覧を出し、押した項目だけを全面に開く。
 * ホームを1ボタンにしたぶん、説明や記録はここへ集めている。
 *
 * ランキングとレートはサーバーが要るので、FEATURES.online が false の間は
 * 項目ごと出さない（動かないボタンを置かないため）。
 */
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FEATURES } from '../config/features';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../i18n';
import { COLORS, RADIUS, SPACING, seatColor } from '../ui/theme';

type Detail = 'howTo' | 'records' | null;

interface Props {
  onSolo: () => void;
}

export function MoreScreen({ onSolo }: Props) {
  const { t } = useI18n();
  const { record, bestSolo, reloadRecords } = useSettings();
  const [detail, setDetail] = useState<Detail>(null);

  // 対局から戻ってきたときに最新の記録を出す
  useEffect(() => {
    if (detail === 'records') reloadRecords();
  }, [detail, reloadRecords]);

  if (detail === 'howTo') {
    return (
      <Panel title={t.howTo.title} onClose={() => setDetail(null)} closeLabel={t.common.close}>
        {t.howTo.rules.map((text, index) => (
          <View key={index} style={styles.rule}>
            <Text style={styles.ruleIndex}>{index + 1}</Text>
            <Text style={styles.ruleText}>{text}</Text>
          </View>
        ))}
        <Text style={styles.ruleNote}>{t.howTo.note}</Text>

        {/* 色と持ち主の対応。ルールの中心なので絵で見せる */}
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendBlock, { backgroundColor: seatColor(0) }]} />
            <Text style={styles.legendLabel}>{t.game.you}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendBlock, { backgroundColor: seatColor(1) }]} />
            <Text style={styles.legendLabel}>{t.game.opponent}</Text>
          </View>
        </View>
      </Panel>
    );
  }

  if (detail === 'records') {
    const played = record.wins + record.losses;
    return (
      <Panel title={t.records.title} onClose={() => setDetail(null)} closeLabel={t.common.close}>
        {played === 0 && bestSolo === 0 ? (
          <Text style={styles.empty}>{t.records.empty}</Text>
        ) : (
          <View style={styles.statRows}>
            <Stat label={t.records.wins} value={String(record.wins)} color={seatColor(0)} />
            <Stat label={t.records.losses} value={String(record.losses)} color={seatColor(1)} />
            <Stat label={t.records.bestScore} value={String(bestSolo)} color={COLORS.gold} />
          </View>
        )}
      </Panel>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.screenTitle}>{t.more.title}</Text>

      <View style={styles.list}>
        <Row label={t.more.howToPlay} onPress={() => setDetail('howTo')} />
        <Row label={t.more.solo} note={t.more.soloNote} onPress={onSolo} />
        <Row label={t.more.records} onPress={() => setDetail('records')} />
        {FEATURES.online ? (
          <Row label={t.more.ranking} note={t.more.rankingNote} onPress={() => {}} />
        ) : null}
      </View>
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ 部品 */

function Row({
  label, note, onPress,
}: { label: string; note?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {note ? <Text style={styles.rowNote}>{note}</Text> : null}
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

function Panel({
  title, closeLabel, onClose, children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.panelHead}>
        <Text style={styles.screenTitle}>{title}</Text>
        <Pressable onPress={onClose} hitSlop={12}>
          <Text style={styles.close}>{closeLabel}</Text>
        </Pressable>
      </View>
      <View style={styles.panelBody}>{children}</View>
    </ScrollView>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: SPACING.lg, gap: SPACING.lg },

  screenTitle: { color: COLORS.text, fontSize: 24, fontWeight: '800' },

  list: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
    gap: SPACING.md,
  },
  rowPressed: { backgroundColor: COLORS.surfaceRaised },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  rowNote: { color: COLORS.textFaint, fontSize: 12 },
  chevron: { color: COLORS.textFaint, fontSize: 22, fontWeight: '400' },

  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: { color: COLORS.ok, fontSize: 15, fontWeight: '700' },
  panelBody: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.md,
  },

  rule: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start' },
  ruleIndex: {
    color: COLORS.bg,
    backgroundColor: COLORS.textFaint,
    fontSize: 11,
    fontWeight: '900',
    width: 18,
    height: 18,
    borderRadius: 9,
    textAlign: 'center',
    lineHeight: 18,
    overflow: 'hidden',
  },
  ruleText: { color: COLORS.textMuted, fontSize: 13, lineHeight: 20, flex: 1 },
  ruleNote: { color: COLORS.textFaint, fontSize: 12, lineHeight: 18, fontStyle: 'italic' },

  legend: {
    flexDirection: 'row',
    gap: SPACING.xl,
    justifyContent: 'center',
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  legendBlock: { width: 18, height: 18, borderRadius: 5 },
  legendLabel: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },

  empty: { color: COLORS.textFaint, fontSize: 13, textAlign: 'center' },
  statRows: { gap: SPACING.md },
  stat: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statLabel: { color: COLORS.textMuted, fontSize: 14 },
  statValue: { fontSize: 20, fontWeight: '800' },
});

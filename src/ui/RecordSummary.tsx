/**
 * 戦績。プロフィール画面の、対戦履歴の上に出す。
 *
 *   上の段 … レート・勝ち・負け（ログインしていればアカウントのもの、していなければ端末の記録）
 *   下の表 … 試合数・勝率・平均ターン時間・平均試合時間・最大連勝（端末に残した通算の成績。matchStats.ts）
 *
 * 画面を開くたびに読み直す（対局から戻ってきたときに最新を出すため）。
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { loadStats, summarize, type MatchStats } from '../hooks/matchStats';
import { useAccount } from '../hooks/useAccount';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../i18n';
import { COLORS, RADIUS, SPACING } from './theme';

export function RecordSummary() {
  const { t } = useI18n();
  const { record: localRecord, reloadRecords } = useSettings();
  const account = useAccount();
  const record = account.status === 'signedIn' && account.profile ? account.profile : localRecord;
  const [stats, setStats] = useState<MatchStats | null>(null);

  useEffect(() => {
    reloadRecords();
    let alive = true;
    loadStats().then((s) => { if (alive) setStats(s); }).catch(() => {});
    return () => { alive = false; };
  }, [reloadRecords]);

  const played = Math.max(record.wins + record.losses, stats?.games ?? 0);
  const sum = stats ? summarize(stats) : null;
  const r = t.records;

  return (
    <View style={styles.section}>
      <Text style={styles.title}>{r.title}</Text>
      {played === 0 ? (
        <Text style={styles.empty}>{r.empty}</Text>
      ) : (
        <View style={styles.card}>
          <View style={styles.top}>
            <Stat label={r.rate} value={String(record.rating)} color={COLORS.text} />
            <View style={styles.divider} />
            <Stat label={r.wins} value={String(record.wins)} color={COLORS.okText} />
            <View style={styles.divider} />
            <Stat label={r.losses} value={String(record.losses)} color="#C23A3A" />
          </View>
          {sum ? (
            <View style={styles.table}>
              <Line label={r.games} value={r.gamesValue(sum.games)} />
              <Line label={r.winRate} value={sum.winRate === null ? r.none : r.percent(sum.winRate)} />
              <Line label={r.avgTurn} value={sum.avgTurnMs === null ? r.none : r.seconds(sum.avgTurnMs)} />
              <Line label={r.avgMatch} value={sum.avgMatchMs === null ? r.none : r.duration(sum.avgMatchMs)} />
              <Line label={r.bestStreak} value={r.streak(sum.bestStreak)} last />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={[styles.value, { color }]}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

function Line({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.line, !last && styles.lineDivider]} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.sm },
  title: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  empty: { color: COLORS.textFaint, fontSize: 13 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  top: { flexDirection: 'row', alignItems: 'center', paddingVertical: SPACING.md },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  value: { fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] },
  label: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: COLORS.border },
  table: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.border, paddingHorizontal: SPACING.lg },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACING.sm + 2 },
  lineDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
  lineLabel: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600' },
  lineValue: { color: COLORS.text, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
});

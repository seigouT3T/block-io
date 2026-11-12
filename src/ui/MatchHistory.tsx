/**
 * プロフィール画面の対戦履歴（直近 HISTORY_MAX 件。新しい順）。
 * 1行に、相手のアイコンと名前、日時とターン数、勝ち負けの札、レートの増減を出す。
 * 画面を開くたびに読み直す（対局から戻ってきたときに反映させるため）。
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { HISTORY_MAX, loadHistory, type HistoryEntry } from '../hooks/matchHistory';
import { useI18n } from '../i18n';
import { historyCard } from '../screens/players';
import { Avatar } from './Avatar';
import { COLORS, RADIUS, SPACING, seatColor } from './theme';

const LOSE_COLOR = '#C23A3A';

export function MatchHistory() {
  const { t } = useI18n();
  const [list, setList] = useState<HistoryEntry[] | null>(null);

  useEffect(() => {
    let alive = true;
    loadHistory().then((l) => { if (alive) setList(l); }).catch(() => { if (alive) setList([]); });
    return () => { alive = false; };
  }, []);

  return (
    <View style={styles.section}>
      <Text style={styles.title}>{t.history.title(HISTORY_MAX)}</Text>
      {list === null ? null : list.length === 0 ? (
        <Text style={styles.empty}>{t.history.empty}</Text>
      ) : (
        <View style={styles.list}>
          {list.map((e, i) => {
            const card = historyCard(e.opponent, t);
            const when = t.history.when(new Date(e.at));
            const diff = e.rating ? e.rating.after - e.rating.before : null;
            return (
              <View
                key={`${e.at}-${i}`}
                style={[styles.row, i < list.length - 1 && styles.divider]}
                accessible
                accessibilityLabel={t.history.a11y(card.name, e.won, when)}
              >
                <Avatar avatar={card.avatar} size={38} />
                <View style={styles.text}>
                  <Text style={styles.name} numberOfLines={1}>
                    {card.name}
                    {card.sub ? <Text style={styles.sub}>{`  ${card.sub}`}</Text> : null}
                  </Text>
                  <Text style={styles.meta}>{`${when}・${t.history.turns(e.turns)}`}</Text>
                </View>
                <View style={styles.right}>
                  <View style={[styles.tag, { backgroundColor: e.won ? COLORS.seats[0] : COLORS.surfaceRaised }]}>
                    <Text style={[styles.tagText, { color: e.won ? COLORS.onAccent : LOSE_COLOR }]}>
                      {e.won ? t.history.win : t.history.lose}
                    </Text>
                  </View>
                  <Text style={[styles.diff, diff === null ? styles.diffNone : { color: diff >= 0 ? COLORS.okText : LOSE_COLOR }]}>
                    {diff === null ? t.history.unrated : `${diff >= 0 ? '+' : '−'}${Math.abs(diff)}`}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.sm },
  title: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  empty: { color: COLORS.textFaint, fontSize: 13 },
  list: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingVertical: SPACING.sm, paddingHorizontal: SPACING.md },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
  text: { flex: 1, gap: 2 },
  name: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  sub: { color: COLORS.textFaint, fontSize: 12, fontWeight: '600' },
  meta: { color: COLORS.textFaint, fontSize: 12, fontVariant: ['tabular-nums'] },
  right: { alignItems: 'flex-end', gap: 3 },
  tag: { borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 2 },
  tagText: { fontSize: 12, fontWeight: '800' },
  diff: { fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  diffNone: { color: COLORS.textFaint, fontWeight: '600' },
});

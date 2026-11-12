/**
 * 全世界ランキングの画面。ホームとマッチ選択画面のランキングの枠を押すと開く。
 *
 *   ・上位100人を大きめの行で並べる（1〜3位は王冠、自分の行は色付き）
 *   ・上の検索欄でプレイヤーネームを探せる（打つのを止めて少したってから、サーバーに問い合わせる）。
 *     見つかった人は、全体での順位のまま出す
 *   ・自分が一覧に入っていなければ、いちばん下に自分の順位を固定で出す
 *
 * 開発中でサーバーが無いときは、見本のランキングの中から探す（useRanking）。
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useRanking } from '../hooks/useRanking';
import { useI18n } from '../i18n';
import { BoardBackdrop } from '../ui/BoardBackdrop';
import { RankRow } from '../ui/RankingPanel';
import { COLORS, RADIUS, SPACING } from '../ui/theme';

/** 何人まで出すか */
const LIMIT = 100;
/** 打つのを止めてから探し始めるまで */
const SEARCH_DELAY_MS = 350;
const RANK_WIDTH = 34;

export function RankingScreen() {
  const { t } = useI18n();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const ranking = useRanking(LIMIT, query);
  const data = ranking.data;
  const searching = query.trim().length > 0;
  const meInList = data?.top.some((r) => r.me) ?? false;

  useEffect(() => {
    const id = setTimeout(() => setQuery(input), SEARCH_DELAY_MS);
    return () => clearTimeout(id);
  }, [input]);

  return (
    <View style={styles.root}>
      {/* 後ろにホームと同じ、ゆっくり動く盤面を敷く */}
      <BoardBackdrop />

      <View style={styles.head}>
        <Text style={styles.title}>{t.ranking.title}</Text>
        {ranking.preview ? <Text style={styles.preview}>{t.ranking.preview}</Text> : null}
      </View>
      {data ? <Text style={styles.count}>{t.ranking.players(data.players)}</Text> : null}

      {/* プレイヤーネームで探す */}
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={COLORS.textFaint} />
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={t.ranking.searchPlaceholder}
          placeholderTextColor={COLORS.textFaint}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          onSubmitEditing={() => setQuery(input)}
          style={styles.searchInput}
          accessibilityLabel={t.ranking.searchPlaceholder}
        />
        {input ? (
          <Pressable onPress={() => { setInput(''); setQuery(''); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t.ranking.clear}>
            <Ionicons name="close-circle" size={18} color={COLORS.textFaint} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.list}>
        {data === null ? (
          <View style={styles.center}><ActivityIndicator color={COLORS.textFaint} /></View>
        ) : data.top.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.empty}>{searching ? t.ranking.notFound(query.trim()) : t.ranking.empty}</Text>
          </View>
        ) : (
          <FlatList
            data={data.top}
            keyExtractor={(r) => `${r.rank}-${r.nickname}`}
            renderItem={({ item }) => <RankRow entry={item} rankWidth={RANK_WIDTH} big showRank />}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={styles.listContent}
          />
        )}
        {/* 探していないときだけ、一覧に入っていない自分を下に出す */}
        {data?.me && !meInList && !searching ? (
          <View style={styles.mine}>
            <RankRow entry={data.me} rankWidth={RANK_WIDTH} big showRank />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: SPACING.lg, gap: SPACING.sm, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: SPACING.sm },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '800' },
  preview: { color: COLORS.goldText, fontSize: 12, fontWeight: '800' },
  count: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    height: 46,
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    marginTop: SPACING.xs,
  },
  searchInput: { flex: 1, color: COLORS.text, fontSize: 16, fontWeight: '600', paddingVertical: 0 },
  list: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    overflow: 'hidden',
    marginTop: SPACING.xs,
  },
  listContent: { padding: SPACING.xs },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.lg },
  empty: { color: COLORS.textFaint, fontSize: 14, textAlign: 'center' },
  mine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.border, padding: SPACING.xs },
});

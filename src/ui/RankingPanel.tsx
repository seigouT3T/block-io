/**
 * ホームのランキング。プレイボタンの左に、プレイから設定までのボタンと同じ高さで出す。
 * 中は縦にスクロールする。上位3人は順位の数字を金・銀・銅で塗り、アイコンの上に同じ色の王冠を乗せる。自分の行は色を付ける。
 * 自分が上位に入っていなければ、いちばん下に自分の順位を固定で出す。
 * 名前が枠に収まらないときは、右から左へ流して全部読めるようにする（MarqueeText）。
 * 出すかどうか（サーバーが使えるビルドか）は呼び出し側が useRanking で決める。
 * onPress を渡すと、押したときにランキングの画面（RankingScreen。名前で探せる）を開く。
 */
import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { RankEntry } from '../account/api';
import type { RankingState } from '../hooks/useRanking';
import { useI18n } from '../i18n';
import { rankOf } from '../game/rank';
import { Avatar } from './Avatar';
import { RankEmblem } from './RankEmblem';
import { MarqueeText } from './MarqueeText';
import { COLORS, RADIUS, SPACING } from './theme';

const MEDALS = ['#E3A92B', '#9AA3B2', '#C07A45'];

/** 王冠のドット（x = 塗る）。ブロックのゲームらしく、小さな四角で描く */
const CROWN = ['x.x.x', 'xxxxx', 'xxxxx'];
const CROWN_DOT = 2.4;

function Crown({ color, avatar }: { color: string; avatar: number }) {
  return (
    <View style={[styles.crown, { left: avatar / 2 - (CROWN_DOT * 5) / 2 }]} pointerEvents="none">
      {CROWN.map((row, r) => (
        <View key={r} style={styles.crownRow}>
          {[...row].map((ch, c) => (
            <View
              key={c}
              style={{ width: CROWN_DOT, height: CROWN_DOT, backgroundColor: ch === 'x' ? color : 'transparent' }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export function RankingPanel({
  ranking, style, rankWidth = 20, showRank = false, onPress,
}: {
  ranking: RankingState;
  style?: StyleProp<ViewStyle>;
  /** 順位の数字の欄の幅（広い画面では大きくして、3桁以上でも流さずに読めるようにする） */
  rankWidth?: number;
  /** 各行のレートの横に、ランクの印を付ける（モード選択画面） */
  showRank?: boolean;
  /** 押したとき（ランキングの画面を開く） */
  onPress?: () => void;
}) {
  const { t } = useI18n();
  const { data } = ranking;
  const meInTop = data?.top.some((r) => r.me) ?? false;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={onPress ? t.ranking.openHint : undefined}
      style={({ pressed }) => [styles.root, style, pressed && onPress ? styles.pressed : null]}
    >
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={1}>{t.ranking.title}</Text>
        {ranking.preview ? <Text style={styles.preview}>{t.ranking.preview}</Text> : null}
        {onPress ? <Ionicons name="chevron-forward" size={14} color={COLORS.textMuted} /> : null}
      </View>
      {data === null ? (
        <View style={styles.center}><ActivityIndicator color={COLORS.textFaint} /></View>
      ) : data.top.length === 0 ? (
        <View style={styles.center}><Text style={styles.empty}>{t.ranking.empty}</Text></View>
      ) : (
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          {data.top.map((r) => <RankRow key={`${r.rank}-${r.nickname}`} entry={r} rankWidth={rankWidth} showRank={showRank} />)}
        </ScrollView>
      )}
      {data?.me && !meInTop ? (
        <View style={styles.mine}>
          <RankRow entry={data.me} rankWidth={rankWidth} showRank={showRank} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** 行に付けるランクの印の幅（高さは幅の 100/120）。ランキングの画面の大きい行では少し大きく */
const ROW_EMBLEM = 28;
const ROW_EMBLEM_BIG = 38;

/**
 * ランキングの1行。big はランキングの画面用の大きい行。
 * showRank なら、レートの横にその人のランクの印を付ける（何十行も並ぶので、印は動かさない）
 */
export function RankRow({
  entry, rankWidth, big = false, showRank = false,
}: { entry: RankEntry; rankWidth: number; big?: boolean; showRank?: boolean }) {
  const avatar = big ? 34 : 22;
  const { t } = useI18n();
  const medal = entry.rank <= 3 ? MEDALS[entry.rank - 1] : null;
  return (
    <View
      style={[styles.row, big && styles.rowBig, entry.me && styles.rowMe]}
      accessible
      accessibilityLabel={`${t.ranking.a11y(entry.rank, entry.nickname, entry.rating, entry.me)}${showRank ? `、${t.rank.a11y(t.rank.names[rankOf(entry.rating)])}` : ''}`}
    >
      {/* 順位が枠に収まらない（3桁以上など）ときは、名前と同じく右から左へ流す */}
      <MarqueeText
        text={String(entry.rank)}
        style={[styles.rank, big && styles.rankBig, medal ? { color: medal } : null]}
        boxStyle={[styles.rankBox, { width: rankWidth }]}
        align="right"
      />
      <View>
        <Avatar avatar={entry.avatar} size={avatar} />
        {/* 1〜3位は、アイコンの上に金・銀・銅の王冠を乗せる */}
        {medal ? <Crown color={medal} avatar={avatar} /> : null}
      </View>
      {/* 名前が収まらないときは、右から左へ流して全部見せる */}
      <MarqueeText text={entry.nickname} style={[styles.name, big && styles.nameBig, entry.me && styles.nameMe]} />
      {showRank ? <RankEmblem rank={rankOf(entry.rating)} width={big ? ROW_EMBLEM_BIG : ROW_EMBLEM} animated={false} /> : null}
      <Text style={[styles.rating, big && styles.ratingBig]}>{entry.rating}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // 盤面の背景の上でも読めるように、ボタンと同じ地の台に載せる
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.card + 8,
    padding: SPACING.sm,
    gap: SPACING.xs,
    overflow: 'hidden',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  title: { flex: 1, color: COLORS.text, fontSize: 14, fontWeight: '900' },
  preview: { color: COLORS.goldText, fontSize: 9, fontWeight: '800' },
  list: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.sm },
  empty: { color: COLORS.textFaint, fontSize: 11, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 8,
    paddingBottom: 4,
    paddingHorizontal: 4,
    borderRadius: 8,
  },
  rowMe: { backgroundColor: 'rgba(53,208,186,0.16)' },
  rankBox: { flex: 0, width: 20, justifyContent: 'center' },
  rank: { color: COLORS.textMuted, fontSize: 12, fontWeight: '900', fontVariant: ['tabular-nums'] },
  // アイコンの上のふちに、真ん中をそろえて乗せる（left は呼び出しで決める）
  crown: { position: 'absolute', top: -7 },
  pressed: { opacity: 0.85 },
  // 順位を左に寄せる（左の余白を小さく）
  rowBig: { gap: 10, paddingTop: 10, paddingBottom: 6, paddingLeft: 2, paddingRight: 8 },
  rankBig: { fontSize: 16 },
  nameBig: { fontSize: 16 },
  ratingBig: { fontSize: 14 },
  crownRow: { flexDirection: 'row' },
  name: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  nameMe: { color: COLORS.okText, fontWeight: '900' },
  rating: { color: COLORS.textMuted, fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  mine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.border, paddingTop: 2 },
});

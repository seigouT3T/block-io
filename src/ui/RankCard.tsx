/**
 * 自分のランクを大きく見せる欄。試作は .expo/rank/rank-instead-of-ranking.html の案A「縦長のカード」。
 * 全世界ランキングを出せないビルド（サーバーが無い。今の EOS のビルドなど）で、ランキングの代わりに置く
 * （ホームのボタンの左・モード選択の下の空き）。
 *
 * 暗い地に、大きなランクの印（RankEmblem。光が走る・脈打つ）・ランク名・レート、
 * その下に次のランクまでの帯と「次の○○まで あと N」。目標が見えるので、もう1戦したくなる。
 * レートは端末（ログイン中ならアカウント）のものなので、サーバーが無くても出せる。
 * 印の大きさは、欄の大きさに合わせて決める。
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { RANK_COUNT, RANK_STEP, rankFloor, rankOf } from '../game/rank';
import { useI18n } from '../i18n';
import { RANK_LOOKS, RankEmblem } from './RankEmblem';
import { RADIUS, SPACING } from './theme';

/** 印の下の文字と帯が使う高さ（印の大きさを決めるときに引く） */
const TEXT_BLOCK = 86;

export function RankCard({ rating, style }: { rating: number; style?: StyleProp<ViewStyle> }) {
  const { t } = useI18n();
  const [box, setBox] = useState({ width: 0, height: 0 });

  const rank = rankOf(rating);
  const look = RANK_LOOKS[rank];
  const name = t.rank.names[rank];
  const isTop = rank >= RANK_COUNT - 1;
  const progress = isTop ? 1 : Math.max(0, Math.min(1, (rating - rankFloor(rank)) / RANK_STEP));
  const next = isTop ? t.rank.top : t.rank.toNext(t.rank.names[rank + 1], rankFloor(rank + 1) - rating);

  // 印は横幅いっぱいまで。ただし縦は、下の文字と帯のぶんを残す（印の高さは幅の 100/120）
  const emblemWidth = Math.max(48, Math.min(box.width - SPACING.md * 2, ((box.height - TEXT_BLOCK) * 120) / 100));

  return (
    <View
      style={[styles.root, style]}
      onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      accessible
      accessibilityLabel={`${t.rank.a11y(name)}、${t.account.rating(rating)}。${next}`}
    >
      {/* 印のまわりに、ランクの色をうっすら敷く */}
      <View pointerEvents="none" style={[styles.glow, { backgroundColor: look.glow }]} />
      {box.width > 0 ? <RankEmblem rank={rank} width={emblemWidth} /> : <View style={{ height: 1 }} />}
      <View style={styles.info}>
        <Text style={[styles.name, { color: look.hi }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{name}</Text>
        <Text style={styles.rating}>{t.account.rating(rating)}</Text>
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${progress * 100}%`, backgroundColor: look.mid }]} />
        </View>
        <Text style={styles.next} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{next}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: '#141B25',
    borderRadius: RADIUS.card,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: 2,
  },
  glow: { position: 'absolute', top: '8%', width: '90%', aspectRatio: 1, borderRadius: 999, opacity: 0.12 },
  info: { alignSelf: 'stretch', alignItems: 'center', gap: 4 },
  name: { fontSize: 18, fontWeight: '900', letterSpacing: 0.3 },
  rating: { color: '#C9D2DE', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  bar: { alignSelf: 'stretch', height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden', marginTop: 2 },
  barFill: { height: '100%', borderRadius: 3 },
  next: { color: '#A8B3C2', fontSize: 11, fontWeight: '700' },
});

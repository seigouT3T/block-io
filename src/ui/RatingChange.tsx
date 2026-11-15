/**
 * 対戦の結果のあと（勝敗の画面をタップした次）に出す、レートの増減の画面。
 * 試作は .expo/rank/rating-change.html の案A「ランクの帯が伸びる」。
 *
 *   ・大きなランクの印（RankEmblem）とランク名
 *   ・増減の数字（+44 / −38）が数えながら増え、その下に「前 → 後」と通算の勝敗
 *   ・次のランクまでの帯（光る太い帯。src/ui/GlossBar.tsx）が、数えるのに合わせて伸びる（負けたら縮み、減った分を赤くうっすら残す）
 *   ・ランクの境目を越えたら、印が新しいランクに変わり「RANK UP!」（下がったら「RANK DOWN」）
 *   ・下に「もう一度」「メニューへ」
 *
 * レートの動かない対局（フリーマッチ・フレンドマッチ）では、今のランクをそのまま出し「変わらない」と添える。
 * 「動きを減らす」がオンなら、数えたり伸ばしたりせず、終わった姿から出す。
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RANK_COUNT, RANK_STEP, rankFloor, rankOf } from '../game/rank';
import type { RatingChange as Change } from '../hooks/useGame';
import { useI18n } from '../i18n';
import { GlossBar } from './GlossBar';
import { RANK_LOOKS, RankEmblem } from './RankEmblem';
import { COLORS, SPACING, BUTTON_RAISED, BUTTON_SUNK } from './theme';

/** 数えて伸ばす長さ（ミリ秒） */
const COUNT_MS = 1400;
const COUNT_DELAY_MS = 350;
const UP_COLOR = '#5BE3A0';
const DOWN_COLOR = '#FF7A7A';

/** 3桁ごとに区切る（1616 → 1,616） */
const withCommas = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

interface Props {
  /** 動いたレート（動かない対局なら null） */
  change: Change | null;
  /** 今のレート（動かない対局のときに出す） */
  rating: number;
  record: { wins: number; losses: number };
  onAgain: () => void;
  onExit: () => void;
}

export function RatingChange({ change, rating, record, onAgain, onExit }: Props) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const before = change ? change.before : rating;
  const after = change ? change.after : rating;
  const diff = after - before;

  // 今のところまで動いたレート（数えながら before → after）
  const [cur, setCur] = useState(before);
  const fade = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    if (!change || diff === 0) return;
    let frame = 0;
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      if (reduce) { setCur(after); return; }
      const start = Date.now() + COUNT_DELAY_MS;
      const step = () => {
        const p = Math.max(0, Math.min(1, (Date.now() - start) / COUNT_MS));
        const e = 1 - (1 - p) ** 3;
        setCur(before + diff * e);
        if (p < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    return () => { alive = false; cancelAnimationFrame(frame); };
  }, [after, before, change, diff, fade]);

  const startRank = rankOf(before);
  const rank = rankOf(cur);
  const crossed = rank !== startRank;
  const look = RANK_LOOKS[rank];

  // ランクが変わった瞬間に、印をぽんっと出し直す
  useEffect(() => {
    if (!crossed) return;
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 140, useNativeDriver: true }).start();
  }, [crossed, pop]);

  // 帯：今のランクの中で、どこまで来たか（0〜1）
  const base = rankFloor(rank);
  const pct = (v: number) => (rank >= RANK_COUNT - 1 ? 1 : Math.max(0, Math.min(1, (v - base) / RANK_STEP)));
  const up = diff >= 0;

  const shown = Math.round(Math.abs(cur - before));
  const sign = up ? '+' : '−';
  const isTop = rank >= RANK_COUNT - 1;
  const next = isTop ? t.rank.top : t.rank.toNext(t.rank.names[rank + 1], Math.max(1, Math.ceil(rankFloor(rank + 1) - cur)));
  const doneMoving = !change || Math.abs(cur - after) < 0.5;

  return (
    <Animated.View style={[styles.root, { paddingTop: insets.top + SPACING.xl, paddingBottom: insets.bottom + SPACING.lg, opacity: fade }]}>
      <View
        style={styles.main}
        accessible
        accessibilityLabel={
          change
            ? `${t.rank.a11y(t.rank.names[rankOf(after)])}、${t.result.rating} ${withCommas(before)} → ${withCommas(after)}`
            : `${t.rank.a11y(t.rank.names[rank])}、${t.result.unrated}`
        }
      >
        <Animated.View style={{ transform: [{ scale: pop }] }}>
          <RankEmblem key={rank} rank={rank} width={180} />
        </Animated.View>
        <Text style={[styles.rankName, { color: look.hi }]}>{t.rank.names[rank]}</Text>
        <Text style={[styles.rankChange, { opacity: crossed ? 1 : 0 }]}>{rank > startRank ? t.result.rankUp : t.result.rankDown}</Text>

        {change ? (
          <>
            <Text style={[styles.delta, { color: up ? UP_COLOR : DOWN_COLOR }]}>{`${sign}${shown}`}</Text>
            <Text style={styles.fromTo}>{t.result.ratingFromTo(withCommas(before), withCommas(after))}</Text>
          </>
        ) : (
          <>
            <Text style={styles.fromTo}>{t.account.rating(rating)}</Text>
            <Text style={styles.unrated}>{t.result.unrated}</Text>
          </>
        )}

        {/* 次のランクまでの帯（光る太い帯）。数えるのに合わせて伸び（負けたら縮み）、先が白く光りながら進む。
            ランクの境目を越えたら、新しいランクの左はしからまた伸びる */}
        <View style={styles.barWrap}>
          <GlossBar
            fill={pct(cur)}
            lost={change && !up ? pct(Math.min(base + RANK_STEP, before)) - pct(cur) : 0}
            look={look}
            moving={!doneMoving}
          />
        </View>
        <Text style={styles.next}>{next}</Text>
        <Text style={styles.record}>{`${t.result.totalRecord} ${t.result.recordValue(record.wins, record.losses)}`}</Text>
      </View>

      <View style={[styles.buttons, { opacity: doneMoving ? 1 : 0.6 }]}>
        <Pressable onPress={onAgain} accessibilityRole="button" style={({ pressed }) => [styles.primary, pressed && BUTTON_SUNK]}>
          <Text style={styles.primaryText}>{t.common.playAgain}</Text>
        </Pressable>
        <Pressable onPress={onExit} accessibilityRole="button" style={({ pressed }) => [styles.secondary, pressed && BUTTON_SUNK]}>
          <Text style={styles.secondaryText}>{t.common.toMenu}</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#141B25',
    paddingHorizontal: SPACING.xl,
  },
  main: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACING.xs },
  rankName: { fontSize: 24, fontWeight: '900', letterSpacing: 0.5 },
  rankChange: {
    color: '#FFE38A',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.5,
    textShadowColor: 'rgba(255,200,80,0.7)',
    textShadowRadius: 10,
    textShadowOffset: { width: 0, height: 0 },
  },
  delta: { fontSize: 52, lineHeight: 58, fontWeight: '900', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  fromTo: { color: '#C9D2DE', fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  unrated: { color: '#A8B3C2', fontSize: 13, fontWeight: '700' },
  barWrap: { alignSelf: 'stretch', marginTop: SPACING.md },
  next: { color: '#A8B3C2', fontSize: 13, fontWeight: '700', marginTop: 2 },
  record: { color: '#7E8898', fontSize: 12, fontWeight: '700', marginTop: SPACING.sm },

  buttons: { gap: SPACING.sm + 2 },
  primary: {
    ...BUTTON_RAISED,
    height: 56,
    borderRadius: 18,
    backgroundColor: COLORS.ok,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: COLORS.onAccent, fontSize: 18, fontWeight: '800' },
  secondary: {
    shadowColor: '#0B0F15',
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 4 },
    height: 52,
    borderRadius: 18,
    backgroundColor: '#2A3340',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { color: '#E8EDF4', fontSize: 16, fontWeight: '700' },
});

/**
 * ホームの右上に出す、連続プレイ日数（どのモードでも1局遊んだ日を数える。playStreak.ts）。
 *
 * ここでは数を増やさない（増やすのは対局が終わったとき。useGame）。
 * ホームを開いたときと、アプリが前面に戻ってきたとき（日付が変わって途切れたかもしれない）に読み直す。
 * 高さは左上のプロフィールと同じにして、1行に並べる。
 *
 * 4日目から数字の後ろでタイルの炎が燃え始め、7・14・30・60・100日で段階が上がる（StreakFlame・playStreak.ts の FLAME_STAGES）。
 * 炎が強くなるほど、枠も熱を帯びた色になる。100日からは金色に光る。
 *
 * 開発中だけは、押すたびに見本の日数（PREVIEW_DAYS）に切り替えて、火の育ち方を確かめられる
 * （保存している本当の日数は変えない。最後まで行くと本当の日数に戻る）。
 */
import React, { useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { flameStage, readStreak } from '../hooks/playStreak';
import { useI18n } from '../i18n';
import { StreakFlame } from './StreakFlame';
import { COLORS, RADIUS } from './theme';

/** 左上のプロフィール（ProfileBadge）と同じ高さ */
const HEIGHT = 76;
/** 3桁（100日〜）まで入る幅。炎の大きさの基準にもするので決めておく */
const WIDTH = 92;

/** 開発中に押して切り替える見本の日数（段階1の火種から、段階6の100日まで） */
const PREVIEW_DAYS = [4, 7, 15, 30, 60, 100] as const;

/** 白 → 熱を帯びた色。level（0〜1）で混ぜる */
function mix(from: [number, number, number], to: [number, number, number], t: number): string {
  const c = from.map((v, i) => Math.round(v + (to[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function StreakBadge() {
  const { t } = useI18n();
  const [days, setDays] = useState<number | null>(null);
  // 開発中の見本（PREVIEW_DAYS の何番目か。null なら本当の日数）
  const [preview, setPreview] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = () => { void readStreak().then((n) => { if (alive) setDays(n); }); };
    refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  const shown = days === null ? 0 : preview === null ? days : PREVIEW_DAYS[preview];
  const stage = useMemo(() => flameStage(shown), [shown]);

  if (days === null) return <View style={styles.placeholder} />;

  const level = stage.heat;
  const hot = level > 0;
  const badge = (
    <View
      style={[
        styles.badge,
        hot && {
          backgroundColor: mix([255, 255, 255], [255, 236, 214], level),
          borderColor: mix([211, 217, 225], [255, 138, 61], Math.min(1, level * 1.4)),
          shadowColor: '#FF7A2E',
          shadowOpacity: 0.15 + 0.45 * level,
          shadowRadius: 4 + 14 * level,
          shadowOffset: { width: 0, height: 0 },
        },
        // 100日からは金色に光る
        stage.gold && styles.badgeGold,
      ]}
      accessible
      accessibilityLabel={t.streak.a11y(shown)}
    >
      <StreakFlame stage={stage} width={WIDTH} height={HEIGHT} />
      <Text style={[styles.label, hot && styles.labelHot]}>{t.streak.label}</Text>
      <Text style={[styles.value, hot && styles.valueHot]}>
        {shown}
        <Text style={[styles.unit, hot && styles.unitHot]}>{t.streak.unit(shown)}</Text>
      </Text>
    </View>
  );

  if (!__DEV__) return badge;
  // 開発中だけ：押すたびに見本の日数を順に見せ、最後まで行ったら本当の日数に戻す
  return (
    <Pressable
      onPress={() => setPreview((i) => (i === null ? 0 : i + 1 < PREVIEW_DAYS.length ? i + 1 : null))}
      accessibilityRole="button"
    >
      {badge}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  placeholder: { height: HEIGHT },
  badge: {
    height: HEIGHT,
    width: WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card + 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  badgeGold: {
    backgroundColor: 'rgb(255,240,205)',
    borderColor: '#E8A317',
    shadowColor: '#FFC428',
    shadowOpacity: 0.7,
  },
  label: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },
  value: { color: COLORS.goldText, fontSize: 28, lineHeight: 32, fontWeight: '800', fontVariant: ['tabular-nums'] },
  unit: { color: COLORS.textMuted, fontSize: 14, fontWeight: '700' },
  // 火の上でも読めるように、濃い色に白いふちを付ける
  labelHot: { color: '#7A3300' },
  valueHot: {
    color: '#2B1200',
    textShadowColor: 'rgba(255,255,255,0.9)',
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 0 },
  },
  unitHot: { color: '#5A2600' },
});

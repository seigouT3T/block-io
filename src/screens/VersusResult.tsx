/**
 * 対戦（CPU・オンライン）の結果画面。試作は .expo/result-look/result-split.html の変わり種2「押し込む」。
 *
 * 画面の上を2人の色で割る。最初は真ん中で半分ずつ。勝った人の色が境目をぐいっと押し込んで斜めに傾け、
 * 負けた人の側を右下へ追いやる。勝った側には名前・大きなアイコン・「WIN」、
 * 負けた側は自分の色をくすませて、小さなアイコンと名前・「LOSE」だけを残す。
 * 下に「あなたの勝ち／負け」の1行、レートの増減と通算の勝敗、「もう一度」と「メニューへ」。
 * 勝った理由（置けなくなった・時間切れなど）は出さない。
 *
 * 相手は CPU ならその強さ、オンラインなら相手が送ってきたニックネームとアイコン（players.ts）。
 * React Native では斜めに切り抜けないので、勝った色は大きな板を境目の真ん中を軸に回して作る
 * （動かすのは位置と回転だけなので、ネイティブ側で動かせる）。「動きを減らす」がオンなら、押し込んだ姿から出す。
 */
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { EndReason } from '../game/engine';
import type { RatingChange } from '../hooks/useGame';
import { useProfile } from '../hooks/useProfile';
import { useI18n } from '../i18n';
import { Avatar } from '../ui/Avatar';
import { TEMPLATES } from '../ui/avatars';
import type { PlayerCard } from './players';
import { COLORS, SPACING, seatColor, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from '../ui/theme';

interface Props {
  won: boolean;
  /** 終わった理由・負けた側・ターン数（今の画面には出さないが、呼び出し側の都合で受け取っておく） */
  reason: EndReason | null;
  iLost: boolean;
  turns: number;
  record: { wins: number; losses: number };
  ratingChange: RatingChange | null;
  /** レートと戦績を動かす対局だったか（フリーマッチ・フレンドマッチでは false） */
  rated?: boolean;
  /** 相手の見せ方（players.ts の opponentCard） */
  opponent: PlayerCard;
  onAgain: () => void;
  onExit: () => void;
}

const LOSE_COLOR = '#C23A3A';
/** 負けた側の色を寄せる暗い色（くすませる） */
const DUSK = '#14181E';
/** 割れる部分の高さ（画面の高さに対する割合） */
const SPLIT_RATIO = 0.58;
/** 境目の真ん中が、始め（半分ずつ）と押し込んだあとで、上から何割のところにあるか */
const EDGE_FROM = 0.5;
const EDGE_TO = 0.74;
/** 押し込んだあとの傾き（左端と右端の高さの差。割れる部分の高さに対する割合） */
const TILT = 0.2;
const PUSH_MS = 1100;
const PUSH_DELAY_MS = 200;

/** 3桁ごとに区切る（1616 → 1,616） */
const withCommas = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** 2つの色を混ぜる（t = 0 で a、1 で b） */
function mix(a: string, b: string, t: number): string {
  const rgb = (h: string) => {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const x = rgb(a);
  const y = rgb(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

export function VersusResult({
  won, record, ratingChange, rated = true, opponent, onAgain, onExit,
}: Props) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { profile } = useProfile();

  const me = { avatar: profile?.avatar ?? TEMPLATES[0], name: profile?.nickname ?? t.game.you, color: seatColor(0) };
  const them = { avatar: opponent.avatar, name: opponent.name, color: seatColor(1) };
  const winner = won ? me : them;
  const loser = won ? them : me;
  const diff = ratingChange ? ratingChange.after - ratingChange.before : 0;

  // 割れる部分の大きさと、勝った色の板の傾き
  const split = Math.round(height * SPLIT_RATIO);
  const tiltDeg = (-Math.atan2(split * TILT, width) * 180) / Math.PI;
  // 板は境目の真ん中を軸に回すので、境目の真ん中が板の中心に来るように置く（上半分だけ色を塗る）
  const board = split * 2;
  const heroAvatar = Math.round(Math.max(64, Math.min(124, split * EDGE_FROM - insets.top - 110)));

  const fade = useRef(new Animated.Value(0)).current;
  const push = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let alive = true;
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      if (reduce) { push.setValue(1); return; }
      Animated.timing(push, {
        toValue: 1,
        duration: PUSH_MS,
        delay: PUSH_DELAY_MS,
        // 少し行き過ぎてから戻る（ぐいっと押し込む）
        easing: Easing.bezier(0.3, 1.3, 0.4, 1),
        useNativeDriver: true,
      }).start();
    });
    return () => { alive = false; };
  }, [fade, push]);

  return (
    <Animated.View style={[styles.root, { paddingBottom: insets.bottom + SPACING.lg, opacity: fade }]}>
      {/* ------------------------------------------------ 2色に割れる */}
      <View
        style={[styles.split, { height: split, backgroundColor: mix(loser.color, DUSK, 0.6) }]}
        accessible
        accessibilityLabel={`${winner.name} ${t.result.winTag}、${loser.name} ${t.result.loseTag}`}
      >
        {/* 負けた側（右下）。小さなアイコンと名前・LOSE */}
        <View style={styles.loser}>
          <View style={styles.loserAvatar}>
            <Avatar avatar={loser.avatar} size={52} />
          </View>
          <View style={styles.loserText}>
            <Text style={styles.loseTag}>{t.result.loseTag}</Text>
            <Text style={styles.loserName} numberOfLines={1}>{loser.name}</Text>
          </View>
        </View>

        {/* 勝った色の板。真ん中で水平な境目から、押し込んで斜めに傾く */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pushBoard,
            {
              left: -width / 2,
              width: width * 2,
              top: split * EDGE_FROM - board / 2,
              height: board,
              transform: [
                { translateY: push.interpolate({ inputRange: [0, 1], outputRange: [0, split * (EDGE_TO - EDGE_FROM)] }) },
                { rotate: push.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${tiltDeg}deg`] }) },
              ],
            },
          ]}
        >
          <View style={[styles.pushFill, { height: board / 2, backgroundColor: winner.color }]} />
        </Animated.View>

        {/* 勝った側の中身（板といっしょには回さない） */}
        <View style={[styles.winner, { paddingTop: insets.top + SPACING.lg }]}>
          <Text style={styles.winnerName} numberOfLines={1}>{winner.name}</Text>
          <Avatar avatar={winner.avatar} size={heroAvatar} />
          <Text style={styles.winTag}>{t.result.winTag}</Text>
        </View>
      </View>

      {/* ------------------------------------------------ 下の段 */}
      <View style={styles.rest}>
        <Text style={[styles.outcome, { color: won ? COLORS.okText : LOSE_COLOR }]}>
          {won ? t.result.youWin : t.result.youLose}
        </Text>

        <View style={styles.card}>
          {ratingChange ? (
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t.result.rating}</Text>
              <Text style={styles.rowValue}>
                {t.result.ratingFromTo(withCommas(ratingChange.before), withCommas(ratingChange.after))}
                <Text style={[styles.delta, { color: diff >= 0 ? COLORS.okText : LOSE_COLOR }]}>
                  {`  ${diff >= 0 ? '+' : '−'}${Math.abs(diff)}`}
                </Text>
              </Text>
            </View>
          ) : null}
          {!rated ? (
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t.result.rating}</Text>
              <Text style={styles.rowValueSmall}>{t.result.unrated}</Text>
            </View>
          ) : null}
          <View style={styles.row}>
            <Text style={styles.rowLabel}>{t.result.totalRecord}</Text>
            <Text style={styles.rowValueSmall}>{t.result.recordValue(record.wins, record.losses)}</Text>
          </View>
        </View>

        <View style={styles.buttons}>
          <Pressable
            onPress={onAgain}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primary, pressed && BUTTON_SUNK]}
          >
            <Text style={styles.primaryText}>{t.common.playAgain}</Text>
          </Pressable>
          <Pressable
            onPress={onExit}
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondary, pressed && styles.secondaryPressed, pressed && BUTTON_SUNK]}
          >
            <Text style={styles.secondaryText}>{t.common.toMenu}</Text>
          </Pressable>
        </View>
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
    backgroundColor: COLORS.bg,
  },

  split: { overflow: 'hidden' },
  pushBoard: { position: 'absolute' },
  pushFill: { position: 'absolute', left: 0, right: 0, top: 0 },

  winner: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: SPACING.xl, gap: SPACING.xs },
  winnerName: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.18)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  winTag: {
    color: '#FFFFFF',
    fontSize: 60,
    lineHeight: 64,
    fontWeight: '900',
    letterSpacing: -1,
    textShadowColor: 'rgba(0,0,0,0.15)',
    textShadowRadius: 0,
    textShadowOffset: { width: 0, height: 4 },
  },

  loser: {
    position: 'absolute',
    right: SPACING.xl,
    bottom: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    maxWidth: '70%',
  },
  loserAvatar: { opacity: 0.75 },
  loserText: { alignItems: 'flex-end', flexShrink: 1 },
  loseTag: { color: 'rgba(255,255,255,0.75)', fontSize: 22, fontWeight: '900', letterSpacing: 0.5 },
  loserName: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '700' },

  rest: { flex: 1, paddingHorizontal: SPACING.xl, paddingTop: SPACING.lg, gap: SPACING.md },
  outcome: { fontSize: 18, fontWeight: '900' },

  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    paddingHorizontal: SPACING.lg + 4,
    paddingVertical: SPACING.lg,
    gap: SPACING.sm + 2,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  rowLabel: { color: COLORS.textMuted, fontSize: 14 },
  rowValue: { color: COLORS.text, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rowValueSmall: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  delta: { fontSize: 14, fontWeight: '800' },

  buttons: { marginTop: 'auto', gap: SPACING.sm + 2 },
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
    ...BUTTON_RAISED_PLAIN,
    height: 52,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryPressed: { backgroundColor: COLORS.surfaceRaised },
  secondaryText: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
});

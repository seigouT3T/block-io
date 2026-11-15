/**
 * 対戦（CPU・オンライン）の結果画面。試作は .expo/result-look/result-split.html の変わり種2「押し込む」。
 *
 * 画面の上を2人の色で割る。最初は真ん中で半分ずつ。勝った人の色が境目をぐいっと押し込んで斜めに傾け、
 * 負けた人の側を右下へ追いやる。勝った側には名前・大きなアイコン・「WIN」、
 * 負けた側は自分の色をくすませて、小さなアイコンと名前・「LOSE」だけを残す。
 * 下の段は、自分の色のタイルが降る中に「あなたの勝ち／負け」・大きな「VICTORY」（負けたら「NICE FIGHT」）・
 * 1局の記録（試合時間・ターン数・置いたタイル・連勝。試作は .expo/rank/result-bottom.html の案D）と「タップして次へ」。押すと、レートの増減を帯で見せる画面（src/ui/RatingChange.tsx）へ進み、
 * そこに通算の勝敗と「もう一度」「メニューへ」がある。
 * 勝った理由（置けなくなった・時間切れなど）は出さない。
 *
 * 相手は CPU ならその強さ、オンラインなら相手が送ってきたニックネームとアイコン（players.ts）。
 * React Native では斜めに切り抜けないので、勝った色は大きな板を境目の真ん中を軸に回して作る
 * （動かすのは位置と回転だけなので、ネイティブ側で動かせる）。「動きを減らす」がオンなら、押し込んだ姿から出す。
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { EndReason } from '../game/engine';
import type { MatchSummary, RatingChange } from '../hooks/useGame';
import { useProfile } from '../hooks/useProfile';
import { useI18n } from '../i18n';
import { Avatar } from '../ui/Avatar';
import { TEMPLATES } from '../ui/avatars';
import type { PlayerCard } from './players';
import { RatingChange as RatingChangeView } from '../ui/RatingChange';
import { COLORS, SPACING, seatColor } from '../ui/theme';

interface Props {
  won: boolean;
  /** 終わった理由・負けた側・ターン数（今の画面には出さないが、呼び出し側の都合で受け取っておく） */
  reason: EndReason | null;
  iLost: boolean;
  turns: number;
  record: { wins: number; losses: number };
  ratingChange: RatingChange | null;
  /** 1局の記録（試合時間・ターン数・置いたタイル・連勝）。保存が済むまでは null */
  summary?: MatchSummary | null;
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
  won, record, ratingChange, summary = null, rated = true, opponent, onAgain, onExit,
}: Props) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { profile } = useProfile();

  const me = { avatar: profile?.avatar ?? TEMPLATES[0], name: profile?.nickname ?? t.game.you, color: seatColor(0) };
  const them = { avatar: opponent.avatar, name: opponent.name, color: seatColor(1) };
  const winner = won ? me : them;
  const loser = won ? them : me;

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

  // 「タップして次へ」をゆっくり点滅させる
  const blink = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 0.4, duration: 800, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [blink]);

  // 2枚目：レートの増減（タップしたら出す）
  const [stage, setStage] = useState<'result' | 'rating'>('result');
  if (stage === 'rating') {
    return (
      <RatingChangeView
        change={rated ? ratingChange : null}
        rating={profile?.rating ?? 0}
        record={record}
        onAgain={onAgain}
        onExit={onExit}
      />
    );
  }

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

      {/* ------------------------------------------------ 下の段：降るタイル・大きな見出し・1局の記録・次へ進む案内 */}
      <View style={styles.rest}>
        <FallingTiles won={won} color={me.color} />
        <Text style={[styles.outcome, { color: won ? COLORS.okText : LOSE_COLOR }]}>
          {won ? t.result.youWin : t.result.youLose}
        </Text>
        <Text style={[styles.headline, { color: won ? COLORS.okText : '#8A94A6' }]}>{won ? t.result.victory : t.result.niceFight}</Text>
        {summary ? (
          <View style={styles.stats}>
            <Stat value={formatTime(summary.matchMs)} label={t.result.statTime} />
            <Stat value={String(summary.turns)} label={t.result.statTurns} />
            <Stat value={String(summary.tiles)} label={t.result.statTiles} />
            <Stat value={String(summary.streak)} label={t.result.statStreak} color={summary.streak > 0 ? '#E8641E' : '#8A94A6'} />
          </View>
        ) : null}
        <Animated.Text style={[styles.tapNext, { opacity: blink }]}>{t.result.tapNext}</Animated.Text>
      </View>
      {/* どこを押しても次（レートの画面）へ。いちばん手前に置く（後ろの絵や文字に指を取られないように） */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => setStage('rating')}
        accessibilityRole="button"
        accessibilityLabel={t.result.tapNext}
      />
    </Animated.View>
  );
}

/** 試合時間を「4:12」の形にする */
function formatTime(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** 1局の記録の、数字のタイル1つ */
function Stat({ value, label, color }: { value: string; label: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{label}</Text>
    </View>
  );
}

/** 下の段に降るタイル。勝ったら自分の色と金・白が勢いよく、負けたら灰色が静かに降る（触れない） */
const RAIN_COUNT = 16;
function FallingTiles({ won, color }: { won: boolean; color: string }) {
  const [height, setHeight] = useState(0);
  const [reduce, setReduce] = useState(false);
  const values = useRef(Array.from({ length: RAIN_COUNT }, () => new Animated.Value(0))).current;
  const seeds = useRef(Array.from({ length: RAIN_COUNT }, (_, k) => {
    const r = (n: number) => { const v = Math.sin((k + 1) * 12.9898 + n) * 43758.5453; return v - Math.floor(v); };
    return { x: r(1), speed: r(2), offset: r(3), spin: r(4) };
  })).current;

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setReduce(v); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (height === 0 || reduce) return;
    const loops = values.map((v, k) => {
      const duration = Math.round((won ? 2200 : 3600) + seeds[k].speed * 1600);
      v.setValue(seeds[k].offset);
      // 途中から始めて、いっせいに降り始めないようにする
      const first = Animated.timing(v, { toValue: 1, duration: Math.round(duration * (1 - seeds[k].offset)), easing: Easing.linear, useNativeDriver: true });
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
          Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }),
        ])
      );
      const all = Animated.sequence([first, loop]);
      all.start();
      return all;
    });
    return () => loops.forEach((l) => l.stop());
  }, [height, reduce, seeds, values, won]);

  const palette = won ? [color, COLORS.gold, '#FFFFFF', color] : ['#B8C0CC'];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {height > 0 && !reduce
        ? values.map((v, k) => (
            <Animated.View
              key={k}
              style={[
                styles.rainTile,
                {
                  left: `${Math.round(seeds[k].x * 94)}%`,
                  backgroundColor: palette[k % palette.length],
                  opacity: won ? 0.9 : 0.5,
                  transform: [
                    { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-20, height + 20] }) },
                    { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${Math.round(120 + seeds[k].spin * 200)}deg`] }) },
                  ],
                },
              ]}
            />
          ))
        : null}
    </View>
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

  // 降るタイルが上の割れた部分にはみ出さないよう、切り抜く
  rest: { flex: 1, paddingHorizontal: SPACING.xl, paddingTop: SPACING.lg, gap: SPACING.md, overflow: 'hidden' },
  outcome: { fontSize: 18, fontWeight: '900' },
  headline: { fontSize: 36, lineHeight: 42, fontWeight: '900', letterSpacing: -0.5 },
  stats: { flexDirection: 'row', gap: SPACING.sm },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
    paddingVertical: SPACING.sm,
    paddingHorizontal: 2,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: 'rgba(255,255,255,0.88)',
  },
  statValue: { color: COLORS.text, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: '800' },
  rainTile: { position: 'absolute', top: 0, width: 12, height: 12, borderRadius: 3.5 },
  tapNext: { marginTop: 'auto', alignSelf: 'center', color: COLORS.textMuted, fontSize: 14, fontWeight: '800', marginBottom: SPACING.lg },

});

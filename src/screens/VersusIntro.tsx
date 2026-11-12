/**
 * 対戦の前に、相手と自分のプロフィール（アイコン・ニックネーム・レート）を見せる画面。
 *
 * 動き（.expo/vs-intro/vs-combo.html の試作どおり。時間は秒）
 *   0.00〜1.20  入る：画面が斜めに桃色（相手）と青緑（自分）に割れ、相手は左から、自分は右から飛び込む。
 *              「VS」が叩きつけられて画面が揺れる
 *   1.25〜2.08  ぶつかる：2人が一度ためてから真ん中へ突進し、ぶつかったところ（1.50）からだんだん遅くなって
 *              押し合い（〜1.75）、離れるときにまた加速して跳ね返る。ぶつかった瞬間に白く光り、
 *              離れ始めると同時に金色の輪・画面の揺れ・VS が出る
 *              同時に斜めの割れ目が水平に戻る。「VS」は傾いて大きくなる
 *   2.20〜2.90  ブロックになる：2人と「VS」が小さくなって消え、桃色と青緑の面に割れ目から外へ目地が走って
 *              ブロックに割れる。ブロックは対局と同じ形の立体（three.js。src/ui/BlockCurtain.tsx の crack）
 *   2.90〜      引く：対局画面に切り替わり、その上でブロックが上の行から消える（App が CurtainReveal をかぶせる）
 *
 * 動かすのは時間の値1本（ミリ秒）で、すべての動きはそこからの補間（native driver）。
 * 画面を押すとすぐ対局へ進む。「動きを減らす」の設定では、動かさずに並べて見せ、少し待って進む。
 * オンラインでは、相手から届いた手はこの間セッションが預かっていて、対局画面がついた時点で受け取る。
 * 持ち時間は対局画面が始まってから数えるので、この画面で時間は減らない。
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '../i18n';
import { Avatar } from '../ui/Avatar';
import { BlockCurtain, CRACK_SECONDS } from '../ui/BlockCurtain';
import { COLORS, seatColor } from '../ui/theme';
import type { PlayerCard } from './players';

/** ブロックに割れ始める時刻と、割れ終わって対局画面へ渡す時刻（秒） */
const CRACK_AT = 2.45;
const COVERED_AT = CRACK_AT + CRACK_SECONDS;
/** 「動きを減らす」のときに見せておく時間 */
const STILL_MS = 2600;
/** 「動きを減らす」のときに止めておく時刻（2人が並び、VS が出ている） */
const STILL_AT = 1.25;

interface Props {
  me: PlayerCard;
  them: PlayerCard;
  online: boolean;
  /** マッチング画面が白く覆って渡してきたとき。白から明けて始める */
  fromWhite?: boolean;
  /** 対局画面へ。covered は、画面がブロックの幕で覆われた状態で渡したか（App が幕を消す動きを続ける） */
  onDone: (covered: boolean) => void;
}

const ms = (s: number) => Math.round(s * 1000);

export function VersusIntro({ me, them, online, fromWhite = false, onDone }: Props) {
  const { t: tr } = useI18n();
  const insets = useSafeAreaInsets();
  const { width: w, height: h } = useWindowDimensions();
  const t = useRef(new Animated.Value(0)).current;
  const [still, setStill] = useState(false);
  const done = useRef(false);
  /** 動き始めた時刻（ブロックの幕は Animated ではなく、この時刻からの経過で描く） */
  const startedAt = useRef<number | null>(null);

  const finish = (covered: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(covered);
  };

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      if (reduce) {
        setStill(true);
        t.setValue(ms(STILL_AT));
        timer = setTimeout(() => finish(false), STILL_MS);
        return;
      }
      startedAt.current = Date.now();
      Animated.timing(t, {
        toValue: ms(COVERED_AT),
        duration: ms(COVERED_AT),
        easing: Easing.linear,
        useNativeDriver: true,
      }).start(({ finished }) => { if (finished) finish(true); });
    });
    return () => {
      alive = false;
      t.stopAnimation();
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 押したらすぐ進む。ブロックに割れ始めていれば、幕を消す動きにつなぐ */
  const skip = () => {
    t.stopAnimation();
    const since = startedAt.current === null ? 0 : Date.now() - startedAt.current;
    finish(!still && since >= ms(CRACK_AT));
  };

  /* ------------------------------------------------ 補間 */

  /**
   * 区間ごとに緩急を付けた補間。points は [秒, 値, その区間（前の点からここまで）の緩急]。
   * interpolate は全体に1つの緩急しか付けられないので、区間を細かく刻んで点を足す
   */
  const curve = (points: [number, number, ((x: number) => number)?][]) => {
    const inputs: number[] = [points[0][0]];
    const outputs: number[] = [points[0][1]];
    for (let i = 1; i < points.length; i++) {
      const [t0, v0] = points[i - 1];
      const [t1, v1, ease = (x: number) => x] = points[i];
      const steps = 10;
      for (let k = 1; k <= steps; k++) {
        inputs.push(t0 + ((t1 - t0) * k) / steps);
        outputs.push(v0 + (v1 - v0) * ease(k / steps));
      }
    }
    return at(inputs, outputs);
  };
  const easeOut = Easing.out(Easing.cubic);
  const easeIn = Easing.in(Easing.quad);

  const at = (inputs: number[], outputs: number[] | string[], easing?: (x: number) => number) =>
    t.interpolate({
      inputRange: inputs.map(ms),
      outputRange: outputs as number[],
      extrapolate: 'clamp',
      ...(easing ? { easing } : {}),
    });
  const out = Easing.bezier(0.2, 0.9, 0.2, 1);

  // 割れ目。画面より大きな正方形を回して、どの角度でも画面を覆う
  const side = Math.hypot(w, h) * 1.3;
  const splitRotate = at([0, 1.25, 1.5, 1.75, 1.95, 2.05], ['-14deg', '-14deg', '-7deg', '-5deg', '1.5deg', '0deg']);
  const topSlide = at([0, 0.45], [-side * 1.1, 0], out);
  const bottomSlide = at([0.05, 0.5], [side * 1.1, 0], out);

  // 画面の揺れ（VS が叩きつけられたときと、ぶつかったとき）
  const shakeTimes = [1.05, 1.13, 1.2, 1.28, 1.35, 1.75, 1.83, 1.91, 1.99, 2.07, 2.15];
  const shakeX = at(shakeTimes, [0, 3, -3, 2, 0, -5, 5, -3, 2, 0, 0]);
  const shakeY = at(shakeTimes, [0, -2, 2, 1, 0, 3, -3, -2, 2, 0, 0]);

  // 2人：外側が飛び込み、内側がぶつかる動き、いちばん内側が吸い込まれる動き
  const enterThemX = at([0.35, 0.7, 0.85], [-w * 1.5, 12, 0], out);
  const enterThemY = at([0.35, 0.85], [-30, 0], out);
  const enterMeX = at([0.45, 0.8, 0.95], [w * 1.5, -12, 0], out);
  const enterMeY = at([0.45, 0.95], [30, 0], out);
  const dist = h * 0.17;
  // ため → 加速して突進 → ぶつかって（1.50）だんだん遅くなりながら押し合う → 離れるときにまた加速 → 元の位置に収まる
  const clash = (d: number, back: number) =>
    curve([
      [1.25, 0],
      [1.33, -back, easeOut],
      [1.5, d * 0.9, easeIn],
      [1.75, d, easeOut],
      [1.93, back * -0.6, easeIn],
      [2.08, 0, easeOut],
    ]);
  const clashThemY = clash(dist, 14);
  const clashMeY = clash(-dist, -14);
  const clashScale = curve([[1.25, 1], [1.33, 0.96, easeOut], [1.5, 1.05, easeIn], [1.75, 1.06, easeOut], [2.08, 1, easeOut]]);
  const absorbScale = at([2.2, 2.45], [1, 0.4]);
  const absorbOpacity = at([2.2, 2.45], [1, 0]);

  // VS：叩きつけ → ぶつかる前に一度消える → ぶつかって傾いて大きく → 吸い込まれる
  const vsTimes = [0.85, 1.05, 1.2, 1.4, 1.5, 1.75, 1.9, 2.05, 2.2, 2.45];
  const vsScale = at(vsTimes, [3.2, 0.92, 1, 1, 0.6, 0.4, 1.25, 1.15, 1.15, 0.3]);
  const vsOpacity = at([0.849, 0.85, 1.0, 1.4, 1.5, 1.749, 1.75, 2.2, 2.45], [0, 0, 1, 1, 0, 0, 1, 1, 0]);
  const vsRotate = at([1.749, 1.75, 2.05], ['0deg', '-10deg', '-6deg']);

  // ぶつかった瞬間の光と輪（輪はぶつかるまで出さない）
  // 光はぶつかった瞬間に出て、押し合う間に薄れる。輪は離れ始めるときに広がる
  const flash = at([1.48, 1.52, 1.75, 2.0], [0, 0.9, 0.4, 0]);
  const ringScale = at([1.75, 2.3], [0.2, 8]);
  const ringOpacity = at([1.749, 1.75, 2.3], [0, 1, 0]);

  // いちばん上の細い線（この画面の残り時間）
  const bar = at([0, COVERED_AT], [-w, 0]);

  const player = (card: PlayerCard, seat: 0 | 1) => {
    const isThem = seat === 1;
    return (
      <Animated.View
        style={[
          styles.player,
          isThem ? { top: insets.top + h * 0.11 } : { bottom: insets.bottom + h * 0.09 },
          { transform: [{ translateX: isThem ? enterThemX : enterMeX }, { translateY: isThem ? enterThemY : enterMeY }] },
        ]}
      >
        <Animated.View style={{ transform: [{ translateY: isThem ? clashThemY : clashMeY }, { scale: clashScale }] }}>
          <Animated.View style={[styles.card, { opacity: absorbOpacity, transform: [{ scale: absorbScale }] }]}>
            <View style={styles.avatarFrame}>
              <Avatar avatar={card.avatar} size={96} />
            </View>
            <Text style={styles.name} numberOfLines={1}>{card.name}</Text>
            <Text style={styles.detail} numberOfLines={1}>
              {[card.sub, card.rating !== null ? tr.account.rating(card.rating) : ''].filter(Boolean).join('・')}
            </Text>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    );
  };

  return (
    <Pressable
      onPress={skip}
      accessibilityRole="button"
      accessibilityLabel={tr.intro.a11y(them.name, me.name)}
      style={styles.root}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: shakeX }, { translateY: shakeY }] }]}>
        {/* 割れ目（上が相手の桃色、下が自分の青緑） */}
        <Animated.View
          style={[
            styles.split,
            { width: side, height: side, left: (w - side) / 2, top: (h - side) / 2, transform: [{ rotate: splitRotate }] },
          ]}
        >
          <Animated.View style={[styles.half, { backgroundColor: seatColor(1), transform: [{ translateX: topSlide }] }]} />
          <Animated.View style={[styles.half, { backgroundColor: seatColor(0), transform: [{ translateX: bottomSlide }] }]} />
        </Animated.View>

        <View style={[styles.barTrack, { top: insets.top }]}>
          <Animated.View style={[styles.bar, { transform: [{ translateX: bar }] }]} />
        </View>
        <Animated.Text style={[styles.title, { top: insets.top + 20, opacity: absorbOpacity }]}>
          {online ? tr.intro.titleOnline : tr.intro.titleCpu}
        </Animated.Text>

        {player(them, 1)}

        <Animated.View
          pointerEvents="none"
          style={[styles.ring, { left: w / 2 - 23, top: h / 2 - 23, opacity: ringOpacity, transform: [{ scale: ringScale }] }]}
        />
        <Animated.Text
          style={[
            styles.vs,
            { top: h / 2 - 36, opacity: vsOpacity, transform: [{ scale: vsScale }, { rotate: vsRotate }] },
          ]}
        >
          {tr.intro.vs}
        </Animated.Text>

        {player(me, 0)}

        <Animated.Text style={[styles.hint, { bottom: insets.bottom + 18, opacity: absorbOpacity }]}>
          {tr.intro.tapToStart}
        </Animated.Text>
      </Animated.View>

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, { opacity: flash }]} />
      {/* マッチング画面の白から明ける（最初の 0.35 秒） */}
      {fromWhite ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, { opacity: at([0, 0.35], [1, 0]) }]} />
      ) : null}
      {!still ? (
        <BlockCurtain
          mode="crack"
          clock={() => (startedAt.current === null ? -1 : (Date.now() - startedAt.current) / 1000 - CRACK_AT)}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg, overflow: 'hidden' },
  split: { position: 'absolute' },
  half: { flex: 1 },
  barTrack: { position: 'absolute', left: 0, right: 0, height: 3, overflow: 'hidden' },
  bar: { height: 3, backgroundColor: '#FFFFFF' },
  title: {
    position: 'absolute', left: 0, right: 0, textAlign: 'center',
    color: '#FFFFFF', fontSize: 14, fontWeight: '800', letterSpacing: 1,
  },
  player: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  card: { alignItems: 'center', gap: 6 },
  avatarFrame: {
    borderRadius: 28,
    padding: 4,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 6 },
  },
  name: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', maxWidth: 260 },
  detail: { color: 'rgba(255,255,255,0.9)', fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  vs: {
    position: 'absolute', left: 0, right: 0, textAlign: 'center',
    color: '#FFFFFF', fontSize: 60, fontWeight: '900', fontStyle: 'italic', letterSpacing: -1,
    textShadowColor: COLORS.text, textShadowOffset: { width: 0, height: 4 }, textShadowRadius: 0,
  },
  ring: { position: 'absolute', width: 46, height: 46, borderRadius: 23, borderWidth: 5, borderColor: COLORS.gold },
  flash: { backgroundColor: '#FFFFFF' },
  hint: {
    position: 'absolute', left: 0, right: 0, textAlign: 'center',
    color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600',
  },
});

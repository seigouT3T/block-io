/**
 * 連続プレイ日数の火（タイルの炎）。盤面と同じ角丸のタイルを積み上げて炎の形にする。
 * 試作は .expo/streak-flame/tile-flame-stages.html。
 *
 * 日数で7つの段階に分かれる（playStreak.ts の FLAME_STAGES）。
 *   0 まだ火はない（〜3日） … 何も出さない
 *   1 火種（4〜6日）        … 赤いタイルが3列・高さ2だけ、ちろちろ点く
 *   2 小さな火（7〜13日）   … 5列。芯に橙色
 *   3 たき火（14〜29日）    … 7列。芯が黄色。タイルの火の粉が上がり始める
 *   4 大きな炎（30〜59日）  … 9列。枠の上からはみ出す
 *   5 業火（60〜99日）      … 11列。芯が白く、揺れが速い
 *   6 100日の炎（100日〜）  … ふちに金のタイル。ときどき金の火の粉が弾ける
 *
 * 揺れは列ごとの背の高さ（Animated.Value）を決まった順に行き来させ、
 * タイルはその高さが自分の段を越えたら現れる（上のタイルほど点いたり消えたりする）。
 * 動きは transform と opacity だけなので、ネイティブ側で動かせる（useNativeDriver）。
 * 「動きを減らす」がオンのときは揺らさず、火の粉も出さない。
 * タイルの並び（色と揺れ方）は tileFlame.ts が決める。
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import type { FlameStage } from '../hooks/playStreak';
import { FLAME_CELL, FLAME_STEP, GOLD, flameHash, tileFlameLayout, type FlameColumn } from './tileFlame';

interface Props {
  stage: FlameStage;
  /** 炎を置く枠の幅と高さ（炎は枠の下から上へ伸びる） */
  width: number;
  height: number;
}

/** 炎の根元を、枠の下のふちからどれだけ上げるか */
const BASE = 4;
const TILE_RADIUS = FLAME_CELL * 0.3;

function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setReduce(v); });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduce;
}

export function StreakFlame({ stage, width, height }: Props) {
  const reduce = useReduceMotion();
  const run = stage.cols > 0 && !reduce;
  const layout = useMemo(() => tileFlameLayout(stage), [stage]);

  if (stage.cols === 0) return null;

  const left = (width - layout.width) / 2;
  const flameH = stage.maxRows * FLAME_STEP;
  const glowW = layout.width * 1.6;

  return (
    <View pointerEvents="none" style={[styles.root, { width, height }]}>
      {/* 根元の照り返し */}
      <View
        style={[
          styles.glow,
          {
            width: glowW,
            height: 14 + 8 * stage.heat,
            borderRadius: glowW,
            left: (width - glowW) / 2,
            bottom: BASE - 6,
            opacity: 0.12 + 0.2 * stage.heat,
          },
        ]}
      />

      {layout.columns.map((c) => (
        <Column key={`${stage.index}-${c.col}`} column={c} left={left + c.col * FLAME_STEP} speed={stage.speed} run={run} />
      ))}

      {run
        ? Array.from({ length: stage.embers }, (_, k) => (
            <Ember
              key={`${stage.index}-e${k}`}
              index={k}
              x={width / 2 + (flameHash(k + 11) - 0.5) * layout.width * 0.9}
              bottom={BASE + flameH * 0.75}
              rise={26 + 14 * stage.heat}
            />
          ))
        : null}

      {run && stage.gold ? <GoldBurst x={width / 2} bottom={BASE + flameH * 0.6} /> : null}
    </View>
  );
}

/** 1つの列。背の高さを決まった順に行き来し、その高さまでのタイルが見える */
function Column({ column, left, speed, run }: { column: FlameColumn; left: number; speed: number; run: boolean }) {
  const h = useRef(new Animated.Value(column.heights[0])).current;

  useEffect(() => {
    if (!run) { h.setValue(column.heights[0]); return; }
    // 速い段階ほど、短い間隔で高さが変わる
    const step = Math.round(700 / Math.max(1, speed));
    const loop = Animated.loop(
      Animated.sequence(
        column.heights.map((v) =>
          Animated.timing(h, { toValue: v, duration: step, easing: Easing.inOut(Easing.quad), useNativeDriver: true })
        )
      )
    );
    loop.start();
    return () => loop.stop();
  }, [column, h, run, speed]);

  return (
    <>
      {column.tiles.map((t) => (
        <Animated.View
          key={t.row}
          style={[
            styles.tile,
            {
              left,
              bottom: BASE + t.row * FLAME_STEP,
              backgroundColor: t.color,
              // 背の高さがこの段を越えたら現れる。越えかけのあいだは半分透ける（ちろちろ点いて見える）
              opacity: h.interpolate({ inputRange: [t.row + 0.15, t.row + 0.85], outputRange: [0, 1], extrapolate: 'clamp' }),
            },
          ]}
        />
      ))}
    </>
  );
}

/** タイルの火の粉。炎の上から上がって消える */
function Ember({ index, x, bottom, rise }: { index: number; x: number; bottom: number; rise: number }) {
  const t = useRef(new Animated.Value(0)).current;
  const size = 3 + flameHash(index + 5) * 1.5;
  useEffect(() => {
    const life = Math.round(1100 + flameHash(index + 3) * 600);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(Math.round(flameHash(index) * 1400)),
        Animated.timing(t, { toValue: 1, duration: life, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [index, t]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: x - size / 2,
        bottom,
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: index % 3 === 0 ? '#FFE27A' : '#FFB238',
        opacity: t.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 1, 0] }),
        transform: [
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -rise] }) },
          { translateX: t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 3, 0, -3, 0] }) },
        ],
      }}
    />
  );
}

/** 100日：ときどき（2.6秒ごと）金の火の粉が、上へ扇形にぱっと弾ける */
function GoldBurst({ x, bottom }: { x: number; bottom: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(1700),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [t]);

  const sparks = useMemo(
    () =>
      Array.from({ length: 10 }, (_, k) => {
        const a = -Math.PI / 2 + (k / 9 - 0.5) * 2.4;
        const sp = 30 + flameHash(k + 40) * 22;
        return { k, dx: Math.cos(a) * sp, dy: Math.sin(a) * sp };
      }),
    []
  );
  const steps = [0, 0.25, 0.5, 0.75, 1];

  return (
    <>
      {sparks.map((s) => (
        <Animated.View
          key={s.k}
          style={{
            position: 'absolute',
            left: x - 2,
            bottom: bottom - 2,
            width: 4,
            height: 4,
            borderRadius: 1.2,
            backgroundColor: GOLD,
            opacity: t.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 1, 0] }),
            transform: [
              { translateX: t.interpolate({ inputRange: steps, outputRange: steps.map((q) => s.dx * q) }) },
              // 画面の下向きが +y。上へ飛び出してから、少し落ちる
              { translateY: t.interpolate({ inputRange: steps, outputRange: steps.map((q) => s.dy * q + 22 * q * q) }) },
            ],
          }}
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: 0, bottom: 0 },
  glow: { position: 'absolute', backgroundColor: '#FF963C' },
  tile: { position: 'absolute', width: FLAME_CELL, height: FLAME_CELL, borderRadius: TILE_RADIUS },
});

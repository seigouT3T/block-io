/**
 * 数値を指でなぞって選ぶつまみ（設定のドラッグの感度で使う）。
 *
 * RN 標準にスライダーは無く、ネイティブモジュールを増やさない方針なので、
 * PanResponder で作っている。値は step 刻みにそろえ、刻みが変わるたびに onChange を呼ぶ。
 * VoiceOver では「調整可能」として、上下のスワイプで1刻みずつ動かせる。
 * 文言は持たない（読み上げの名前と値の書き方は呼び出し側から渡す）。
 */
import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { COLORS } from './theme';

interface Props {
  value: number;
  min: number;
  max: number;
  step: number;
  /** 目印を付ける値（標準の値） */
  mark?: number;
  onChange: (value: number) => void;
  accessibilityLabel: string;
  /** 読み上げる値（例: 「1.3倍」） */
  valueText: string;
}

const THUMB = 28;

export function GainSlider({ value, min, max, step, mark, onChange, accessibilityLabel, valueText }: Props) {
  const [width, setWidth] = useState(0);
  const latest = useRef({ value, width, onChange });
  latest.current = { value, width, onChange };
  const startX = useRef(0);

  const snap = (v: number) => {
    const clamped = Math.min(max, Math.max(min, v));
    return Math.round(Math.round((clamped - min) / step) * step * 1000 + min * 1000) / 1000;
  };
  const fromX = (x: number) => {
    const w = latest.current.width - THUMB;
    if (w <= 0) return latest.current.value;
    return snap(min + ((x - THUMB / 2) / w) * (max - min));
  };
  const emit = (v: number) => {
    if (v !== latest.current.value) latest.current.onChange(v);
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // 設定画面のスクロールに取られないようにする
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          startX.current = e.nativeEvent.locationX;
          emit(fromX(startX.current));
        },
        onPanResponderMove: (_e, g) => emit(fromX(startX.current + g.dx)),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [min, max, step]
  );

  const ratio = (value - min) / (max - min);
  const markRatio = mark === undefined ? null : (mark - min) / (max - min);
  const usable = Math.max(0, width - THUMB);

  return (
    <View
      style={styles.root}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      {...responder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: valueText }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment') emit(snap(value + step));
        if (e.nativeEvent.actionName === 'decrement') emit(snap(value - step));
      }}
    >
      <View pointerEvents="none" style={[styles.track, { left: THUMB / 2, right: THUMB / 2 }]}>
        <View style={[styles.fill, { width: usable * ratio }]} />
      </View>
      {markRatio !== null ? (
        <View pointerEvents="none" style={[styles.mark, { left: THUMB / 2 + usable * markRatio - 1 }]} />
      ) : null}
      <View pointerEvents="none" style={[styles.thumb, { left: usable * ratio }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: 44, justifyContent: 'center' },
  track: { position: 'absolute', height: 6, borderRadius: 3, backgroundColor: COLORS.border, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: COLORS.ok },
  mark: { position: 'absolute', width: 2, height: 16, borderRadius: 1, backgroundColor: COLORS.textFaint },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.ok,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
});

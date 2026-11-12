/**
 * アイコンを作る 9×9 のマス。指でなぞると、選んだ色のブロックを置いていく。
 *
 *   ・同じ色のブロックがあるマスから描き始めると、そのひと筆は「消す」になる（置いたり消したりを1つの道具でできる）
 *   ・下の色の列で色を選ぶ。いちばん右は消しゴム
 *   ・背景の色（8色）を選ぶ
 *   ・「ぜんぶ消す」と、ひな形から始めるボタン（どちらも背景の色はそのまま）
 *
 * 指の位置は画面の座標（pageX/pageY）で受け取り、描き始めたときに測ったマスの位置から引いて
 * マスを決める（ScrollView の中にあるので、位置は描き始めるたびに測り直す）。
 */
import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { useI18n } from '../i18n';
import { Avatar } from './Avatar';
import {
  AVATAR_EMPTY,
  BACKGROUNDS,
  avatarBackground,
  setAvatarBackground,
  AVATAR_SIZE,
  EMPTY_AVATAR,
  PALETTE,
  TEMPLATES,
  avatarCellColor,
  setAvatarCell,
} from './avatars';
import { COLORS, RADIUS, SPACING } from './theme';

interface Props {
  value: string;
  onChange: (next: string) => void;
  /** 描いている間は外側の ScrollView を止める */
  onPaintingChange?: (painting: boolean) => void;
  /** マス目全体の一辺 */
  size: number;
}

const GAP = 3;
/** 消しゴムの番号 */
const ERASER = 0;

export function AvatarEditor({ value, onChange, onPaintingChange, size }: Props) {
  const { t } = useI18n();
  const [tool, setTool] = useState(1);

  const gridRef = useRef<React.ComponentRef<typeof View>>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  // このひと筆で置く色（0 なら消す）と、最後に塗ったマス
  const stroke = useRef<{ color: number; last: number } | null>(null);
  const pending = useRef<{ pageX: number; pageY: number } | null>(null);
  const latest = useRef({ value, tool, onChange });
  latest.current = { value, tool, onChange };

  const pad = GAP;
  const cell = (size - pad * 2 - GAP * (AVATAR_SIZE - 1)) / AVATAR_SIZE;

  const cellAt = (pageX: number, pageY: number): number | null => {
    if (!origin.current) return null;
    const x = pageX - origin.current.x - pad;
    const y = pageY - origin.current.y - pad;
    const col = Math.floor(x / (cell + GAP));
    const row = Math.floor(y / (cell + GAP));
    if (col < 0 || row < 0 || col >= AVATAR_SIZE || row >= AVATAR_SIZE) return null;
    return row * AVATAR_SIZE + col;
  };

  const paintAt = (pageX: number, pageY: number) => {
    const index = cellAt(pageX, pageY);
    if (index === null) return;
    const { value: current, tool: selected, onChange: emit } = latest.current;
    if (!stroke.current) {
      // 描き始めのマスが選んだ色なら、このひと筆は消す
      const here = current.charCodeAt(index) - 48;
      stroke.current = { color: selected !== ERASER && here === selected ? ERASER : selected, last: -1 };
    }
    if (stroke.current.last === index) return;
    stroke.current.last = index;
    const next = setAvatarCell(current, index, stroke.current.color);
    if (next !== current) {
      latest.current.value = next;
      emit(next);
    }
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e: GestureResponderEvent) => {
          onPaintingChange?.(true);
          stroke.current = null;
          origin.current = null;
          pending.current = { pageX: e.nativeEvent.pageX, pageY: e.nativeEvent.pageY };
          gridRef.current?.measureInWindow((x, y) => {
            origin.current = { x, y };
            if (pending.current) paintAt(pending.current.pageX, pending.current.pageY);
          });
        },
        onPanResponderMove: (e: GestureResponderEvent) => {
          pending.current = { pageX: e.nativeEvent.pageX, pageY: e.nativeEvent.pageY };
          paintAt(e.nativeEvent.pageX, e.nativeEvent.pageY);
        },
        onPanResponderRelease: () => {
          stroke.current = null;
          pending.current = null;
          onPaintingChange?.(false);
        },
        onPanResponderTerminate: () => {
          stroke.current = null;
          pending.current = null;
          onPaintingChange?.(false);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cell, onPaintingChange]
  );

  // 背景の色（82文字目）。描く場所・ひな形・ぜんぶ消す も、この背景のまま
  const bg = avatarBackground(value);
  const rows = [];
  for (let r = 0; r < AVATAR_SIZE; r++) {
    const cells = [];
    for (let c = 0; c < AVATAR_SIZE; c++) {
      const color = avatarCellColor(value, r * AVATAR_SIZE + c);
      cells.push(
        <View
          key={c}
          style={{ width: cell, height: cell, borderRadius: cell * 0.22, backgroundColor: color ?? BACKGROUNDS[bg].empty }}
        />
      );
    }
    rows.push(<View key={r} style={[styles.row, { gap: GAP }]}>{cells}</View>);
  }

  return (
    <View style={styles.root}>
      <View
        ref={gridRef}
        {...responder.panHandlers}
        style={[styles.grid, { width: size, height: size, padding: pad, gap: GAP, backgroundColor: BACKGROUNDS[bg].color }]}
        accessibilityLabel={t.account.avatarCanvas}
      >
        {rows}
      </View>

      {/* ------------------------------------------------ 色（右端は消しゴム） */}
      <View style={styles.palette}>
        {PALETTE.map((color, i) => (
          <Pressable
            key={color}
            onPress={() => setTool(i + 1)}
            accessibilityRole="button"
            accessibilityState={{ selected: tool === i + 1 }}
            accessibilityLabel={t.account.colorLabel(i + 1)}
            style={[styles.swatchRing, tool === i + 1 && styles.swatchRingOn]}
          >
            <View style={[styles.swatch, { backgroundColor: color }]} />
          </Pressable>
        ))}
        <Pressable
          onPress={() => setTool(ERASER)}
          accessibilityRole="button"
          accessibilityState={{ selected: tool === ERASER }}
          accessibilityLabel={t.account.eraser}
          style={[styles.swatchRing, tool === ERASER && styles.swatchRingOn]}
        >
          <View style={[styles.swatch, styles.eraser]}>
            <Text style={styles.eraserMark}>×</Text>
          </View>
        </Pressable>
      </View>

      {/* ------------------------------------------------ 背景の色 */}
      <Text style={styles.label}>{t.account.background}</Text>
      <View style={styles.palette}>
        {BACKGROUNDS.map((b, i) => (
          <Pressable
            key={b.color}
            onPress={() => onChange(setAvatarBackground(value, i))}
            accessibilityRole="button"
            accessibilityState={{ selected: bg === i }}
            accessibilityLabel={t.account.backgroundLabel(i + 1)}
            style={[styles.swatchRing, bg === i && styles.swatchRingOn]}
          >
            <View style={[styles.swatch, styles.bgSwatch, { backgroundColor: b.color }]} />
          </Pressable>
        ))}
      </View>

      <Pressable
        onPress={() => onChange(setAvatarBackground(EMPTY_AVATAR, bg))}
        accessibilityRole="button"
        style={({ pressed }) => [styles.clear, pressed && styles.clearPressed]}
      >
        <Text style={styles.clearText}>{t.account.clearAll}</Text>
      </Pressable>

      {/* ------------------------------------------------ ひな形 */}
      <Text style={styles.label}>{t.account.templates}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templates}>
        {TEMPLATES.map((tpl, i) => (
          <Pressable
            key={i}
            onPress={() => onChange(setAvatarBackground(tpl, bg))}
            accessibilityRole="button"
            accessibilityLabel={t.account.templateLabel(i + 1)}
            style={({ pressed }) => [pressed && styles.templatePressed]}
          >
            <Avatar avatar={setAvatarBackground(tpl, bg)} size={48} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const SWATCH = 30;

const styles = StyleSheet.create({
  root: { gap: SPACING.md, alignItems: 'center' },
  grid: { borderRadius: RADIUS.card },
  row: { flexDirection: 'row' },

  palette: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  swatchRing: { padding: 3, borderRadius: 12, borderWidth: 2, borderColor: 'transparent' },
  swatchRingOn: { borderColor: COLORS.text },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: 8 },
  bgSwatch: { borderWidth: 1, borderColor: COLORS.border },
  eraser: { backgroundColor: AVATAR_EMPTY, alignItems: 'center', justifyContent: 'center' },
  eraserMark: { color: COLORS.textMuted, fontSize: 18, fontWeight: '800' },

  clear: {
    paddingHorizontal: SPACING.lg,
    height: 36,
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  clearPressed: { backgroundColor: COLORS.surfaceRaised },
  clearText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },

  label: { alignSelf: 'stretch', color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  templates: { gap: SPACING.sm, paddingVertical: 2 },
  templatePressed: { opacity: 0.6 },
});

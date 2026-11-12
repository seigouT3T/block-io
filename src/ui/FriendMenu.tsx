/**
 * フレンドを押したときに出る吹き出し。「プロフィール」と「チャット」を選ぶ。
 * 押した場所のすぐ下（画面の下の方なら上）に、押した場所を指すしっぽ付きで出す。外を押すと閉じる。
 * ホームのフレンドの並び（FriendStrip）とフレンドの一覧（FriendsScreen）で使う。
 */
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import type { Friend } from '../account/api';
import { useI18n } from '../i18n';
import { COLORS, RADIUS, SPACING, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from './theme';

/** 吹き出しを出す相手と、押した場所（画面の座標） */
export interface FriendMenuTarget {
  friend: Friend;
  x: number;
  y: number;
}

interface Props {
  target: FriendMenuTarget | null;
  onClose: () => void;
  onProfile: (friend: Friend) => void;
  onChat: (friend: Friend) => void;
}

const WIDTH = 200;
const TAIL = 9;
const GAP = 14;

export function FriendMenu({ target, onClose, onProfile, onChat }: Props) {
  const { t } = useI18n();
  if (!target) return null;
  return (
    <BubbleMenu
      anchor={{ x: target.x, y: target.y }}
      title={target.friend.nickname}
      onClose={onClose}
      options={[
        { label: t.social.profile, onPress: () => onProfile(target.friend) },
        { label: t.social.chat, onPress: () => onChat(target.friend), primary: true },
      ]}
    />
  );
}

export interface BubbleOption {
  label: string;
  onPress: () => void;
  primary?: boolean;
}

/**
 * 押した場所を指す、しっぽ付きの吹き出し。選んだら閉じてから onPress を呼ぶ。
 * 選択肢が2つまでなら横に、3つ以上なら縦に並べる
 */
export function BubbleMenu({
  anchor, title, options, onClose,
}: { anchor: { x: number; y: number }; title: string; options: BubbleOption[]; onClose: () => void }) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const vertical = options.length > 2;
  const boxWidth = vertical ? 220 : WIDTH;

  // 画面の下の方を押したら、吹き出しは上に出す
  const below = anchor.y < height - 220;
  const left = Math.max(SPACING.md, Math.min(width - boxWidth - SPACING.md, anchor.x - boxWidth / 2));
  const tailLeft = Math.max(16, Math.min(boxWidth - 16, anchor.x - left)) - TAIL;

  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t.common.close} />
      <View
        style={[
          styles.bubble,
          { left, width: boxWidth },
          below ? { top: anchor.y + GAP } : { bottom: height - anchor.y + GAP },
        ]}
      >
        <View style={[styles.tail, below ? styles.tailUp : styles.tailDown, { left: tailLeft }]} />
        <Text style={styles.name} numberOfLines={1}>{title}</Text>
        <View style={[styles.options, vertical && styles.optionsVertical]}>
          {options.map((o) => (
            <Option key={o.label} label={o.label} primary={o.primary} vertical={vertical} onPress={() => { onClose(); o.onPress(); }} />
          ))}
        </View>
      </View>
    </Modal>
  );
}

function Option({
  label, onPress, primary = false, vertical = false,
}: { label: string; onPress: () => void; primary?: boolean; vertical?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.option, vertical && styles.optionVertical, primary && styles.optionPrimary, pressed && BUTTON_SUNK]}
    >
      <Text style={[styles.optionText, primary && styles.optionTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bubble: {
    position: 'absolute',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    padding: SPACING.sm,
    gap: SPACING.sm,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  // しっぽ：吹き出しと同じ色の小さな四角を45度回して、半分だけ外に出す
  tail: { position: 'absolute', width: TAIL * 2, height: TAIL * 2, backgroundColor: COLORS.surface, transform: [{ rotate: '45deg' }] },
  tailUp: { top: -TAIL + 1 },
  tailDown: { bottom: -TAIL + 1 },
  name: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700', paddingHorizontal: 4, paddingTop: 2 },
  options: { flexDirection: 'row', gap: SPACING.sm },
  optionsVertical: { flexDirection: 'column' },
  // 縦に並べるときは、高さを詰めずに 44 のまま並べる（flex: 1 だと縦につぶれる）
  optionVertical: { flex: 0, alignSelf: 'stretch' },
  option: {
    ...BUTTON_RAISED_PLAIN,
    flex: 1,
    height: 44,
    // 地の色が無いと、iOS は文字とふちの形に影を付けてしまう（文字が二重に見える）
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionPrimary: { ...BUTTON_RAISED, backgroundColor: COLORS.ok, borderColor: COLORS.ok },
  optionText: { color: COLORS.text, fontSize: 14, fontWeight: '800' },
  optionTextPrimary: { color: COLORS.onAccent },
  pressed: { opacity: 0.7 },
});

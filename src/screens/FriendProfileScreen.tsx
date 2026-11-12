/**
 * フレンドのプロフィール。フレンドを押して出る吹き出しの「プロフィール」から開く。
 * アイコン・ニックネーム・レート・フレンドコードを出し、下に「チャット」のボタンを置く。
 * 外す・ブロック・通報はチャット画面の右上の「…」にまとめてある（ここには置かない）。
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Friend } from '../account/api';
import { useI18n } from '../i18n';
import { formatFriendCode } from '../social/stamps';
import { Avatar } from '../ui/Avatar';
import { COLORS, RADIUS, SPACING, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from '../ui/theme';

interface Props {
  friend: Friend;
  onChat: () => void;
}

export function FriendProfileScreen({ friend, onChat }: Props) {
  const { t } = useI18n();
  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Avatar avatar={friend.avatar} size={120} />
        <Text style={styles.name} numberOfLines={1}>{friend.nickname}</Text>
        <Text style={styles.rating}>{t.account.rating(friend.rating)}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>{t.social.friendCode}</Text>
        <Text style={styles.code} selectable>{formatFriendCode(friend.code)}</Text>
      </View>
      <Pressable onPress={onChat} accessibilityRole="button" style={({ pressed }) => [styles.button, pressed && BUTTON_SUNK]}>
        <Text style={styles.buttonText}>{t.social.chat}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: SPACING.lg, gap: SPACING.xl, alignItems: 'stretch' },
  header: { alignItems: 'center', gap: SPACING.sm, paddingTop: SPACING.md },
  name: { color: COLORS.text, fontSize: 24, fontWeight: '900', maxWidth: '90%' },
  rating: { color: COLORS.textMuted, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 4,
  },
  label: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  code: { color: COLORS.text, fontSize: 22, fontWeight: '900', letterSpacing: 2, fontVariant: ['tabular-nums'] },
  button: { ...BUTTON_RAISED, height: 52, borderRadius: RADIUS.card, backgroundColor: COLORS.ok, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: COLORS.onAccent, fontSize: 16, fontWeight: '800' },
  pressed: { opacity: 0.75 },
});

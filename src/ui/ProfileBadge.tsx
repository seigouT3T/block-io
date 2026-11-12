/**
 * ホームの左上に出すプロフィール（アイコン・ニックネーム・レート）。押すとプロフィール画面へ。
 *
 * ログインしていなくても、端末に保存したニックネームとアイコンで出す（useProfile）。
 * サインインのボタンはここには置かず、プロフィール画面に置く（ホームの要素を増やさないため）。
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useFriends } from '../hooks/useFriends';
import { useProfile } from '../hooks/useProfile';
import { useI18n } from '../i18n';
import { Avatar } from './Avatar';
import { COLORS, RADIUS, SPACING } from './theme';

/** 枠の高さ（もとの2倍の114から、縦だけ3分の2にした）。横の余白は2倍のまま */
const HEIGHT = 76;
const AVATAR = 56;
const PAD_Y = (HEIGHT - AVATAR - 2) / 2;

export function ProfileBadge({ onOpen }: { onOpen: () => void }) {
  const { t } = useI18n();
  const { profile } = useProfile();
  // フレンド申請や未読のチャットがあれば、アイコンの右上に赤い点を出す（ホームの要素は増やさない）
  const { badge } = useFriends();

  // 読み込むまでは同じ高さを空けておき、出たときに下が動かないようにする
  if (!profile) return <View style={styles.placeholder} />;

  return (
    <Pressable
      onPress={onOpen}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`${profile.nickname}、${t.account.rating(profile.rating)}。${t.account.openProfile}`}
      style={({ pressed }) => [styles.badge, pressed && styles.pressed]}
    >
      <View style={styles.content}>
        <View>
          <Avatar avatar={profile.avatar} size={AVATAR} />
          {badge > 0 ? <View style={styles.dot} /> : null}
        </View>
        <View style={styles.text}>
          <Text style={styles.nickname} numberOfLines={1}>{profile.nickname}</Text>
          <Text style={styles.rating}>{t.account.rating(profile.rating)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  placeholder: { height: HEIGHT },
  badge: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: HEIGHT,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card + 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  content: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
    paddingVertical: PAD_Y,
    paddingLeft: PAD_Y,
    paddingRight: (SPACING.md + 2) * 2,
  },
  pressed: { backgroundColor: COLORS.surfaceRaised },
  text: { flexShrink: 1, gap: 0 },
  nickname: { color: COLORS.text, fontSize: 24, lineHeight: 29, fontWeight: '800' },
  rating: { color: COLORS.textMuted, fontSize: 16, lineHeight: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  dot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: COLORS.ng,
    borderWidth: 2,
    borderColor: COLORS.surface,
  },
});

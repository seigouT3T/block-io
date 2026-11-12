/**
 * 対戦中に相手のプロフィール（上の「自分 VS 相手」の相手側）を押したときの、吹き出しと、そこから開く画面。
 *
 *   フレンド申請 … 相手がサインインしていてフレンドコードを送ってきていて、自分もサインインしていて、まだフレンドでないとき
 *   プロフィール … いつでも（アイコン・名前・レート。フレンドコードがあればそれも）
 *   チャット     … すでにフレンドのとき（対局を離れずに、下から出る画面で話せる）
 *
 * どれも対局画面の上に重ねて出す（画面を移ると対局が終わってしまうため）。持ち時間はそのあいだも減る。
 * CPU には、プロフィールだけを出す。
 */
import React, { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError, type Friend } from '../account/api';
import { useFriends } from '../hooks/useFriends';
import { useI18n } from '../i18n';
import { ChatScreen } from '../screens/ChatScreen';
import type { PlayerCard } from '../screens/players';
import { formatFriendCode } from '../social/stamps';
import { Avatar } from './Avatar';
import { BubbleMenu, type BubbleOption } from './FriendMenu';
import { COLORS, RADIUS, SPACING, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from './theme';

interface Props {
  /** 相手。null なら何も出さない */
  card: PlayerCard;
  /** 吹き出しを出す場所（押した場所）。null なら閉じている */
  anchor: { x: number; y: number } | null;
  onClose: () => void;
}

export function OpponentMenu({ card, anchor, onClose }: Props) {
  const { t } = useI18n();
  const friends = useFriends();
  const [sheet, setSheet] = useState<'profile' | 'chat' | null>(null);
  const code = card.code ?? null;
  const overview = friends.overview;
  const friend: Friend | null = code ? overview?.friends.find((f) => f.code === code) ?? null : null;
  const isMe = code !== null && overview?.code === code;
  const requested = code !== null && (overview?.outgoing.some((f) => f.code === code) ?? false);

  const options: BubbleOption[] = [];
  if (friends.available && code && !friend && !isMe) {
    options.push({
      label: requested ? t.social.requestedShort : t.social.addFriend,
      onPress: () => {
        if (requested) return;
        friends.request(code)
          .then((status) => Alert.alert(status === 'friends' ? t.social.becameFriends : t.social.requested))
          .catch((e) => Alert.alert(t.social.error(e instanceof ApiError ? e.code : 'server')));
      },
    });
  }
  options.push({ label: t.social.profile, onPress: () => setSheet('profile') });
  if (friend) options.push({ label: t.social.chat, onPress: () => setSheet('chat'), primary: true });

  return (
    <>
      {anchor ? <BubbleMenu anchor={anchor} title={card.name} options={options} onClose={onClose} /> : null}

      {/* プロフィール（真ん中にカードで出す） */}
      <Modal transparent visible={sheet === 'profile'} animationType="fade" onRequestClose={() => setSheet(null)}>
        <Pressable style={styles.dim} onPress={() => setSheet(null)} accessibilityLabel={t.common.close}>
          <Pressable style={styles.card} onPress={() => {}}>
            <Avatar avatar={card.avatar} size={104} />
            <Text style={styles.name} numberOfLines={1}>{card.name}</Text>
            {card.sub ? <Text style={styles.sub}>{card.sub}</Text> : null}
            {card.rating !== null ? <Text style={styles.rating}>{t.account.rating(card.rating)}</Text> : null}
            {code ? (
              <View style={styles.codeBox}>
                <Text style={styles.codeLabel}>{t.social.friendCode}</Text>
                <Text style={styles.code} selectable>{formatFriendCode(code)}</Text>
              </View>
            ) : null}
            {friend ? <Text style={styles.badge}>{t.social.alreadyFriendsShort}</Text> : null}
            <Pressable onPress={() => setSheet(null)} accessibilityRole="button" style={({ pressed }) => [styles.close, pressed && BUTTON_SUNK]}>
              <Text style={styles.closeText}>{t.common.close}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* チャット（下から出る画面。対局はそのまま後ろで続く） */}
      <Modal visible={sheet === 'chat' && friend !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSheet(null)}>
        <SafeAreaView style={styles.chat} edges={['bottom']}>
          {friend ? <ChatScreen friend={friend} onBack={() => setSheet(null)} /> : null}
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(26,31,39,0.45)', alignItems: 'center', justifyContent: 'center', padding: SPACING.lg },
  card: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  name: { color: COLORS.text, fontSize: 22, fontWeight: '900', marginTop: SPACING.sm, maxWidth: '100%' },
  sub: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  rating: { color: COLORS.textMuted, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  codeBox: { alignItems: 'center', marginTop: SPACING.sm },
  codeLabel: { color: COLORS.textFaint, fontSize: 11, fontWeight: '700' },
  code: { color: COLORS.text, fontSize: 18, fontWeight: '900', letterSpacing: 2 },
  badge: { color: COLORS.okText, fontSize: 12, fontWeight: '800', marginTop: SPACING.xs },
  close: {
    ...BUTTON_RAISED_PLAIN,
    marginTop: SPACING.md,
    backgroundColor: COLORS.surface,
    alignSelf: 'stretch',
    height: 44,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { color: COLORS.textMuted, fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.7 },
  chat: { flex: 1, backgroundColor: COLORS.bg },
});

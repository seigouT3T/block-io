/**
 * フレンド。プロフィール画面の「フレンド」から開く（ログインしているときだけ）。
 *
 *   ・自分のフレンドコード（押すと共有シートで送れる）
 *   ・コードを入れて申請する
 *   ・届いた申請（承認・断る）
 *   ・フレンドの一覧（未読の数つき。押すとチャット）
 *   ・出した申請（取り下げ）、ブロックしたユーザー（解除）
 *
 * 初めて開いたときは、チャットの決まり（不適切な発言の禁止・通報とブロック）への同意を求める
 * （App Store ガイドライン1.2。同意は端末に残す）。
 */
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View, type GestureResponderEvent,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ApiError, type Friend } from '../account/api';
import { useFriends } from '../hooks/useFriends';
import { useI18n } from '../i18n';
import { formatFriendCode, normalizeFriendCode } from '../social/stamps';
import { Avatar } from '../ui/Avatar';
import { FriendMenu, type FriendMenuTarget } from '../ui/FriendMenu';
import { COLORS, RADIUS, SPACING, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from '../ui/theme';

/** チャットの決まりに同意した版。決まりを変えたら上げる（もう一度同意してもらう） */
const RULES_VERSION = '1';
const RULES_KEY = 'block.io/social/rulesAccepted';

interface Props {
  onOpenChat: (friend: Friend) => void;
  onOpenProfile: (friend: Friend) => void;
}

export function FriendsScreen({ onOpenChat, onOpenProfile }: Props) {
  const { t } = useI18n();
  const friends = useFriends();
  const [agreed, setAgreed] = useState<boolean | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<Friend[] | null>(null);
  // 押したフレンドと場所。「プロフィール」「チャット」の吹き出しを出す
  const [menu, setMenu] = useState<FriendMenuTarget | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(RULES_KEY)
      .then((v) => setAgreed(v === RULES_VERSION))
      .catch(() => setAgreed(false));
  }, []);

  useEffect(() => { void friends.refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (task: () => Promise<unknown>, done?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await task();
      if (done) Alert.alert(done);
    } catch (e) {
      Alert.alert(t.social.error(e instanceof ApiError ? e.code : 'server'));
    } finally {
      setBusy(false);
    }
  };

  if (agreed === null) return null;
  if (!agreed) {
    return (
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <Text style={styles.screenTitle}>{t.social.rulesTitle}</Text>
        <Text style={styles.lead}>{t.social.rulesLead}</Text>
        <View style={styles.card}>
          {t.social.rules.map((rule, i) => (
            <Text key={i} style={styles.rule}>{`・${rule}`}</Text>
          ))}
        </View>
        <Pressable
          onPress={() => {
            setAgreed(true);
            void AsyncStorage.setItem(RULES_KEY, RULES_VERSION).catch(() => {});
          }}
          accessibilityRole="button"
          style={({ pressed }) => [styles.primary, pressed && BUTTON_SUNK]}
        >
          <Text style={styles.primaryText}>{t.social.rulesAgree}</Text>
        </Pressable>
      </ScrollView>
    );
  }

  const overview = friends.overview;
  const code = normalizeFriendCode(input);

  const sendRequest = () => {
    if (!code) return;
    void run(async () => {
      const status = await friends.request(code);
      setInput('');
      Alert.alert(status === 'friends' ? t.social.becameFriends : t.social.requested);
    });
  };

  const confirmDecline = (f: Friend, outgoing: boolean) =>
    Alert.alert(outgoing ? t.social.cancelRequestTitle(f.nickname) : t.social.declineTitle(f.nickname), undefined, [
      { text: t.common.cancel, style: 'cancel' },
      { text: outgoing ? t.social.cancelRequest : t.social.decline, style: 'destructive', onPress: () => void run(() => friends.decline(f.code)) },
    ]);

  const loadBlocked = () => void run(async () => setBlocked(await friends.blocks()));

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.screenTitle}>{t.social.title}</Text>
      {friends.preview ? <Text style={styles.previewNote}>{t.social.previewNote}</Text> : null}

      {/* ------------------------------------------------ 自分のコード */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t.social.myCode}</Text>
        {overview ? (
          <Pressable
            onPress={() => void Share.share({ message: t.social.shareMessage(formatFriendCode(overview.code)) }).catch(() => {})}
            accessibilityRole="button"
            accessibilityHint={t.social.shareHint}
            style={({ pressed }) => [styles.codeRow, pressed && styles.pressed]}
          >
            <Text style={styles.code} selectable>{formatFriendCode(overview.code)}</Text>
            <Text style={styles.share}>{t.social.share}</Text>
          </Pressable>
        ) : (
          <ActivityIndicator color={COLORS.textMuted} />
        )}
      </View>

      {/* ------------------------------------------------ 申請する */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t.social.addTitle}</Text>
        <View style={styles.addRow}>
          <TextInput
            value={input}
            onChangeText={(v) => setInput(v.slice(0, 12))}
            placeholder="ABCD-EFGH"
            placeholderTextColor={COLORS.textFaint}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="send"
            onSubmitEditing={sendRequest}
            style={styles.input}
            accessibilityLabel={t.social.addTitle}
          />
          <Pressable
            onPress={sendRequest}
            disabled={!code || busy}
            accessibilityRole="button"
            style={({ pressed }) => [styles.addButton, (!code || busy) && styles.off, pressed && BUTTON_SUNK]}
          >
            <Text style={styles.primaryText}>{t.social.send}</Text>
          </Pressable>
        </View>
      </View>

      {/* ------------------------------------------------ 届いた申請 */}
      {overview && overview.incoming.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t.social.incoming(overview.incoming.length)}</Text>
          <View style={styles.list}>
            {overview.incoming.map((f, i) => (
              <PersonRow key={f.code} friend={f} last={i === overview.incoming.length - 1}>
                <SmallButton label={t.social.accept} primary onPress={() => void run(() => friends.accept(f.code))} />
                <SmallButton label={t.social.decline} onPress={() => confirmDecline(f, false)} />
              </PersonRow>
            ))}
          </View>
        </View>
      ) : null}

      {/* ------------------------------------------------ フレンド */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t.social.friends(overview?.friends.length ?? 0)}</Text>
        {overview && overview.friends.length > 0 ? (
          <View style={styles.list}>
            {overview.friends.map((f, i) => (
              <PersonRow
                key={f.code}
                friend={f}
                last={i === overview.friends.length - 1}
                onPress={(e) => setMenu({ friend: f, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
              >
                {f.unread > 0 ? (
                  <View style={styles.unread}><Text style={styles.unreadText}>{f.unread > 99 ? '99+' : f.unread}</Text></View>
                ) : null}
                <Text style={styles.chevron}>›</Text>
              </PersonRow>
            ))}
          </View>
        ) : (
          <Text style={styles.note}>{overview ? t.social.noFriends : ''}</Text>
        )}
      </View>

      {/* ------------------------------------------------ 出した申請 */}
      {overview && overview.outgoing.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t.social.outgoing}</Text>
          <View style={styles.list}>
            {overview.outgoing.map((f, i) => (
              <PersonRow key={f.code} friend={f} last={i === overview.outgoing.length - 1}>
                <SmallButton label={t.social.cancelRequest} onPress={() => confirmDecline(f, true)} />
              </PersonRow>
            ))}
          </View>
        </View>
      ) : null}

      {/* ------------------------------------------------ ブロック */}
      <View style={styles.section}>
        {blocked === null ? (
          <Pressable onPress={loadBlocked} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.link}>{t.social.blockedShow}</Text>
          </Pressable>
        ) : (
          <>
            <Text style={styles.sectionTitle}>{t.social.blockedTitle}</Text>
            {blocked.length === 0 ? <Text style={styles.note}>{t.social.blockedNone}</Text> : (
              <View style={styles.list}>
                {blocked.map((f, i) => (
                  <PersonRow key={f.code} friend={f} last={i === blocked.length - 1}>
                    <SmallButton
                      label={t.social.unblock}
                      onPress={() => void run(async () => {
                        await friends.unblock(f.code);
                        setBlocked(blocked.filter((b) => b.code !== f.code));
                      })}
                    />
                  </PersonRow>
                ))}
              </View>
            )}
          </>
        )}
      </View>
      <FriendMenu target={menu} onClose={() => setMenu(null)} onProfile={onOpenProfile} onChat={onOpenChat} />
    </ScrollView>
  );
}

function PersonRow({
  friend, last, onPress, children,
}: { friend: Friend; last: boolean; onPress?: (e: GestureResponderEvent) => void; children?: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.person, !last && styles.divider, pressed && onPress && styles.rowPressed]}
    >
      <Avatar avatar={friend.avatar} size={40} />
      <View style={styles.personText}>
        <Text style={styles.personName} numberOfLines={1}>{friend.nickname}</Text>
        <Text style={styles.personRating}>{t.account.rating(friend.rating)}</Text>
      </View>
      {children}
    </Pressable>
  );
}

function SmallButton({ label, primary = false, onPress }: { label: string; primary?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      hitSlop={6}
      style={({ pressed }) => [styles.small, primary && styles.smallPrimary, pressed && BUTTON_SUNK]}
    >
      <Text style={[styles.smallText, primary && styles.smallTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: SPACING.lg, gap: SPACING.xl, paddingBottom: SPACING.xxl },
  screenTitle: { color: COLORS.text, fontSize: 24, fontWeight: '800' },
  lead: { color: COLORS.textMuted, fontSize: 14, lineHeight: 21 },
  previewNote: {
    color: COLORS.goldText,
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.button,
    padding: SPACING.sm,
    overflow: 'hidden',
  },
  rule: { color: COLORS.text, fontSize: 14, lineHeight: 22 },

  section: { gap: SPACING.sm },
  sectionTitle: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  note: { color: COLORS.textFaint, fontSize: 13 },
  link: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  code: { color: COLORS.text, fontSize: 28, fontWeight: '900', letterSpacing: 2, fontVariant: ['tabular-nums'] },
  share: { color: COLORS.okText, fontSize: 14, fontWeight: '800' },

  addRow: { flexDirection: 'row', gap: SPACING.sm },
  input: {
    flex: 1,
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    paddingHorizontal: SPACING.md,
    height: 48,
  },
  addButton: {
    ...BUTTON_RAISED,
    height: 48,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.ok,
    alignItems: 'center',
    justifyContent: 'center',
  },
  off: { opacity: 0.4 },
  pressed: { opacity: 0.75 },

  list: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  person: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, padding: SPACING.md, minHeight: 60 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
  rowPressed: { backgroundColor: COLORS.surfaceRaised },
  personText: { flex: 1, gap: 2 },
  personName: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  personRating: { color: COLORS.textFaint, fontSize: 12, fontVariant: ['tabular-nums'] },
  chevron: { color: COLORS.textFaint, fontSize: 22 },
  unread: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: COLORS.ng,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },

  small: {
    ...BUTTON_RAISED_PLAIN,
    paddingHorizontal: SPACING.md,
    height: 34,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallPrimary: { ...BUTTON_RAISED, backgroundColor: COLORS.ok, borderColor: COLORS.ok },
  smallText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  smallTextPrimary: { color: COLORS.onAccent },

  primary: {
    ...BUTTON_RAISED,
    height: 52,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.ok,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: COLORS.onAccent, fontSize: 16, fontWeight: '800' },
});

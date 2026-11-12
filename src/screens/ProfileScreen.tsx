/**
 * プロフィール。ホームの左上のプロフィールから開く。
 *
 * アイコンを押すと、アイコンを描く画面（AvatarDesignScreen。9×9 のマスに自由にブロックを置く）が開く。
 * ニックネームはこの画面で変える。ログインしていなければ端末に、
 * ログイン中はアカウント（サーバー）に保存する（useProfile）。
 *
 * 下の「アカウント」欄は、ログインが使えるビルドのときだけ出す。
 *   ログアウト中 … 「Appleでサインイン」（端末のニックネームとアイコンを引き継ぐ）
 *   ログイン中   … フレンド（チャット）への入口、サインアウトと、アカウント削除（ガイドライン5.1.1(v)）
 *
 * ニックネームの下に、戦績（レート・勝ち・負け。src/ui/RecordSummary.tsx）と対戦履歴（直近20件。src/ui/MatchHistory.tsx）を出す。
 */
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError, NICKNAME_MAX } from '../account/api';
import { loadAccountNative } from '../account/native';
import { validNickname } from '../hooks/localProfile';
import { useAccount } from '../hooks/useAccount';
import { useFriends } from '../hooks/useFriends';
import { useProfile } from '../hooks/useProfile';
import { useI18n } from '../i18n';
import { Avatar } from '../ui/Avatar';
import { BoardBackdrop } from '../ui/BoardBackdrop';
import { AvatarDesignScreen } from './AvatarDesignScreen';
import { MatchHistory } from '../ui/MatchHistory';
import { RecordSummary } from '../ui/RecordSummary';
import { COLORS, RADIUS, SPACING, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from '../ui/theme';

export function ProfileScreen({ onOpenFriends }: { onOpenFriends: () => void }) {
  const { t } = useI18n();
  const friends = useFriends();
  const { profile, save } = useProfile();
  const account = useAccount();
  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [busy, setBusy] = useState(false);
  const [designing, setDesigning] = useState(false);

  // サインイン・サインアウトで出すプロフィールが入れ替わったら、入力欄もそれに合わせる
  const source = profile ? `${profile.fromAccount}:${profile.nickname}:${profile.avatar}` : '';
  const lastSource = useRef(source);
  useEffect(() => {
    if (!profile || source === lastSource.current) return;
    lastSource.current = source;
    setNickname(profile.nickname);
  }, [source, profile]);

  if (!profile) return null;

  const trimmed = nickname.trim();
  const changed = trimmed !== profile.nickname;
  const valid = validNickname(nickname);

  const fail = (e: unknown) => Alert.alert(t.account.error(e instanceof ApiError ? e.code : 'server'));

  const run = async (task: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await task();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const handleSave = () => {
    if (!changed || !valid) return;
    void run(() => save({ nickname: trimmed }));
  };

  const confirmDelete = () => {
    Alert.alert(t.account.deleteConfirmTitle, t.account.deleteConfirmBody, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.account.deleteConfirm,
        style: 'destructive',
        onPress: () => void run(async () => {
          await account.deleteAccount();
          Alert.alert(t.account.deleted);
        }),
      },
    ]);
  };

  const AppleAuthentication = loadAccountNative()?.AppleAuthentication;

  return (
    <View style={styles.root}>
      {/* 後ろにホームと同じ、ゆっくり動く盤面を敷く */}
      <BoardBackdrop />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.screenTitle}>{t.account.profileTitle}</Text>

        <View style={styles.header}>
          {/* アイコンを押すと、描く画面が開く */}
          <Pressable
            onPress={() => setDesigning(true)}
            accessibilityRole="button"
            accessibilityLabel={t.account.editAvatar}
            style={({ pressed }) => [styles.avatarButton, pressed && styles.avatarPressed]}
          >
            <Avatar avatar={profile.avatar} size={88} />
            <View style={styles.editBadge}>
              <Text style={styles.editBadgeText}>{t.account.editAvatarBadge}</Text>
            </View>
          </Pressable>
          <View style={styles.headerText}>
            <Text style={styles.headerName} numberOfLines={1}>{trimmed || profile.nickname}</Text>
            <Text style={styles.headerRating}>{t.account.rating(profile.rating)}</Text>
          </View>
        </View>

        {/* ------------------------------------------------ ニックネーム */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t.account.nickname}</Text>
          <TextInput
            value={nickname}
            onChangeText={setNickname}
            maxLength={NICKNAME_MAX + 4}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="done"
            onSubmitEditing={handleSave}
            style={[styles.input, !valid && styles.inputBad]}
            accessibilityLabel={t.account.nickname}
          />
          <Text style={[styles.note, !valid && styles.noteBad]}>{t.account.nicknameNote(NICKNAME_MAX)}</Text>
        </View>

        <Pressable
          onPress={handleSave}
          disabled={!changed || !valid || busy}
          accessibilityRole="button"
          style={[styles.saveButton, (!changed || !valid || busy) && styles.saveDisabled]}
        >
          <Text style={styles.saveText}>{changed ? t.account.save : t.account.saved}</Text>
        </Pressable>

        {/* ------------------------------------------------ アカウント（ログインが使えるビルドだけ） */}
        {account.status === 'signedOut' && AppleAuthentication ? (
          <View style={[styles.section, busy && styles.busy]}>
            <Text style={styles.sectionTitle}>{t.account.accountTitle}</Text>
            <Text style={styles.note}>{t.account.signInLead}</Text>
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={RADIUS.card}
              style={styles.appleButton}
              onPress={() => void run(() => account.signIn())}
            />
          </View>
        ) : null}

        {/* ------------------------------------------------ 戦績と、対戦履歴（直近20件） */}
        <RecordSummary />
        <MatchHistory />

        {/* ------------------------------------------------ フレンド（ログイン中だけ） */}
        {account.status === 'signedIn' ? (
          <Pressable
            onPress={onOpenFriends}
            accessibilityRole="button"
            style={({ pressed }) => [styles.friendsRow, pressed && styles.plainPressed]}
          >
            <View style={styles.friendsText}>
              <Text style={styles.friendsLabel}>{t.social.entry}</Text>
              <Text style={styles.note}>{t.social.entryNote}</Text>
            </View>
            {friends.badge > 0 ? (
              <View style={styles.dot}><Text style={styles.dotText}>{friends.badge > 99 ? '99+' : friends.badge}</Text></View>
            ) : null}
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        ) : null}

        {account.status === 'signedIn' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t.account.accountTitle}</Text>
            <Pressable
              onPress={() => void run(() => account.signOut())}
              disabled={busy}
              accessibilityRole="button"
              style={({ pressed }) => [styles.plainButton, pressed && styles.plainPressed, pressed && BUTTON_SUNK]}
            >
              <Text style={styles.plainText}>{t.account.signOut}</Text>
            </Pressable>
            <Pressable
              onPress={confirmDelete}
              disabled={busy}
              accessibilityRole="button"
              style={({ pressed }) => [styles.plainButton, pressed && styles.plainPressed, pressed && BUTTON_SUNK]}
            >
              <Text style={[styles.plainText, styles.deleteText]}>{t.account.deleteAccount}</Text>
            </Pressable>
            <Text style={styles.note}>{t.account.deleteNote}</Text>
          </View>
        ) : null}
        <AvatarDesignScreen visible={designing} initial={profile.avatar} onClose={() => setDesigning(false)} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  scroll: { flex: 1 },
  content: { padding: SPACING.lg, gap: SPACING.xl, paddingBottom: SPACING.xxl },
  screenTitle: { color: COLORS.text, fontSize: 24, fontWeight: '800' },

  header: { flexDirection: 'row', alignItems: 'center', gap: SPACING.lg },
  avatarButton: { borderRadius: 24 },
  avatarPressed: { opacity: 0.7 },
  editBadge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    backgroundColor: COLORS.ok,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: COLORS.bg,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  editBadgeText: { color: COLORS.onAccent, fontSize: 11, fontWeight: '800' },
  headerText: { flex: 1, gap: 4 },
  headerName: { color: COLORS.text, fontSize: 22, fontWeight: '800' },
  headerRating: { color: COLORS.textMuted, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },

  section: { gap: SPACING.sm },
  sectionTitle: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  busy: { opacity: 0.6 },
  input: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    paddingHorizontal: SPACING.md,
    height: 48,
  },
  inputBad: { borderColor: COLORS.ng },
  note: { color: COLORS.textFaint, fontSize: 12 },
  noteBad: { color: COLORS.ng },


  saveButton: {
    ...BUTTON_RAISED,
    height: 52,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.ok,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveDisabled: { opacity: 0.4 },
  saveText: { color: COLORS.onAccent, fontSize: 17, fontWeight: '800' },

  appleButton: { width: '100%', height: 48 },
  plainButton: {
    ...BUTTON_RAISED_PLAIN,
    height: 48,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plainPressed: { backgroundColor: COLORS.surfaceRaised },
  plainText: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  deleteText: { color: COLORS.ng },

  friendsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.lg,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  friendsText: { flex: 1, gap: 3 },
  friendsLabel: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  chevron: { color: COLORS.textFaint, fontSize: 22 },
  dot: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: COLORS.ng,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});

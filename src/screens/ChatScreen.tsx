/**
 * フレンドとのチャット。フレンドの一覧から開く。
 *
 *   ・自由入力（200文字まで。送れない言葉とリンクはサーバーが断り、その旨を出す）
 *   ・スタンプ（左下の「☺」で一覧を開く）
 *   ・対戦に誘う（右上の「…」から。フレンドマッチの部屋を作り、その番号を招待として送る）
 *     届いた招待は「参加する」で、その部屋に入る（10分たつと使えない）
 *   ・相手のメッセージを長押しすると通報。右上の「…」から、相手そのものの通報・ブロック・フレンドを外す
 *
 * 新着はアプリを開いている間だけ、数秒ごとに読みにいく（useChat）。
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';

import { ApiError, type ChatMessage, type Friend, type ReportReason } from '../account/api';
import { useChat, useFriends } from '../hooks/useFriends';
import { useI18n } from '../i18n';
import { MESSAGE_MAX, STAMPS, STAMP_ICONS, inviteAlive, isStamp, type StampId } from '../social/stamps';
import { Avatar } from '../ui/Avatar';
import { COLORS, RADIUS, SPACING, seatColor, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from '../ui/theme';

interface Props {
  friend: Friend;
  onBack: () => void;
  /** 対戦に誘う（フレンドマッチが使えるビルドだけ渡す） */
  onInvite?: () => void;
  /** 届いた招待に参加する（フレンドマッチが使えるビルドだけ渡す） */
  onJoin?: (roomCode: string) => void;
}

const REASONS: ReportReason[] = ['abuse', 'sexual', 'spam', 'other'];

export function ChatScreen({ friend, onBack, onInvite, onJoin }: Props) {
  const { t } = useI18n();
  const chat = useChat(friend.code);
  const friends = useFriends();
  const [text, setText] = useState('');
  const [stamps, setStamps] = useState(false);
  const [sending, setSending] = useState(false);
  const list = useRef<FlatList<ChatMessage>>(null);

  const fail = (e: unknown) => Alert.alert(t.social.error(e instanceof ApiError ? e.code : 'server'));

  const send = async (kind: 'text' | 'stamp', body: string) => {
    if (sending) return;
    setSending(true);
    try {
      await chat.send(kind, body);
      if (kind === 'text') setText('');
      setStamps(false);
    } catch (e) {
      fail(e);
    } finally {
      setSending(false);
    }
  };

  /** 通報する。理由を選んでから送る。送ると相手はブロックされる */
  const report = (messageId?: number) => {
    Alert.alert(t.social.reportTitle, t.social.reportBody, [
      ...REASONS.map((reason) => ({
        text: t.social.reportReason[reason],
        onPress: () =>
          void friends.report(friend.code, reason, messageId)
            .then(() => { Alert.alert(t.social.reported); onBack(); })
            .catch(fail),
      })),
      { text: t.common.cancel, style: 'cancel' as const },
    ]);
  };

  const confirm = (title: string, body: string, action: string, run: () => Promise<void>) =>
    Alert.alert(title, body, [
      { text: t.common.cancel, style: 'cancel' },
      { text: action, style: 'destructive', onPress: () => void run().then(onBack).catch(fail) },
    ]);

  const openMenu = () => {
    Alert.alert(friend.nickname, undefined, [
      ...(onInvite ? [{ text: t.social.invite, onPress: onInvite }] : []),
      { text: t.social.reportUser, onPress: () => report() },
      {
        text: t.social.block,
        style: 'destructive' as const,
        onPress: () => confirm(t.social.blockTitle(friend.nickname), t.social.blockBody, t.social.block, () => friends.block(friend.code)),
      },
      {
        text: t.social.unfriend,
        style: 'destructive' as const,
        onPress: () => confirm(t.social.unfriendTitle(friend.nickname), t.social.unfriendBody, t.social.unfriend, () => friends.remove(friend.code)),
      },
      { text: t.common.cancel, style: 'cancel' as const },
    ]);
  };

  const canSend = text.trim().length > 0 && !sending;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* ------------------------------------------------ 上 */}
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" style={styles.headerSide}>
          <Text style={styles.back}>{t.common.back}</Text>
        </Pressable>
        <View style={styles.headerCenter}>
          <Avatar avatar={friend.avatar} size={28} />
          <Text style={styles.headerName} numberOfLines={1}>{friend.nickname}</Text>
        </View>
        <Pressable
          onPress={openMenu}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t.social.menu}
          style={[styles.headerSide, styles.headerRight]}
        >
          <Text style={styles.menu}>…</Text>
        </Pressable>
      </View>

      {/* ------------------------------------------------ メッセージ */}
      {chat.gone ? (
        <View style={styles.center}><Text style={styles.note}>{t.social.gone}</Text></View>
      ) : !chat.loaded ? (
        <View style={styles.center}><ActivityIndicator color={COLORS.textMuted} /></View>
      ) : (
        <FlatList
          ref={list}
          data={chat.messages}
          keyExtractor={(m) => String(m.id)}
          contentContainerStyle={styles.messages}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListHeaderComponent={<Text style={styles.rulesNote}>{t.social.chatNote}</Text>}
          renderItem={({ item }) => (
            <Bubble
              message={item}
              onReport={item.mine ? undefined : () => report(item.id)}
              onJoin={onJoin}
            />
          )}
        />
      )}

      {/* ------------------------------------------------ スタンプ */}
      {stamps && !chat.gone ? (
        <View style={styles.stampTray}>
          {STAMPS.map((id) => (
            <Pressable
              key={id}
              onPress={() => void send('stamp', id)}
              accessibilityRole="button"
              accessibilityLabel={t.stamps[id]}
              style={({ pressed }) => [styles.stampButton, pressed && styles.pressed]}
            >
              <Text style={styles.stampIcon}>{STAMP_ICONS[id]}</Text>
              <Text style={styles.stampLabel} numberOfLines={1}>{t.stamps[id]}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {/* ------------------------------------------------ 入力 */}
      {!chat.gone ? (
        <View style={styles.inputRow}>
          <Pressable
            onPress={() => setStamps(!stamps)}
            accessibilityRole="button"
            accessibilityLabel={t.social.stamps}
            hitSlop={6}
            style={({ pressed }) => [styles.stampToggle, stamps && styles.stampToggleOn, pressed && styles.pressed]}
          >
            <Text style={styles.stampToggleText}>☺</Text>
          </Pressable>
          <TextInput
            value={text}
            onChangeText={setText}
            maxLength={MESSAGE_MAX}
            multiline
            placeholder={t.social.placeholder}
            placeholderTextColor={COLORS.textFaint}
            style={styles.input}
            onFocus={() => setStamps(false)}
            accessibilityLabel={t.social.placeholder}
          />
          <Pressable
            onPress={() => void send('text', text)}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel={t.social.send}
            style={({ pressed }) => [styles.sendButton, !canSend && styles.off, pressed && BUTTON_SUNK]}
          >
            {/* 紙ひこうきのアイコン（読み上げでは「送る」） */}
            <Ionicons name="send" size={18} color={COLORS.onAccent} style={styles.sendIcon} />
          </Pressable>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

function Bubble({
  message, onReport, onJoin,
}: { message: ChatMessage; onReport?: () => void; onJoin?: (code: string) => void }) {
  const { t } = useI18n();
  const mine = message.mine;
  const time = new Date(message.at);
  const clock = Number.isNaN(time.getTime())
    ? ''
    : `${time.getHours()}:${String(time.getMinutes()).padStart(2, '0')}`;

  let content: React.ReactNode;
  if (message.kind === 'stamp' && isStamp(message.body)) {
    const id = message.body as StampId;
    content = (
      <View style={styles.stampBubble}>
        <Text style={styles.stampBig}>{STAMP_ICONS[id]}</Text>
        <Text style={styles.stampCaption}>{t.stamps[id]}</Text>
      </View>
    );
  } else if (message.kind === 'invite') {
    const alive = inviteAlive(message.at);
    content = (
      <View style={[styles.bubble, styles.invite]}>
        <Text style={styles.inviteTitle}>{mine ? t.social.inviteSent : t.social.inviteReceived}</Text>
        <Text style={styles.inviteCode}>{message.body}</Text>
        {!mine && alive && onJoin ? (
          <Pressable
            onPress={() => onJoin(message.body)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.joinButton, pressed && BUTTON_SUNK]}
          >
            <Text style={styles.joinText}>{t.social.join}</Text>
          </Pressable>
        ) : (
          <Text style={styles.inviteNote}>{alive ? (mine ? t.social.inviteWaiting : '') : t.social.inviteExpired}</Text>
        )}
      </View>
    );
  } else {
    content = (
      <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
        <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{message.body}</Text>
      </View>
    );
  }

  return (
    <Pressable
      onLongPress={onReport}
      delayLongPress={400}
      disabled={!onReport}
      accessibilityHint={onReport ? t.social.longPressReport : undefined}
      style={[styles.messageRow, mine ? styles.rowMine : styles.rowTheirs]}
    >
      {mine ? <Text style={styles.time}>{clock}</Text> : null}
      {content}
      {!mine ? <Text style={styles.time}>{clock}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  headerSide: { width: 76, minHeight: 44, justifyContent: 'center' },
  headerRight: { alignItems: 'flex-end' },
  back: { color: COLORS.textMuted, fontSize: 15, fontWeight: '600' },
  headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm },
  headerName: { color: COLORS.text, fontSize: 16, fontWeight: '800', flexShrink: 1 },
  menu: { color: COLORS.textMuted, fontSize: 22, fontWeight: '800' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl },
  note: { color: COLORS.textMuted, fontSize: 14, textAlign: 'center' },

  messages: { padding: SPACING.lg, gap: SPACING.sm },
  rulesNote: { color: COLORS.textFaint, fontSize: 11, textAlign: 'center', marginBottom: SPACING.md, lineHeight: 16 },
  messageRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  rowMine: { justifyContent: 'flex-end' },
  rowTheirs: { justifyContent: 'flex-start' },
  time: { color: COLORS.textFaint, fontSize: 10, marginBottom: 2 },

  bubble: { maxWidth: '75%', borderRadius: 16, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  bubbleMine: { backgroundColor: COLORS.seats[0] },
  bubbleTheirs: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  bubbleText: { color: COLORS.text, fontSize: 15, lineHeight: 21 },
  bubbleTextMine: { color: COLORS.onAccent },

  stampBubble: { alignItems: 'center' },
  stampBig: { fontSize: 44 },
  stampCaption: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },

  invite: {
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.gold,
    alignItems: 'center',
    gap: 4,
    minWidth: 180,
  },
  inviteTitle: { color: COLORS.text, fontSize: 14, fontWeight: '800' },
  inviteCode: { color: COLORS.text, fontSize: 24, fontWeight: '900', letterSpacing: 6 },
  inviteNote: { color: COLORS.textFaint, fontSize: 12 },
  joinButton: {
    ...BUTTON_RAISED,
    marginTop: 4,
    backgroundColor: COLORS.ok,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 6,
  },
  joinText: { color: COLORS.onAccent, fontSize: 14, fontWeight: '800' },

  stampTray: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  stampButton: { width: '25%', alignItems: 'center', paddingVertical: SPACING.sm },
  stampIcon: { fontSize: 30 },
  stampLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
    padding: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  stampToggle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  stampToggleOn: { backgroundColor: COLORS.surfaceRaised },
  stampToggleText: { fontSize: 24, color: COLORS.textMuted },
  input: {
    flex: 1,
    color: COLORS.text,
    fontSize: 15,
    minHeight: 40,
    maxHeight: 110,
    backgroundColor: COLORS.bg,
    borderRadius: 20,
    paddingHorizontal: SPACING.md,
    paddingTop: 10,
    paddingBottom: 10,
  },
  sendButton: {
    ...BUTTON_RAISED,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.ok,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 紙ひこうきは右へ少し寄って見えるので、ほんの少し右へずらして真ん中に見せる
  sendIcon: { marginLeft: 2 },
  off: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
});

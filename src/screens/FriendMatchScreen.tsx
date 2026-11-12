/**
 * フレンドマッチ。「プレイ」→「フレンドマッチ」から開く。
 *
 *   部屋を作る … まだ使われていない4桁の番号を出して、相手が入ってくるのを待つ
 *   番号で入る … 相手から聞いた4桁を入れて、その部屋に入る
 *
 * 待ち合わせは matchmaker の findMatch（role: 'host' / 'join'、部屋の種類は friend-番号）。
 * レートは動かない（知り合いどうしで何度でも打てるので、レートの稼ぎ合いにならないように）。
 * EOS が使えないビルドではこの画面への入口ごと出さない（ModeSelectScreen）。
 *
 * チャットの「対戦に誘う」からは start: host で開き、番号が決まったら onHostCode で知らせる（App がその番号を招待として送る）。
 * 届いた招待の「参加する」からは start: join で開き、すぐにその部屋を探す。
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { loadRecord } from '../hooks/record';
import { useAccount } from '../hooks/useAccount';
import { useProfile } from '../hooks/useProfile';
import { useFriends } from '../hooks/useFriends';
import { useI18n } from '../i18n';
import {
  FRIEND_CODE_LENGTH, FRIEND_HOST_TIMEOUT_MS, FRIEND_JOIN_TIMEOUT_MS, isFriendCode, pickFriendCode,
} from '../online/friend';
import { findMatch, type MatchResult } from '../online/matchmaker';
import type { OnlineSession } from '../online/session';
import { friendRoom, type MatchTransport } from '../online/transport';
import { COLORS, RADIUS, SPACING, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from '../ui/theme';

interface Props {
  transport: MatchTransport;
  onMatched: (session: OnlineSession) => void;
  onBack: () => void;
  /** 開いたらすぐに部屋を作る・番号で入る（チャットの招待から） */
  start?: { kind: 'host' } | { kind: 'join'; code: string };
  /** 部屋を作って番号が決まったとき */
  onHostCode?: (code: string) => void;
}

type Phase =
  | { kind: 'menu' }
  /** code が null の間は番号を決めている */
  | { kind: 'hosting'; code: string | null }
  | { kind: 'entering' }
  | { kind: 'joining'; code: string }
  | { kind: 'error'; why: 'notFound' | 'offline' | 'expired' };

export function FriendMatchScreen({ transport, onMatched, onBack, start, onHostCode }: Props) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>({ kind: 'menu' });
  const [input, setInput] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  // 相手に送る自分のレートとプロフィール（ランクマッチの画面と同じ）
  const account = useAccount();
  const accountRating = useRef<number | null>(null);
  accountRating.current = account.status === 'signedIn' && account.profile ? account.profile.rating : null;
  const { profile } = useProfile();
  const myProfile = useRef(profile);
  myProfile.current = profile;
  // サインインしていれば、フレンドコードも相手に送る（対戦中にフレンド申請できるように）
  const { overview: friendsOverview, preview: friendsIsPreview } = useFriends();
  const friendCode = useRef<string | null>(null);
  friendCode.current = friendsOverview && !friendsIsPreview ? friendsOverview.code : null;
  const matchedRef = useRef(onMatched);
  matchedRef.current = onMatched;

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);
  // 画面を閉じたら、待っている部屋を片付ける
  useEffect(() => stop, [stop]);

  /** 待ち合わせの結果を画面に反映する */
  const settle = useCallback((ctrl: AbortController, result: MatchResult, onTimeout: Phase) => {
    if (result.kind === 'matched') {
      if (ctrl.signal.aborted) { result.session.close(); return; }
      matchedRef.current(result.session);
      return;
    }
    if (ctrl.signal.aborted || result.kind === 'cancelled') return;
    setPhase(result.kind === 'timeout' ? onTimeout : { kind: 'error', why: 'offline' });
  }, []);

  const identity = async () => {
    const record = await loadRecord();
    return {
      rating: accountRating.current ?? record.rating,
      profile: myProfile.current
                ? { n: myProfile.current.nickname, a: myProfile.current.avatar, ...(friendCode.current ? { f: friendCode.current } : {}) }
                : undefined,
    };
  };

  const host = async () => {
    stop();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setPhase({ kind: 'hosting', code: null });
    let code: string;
    try {
      code = await pickFriendCode(transport);
    } catch {
      if (!ctrl.signal.aborted) setPhase({ kind: 'error', why: 'offline' });
      return;
    }
    if (ctrl.signal.aborted) return;
    setPhase({ kind: 'hosting', code });
    onHostCode?.(code);
    const result = await findMatch(transport, {
      ...(await identity()),
      signal: ctrl.signal,
      room: friendRoom(code),
      role: 'host',
      timeoutMs: FRIEND_HOST_TIMEOUT_MS,
    });
    settle(ctrl, result, { kind: 'error', why: 'expired' });
  };

  const join = async (code: string) => {
    stop();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setPhase({ kind: 'joining', code });
    const result = await findMatch(transport, {
      ...(await identity()),
      signal: ctrl.signal,
      room: friendRoom(code),
      role: 'join',
      timeoutMs: FRIEND_JOIN_TIMEOUT_MS,
    });
    settle(ctrl, result, { kind: 'error', why: 'notFound' });
  };

  const backToMenu = () => {
    stop();
    // 招待から開いたときは、メニューを挟まず元の画面へ戻る
    if (start) { onBack(); return; }
    setPhase({ kind: 'menu' });
  };

  // 招待から開いたときは、すぐに始める（最初の1回だけ）
  const started = useRef(false);
  useEffect(() => {
    if (!start || started.current) return;
    started.current = true;
    if (start.kind === 'host') void host();
    else if (isFriendCode(start.code)) void join(start.code);
  });

  /* ------------------------------------------------ 表示 */

  let body: React.ReactNode;
  switch (phase.kind) {
    case 'menu':
      body = (
        <View style={styles.list}>
          <Choice label={t.friend.host} note={t.friend.hostNote} onPress={() => void host()} />
          <Choice
            label={t.friend.join}
            note={t.friend.joinNote}
            onPress={() => { setInput(''); setPhase({ kind: 'entering' }); }}
          />
        </View>
      );
      break;
    case 'hosting':
      body = (
        <View style={styles.center}>
          <Text style={styles.lead}>{t.friend.tellCode}</Text>
          {phase.code ? (
            <Text style={styles.code} accessibilityLabel={t.friend.codeLabel(phase.code)}>{phase.code}</Text>
          ) : (
            <ActivityIndicator color={COLORS.textMuted} style={styles.spinner} />
          )}
          <Text style={styles.waiting}>{t.friend.waiting}</Text>
        </View>
      );
      break;
    case 'entering': {
      const ready = isFriendCode(input);
      body = (
        <View style={styles.center}>
          <Text style={styles.lead}>{t.friend.enterCode}</Text>
          <TextInput
            value={input}
            onChangeText={(v) => setInput(v.replace(/[^0-9]/g, '').slice(0, FRIEND_CODE_LENGTH))}
            keyboardType="number-pad"
            maxLength={FRIEND_CODE_LENGTH}
            autoFocus
            placeholder={'0'.repeat(FRIEND_CODE_LENGTH)}
            placeholderTextColor={COLORS.border}
            style={styles.codeInput}
            accessibilityLabel={t.friend.enterCode}
            onSubmitEditing={() => { if (ready) void join(input); }}
          />
          <Pressable
            onPress={() => void join(input)}
            disabled={!ready}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primary, !ready && styles.primaryOff, pressed && BUTTON_SUNK]}
          >
            <Text style={styles.primaryText}>{t.friend.enter}</Text>
          </Pressable>
        </View>
      );
      break;
    }
    case 'joining':
      body = (
        <View style={styles.center}>
          <Text style={styles.code}>{phase.code}</Text>
          <ActivityIndicator color={COLORS.textMuted} style={styles.spinner} />
          <Text style={styles.waiting}>{t.friend.joining}</Text>
        </View>
      );
      break;
    case 'error':
      body = (
        <View style={styles.center}>
          <Text style={styles.notice}>
            {phase.why === 'notFound' ? t.friend.notFound
              : phase.why === 'expired' ? t.friend.expired
              : t.friend.offline}
          </Text>
          <Pressable
            onPress={backToMenu}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primary, pressed && BUTTON_SUNK]}
          >
            <Text style={styles.primaryText}>{t.friend.retry}</Text>
          </Pressable>
        </View>
      );
      break;
  }

  return (
    <View style={styles.root}>
      <Pressable
        onPress={phase.kind === 'menu' ? () => { stop(); onBack(); } : backToMenu}
        hitSlop={12}
        style={styles.back}
        accessibilityRole="button"
      >
        <Text style={styles.backText}>{phase.kind === 'menu' ? t.common.back : t.common.cancel}</Text>
      </Pressable>
      <Text style={styles.title}>{t.modes.friend}</Text>
      {body}
    </View>
  );
}

function Choice({ label, note, onPress }: { label: string; note: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.choice, pressed && styles.choicePressed, pressed && BUTTON_SUNK]}
    >
      <Text style={styles.choiceLabel}>{label}</Text>
      <Text style={styles.choiceNote}>{note}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: SPACING.lg, gap: SPACING.lg },
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  backText: { color: COLORS.textMuted, fontSize: 15, fontWeight: '600' },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '800' },

  list: { gap: SPACING.md },
  choice: {
    ...BUTTON_RAISED_PLAIN,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 3,
  },
  choicePressed: { backgroundColor: COLORS.surfaceRaised },
  choiceLabel: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  choiceNote: { color: COLORS.textFaint, fontSize: 12 },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACING.md, paddingBottom: 48 },
  lead: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  code: { color: COLORS.text, fontSize: 56, fontWeight: '900', letterSpacing: 12, fontVariant: ['tabular-nums'] },
  codeInput: {
    color: COLORS.text,
    fontSize: 48,
    fontWeight: '900',
    letterSpacing: 12,
    textAlign: 'center',
    minWidth: 220,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.border,
  },
  spinner: { marginVertical: SPACING.lg },
  waiting: { color: COLORS.textFaint, fontSize: 13, fontWeight: '600' },
  notice: { color: COLORS.text, fontSize: 16, fontWeight: '700', textAlign: 'center', lineHeight: 24 },

  primary: {
    ...BUTTON_RAISED,
    marginTop: SPACING.md,
    backgroundColor: COLORS.ok,
    borderRadius: RADIUS.card,
    paddingVertical: SPACING.md,
    width: '60%',
    alignItems: 'center',
  },
  primaryOff: { opacity: 0.4 },
  pressed: { opacity: 0.8 },
  primaryText: { color: COLORS.onAccent, fontSize: 17, fontWeight: '800' },
});

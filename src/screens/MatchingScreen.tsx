/**
 * 「プレイ」→ ランクマッチ・フリーマッチを押したあと、オンラインの相手を探す画面。
 *
 * 真ん中に点で描いた地球儀（src/ui/globe3d.ts）を回し、あちこちでほかのプレイヤーの光が点く。
 * 見つかったら、回転が止まって相手のいる1点が金色に光り、そこへぐんと寄っていく。
 * 寄りきったら画面を白く覆って、対戦前の画面（VersusIntro。白から明けて始まる）へ渡す。
 * 試作は .expo/matching/matching-globe.html。
 *
 * 20秒探して見つからなければ、そのことを伝えてからボット（CPU）対戦に切り替える。
 * 黙って切り替えると、人と打っていると思い込ませてしまうため、必ず一度ここで知らせる。
 * 知らせたあとは少し待って自動で始める（ボタンを押せばすぐ始まる）。
 *
 * demo（開発中だけ）… EOS の無いビルド（Expo Go）でも見た目を確かめられるように、探さずに数秒で
 * 「見つかった」ことにして演出を流し、そのあとは CPU 対戦にする（onDemoDone）。
 */
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { loadRecord } from '../hooks/record';
import { useAccount } from '../hooks/useAccount';
import { useProfile } from '../hooks/useProfile';
import { useFriends } from '../hooks/useFriends';
import { findMatch, MATCH_TIMEOUT_MS } from '../online/matchmaker';
import type { OnlineSession } from '../online/session';
import type { MatchTransport, RoomKind } from '../online/transport';
import { GLOBE_FOUND_SECONDS, GLOBE_ZOOM_SECONDS, createGlobeScene, type GlobeScene } from '../ui/globe3d';
import { COLORS, RADIUS, SPACING, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from '../ui/theme';

/** ボット対戦に切り替えると伝えてから、自動で始めるまで */
const BOT_NOTICE_MS = 3500;
/** 見つかってから、白く覆って次の画面へ渡すまで（回転が止まる＋寄る） */
const FOUND_TOTAL_MS = (GLOBE_FOUND_SECONDS + GLOBE_ZOOM_SECONDS) * 1000;
/** 寄るのの終わりのこの長さで、画面を白く覆う */
const WHITE_MS = 450;
/** demo で「見つかった」ことにするまで */
const DEMO_FOUND_MS = 5000;

interface Props {
  /** 通信。demo のときは無い */
  transport: MatchTransport | null;
  /** ランクマッチ（rank）かフリーマッチ（free）か */
  room: 'rank' | 'free';
  onMatched: (session: OnlineSession) => void;
  onBot: () => void;
  onCancel: () => void;
  /** 開発中だけ：探さずに演出を見せる。演出が終わったら onDemoDone */
  demo?: boolean;
  onDemoDone?: () => void;
}

type Phase =
  | { kind: 'searching' }
  | { kind: 'found' }
  | { kind: 'bot'; why: 'noOpponent' | 'offline' };

export function MatchingScreen({ transport, room, onMatched, onBot, onCancel, demo = false, onDemoDone }: Props) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>({ kind: 'searching' });
  const [leftMs, setLeftMs] = useState(MATCH_TIMEOUT_MS);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const white = useRef(new Animated.Value(0)).current;
  const textFade = useRef(new Animated.Value(1)).current;

  // 地球儀の時計（探し始めてからの秒）と、見つかった時刻
  const startedAt = useRef(Date.now());
  const foundAt = useRef<number | null>(null);
  const scene = useRef<GlobeScene | null>(null);
  const frame = useRef<number | null>(null);

  // 親から渡る関数が描き直しで変わっても、探し直さないようにする
  // ログインしていればアカウントのレート、していなければ端末に残したレートを相手に送る
  const account = useAccount();
  const accountRating = useRef<number | null>(null);
  // 相手に見せる自分のプロフィール
  const { profile } = useProfile();
  const myProfile = useRef(profile);
  myProfile.current = profile;
  // サインインしていれば、フレンドコードも相手に送る（対戦中にフレンド申請できるように）
  const { overview: friendsOverview, preview: friendsIsPreview } = useFriends();
  const friendCode = useRef<string | null>(null);
  friendCode.current = friendsOverview && !friendsIsPreview ? friendsOverview.code : null;
  accountRating.current = account.status === 'signedIn' && account.profile ? account.profile.rating : null;
  const handlers = useRef({ onMatched, onBot, onDemoDone });
  handlers.current = { onMatched, onBot, onDemoDone };

  /** 見つかった。地球儀の演出を流してから、白く覆って次へ渡す */
  const reveal = (next: () => void) => {
    foundAt.current = (Date.now() - startedAt.current) / 1000;
    setPhase({ kind: 'found' });
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      // 「動きを減らす」の設定では寄らずに、すぐ次へ
      if (reduce) { next(); return; }
      Animated.timing(textFade, { toValue: 0, duration: 400, delay: GLOBE_FOUND_SECONDS * 1000, useNativeDriver: true }).start();
      Animated.timing(white, {
        toValue: 1, duration: WHITE_MS, delay: FOUND_TOTAL_MS - WHITE_MS, easing: Easing.in(Easing.cubic), useNativeDriver: true,
      }).start(() => next());
    });
  };

  /* ------------------------------------------------ 探す */

  useEffect(() => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const endsAt = Date.now() + MATCH_TIMEOUT_MS;
    startedAt.current = Date.now();

    const tick = setInterval(() => setLeftMs(Math.max(0, endsAt - Date.now())), 200);

    // 開発中の見本：探さずに、少したったら見つかったことにする
    if (demo || !transport) {
      const id = setTimeout(() => {
        clearInterval(tick);
        if (!ctrl.signal.aborted) reveal(() => handlers.current.onDemoDone?.());
      }, DEMO_FOUND_MS);
      return () => { clearTimeout(id); clearInterval(tick); ctrl.abort(); };
    }

    // 自分のレートを相手に送る（読めなければ初期値）
    void loadRecord()
      .then((record) =>
        ctrl.signal.aborted
          ? null
          : findMatch(transport, {
              signal: ctrl.signal,
              room: room as RoomKind,
              rating: accountRating.current ?? record.rating,
              profile: myProfile.current
                ? { n: myProfile.current.nickname, a: myProfile.current.avatar, ...(friendCode.current ? { f: friendCode.current } : {}) }
                : undefined,
            })
      )
      .then((result) => {
        clearInterval(tick);
        if (!result) return;
        if (ctrl.signal.aborted && result.kind !== 'matched') return;
        switch (result.kind) {
          case 'matched':
            if (ctrl.signal.aborted) { result.session.close(); return; }
            reveal(() => handlers.current.onMatched(result.session));
            break;
          case 'timeout':
            setPhase({ kind: 'bot', why: 'noOpponent' });
            break;
          case 'failed':
            setPhase({ kind: 'bot', why: 'offline' });
            break;
          case 'cancelled':
            break;
        }
      });

    return () => {
      clearInterval(tick);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transport, room, demo]);

  /* ------------------------------------------------ ボット対戦へ */

  useEffect(() => {
    if (phase.kind !== 'bot') return;
    const id = setTimeout(() => handlers.current.onBot(), BOT_NOTICE_MS);
    return () => clearTimeout(id);
  }, [phase]);

  /* ------------------------------------------------ 地球儀 */

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    scene.current?.dispose();
    scene.current = null;
  }, []);

  const handleContextCreate = (gl: ExpoWebGLRenderingContext) => {
    if (!size) return;
    scene.current?.dispose();
    scene.current = createGlobeScene(gl as unknown as WebGL2RenderingContext, {
      width: size.w,
      height: size.h,
      pixelWidth: gl.drawingBufferWidth,
      pixelHeight: gl.drawingBufferHeight,
      radius: Math.min(size.w * 0.36, size.h * 0.24),
      centerY: size.h * 0.5,
      background: COLORS.bg,
      endFrame: () => gl.endFrameEXP(),
    });
    const loop = () => {
      const s = scene.current;
      if (!s) return;
      const done = s.render((Date.now() - startedAt.current) / 1000, foundAt.current);
      if (!done) frame.current = requestAnimationFrame(loop);
    };
    loop();
  };

  const cancel = () => {
    abortRef.current?.abort();
    onCancel();
  };

  const seconds = Math.ceil(leftMs / 1000);
  const ratio = leftMs / MATCH_TIMEOUT_MS;
  const found = phase.kind === 'found';

  return (
    <View style={styles.root} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {/* 地球儀は画面いっぱいに描く（寄るときに画面の外まで大きくなるため） */}
      {size ? (
        <GLView
          key={`${size.w}x${size.h}`}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          onContextCreate={handleContextCreate}
        />
      ) : null}

      <Animated.View style={[styles.layer, { opacity: textFade }]} pointerEvents="box-none">
        <View style={styles.timerTrack}>
          {phase.kind === 'searching' ? <View style={[styles.timerFill, { width: `${ratio * 100}%` }]} /> : null}
        </View>

        <View style={styles.head}>
          <Text style={styles.mode}>{room === 'rank' ? t.modes.rank : t.modes.free}</Text>
          {phase.kind === 'bot' ? null : (
            <>
              <Text style={styles.title}>{found ? t.matching.found : t.matching.searching}</Text>
              <Text style={styles.seconds}>{found ? t.matching.starting : t.matching.secondsLeft(seconds)}</Text>
            </>
          )}
        </View>

        <View style={styles.spacer} pointerEvents="none" />

        {phase.kind === 'bot' ? (
          <View style={styles.bot}>
            <Text style={styles.notice}>
              {phase.why === 'noOpponent' ? t.matching.noOpponent(MATCH_TIMEOUT_MS / 1000) : t.matching.offline}
            </Text>
            <Pressable
              onPress={() => handlers.current.onBot()}
              accessibilityRole="button"
              style={({ pressed }) => [styles.button, pressed && BUTTON_SUNK]}
            >
              <Text style={styles.buttonText}>{t.matching.startBot}</Text>
            </Pressable>
          </View>
        ) : null}

        {found ? <View style={styles.cancel} /> : (
          <Pressable onPress={cancel} hitSlop={12} style={styles.cancel} accessibilityRole="button">
            <Text style={styles.cancelText}>{t.common.cancel}</Text>
          </Pressable>
        )}
      </Animated.View>

      {/* 寄りきるところで白く覆い、そのまま対戦前の画面（白から明ける）へつなぐ */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.white, { opacity: white }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  layer: { flex: 1 },
  white: { backgroundColor: '#FFFFFF' },

  timerTrack: { height: 3, backgroundColor: COLORS.border },
  timerFill: { height: 3, backgroundColor: COLORS.seats[0] },

  head: { alignItems: 'center', gap: SPACING.xs, paddingTop: SPACING.xl, paddingHorizontal: SPACING.xl },
  mode: { color: COLORS.textFaint, fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  seconds: { color: COLORS.textMuted, fontSize: 15, fontWeight: '600' },
  spacer: { flex: 1 },

  bot: { alignItems: 'center', paddingHorizontal: SPACING.xl, gap: SPACING.sm },
  notice: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 24,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.card,
    padding: SPACING.sm,
    overflow: 'hidden',
  },
  button: {
    ...BUTTON_RAISED,
    marginTop: SPACING.sm,
    backgroundColor: COLORS.ok,
    borderRadius: RADIUS.card,
    paddingVertical: SPACING.md,
    width: '60%',
    alignItems: 'center',
  },
  buttonPressed: { opacity: 0.8 },
  buttonText: { color: COLORS.onAccent, fontSize: 17, fontWeight: '800' },

  cancel: { alignSelf: 'center', padding: SPACING.lg, minHeight: 56 },
  cancelText: { color: COLORS.textMuted, fontSize: 15, fontWeight: '600' },
});

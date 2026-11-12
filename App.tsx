/**
 * Tiledown - 1つの盤面を取り合うブロックパズル
 *
 * 画面の構成は
 *   ホーム（「プレイ」「ひとりで」「チュートリアル」「設定」を縦に並べる）
 *   ホームの「プレイ」→ ランクマッチ / フリーマッチ / フレンドマッチ を選んで対局へ。ほかの3つは「もどる」でホームへ戻る。
 *   ホームの左上のプロフィールから、プロフィール画面へ。
 *   EOS が使えるビルドでは、ランクマッチ・フリーマッチは相手を20秒探す → 見つからなければボット対戦。
 *   EOS が使えないビルドでは、どちらもそのままCPU対戦になり、フレンドマッチは出さない。
 *   レートが動くのはランクマッチ（とそのボット対戦）だけ。
 *   CPU（ボット）の強さは、対局を始めるときの自分のレートに合わせて選ぶ（src/game/rating.ts の cpuForRating）。
 *
 * ルーターは入れていない。画面が少なく、行き来も一方向なので、
 * 状態で切り替えるだけで足りる（依存を増やさない方針）。
 *
 * ゲームのルールは src/game 以下（React Native に依存しない純粋なロジック）。
 */
import React, { useCallback, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { FEATURES } from './src/config/features';
import { AccountProvider } from './src/hooks/useAccount';
import { FriendsProvider } from './src/hooks/useFriends';
import type { Friend } from './src/account/api';
import { ChatScreen } from './src/screens/ChatScreen';
import { FriendsScreen } from './src/screens/FriendsScreen';
import { FriendProfileScreen } from './src/screens/FriendProfileScreen';
import { RankingScreen } from './src/screens/RankingScreen';
import { ProfileProvider, useProfile } from './src/hooks/useProfile';
import { SettingsProvider, useSettings } from './src/hooks/useSettings';
import { useAccount } from './src/hooks/useAccount';
import { loadRecord } from './src/hooks/record';
import { cpuForRating } from './src/game/rating';
import type { Difficulty } from './src/game/config';
import { isSoloMode, type GameMode } from './src/hooks/useGame';
import { I18nProvider, useI18n } from './src/i18n';
import { GameScreen } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ModeSelectScreen, type PlayMode } from './src/screens/ModeSelectScreen';
import { FriendMatchScreen } from './src/screens/FriendMatchScreen';
import { MatchingScreen } from './src/screens/MatchingScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { PuzzleListScreen } from './src/screens/PuzzleListScreen';
import { PUZZLE_COUNTS, type PuzzleSet } from './src/hooks/soloRecords';
import { getOnlineTransport } from './src/online/eosTransport';
import { createPreviewTransport } from './src/online/previewTransport';

/**
 * 開発中（Expo Go など）で EOS が無いときも、フレンドマッチの画面だけは見られるようにする。
 * 何もしない通信でつなぐので、相手は来ない。公開ビルド（__DEV__ が false）では出さない
 */
const previewTransport = __DEV__ && !getOnlineTransport() ? createPreviewTransport() : null;
const friendTransport = () => getOnlineTransport() ?? previewTransport;
import type { OnlineSession } from './src/online/session';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { SoloScreen } from './src/screens/SoloScreen';
import { TutorialPlayScreen } from './src/screens/TutorialPlayScreen';
import { VersusIntro } from './src/screens/VersusIntro';
import { CurtainReveal } from './src/ui/BlockCurtain';
import { myCard, opponentCard } from './src/screens/players';
import { AdSlot } from './src/ui/AdSlot';
import { COLORS, SPACING, pickColorPair } from './src/ui/theme';

type Screen =
  | { kind: 'home' }
  /** ホームの「プレイ」以外のボタンから開く。どれも「もどる」でホームへ */
  | { kind: 'solo' }
  | { kind: 'tutorial' }
  | { kind: 'settings' }
  /** ホームの左上のプロフィールから */
  | { kind: 'profile' }
  /** 「ひとりで」→「問題」「詰ませ問題」「盤面おそうじ」の一覧。もどるで「ひとりで」へ */
  | { kind: 'puzzles'; set: PuzzleSet }
  | { kind: 'modes' }
  /** オンラインの相手を探している（ランクマッチかフリーマッチ） */
  | { kind: 'matching'; round: number; room: 'rank' | 'free'; demo?: boolean }
  /**
   * フレンドマッチ（部屋を作る・番号で入る）。
   * チャットの招待から来たときは start（すぐ始める）と chat（戻る先・招待を送る相手）が入る
   */
  | { kind: 'friend'; round: number; start?: { kind: 'host' } | { kind: 'join'; code: string }; chat?: Friend }
  /** プロフィールかホームの「＋」から。もどるで来たところへ */
  | { kind: 'friends'; back?: 'home' | 'profile' }
  /** フレンドとのチャット。もどるでフレンドの一覧（ホームのフレンドから開いたときはホーム）へ */
  | { kind: 'chat'; friend: Friend; back?: 'home' | 'friends' }
  /** 全世界ランキング（ホームかマッチ選択画面のランキングの枠から）。もどるで来たところへ */
  | { kind: 'ranking'; back: 'home' | 'modes' }
  /** フレンドのプロフィール（フレンドを押して出る吹き出しから）。もどるで来たところへ */
  | { kind: 'friendProfile'; friend: Friend; back: 'home' | 'friends' }
  /** round は「もう一度」で作り直すための通し番号。session はオンライン対戦のときだけ */
  /** 対戦の前に、相手と自分のプロフィールを見せる（CPU対戦・オンライン対戦）。終わったら game へ */
  /** lobby はどの入口から来た対戦か（「もう一度」で同じ入口へ戻る）。rated はレートを動かすか */
  | {
      kind: 'intro'; mode: 'cpu' | 'online'; round: number; session?: OnlineSession; difficulty?: Difficulty;
      lobby: Lobby; rated: boolean;
      /** マッチング画面が白く覆って渡してきた（対戦前の画面は白から明けて始める） */
      fromWhite?: boolean;
    }
  /** difficulty は CPU対戦のときの CPU の強さ（始めたときのレートで決める。対局中は変えない） */
  | {
      kind: 'game';
      mode: GameMode;
      round: number;
      session?: OnlineSession;
      puzzleIndex?: number;
      difficulty?: Difficulty;
      lobby?: Lobby;
      rated?: boolean;
      /** 対戦前の画面がブロックの幕で覆って渡してきた。対局画面の上で幕を消す動きを続ける */
      reveal?: boolean;
    };

/** 対戦の入口。offline は EOS が使えないビルドでの CPU対戦 */
type Lobby = 'rank' | 'free' | 'friend' | 'offline';

export default function App() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SettingsProvider>
          <AccountProvider>
            <ProfileProvider>
              <FriendsProvider>
                <StatusBar style="dark" />
                <Root />
              </FriendsProvider>
            </ProfileProvider>
          </AccountProvider>
        </SettingsProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const insets = useSafeAreaInsets();
  const { reloadRecords } = useSettings();
  const { t } = useI18n();
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });

  // 対局ごとに、自分と相手の色の組み合わせをランダムに選ぶ（src/ui/theme.ts の COLOR_PAIRS）。
  // 対戦は対戦前の画面（intro）を出すときに、ひとりで遊ぶモードは対局画面を出すときに選ぶ。
  // 描く前に色が決まっているように、effect ではなく描画の中で1回だけ選ぶ
  const colorPickedFor = useRef<number | null>(null);
  const needsColor =
    screen.kind === 'intro' || (screen.kind === 'game' && isSoloMode(screen.mode));
  if (needsColor && colorPickedFor.current !== screen.round) {
    colorPickedFor.current = screen.round;
    pickColorPair();
  }
  const goHome = useCallback(() => setScreen({ kind: 'home' }), []);

  // ログイン中はアカウントのレート、そうでなければ端末に保存したレートで CPU の強さを決める
  const account = useAccount();
  const { profile } = useProfile();
  const accountRating = useRef<number | null>(null);
  accountRating.current = account.status === 'signedIn' && account.profile ? account.profile.rating : null;

  /** ひとりで遊ぶモードを始める */
  const startGame = useCallback((mode: GameMode) => {
    setScreen({ kind: 'game', mode, round: Date.now() });
  }, []);

  /** CPU（ボット）対戦を始める。lobby は来た入口、rated はレートを動かすか */
  const startCpu = useCallback((lobby: Lobby, rated: boolean, fromWhite = false) => {
    // 直前の対局のレートが保存し終わってから読むので、端末のレートは保存先から読み直す
    void (async () => {
      const rating = accountRating.current ?? (await loadRecord()).rating;
      setScreen({
        kind: 'intro', mode: 'cpu', round: Date.now(), difficulty: cpuForRating(rating).difficulty, lobby, rated, fromWhite,
      });
    })();
  }, []);

  /** 問題・詰ませ問題・盤面おそうじを始める（0始まりの番号） */
  const startPuzzle = useCallback((set: PuzzleSet, index: number) => {
    setScreen({ kind: 'game', mode: set, round: Date.now(), puzzleIndex: index });
  }, []);

  /** オンライン対戦が使えるか（EOS が入ったビルドで、フラグも立っている） */
  const canOnline = FEATURES.quickMatch && getOnlineTransport() !== null;

  /** 相手を探す画面へ。オンライン対戦が使えないときは、探さずにそのままCPU対戦を始める */
  const startMatching = useCallback((room: 'rank' | 'free') => {
    // オンラインが使えないビルドは、探さずに CPU 対戦。ただし開発中は、マッチング画面の見た目を確かめられるように見本を流す
    if (!canOnline && !__DEV__) { startCpu('offline', room === 'rank'); return; }
    setScreen({ kind: 'matching', round: Date.now(), room, demo: !canOnline });
  }, [canOnline, startCpu]);

  /** 「プレイ」を押したとき */
  const handlePlay = useCallback(() => setScreen({ kind: 'modes' }), []);

  const handlePickMode = useCallback(
    (mode: PlayMode) => {
      if (mode === 'friend') { setScreen({ kind: 'friend', round: Date.now() }); return; }
      startMatching(mode);
    },
    [startMatching]
  );

  /** 対局画面を閉じる。オンライン対戦なら部屋を出る */
  const leaveGame = useCallback(() => {
    if (screen.kind === 'game') screen.session?.close();
    reloadRecords();       // 戦績の表示を最新にする
  }, [screen, reloadRecords]);

  const exitGame = useCallback(() => {
    leaveGame();
    // 問題からは問題の一覧へ（続けて別の問題を選べるように）、ほかのひとりで遊ぶモードは「ひとりで」へ戻る
    if (screen.kind === 'game' && isPuzzleSet(screen.mode)) setScreen({ kind: 'puzzles', set: screen.mode });
    else if (screen.kind === 'game' && isSoloMode(screen.mode)) setScreen({ kind: 'solo' });
    else setScreen({ kind: 'home' });
  }, [leaveGame, screen]);

  /**
   * 対戦の「もう一度」。来た入口からやり直す（同じ相手とは打ち直せない）。
   * ランクマッチ・フリーマッチは相手を探すところから、フレンドマッチは番号を決めるところから
   */
  const rematch = useCallback(() => {
    leaveGame();
    const lobby = screen.kind === 'game' ? screen.lobby : undefined;
    if (lobby === 'friend') setScreen({ kind: 'friend', round: Date.now() });
    else startMatching(lobby === 'free' ? 'free' : 'rank');
  }, [leaveGame, startMatching, screen]);

  /* ------------------------------------------------ 対戦の前に、相手と自分を見せる */

  if (screen.kind === 'intro') {
    const intro = screen;
    return (
      <View style={styles.root}>
        <VersusIntro
          key={intro.round}
          me={myCard(profile, t)}
          them={opponentCard(intro.mode === 'cpu' ? intro.difficulty ?? 'normal' : null, intro.session ?? null, t)}
          online={intro.mode === 'online'}
          fromWhite={intro.fromWhite}
          onDone={(covered) =>
            setScreen({
              kind: 'game', mode: intro.mode, round: Date.now(), session: intro.session, difficulty: intro.difficulty,
              lobby: intro.lobby, rated: intro.rated, reveal: covered,
            })
          }
        />
      </View>
    );
  }

  /* ------------------------------------------------ 相手を探す */

  if (screen.kind === 'matching') {
    const transport = getOnlineTransport();
    const room = screen.room;
    return (
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {transport || screen.demo ? (
          <MatchingScreen
            key={screen.round}
            transport={transport}
            room={room}
            demo={screen.demo}
            // 見つかったら、地球儀に寄って白く覆った画面から、対戦前の画面（白から明ける）へ
            onMatched={(session) =>
              setScreen({
                kind: 'intro', mode: 'online', round: Date.now(), session, lobby: room, rated: room === 'rank', fromWhite: true,
              })
            }
            onBot={() => startCpu(room, room === 'rank')}
            onDemoDone={() => startCpu('offline', room === 'rank', true)}
            onCancel={() => setScreen({ kind: 'modes' })}
          />
        ) : null}
      </View>
    );
  }

  /* ------------------------------------------------ フレンドマッチ */

  if (screen.kind === 'friend') {
    const transport = friendTransport();
    const chatWith = screen.chat;
    return (
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {transport ? (
          <FriendMatchScreen
            key={screen.round}
            transport={transport}
            start={screen.start}
            // チャットの「対戦に誘う」から来たときは、決まった部屋番号を招待として送る
            onHostCode={
              chatWith
                ? (code) => void account
                    .withToken((api, token) => api.sendMessage(token, chatWith.code, { kind: 'invite', body: code }))
                    .catch(() => {})
                : undefined
            }
            onMatched={(session) =>
              setScreen({ kind: 'intro', mode: 'online', round: Date.now(), session, lobby: 'friend', rated: false })
            }
            onBack={() => setScreen(chatWith ? { kind: 'chat', friend: chatWith, back: 'home' } : { kind: 'modes' })}
          />
        ) : null}
      </View>
    );
  }

  /* ------------------------------------------------ チャット */

  if (screen.kind === 'chat') {
    const friend = screen.friend;
    return (
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <ChatScreen
          key={friend.code}
          friend={friend}
          onBack={() => setScreen(screen.back === 'home' ? { kind: 'home' } : { kind: 'friends' })}
          onInvite={canOnline ? () => setScreen({ kind: 'friend', round: Date.now(), start: { kind: 'host' }, chat: friend }) : undefined}
          onJoin={
            canOnline
              ? (code) => setScreen({ kind: 'friend', round: Date.now(), start: { kind: 'join', code }, chat: friend })
              : undefined
          }
        />
      </View>
    );
  }

  /* ------------------------------------------------ 対局中 */

  if (screen.kind === 'game') {
    return (
      <View style={styles.root}>
        <GameScreen
          key={`${screen.mode}-${screen.round}`}
          mode={screen.mode}
          difficulty={screen.difficulty ?? 'normal'}
          session={screen.session ?? null}
          puzzleIndex={screen.puzzleIndex}
          rated={screen.rated ?? true}
          // 探してからボット対戦になった場合も、「もう一度」は探すところから
          // （オンラインが使えないビルドのCPU対戦は、その場で打ち直す）
          onAgain={screen.lobby && screen.lobby !== 'offline' ? rematch : undefined}
          onNextPuzzle={(() => {
            const set = screen.mode;
            const next = (screen.puzzleIndex ?? 0) + 1;
            return isPuzzleSet(set) && next < PUZZLE_COUNTS[set] ? () => startPuzzle(set, next) : undefined;
          })()}
          onExit={exitGame}
        />
        {screen.reveal ? (
          <CurtainReveal onDone={() => setScreen((s) => (s.kind === 'game' && s.reveal ? { ...s, reveal: false } : s))} />
        ) : null}
      </View>
    );
  }

  /* ------------------------------------------------ 遊び方（実際に動かして覚える） */

  if (screen.kind === 'tutorial') {
    return (
      <View style={styles.root}>
        <TutorialPlayScreen onExit={goHome} onPlay={handlePlay} />
      </View>
    );
  }

  /* ------------------------------------------------ モード選択 */

  if (screen.kind === 'modes') {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.body}>
          <ModeSelectScreen
            friend={canOnline || previewTransport !== null}
            onRanking={() => setScreen({ kind: 'ranking', back: 'modes' })}
            onPick={handlePickMode}
            onBack={() => setScreen({ kind: 'home' })}
          />
        </View>
        <AdSlot />
        <View style={{ height: insets.bottom }} />
      </View>
    );
  }

  /* ------------------------------------------------ ひとりで / チュートリアル / 設定 */

  if (
    screen.kind === 'solo' || screen.kind === 'settings' ||
    screen.kind === 'puzzles' || screen.kind === 'profile' || screen.kind === 'friends' ||
    screen.kind === 'friendProfile' || screen.kind === 'ranking'
  ) {
    // 問題の一覧からは「ひとりで」へ、フレンドからはプロフィールへ、それ以外はホームへ戻る
    const goBack =
      screen.kind === 'puzzles' ? () => setScreen({ kind: 'solo' })
      : screen.kind === 'friends' ? () => setScreen(screen.back === 'home' ? { kind: 'home' } : { kind: 'profile' })
      : screen.kind === 'friendProfile' ? () => setScreen(screen.back === 'home' ? { kind: 'home' } : { kind: 'friends' })
      : screen.kind === 'ranking' ? () => setScreen(screen.back === 'home' ? { kind: 'home' } : { kind: 'modes' })
      : goHome;
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <Pressable onPress={goBack} hitSlop={12} style={styles.back} accessibilityRole="button">
          <Text style={styles.backText}>{t.common.back}</Text>
        </Pressable>
        <View style={styles.body}>
          {screen.kind === 'solo' ? (
            <SoloScreen
              onStart={startGame}
              onOpenList={(set) => setScreen({ kind: 'puzzles', set })}
            />
          ) : null}
          {screen.kind === 'puzzles' ? (
            <PuzzleListScreen set={screen.set} onPick={(i) => startPuzzle(screen.set, i)} />
          ) : null}
          {screen.kind === 'settings' ? <SettingsScreen /> : null}
          {screen.kind === 'profile' ? <ProfileScreen onOpenFriends={() => setScreen({ kind: 'friends' })} /> : null}
          {screen.kind === 'friends' ? (
            <FriendsScreen
              onOpenChat={(friend) => setScreen({ kind: 'chat', friend })}
              onOpenProfile={(friend) => setScreen({ kind: 'friendProfile', friend, back: 'friends' })}
            />
          ) : null}
          {screen.kind === 'ranking' ? <RankingScreen /> : null}
          {screen.kind === 'friendProfile' ? (
            <FriendProfileScreen
              friend={screen.friend}
              onChat={() => setScreen({ kind: 'chat', friend: screen.friend, back: screen.back })}
            />
          ) : null}
        </View>
        <AdSlot />
        <View style={{ height: insets.bottom }} />
      </View>
    );
  }

  /* ------------------------------------------------ ホーム */

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.body}>
        <HomeScreen
          onPlay={handlePlay}
          onSolo={() => setScreen({ kind: 'solo' })}
          onTutorial={() => setScreen({ kind: 'tutorial' })}
          onSettings={() => setScreen({ kind: 'settings' })}
          onProfile={() => setScreen({ kind: 'profile' })}
          onFriends={() => setScreen({ kind: 'friends', back: 'home' })}
          onChat={(friend) => setScreen({ kind: 'chat', friend, back: 'home' })}
          onFriendProfile={(friend) => setScreen({ kind: 'friendProfile', friend, back: 'home' })}
          onRanking={() => setScreen({ kind: 'ranking', back: 'home' })}
        />
      </View>

      <AdSlot />
      <View style={{ height: insets.bottom }} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  body: { flex: 1 },
  back: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  backText: { color: COLORS.textMuted, fontSize: 15, fontWeight: '600' },
});

function isPuzzleSet(mode: GameMode): mode is PuzzleSet {
  return mode === 'puzzle' || mode === 'trap' || mode === 'cleanup';
}

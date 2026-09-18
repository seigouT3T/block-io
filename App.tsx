/**
 * block.io - 1つの盤面を取り合うブロックパズル
 *
 * 画面の構成は
 *   下タブ（設定 / ホーム / さらに表示）
 *   ホームの「プレイ」から対局へ。対局中はタブを出さない。
 *
 * ルーターは入れていない。画面が少なく、行き来も一方向なので、
 * 状態で切り替えるだけで足りる（依存を増やさない方針）。
 *
 * ゲームのルールは src/game 以下（React Native に依存しない純粋なロジック）。
 */
import React, { useCallback, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { FEATURES } from './src/config/features';
import { SettingsProvider, useSettings } from './src/hooks/useSettings';
import type { GameMode } from './src/hooks/useGame';
import { I18nProvider } from './src/i18n';
import { GameScreen } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ModeSelectScreen, type PlayMode } from './src/screens/ModeSelectScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { AdSlot } from './src/ui/AdSlot';
import { TabBar, type Tab } from './src/ui/TabBar';
import { COLORS } from './src/ui/theme';

type Screen =
  | { kind: 'tabs' }
  | { kind: 'modes' }
  /** round は「もう一度」で作り直すための通し番号 */
  | { kind: 'game'; mode: GameMode; round: number };

export default function App() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SettingsProvider>
          <StatusBar style="light" />
          <Root />
        </SettingsProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const insets = useSafeAreaInsets();
  const { difficulty, reloadRecords } = useSettings();
  const [screen, setScreen] = useState<Screen>({ kind: 'tabs' });
  const [tab, setTab] = useState<Tab>('home');

  const startGame = useCallback((mode: GameMode) => {
    setScreen({ kind: 'game', mode, round: Date.now() });
  }, []);

  /** 「プレイ」を押したとき */
  const handlePlay = useCallback(() => {
    // オンライン対戦が出せない間は、モード選択を挟まずそのままCPU対戦を始める
    if (!FEATURES.online) {
      startGame('cpu');
      return;
    }
    setScreen({ kind: 'modes' });
  }, [startGame]);

  const handlePickMode = useCallback(
    (mode: PlayMode) => {
      if (mode === 'cpu') { startGame('cpu'); return; }
      // ランクマッチとプライベートマッチはサーバーができてから
      // （FEATURES.online が false の間はこの画面自体を出していない）
    },
    [startGame]
  );

  const exitGame = useCallback(() => {
    reloadRecords();       // 戦績の表示を最新にする
    setScreen({ kind: 'tabs' });
  }, [reloadRecords]);

  /* ------------------------------------------------ 対局中 */

  if (screen.kind === 'game') {
    return (
      <View style={styles.root}>
        <GameScreen
          key={`${screen.mode}-${difficulty}-${screen.round}`}
          mode={screen.mode}
          difficulty={difficulty}
          onExit={exitGame}
        />
      </View>
    );
  }

  /* ------------------------------------------------ モード選択 */

  if (screen.kind === 'modes') {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.body}>
          <ModeSelectScreen
            onPick={handlePickMode}
            onBack={() => setScreen({ kind: 'tabs' })}
          />
        </View>
        <AdSlot />
        <View style={{ height: insets.bottom }} />
      </View>
    );
  }

  /* ------------------------------------------------ タブ */

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.body}>
        {tab === 'home' ? <HomeScreen onPlay={handlePlay} /> : null}
        {tab === 'settings' ? <SettingsScreen /> : null}
        {tab === 'more' ? <MoreScreen onSolo={() => startGame('solo')} /> : null}
      </View>

      <TabBar active={tab} onChange={setTab} />
      <AdSlot />
      <View style={{ height: insets.bottom }} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  body: { flex: 1 },
});

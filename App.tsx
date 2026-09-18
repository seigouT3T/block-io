/**
 * block.io - 1つの盤面を取り合うブロックパズル
 *
 * 画面は2つだけなので、ルーターは入れずに状態で切り替える。
 * ゲームのルールは src/game 以下（React Native に依存しない純粋なロジック）。
 */
import React, { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { Difficulty } from './src/game/config';
import { I18nProvider } from './src/i18n';
import { GameScreen } from './src/screens/GameScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import type { GameMode } from './src/hooks/useGame';
import { COLORS } from './src/ui/theme';

interface Playing {
  mode: GameMode;
  difficulty: Difficulty;
  /** 「もう一度」で作り直すための通し番号 */
  round: number;
}

export default function App() {
  const [playing, setPlaying] = useState<Playing | null>(null);

  return (
    <SafeAreaProvider>
      <I18nProvider>
        <View style={styles.root}>
          <StatusBar style="light" />
          {playing ? (
            <GameScreen
              key={`${playing.mode}-${playing.difficulty}-${playing.round}`}
              mode={playing.mode}
              difficulty={playing.difficulty}
              onExit={() => setPlaying(null)}
            />
          ) : (
            <HomeScreen
              onStart={(mode, difficulty) => setPlaying({ mode, difficulty, round: Date.now() })}
            />
          )}
        </View>
      </I18nProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
});

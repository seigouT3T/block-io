/**
 * 設定（CPUの強さ・振動）と、端末に残した記録の読み書き。
 *
 * 言語だけは src/i18n が別に持っている（画面の文言と一緒に扱いたいため）。
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Difficulty } from '../game/config';

const KEY = {
  difficulty: 'block.io/difficulty',
  haptics: 'block.io/haptics',
  record: 'block.io/record',
  bestSolo: 'block.io/best/solo',
  bestCpu: 'block.io/best/cpu',
} as const;

export interface GameRecord {
  wins: number;
  losses: number;
}

interface SettingsValue {
  difficulty: Difficulty;
  setDifficulty: (value: Difficulty) => void;
  haptics: boolean;
  setHaptics: (value: boolean) => void;
  /** 対局が終わるたびに読み直す用。画面から呼ぶ */
  reloadRecords: () => void;
  record: GameRecord;
  bestSolo: number;
  bestCpu: number;
}

const SettingsContext = createContext<SettingsValue | null>(null);

const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard'];

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [difficulty, setDifficultyState] = useState<Difficulty>('normal');
  const [haptics, setHapticsState] = useState(true);
  const [record, setRecord] = useState<GameRecord>({ wins: 0, losses: 0 });
  const [bestSolo, setBestSolo] = useState(0);
  const [bestCpu, setBestCpu] = useState(0);

  /** 端末に残っている記録を読み直す */
  const reloadRecords = useCallback(() => {
    (async () => {
      try {
        const rows = await AsyncStorage.multiGet([KEY.record, KEY.bestSolo, KEY.bestCpu]);
        const map = Object.fromEntries(rows);
        if (map[KEY.record]) setRecord(JSON.parse(map[KEY.record] as string) as GameRecord);
        const solo = Number(map[KEY.bestSolo]);
        if (Number.isFinite(solo)) setBestSolo(solo);
        const cpu = Number(map[KEY.bestCpu]);
        if (Number.isFinite(cpu)) setBestCpu(cpu);
      } catch {
        // 読めなくても遊べる
      }
    })();
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const rows = await AsyncStorage.multiGet([KEY.difficulty, KEY.haptics]);
        if (!alive) return;
        const map = Object.fromEntries(rows);
        const saved = map[KEY.difficulty];
        if (saved && DIFFICULTIES.includes(saved as Difficulty)) {
          setDifficultyState(saved as Difficulty);
        }
        if (map[KEY.haptics] != null) setHapticsState(map[KEY.haptics] === '1');
      } catch {
        // 初期値のまま使う
      }
    })();
    reloadRecords();
    return () => { alive = false; };
  }, [reloadRecords]);

  const setDifficulty = useCallback((value: Difficulty) => {
    setDifficultyState(value);
    AsyncStorage.setItem(KEY.difficulty, value).catch(() => {});
  }, []);

  const setHaptics = useCallback((value: boolean) => {
    setHapticsState(value);
    AsyncStorage.setItem(KEY.haptics, value ? '1' : '0').catch(() => {});
  }, []);

  const value = useMemo<SettingsValue>(
    () => ({
      difficulty, setDifficulty,
      haptics, setHaptics,
      reloadRecords, record, bestSolo, bestCpu,
    }),
    [difficulty, setDifficulty, haptics, setHaptics, reloadRecords, record, bestSolo, bestCpu]
  );

  return React.createElement(SettingsContext.Provider, { value }, children);
}

export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useSettings は SettingsProvider の中でしか使えません');
  return value;
}

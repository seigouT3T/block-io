/**
 * 設定（振動・ドラッグの感度）と、端末に残した記録の読み書き。
 *
 * CPUの強さは設定で選ぶのをやめ、レートに合わせて自動で決めている（src/game/rating.ts の cpuForRating）。
 * 以前のバージョンで保存した 'block.io/difficulty' は読まない（残っていても害はない）。
 *
 * 言語だけは src/i18n が別に持っている（画面の文言と一緒に扱いたいため）。
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_DRAG_GAIN, normalizeDragGain } from '../ui/dragMath';
import { EMPTY_RECORD, RECORD_KEY, parseRecord, type GameRecord } from './record';


const KEY = {
  haptics: 'block.io/haptics',
  dragGain: 'block.io/dragGain',
  /** 以前は3段階（normal / high / max）で選んでいた。残っていれば倍率に直して引き継ぐ */
  oldDragSensitivity: 'block.io/dragSensitivity',
  record: RECORD_KEY,
} as const;

export type { GameRecord } from './record';

interface SettingsValue {
  haptics: boolean;
  setHaptics: (value: boolean) => void;
  /** ドラッグの感度（指が動いた量の何倍ピースを動かすか。1〜2倍、標準 1.3倍。dragMath.ts） */
  dragGain: number;
  setDragGain: (value: number) => void;
  /** 対局が終わるたびに読み直す用。画面から呼ぶ */
  reloadRecords: () => void;
  record: GameRecord;
}

const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [haptics, setHapticsState] = useState(true);
  const [dragGain, setDragGainState] = useState(DEFAULT_DRAG_GAIN);
  const [record, setRecord] = useState<GameRecord>(EMPTY_RECORD);

  /** 端末に残っている記録を読み直す */
  const reloadRecords = useCallback(() => {
    (async () => {
      try {
        setRecord(parseRecord(await AsyncStorage.getItem(KEY.record)));
      } catch {
        // 読めなくても遊べる
      }
    })();
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [[, saved], [, gain], [, old]] = await AsyncStorage.multiGet([KEY.haptics, KEY.dragGain, KEY.oldDragSensitivity]);
        if (!alive) return;
        if (saved != null) setHapticsState(saved === '1');
        const OLD: Record<string, number> = { normal: 1, high: 1.3, max: 1.6 };
        if (gain != null) setDragGainState(normalizeDragGain(gain));
        else if (old != null && old in OLD) setDragGainState(OLD[old]);
      } catch {
        // 初期値のまま使う
      }
    })();
    reloadRecords();
    return () => { alive = false; };
  }, [reloadRecords]);

  const setHaptics = useCallback((value: boolean) => {
    setHapticsState(value);
    AsyncStorage.setItem(KEY.haptics, value ? '1' : '0').catch(() => {});
  }, []);

  const setDragGain = useCallback((value: number) => {
    const gain = normalizeDragGain(value);
    setDragGainState(gain);
    AsyncStorage.setItem(KEY.dragGain, String(gain)).catch(() => {});
  }, []);

  const value = useMemo<SettingsValue>(
    () => ({
      haptics, setHaptics,
      dragGain, setDragGain,
      reloadRecords, record,
    }),
    [haptics, setHaptics, dragGain, setDragGain, reloadRecords, record]
  );

  return React.createElement(SettingsContext.Provider, { value }, children);
}

export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useSettings は SettingsProvider の中でしか使えません');
  return value;
}

/**
 * 対局の進行をまとめて受け持つ。
 *
 * エンジンは状態を直接書き換える作りなので、状態は ref で持ち、
 * 描き直しは版番号を進めて知らせる（毎手ごとに盤面を丸ごと複製しない）。
 *
 * ここで面倒を見るのは
 *   ・CPUの手番を1枚ずつ時間を置いて実行する
 *   ・自分の手番の持ち時間を数える
 *   ・詰んだあと、すぐ結果を出さずに盤面を見せる時間をとる
 *   ・最高スコアを端末に残す
 */
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

import { CONFIG, type Difficulty } from '../game/config';
import * as engine from '../game/engine';
import type { ClearResult, GameState, PlaceError } from '../game/engine';
import { planTurn, thinkDelayMs } from '../game/ai';
import { randomSeed } from '../game/rng';

export type GameMode = 'solo' | 'cpu';

/** 自分はいつも席0。CPUは席1 */
export const MY_SEAT = 0;
export const CPU_SEAT = 1;

const BEST_KEY = {
  solo: 'block.io/best/solo',
  cpu: 'block.io/best/cpu',
} as const;

const WIN_KEY = 'block.io/record';

export interface GameRecord {
  wins: number;
  losses: number;
}

export interface UseGameResult {
  state: GameState;
  mode: GameMode;
  /** 自分の手番で、まだ置けるとき */
  myTurn: boolean;
  /** CPUが考えている・置いている間 */
  cpuBusy: boolean;
  /** 自分の手番の残り時間（ミリ秒）。ソロは null */
  remainingMs: number | null;
  /** 直前に消えたライン（演出用） */
  lastClear: ClearResult | null;
  /** 決着したが、まだ結果を出していない間 */
  revealing: boolean;
  /** 結果を出してよい状態 */
  showResult: boolean;
  best: number;
  record: GameRecord;
  /** 置けなかったときは理由のコードを返す（文言は src/i18n で作る） */
  place: (handIndex: number, row: number, col: number) => PlaceError | null;
  resign: () => void;
  restart: () => void;
}

function createState(mode: GameMode): GameState {
  return mode === 'solo'
    ? engine.createGame({ seed: randomSeed(), playerCount: 1, handSize: CONFIG.SOLO.HAND_SIZE })
    : engine.createGame({ seed: randomSeed(), playerCount: 2, handSize: CONFIG.HAND_SIZE });
}

export function useGame(
  mode: GameMode,
  difficulty: Difficulty,
  hapticsOn = true
): UseGameResult {
  const stateRef = useRef<GameState>(createState(mode));
  const [, bump] = useReducer((n: number) => n + 1, 0);

  const [lastClear, setLastClear] = useState<ClearResult | null>(null);
  const [cpuBusy, setCpuBusy] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [best, setBest] = useState(0);
  const [record, setRecord] = useState<GameRecord>({ wins: 0, losses: 0 });

  // 片付けるべきタイマーをまとめて覚えておく
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const savedRef = useRef(false);
  // CPUの手番をどこまで進めたか。同じ手番で2回動き出して
  // 2枚置かれてしまうのを防ぐ
  const cpuTurnRef = useRef<number | null>(null);

  const later = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timers.current.push(id);
    return id;
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timers.current) clearTimeout(id);
    timers.current = [];
  }, []);

  /* ---------------------------------------------------------- 保存した記録 */

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [bestRaw, recordRaw] = await AsyncStorage.multiGet([BEST_KEY[mode], WIN_KEY]);
        if (!alive) return;
        const b = Number(bestRaw[1]);
        if (Number.isFinite(b)) setBest(b);
        if (recordRaw[1]) setRecord(JSON.parse(recordRaw[1]) as GameRecord);
      } catch {
        // 保存が読めなくても遊べるようにする（初回起動や保存が消されたとき）
      }
    })();
    return () => { alive = false; };
  }, [mode]);

  /** 決着したときに、スコアと戦績を残す */
  const persist = useCallback(
    async (state: GameState) => {
      const score = state.scores[MY_SEAT] ?? 0;
      try {
        if (score > best) {
          setBest(score);
          await AsyncStorage.setItem(BEST_KEY[mode], String(score));
        }
        if (mode === 'cpu' && state.winner !== null) {
          const won = state.winner === MY_SEAT;
          const next = {
            wins: record.wins + (won ? 1 : 0),
            losses: record.losses + (won ? 0 : 1),
          };
          setRecord(next);
          await AsyncStorage.setItem(WIN_KEY, JSON.stringify(next));
        }
      } catch {
        // 保存に失敗しても対局そのものは成立しているので、黙って続ける
      }
    },
    [best, mode, record]
  );

  /* ---------------------------------------------------------- 決着の見せ方 */

  useEffect(() => {
    const state = stateRef.current;
    if (!state.finished || savedRef.current) return;
    savedRef.current = true;

    void persist(state);

    if (hapticsOn) {
      if (state.loser === MY_SEAT) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      } else if (state.winner === MY_SEAT) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    }

    // 詰みで終わったときは「どのピースが入らなかったか」を見せる時間をとる
    const wait = state.reason === 'stuck' ? CONFIG.STUCK_REVEAL_MS : CONFIG.RESULT_DELAY_MS;
    later(() => setShowResult(true), wait);
  });

  /* ---------------------------------------------------------- CPUの手番 */

  const state = stateRef.current;

  useEffect(() => {
    if (mode !== 'cpu') return;
    const st = stateRef.current;
    if (st.finished || st.current !== CPU_SEAT) return;

    // この手番はもう動かしている
    if (cpuTurnRef.current === st.turnNumber) return;
    cpuTurnRef.current = st.turnNumber;

    setCpuBusy(true);
    const plan = planTurn(st, CPU_SEAT, difficulty);

    if (plan.length === 0) {
      // 置ける手が無い。エンジンが詰みとして処理しているはず
      setCpuBusy(false);
      bump();
      return;
    }

    // 1枚ずつ、間を置いて置く（まとめて置くと何が起きたか分からない）
    let step = 0;
    const playNext = () => {
      const current = stateRef.current;
      if (current.finished || current.current !== CPU_SEAT || step >= plan.length) {
        setCpuBusy(false);
        bump();
        return;
      }
      const move = plan[step++];
      const result = engine.placePiece(current, CPU_SEAT, move.handIndex, move.row, move.col);
      if (result.ok && result.cleared.count > 0) setLastClear(result.cleared);
      bump();

      if (step < plan.length && !current.finished && current.current === CPU_SEAT) {
        later(playNext, thinkDelayMs(difficulty));
      } else {
        setCpuBusy(false);
      }
    };
    later(playNext, thinkDelayMs(difficulty));
  }, [mode, difficulty, state.current, state.turnNumber, state.finished, later]);

  /* ---------------------------------------------------------- 持ち時間 */

  useEffect(() => {
    // ソロは時間制限なし。CPU側の手番も数えない（CPUはすぐ置く）
    if (mode !== 'cpu') { setRemainingMs(null); return; }
    const st = stateRef.current;
    if (st.finished || st.current !== MY_SEAT) { setRemainingMs(null); return; }

    const endsAt = Date.now() + CONFIG.TURN_SECONDS * 1000;
    setRemainingMs(CONFIG.TURN_SECONDS * 1000);

    const id = setInterval(() => {
      const left = endsAt - Date.now();
      if (left <= 0) {
        clearInterval(id);
        setRemainingMs(0);
        const current = stateRef.current;
        if (!current.finished && current.current === MY_SEAT) {
          engine.timeout(current);
          bump();
        }
        return;
      }
      setRemainingMs(left);
    }, 100);

    return () => clearInterval(id);
  }, [mode, state.current, state.turnNumber, state.finished]);

  useEffect(() => clearTimers, [clearTimers]);

  /* ---------------------------------------------------------- 操作 */

  const place = useCallback(
    (handIndex: number, row: number, col: number): PlaceError | null => {
      const st = stateRef.current;
      const result = engine.placePiece(st, MY_SEAT, handIndex, row, col);
      if (!result.ok) return result.error;

      if (result.cleared.count > 0) setLastClear(result.cleared);

      if (hapticsOn) {
        const style =
          result.cleared.count > 1 ? Haptics.ImpactFeedbackStyle.Heavy
          : result.cleared.count > 0 ? Haptics.ImpactFeedbackStyle.Medium
          : Haptics.ImpactFeedbackStyle.Light;
        void Haptics.impactAsync(style).catch(() => {});
      }
      bump();
      return null;
    },
    [hapticsOn]
  );

  const resign = useCallback(() => {
    const st = stateRef.current;
    if (st.finished) return;
    engine.forfeit(st, MY_SEAT, 'resign');
    bump();
  }, []);

  const restart = useCallback(() => {
    clearTimers();
    savedRef.current = false;
    cpuTurnRef.current = null;
    stateRef.current = createState(mode);
    setLastClear(null);
    setCpuBusy(false);
    setShowResult(false);
    setRemainingMs(null);
    bump();
  }, [mode, clearTimers]);

  const myTurn =
    !state.finished && state.current === MY_SEAT && state.alive[MY_SEAT] && !cpuBusy;

  return {
    state,
    mode,
    myTurn,
    cpuBusy,
    remainingMs,
    lastClear,
    revealing: state.finished && !showResult,
    showResult,
    best,
    record,
    place,
    resign,
    restart,
  };
}

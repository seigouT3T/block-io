/**
 * 対局の進行をまとめて受け持つ。
 *
 * エンジンは状態を直接書き換える作りなので、状態は ref で持ち、
 * 描き直しは版番号を進めて知らせる（毎手ごとに盤面を丸ごと複製しない）。
 *
 * ここで面倒を見るのは
 *   ・CPUの手番を1枚ずつ時間を置いて実行する（置くまでのあいだ、そのピースの影を盤面の上で動かして見せる）
 *   ・自分の手番の持ち時間を数える
 *   ・詰んだあと、すぐ結果を出さずに盤面を見せる時間をとる
 *   ・勝敗とレートを残す
 *   ・オンライン対戦では、自分の手を相手に送り、相手の手を受け取って盤面に反映する
 *   ・ひとりで遊ぶモードでは、モードごとの置き方（問題・詰ませ問題・サバイバルなど）を選び、記録を残す
 *
 * オンライン対戦は、2人とも同じ種から同じエンジンを動かし、手だけを送り合う
 * （src/online/protocol.ts）。参加した側はエンジン上の席1になるが、
 * 画面には席を入れ替えた写し（src/online/mirror.ts）を渡すので、
 * 画面から見るといつも「自分は席0」になる。
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

import { refreshBoard, submitRating } from '../gamecenter/gameCenter';
import { CONFIG, type Difficulty } from '../game/config';
import * as engine from '../game/engine';
import type { ClearResult, GameState, PlaceError } from '../game/engine';
import { planTurn, thinkDelayMs } from '../game/ai';
import { createCleanupState, createTrapState, placeInCleanup, placeInTrap } from '../game/challenges';
import { CLEANUP_PUZZLES } from '../game/cleanupPuzzles';
import { dailyPuzzle, dayKey } from '../game/daily';
import { createPuzzleState, placeInPuzzle } from '../game/puzzle';
import { PUZZLES } from '../game/puzzles';
import { createSurvivalState, placeInSurvival, survivedTurns } from '../game/survival';
import { TIME_ATTACK_MS, createTimeAttackState, endTimeAttack } from '../game/timeAttack';
import { TRAP_PUZZLES } from '../game/trapPuzzles';
import { CPU_RATINGS, nextRating } from '../game/rating';
import { randomSeed } from '../game/rng';
import { mirrorState } from '../online/mirror';
import type { OnlineSession } from '../online/session';
import { EMPTY_RECORD, RECORD_KEY, loadRecord, parseRecord, serializeRecord, type GameRecord } from './record';
import { addHistory, type HistoryOpponent } from './matchHistory';
import { addMatchStats } from './matchStats';
import { recordPlay } from './playStreak';
import {
  SURVIVAL_BEST_KEY, TIME_ATTACK_BEST_KEY, addCleared, addDailyCleared, submitBest, type SoloScore,
} from './soloRecords';
import { useAccount } from './useAccount';

/**
 * cpu・online は対戦。それ以外はひとりで遊ぶモード
 *   puzzle … 問題（決まった盤面と3つのピースを置き切ればクリア。src/game/puzzle.ts）
 *   daily … 今日の1問（決まりは問題と同じ。src/game/daily.ts）
 *   trap … 詰ませ問題 / cleanup … 盤面おそうじ（src/game/challenges.ts）
 *   survival … せり上がりサバイバル（src/game/survival.ts）
 *   timeAttack … 3分チャレンジ（src/game/timeAttack.ts）
 */
export type GameMode = 'cpu' | 'online' | 'puzzle' | 'daily' | 'trap' | 'cleanup' | 'survival' | 'timeAttack';

/** 対戦の持ち時間もCPUも無い、ひとりで遊ぶモードか */
export function isSoloMode(mode: GameMode): boolean {
  return mode !== 'cpu' && mode !== 'online';
}

/** 決まった盤面と手札を置き切って終わる、問題の形のモードか */
export function isPuzzleMode(mode: GameMode): boolean {
  return mode === 'puzzle' || mode === 'daily' || mode === 'trap' || mode === 'cleanup';
}

/**
 * 画面から見た席。自分はいつも席0、相手（CPU・オンラインの相手）は席1。
 * オンラインでエンジン上の席が逆になるときは、useGame が入れ替えて渡す。
 */
export const MY_SEAT = 0;
export const CPU_SEAT = 1;

/** 消えたラインと、そのラインをそろえた人（画面上の席。0 = 自分、1 = 相手） */
export type ClearEvent = ClearResult & { by: number };

/**
 * 相手の持ち時間が尽きてからこれだけ待っても知らせが無ければ、相手は切断したとみなす。
 * 相手の時間切れは相手の端末が知らせてくるので、こちらは余裕を足して待つ
 */
const OPPONENT_GRACE_MS = 8000;

/*
 * 決着してから結果を出すまで。試合終了の演出（盤面のブロックを全部消す）をはさむ。
 * Web版の CONFIG.STUCK_REVEAL_MS / RESULT_DELAY_MS の代わりにアプリだけで使う
 * （Web版には演出が無いので、そちらの待ち時間は変えない）。
 */
/** 決着から演出を始めるまで（最後のピースが落ちきるのを待つ） */
const END_FX_AFTER_MS = 400;
/** 詰みのときは、どのピースが入らなかったかを先に見せる */
const END_FX_AFTER_STUCK_MS = 1500;
/** 演出が終わってから結果を出すまで */
const RESULT_AFTER_FX_MS = 250;
/** 演出の終わりが届かなくても、この時間で結果を出す（演出は3.6秒） */
const END_FX_TIMEOUT_MS = 5800;

export type { GameRecord } from './record';

/** この対局でのレートの増減（対戦のときだけ） */
/** 結果の画面に出す、1局の記録 */
export interface MatchSummary {
  matchMs: number;
  turns: number;
  /** 自分が置いたタイル（マス）の数 */
  tiles: number;
  /** この対局のあとの連勝（負けたら 0） */
  streak: number;
}

export interface RatingChange {
  before: number;
  after: number;
}

export interface UseGameResult {
  state: GameState;
  mode: GameMode;
  /** 自分の手番で、まだ置けるとき */
  myTurn: boolean;
  /** CPUが考えている・置いている間 */
  cpuBusy: boolean;
  /**
   * いま手番の人の持ち時間の残り（ミリ秒）。チェスと同じで、手番の人の時計だけが減る。
   * ソロと決着後は null
   */
  remainingMs: number | null;
  /** 直前に消えたライン（演出用） */
  lastClear: ClearEvent | null;
  /** 決着したが、まだ結果を出していない間 */
  revealing: boolean;
  /** 試合終了の演出（盤面のブロックを全部消す）を流す。流し終えたら endFxDone を呼ぶ */
  ending: boolean;
  endFxDone: () => void;
  /** 結果を出してよい状態 */
  showResult: boolean;
  record: GameRecord;
  /** この対局でレートがどう変わったか。対戦で決着したときだけ（保存が済むまでは null） */
  ratingChange: RatingChange | null;
  /** 対戦の記録（試合時間・ターン数・自分が置いたタイルの数・連勝）。対戦で決着して、保存が済んでから（それまでは null） */
  matchSummary: MatchSummary | null;
  /** 3分チャレンジで、ここまでに消したブロックの数 */
  score: number;
  /** サバイバルと3分チャレンジの記録。終わって保存が済んでから（それまでは null） */
  soloScore: SoloScore | null;
  /** 置けなかったときは理由のコードを返す（文言は src/i18n で作る） */
  place: (handIndex: number, row: number, col: number) => PlaceError | null;
  /**
   * オンライン対戦で、いまドラッグしているピースと置こうとしているマスを相手に知らせる（離したら null）。
   * マスが変わったときだけ、間引いて送る。届かなくてもよい送り方なので、置いた手は遅れない
   */
  shareDrag: (drag: { handIndex: number; row: number; col: number } | null) => void;
  /** 相手がいまドラッグしているピースとマス（相手の手番のときだけ。オンラインは相手から届いた位置、CPU は置くまでの見せかけの動き） */
  opponentDrag: { handIndex: number; row: number; col: number } | null;
  resign: () => void;
  restart: () => void;
}

/** 対局のはじめの持ち時間。席0と席1に同じだけ渡す */
function newClocks(): number[] {
  return [CONFIG.CLOCK_SECONDS * 1000, CONFIG.CLOCK_SECONDS * 1000];
}

function createState(mode: GameMode, session: OnlineSession | null, puzzleIndex: number, day: Date): GameState {
  switch (mode) {
    case 'puzzle': return createPuzzleState(PUZZLES[puzzleIndex] ?? PUZZLES[0]);
    case 'daily': return createPuzzleState(dailyPuzzle(day));
    case 'trap': return createTrapState(TRAP_PUZZLES[puzzleIndex] ?? TRAP_PUZZLES[0]);
    case 'cleanup': return createCleanupState(CLEANUP_PUZZLES[puzzleIndex] ?? CLEANUP_PUZZLES[0]);
    case 'survival': return createSurvivalState(randomSeed());
    case 'timeAttack': return createTimeAttackState(randomSeed());
    default: break;
  }
  // オンラインは相手と同じ種から始める
  const seed = mode === 'online' && session ? session.seed : randomSeed();
  return engine.createGame({ seed, playerCount: 2, handSize: CONFIG.HAND_SIZE });
}

export function useGame(
  mode: GameMode,
  difficulty: Difficulty,
  hapticsOn = true,
  session: OnlineSession | null = null,
  /** 問題・詰ませ問題・盤面おそうじのとき、何問目か（0始まり） */
  puzzleIndex = 0,
  /** 対戦で、レートと戦績を動かすか（フリーマッチ・フレンドマッチでは動かさない） */
  rated = true
): UseGameResult {
  const online = mode === 'online' && session !== null;
  // エンジン上の自分と相手の席。オンラインで参加した側だけ逆になる
  const me = online ? session.mySeat : MY_SEAT;
  const opp = online ? 1 - session.mySeat : CPU_SEAT;

  // 今日の1問は、画面を開いた日の問題（日付をまたいで遊んでも問題が変わらないように固定する）
  const dayRef = useRef(new Date());
  const stateRef = useRef<GameState>(createState(mode, session, puzzleIndex, dayRef.current));
  const [version, bump] = useReducer((n: number) => n + 1, 0);

  const [lastClear, setLastClear] = useState<ClearEvent | null>(null);
  const [cpuBusy, setCpuBusy] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [ending, setEnding] = useState(false);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [record, setRecord] = useState<GameRecord>(EMPTY_RECORD);
  const account = useAccount();
  const signedIn = account.status === 'signedIn';
  const { reportResult } = account;
  const [ratingChange, setRatingChange] = useState<RatingChange | null>(null);
  const [score, setScore] = useState(0);
  const [opponentDrag, setOpponentDrag] = useState<{ handIndex: number; row: number; col: number } | null>(null);
  // 送ったドラッグの位置（同じマスは送り直さない）と通し番号、間引きのための時刻
  const dragSent = useRef<{ key: string; seq: number; at: number; pending: ReturnType<typeof setTimeout> | null }>({
    key: '', seq: 0, at: 0, pending: null,
  });
  const scoreRef = useRef(0);
  const [soloScore, setSoloScore] = useState<SoloScore | null>(null);
  // 対局の始まった時刻（3分チャレンジの時間と、対戦の試合時間に使う）。打ち直すたびに数え直す
  const startedAtRef = useRef(Date.now());
  // 対戦で、自分のターンが何回来たか（平均ターン時間に使う）
  const myTurnsRef = useRef(0);
  // 自分が置いたタイル（マス）の数（結果の画面に出す）
  const myTilesRef = useRef(0);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);
  const [epoch, nextEpoch] = useReducer((n: number) => n + 1, 0);

  // 片付けるべきタイマーをまとめて覚えておく
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // 席ごとの持ち時間の残り（ミリ秒）。手番が終わるたびに使ったぶんを引く
  const clocks = useRef<number[]>(newClocks());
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
        const raw = await AsyncStorage.getItem(RECORD_KEY);
        if (!alive) return;
        setRecord(parseRecord(raw));
      } catch {
        // 保存が読めなくても遊べるようにする（初回起動や保存が消されたとき）
      }
    })();
    return () => { alive = false; };
  }, [mode]);

  /** 決着したときに、戦績を残す */
  const persist = useCallback(
    async (state: GameState) => {
      try {
        // 問題の形のモードは、解けたらその番号（今日の1問はその日）を残すだけ
        if (mode === 'puzzle' || mode === 'trap' || mode === 'cleanup') {
          if (state.winner === me) await addCleared(mode, puzzleIndex);
          return;
        }
        if (mode === 'daily') {
          if (state.winner === me) await addDailyCleared(dayKey(dayRef.current));
          return;
        }
        if (mode === 'survival') {
          setSoloScore(await submitBest(SURVIVAL_BEST_KEY, survivedTurns(state)));
          return;
        }
        if (mode === 'timeAttack') {
          setSoloScore(await submitBest(TIME_ATTACK_BEST_KEY, scoreRef.current));
          return;
        }
        if (isSoloMode(mode) || state.winner === null) return;
        const won = state.winner === me;
        // 対戦履歴に残す相手（CPU は強さ、オンラインは相手が送ってきた名前・アイコン・レート）
        const opponent: HistoryOpponent = online
          ? {
              kind: 'online',
              name: session.opponentProfile?.n,
              avatar: session.opponentProfile?.a,
              rating: session.opponentRating,
            }
          : { kind: 'cpu', level: difficulty };
        const history = { at: new Date().toISOString(), won, reason: state.reason, turns: state.turnNumber, opponent };
        // 通算の成績（試合数・勝率・平均ターン時間・平均試合時間・最大連勝）。レートが動かない対戦も数える
        const matchMs = Date.now() - startedAtRef.current;
        const stats = await addMatchStats({
          won,
          matchMs,
          myTurns: myTurnsRef.current,
          myTurnMs: Math.max(0, CONFIG.CLOCK_SECONDS * 1000 - clocks.current[me]),
        });
        setMatchSummary({ matchMs, turns: state.turnNumber, tiles: myTilesRef.current, streak: stats.streak });
        // レートが動かない対戦（フリーマッチ・フレンドマッチ）は、履歴だけ残す
        if (!rated) {
          await addHistory(history);
          return;
        }
        // 画面を開いたときに読んだ値ではなく、保存されている最新の値から足す
        const current = await loadRecord();
        // CPU のレートは強さで決まる（自分のレートに合わせて選んだ強さ。App.tsx）
        const theirs = online ? session.opponentRating : CPU_RATINGS[difficulty];
        const next: GameRecord = {
          wins: current.wins + (won ? 1 : 0),
          losses: current.losses + (won ? 0 : 1),
          rating: nextRating(current.rating, theirs, won),
        };
        setRecord(next);
        await AsyncStorage.setItem(RECORD_KEY, serializeRecord(next));
        // ログインしていれば、レートはアカウント（サーバー）のものを動かして出す。
        // 端末の記録も残しておく（ログアウトしたときに使う）
        const change = signedIn ? await reportResult(won, theirs) : { before: current.rating, after: next.rating };
        setRatingChange(change);
        // Game Center のランキングにも送る（サインインしていなければ何もしない）
        if (change) { void submitRating(change.after).then(refreshBoard); }
        await addHistory(change ? { ...history, rating: change } : history);
      } catch {
        // 保存に失敗しても対局そのものは成立しているので、黙って続ける
      }
    },
    [mode, me, puzzleIndex, online, session, signedIn, reportResult, difficulty, rated]
  );

  /* ---------------------------------------------------------- 決着の見せ方 */

  useEffect(() => {
    const state = stateRef.current;
    if (!state.finished || savedRef.current) return;
    savedRef.current = true;

    void persist(state);
    // どのモードでも、1局終えたらその日を連続プレイの1日として数える
    void recordPlay();

    if (hapticsOn) {
      if (state.loser === me) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      } else if (state.winner === me) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    }

    // 試合終了の演出（盤面を全部消す）を流してから結果を出す。
    // 詰みで終わったときは「どのピースが入らなかったか」を見せる時間を先にとる
    // （置けなかった手札は演出のあいだも赤く残る）
    const wait = state.reason === 'stuck' ? END_FX_AFTER_STUCK_MS : END_FX_AFTER_MS;
    later(() => setEnding(true), wait);
    // 盤面の描画が止まっていて演出の終わりが届かなくても、結果は必ず出す
    later(() => setShowResult(true), wait + END_FX_TIMEOUT_MS);
  });

  const endFxDone = useCallback(() => {
    later(() => setShowResult(true), RESULT_AFTER_FX_MS);
  }, [later]);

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

    // 置くまでのあいだ、そのピースの影を盤面の上で動かして、CPU がピースを動かしているように見せる。
    // 手札に近い上の方から、少し寄り道しながら置く場所へ近づき、少しとどまってから置く（見た目だけ。置く手は変わらない）
    const glide = (move: (typeof plan)[number], total: number) => {
      const item = stateRef.current.hand[move.handIndex];
      if (!item) return;
      const maxRow = engine.SIZE - item.height;
      const maxCol = engine.SIZE - item.width;
      const clampCell = (r: number, c: number) => ({
        row: Math.max(0, Math.min(maxRow, Math.round(r))),
        col: Math.max(0, Math.min(maxCol, Math.round(c))),
      });
      const start = clampCell(0, Math.random() * maxCol);
      const detour = clampCell(
        (start.row + move.row) / 2 + (Math.random() - 0.5) * 3,
        (start.col + move.col) / 2 + (Math.random() - 0.5) * 4
      );
      // 通るマス：出発 → 寄り道 → 置く場所（1マスずつ）
      const path: { row: number; col: number }[] = [];
      const walk = (from: { row: number; col: number }, to: { row: number; col: number }) => {
        const n = Math.max(Math.abs(to.row - from.row), Math.abs(to.col - from.col), 1);
        for (let i = 1; i <= n; i++) {
          path.push(clampCell(from.row + ((to.row - from.row) * i) / n, from.col + ((to.col - from.col) * i) / n));
        }
      };
      path.push(start);
      walk(start, detour);
      walk(detour, { row: move.row, col: move.col });
      // 最後は置く場所を何回か重ねて、しっかりそこへ落ち着かせる（なめらかさは盤面の側のばねで出す）
      path.push({ row: move.row, col: move.col }, { row: move.row, col: move.col });
      // 最初の少しは考えている間（影を出さない）、最後の少しは置く場所でとどまる
      const begin = total * 0.15;
      const arrive = total * 0.7;
      const stepMs = (arrive - begin) / Math.max(1, path.length - 1);
      path.forEach((cell, i) => {
        later(() => {
          const now = stateRef.current;
          if (now.finished || now.current !== CPU_SEAT) return;
          setOpponentDrag({ handIndex: move.handIndex, row: cell.row, col: cell.col });
        }, begin + stepMs * i);
      });
    };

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
      setOpponentDrag(null);
      const result = engine.placePiece(current, CPU_SEAT, move.handIndex, move.row, move.col);
      if (result.ok && result.cleared.count > 0) setLastClear({ ...result.cleared, by: CPU_SEAT });
      bump();

      if (step < plan.length && !current.finished && current.current === CPU_SEAT) {
        glide(plan[step], thinkDelayMs(difficulty));
        later(playNext, thinkDelayMs(difficulty));
      } else {
        setCpuBusy(false);
      }
    };
    glide(plan[0], thinkDelayMs(difficulty));
    later(playNext, thinkDelayMs(difficulty));
  }, [mode, difficulty, state.current, state.turnNumber, state.finished, later]);

  /* ---------------------------------------------------------- 3分チャレンジの時間 */

  useEffect(() => {
    if (mode !== 'timeAttack') return;
    if (stateRef.current.finished) return;
    const startedAt = startedAtRef.current;
    const tick = () => {
      const left = Math.max(0, TIME_ATTACK_MS - (Date.now() - startedAt));
      setRemainingMs(left);
      return left;
    };
    tick();
    const id = setInterval(() => {
      const current = stateRef.current;
      if (current.finished) { clearInterval(id); return; }
      if (tick() > 0) return;
      clearInterval(id);
      endTimeAttack(current);
      bump();
    }, 100);
    return () => clearInterval(id);
  }, [mode, epoch, state.finished]);

  /* ---------------------------------------------------------- 持ち時間（チェス方式） */

  useEffect(() => {
    // ソロは持ち時間なし（3分チャレンジの時間は上で数える）
    if (isSoloMode(mode)) { if (mode !== 'timeAttack') setRemainingMs(null); return; }
    const st = stateRef.current;
    if (st.finished) { setRemainingMs(null); return; }

    // 手番の人の時計だけを動かす。手番が変わったら（この effect の片付けで）使ったぶんを引く
    const seat = st.current;
    const startedAt = Date.now();
    if (seat === me) myTurnsRef.current += 1;
    const bank = clocks.current[seat];
    setRemainingMs(bank);

    // 相手の時間切れは相手の端末が数えて知らせてくる。こちらは余裕を足して待ち、
    // それでも知らせが無ければ相手が落ちたとみなす
    const isRemote = online && seat === opp;
    const deadline = bank + (isRemote ? OPPONENT_GRACE_MS : 0);

    const id = setInterval(() => {
      const used = Date.now() - startedAt;
      setRemainingMs(Math.max(0, bank - used));
      if (used < deadline) return;

      clearInterval(id);
      const current = stateRef.current;
      if (current.finished || current.current !== seat) return;
      if (isRemote) {
        engine.forfeit(current, opp, 'disconnect');
      } else {
        const turn = current.turnNumber;
        engine.timeout(current);
        if (online) session.send({ t: 'timeout', n: turn });
      }
      bump();
    }, 100);

    return () => {
      clearInterval(id);
      clocks.current[seat] = Math.max(0, bank - (Date.now() - startedAt));
    };
  }, [mode, me, opp, online, session, state.current, state.turnNumber, state.finished]);

  /* ---------------------------------------------------------- オンラインの相手 */

  useEffect(() => {
    if (!online) return;
    const off = session.subscribe((event) => {
      const st = stateRef.current;
      if (st.finished) return;

      if (event.type === 'disconnected') {
        engine.forfeit(st, opp, 'disconnect');
        bump();
        return;
      }

      const message = event.message;
      switch (message.t) {
        case 'drag': {
          // 相手の手番の、いまの手番番号のものだけ見せる（古いものは session が捨てている）
          if (message.n === st.turnNumber && st.current === opp) {
            setOpponentDrag(message.h < 0 ? null : { handIndex: message.h, row: message.r, col: message.c });
          }
          return;
        }
        case 'move': {
          setOpponentDrag(null);
          // 手番の番号が合わない・置けない手は、相手と盤面がずれている。
          // 続けても正しい対局にならないので、相手の切断として打ち切る
          const result =
            message.n === st.turnNumber
              ? engine.placePiece(st, opp, message.h, message.r, message.c)
              : null;
          if (!result || !result.ok) {
            engine.forfeit(st, opp, 'disconnect');
          } else if (result.cleared.count > 0) {
            setLastClear({ ...result.cleared, by: CPU_SEAT });
          }
          break;
        }
        case 'timeout':
          if (st.current === opp && message.n === st.turnNumber) engine.timeout(st);
          break;
        case 'resign':
          engine.forfeit(st, opp, 'resign');
          break;
      }
      bump();
    });
    return off;
  }, [online, session, opp]);

  // 部屋を出る（session.close）のは App 側。対局画面を閉じたときに1回だけ呼ぶ
  // （ここの片付けで閉じると、開発時に effect が2回走ったときに対局中の接続が切れる）

  useEffect(() => clearTimers, [clearTimers]);

  /* ---------------------------------------------------------- 操作 */

  const place = useCallback(
    (handIndex: number, row: number, col: number): PlaceError | null => {
      const st = stateRef.current;
      const turn = st.turnNumber;
      // 置く前に、何マスのピースかを控える（置くと手札から消えるため）
      const cells = st.hand[handIndex]?.cells.length ?? 0;
      const result = placeFor(mode, st, me, puzzleIndex, handIndex, row, col);
      if (!result.ok) return result.error;
      myTilesRef.current += cells;
      if (mode === 'timeAttack' && result.cleared.count > 0) {
        scoreRef.current += result.cleared.cells.length;
        setScore(scoreRef.current);
      }
      if (online) session.send({ t: 'move', n: turn, h: handIndex, r: row, c: col });

      if (result.cleared.count > 0) setLastClear({ ...result.cleared, by: MY_SEAT });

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
    [hapticsOn, me, mode, online, session, puzzleIndex]
  );

  /** ドラッグの位置を相手に送る（マスが変わったときだけ。1秒に10回まで。最後の位置は必ず送る） */
  const shareDrag = useCallback(
    (drag: { handIndex: number; row: number; col: number } | null) => {
      if (!online || !session.canSendLatest) return;
      const st = stateRef.current;
      if (st.finished || st.current !== me) return;
      const key = drag ? `${drag.handIndex}:${drag.row}:${drag.col}` : 'none';
      const sent = dragSent.current;
      if (key === sent.key) return;
      const fire = () => {
        sent.pending = null;
        sent.key = key;
        sent.at = Date.now();
        sent.seq += 1;
        session.sendLatest({
          t: 'drag', n: stateRef.current.turnNumber, s: sent.seq,
          h: drag ? drag.handIndex : -1, r: drag ? drag.row : 0, c: drag ? drag.col : 0,
        });
      };
      if (sent.pending) clearTimeout(sent.pending);
      const wait = 100 - (Date.now() - sent.at);
      if (wait <= 0) fire();
      else sent.pending = setTimeout(fire, wait);
    },
    [online, session, me]
  );

  // 手番が変わったら、相手のドラッグの影は消す
  useEffect(() => { setOpponentDrag(null); }, [state.turnNumber, state.finished]);

  const resign = useCallback(() => {
    const st = stateRef.current;
    if (st.finished) return;
    engine.forfeit(st, me, 'resign');
    if (online) session.send({ t: 'resign' });
    bump();
  }, [me, online, session]);

  const restart = useCallback(() => {
    clearTimers();
    savedRef.current = false;
    cpuTurnRef.current = null;
    clocks.current = newClocks();
    // オンラインは同じ相手と打ち直せない（呼び出し側がマッチングからやり直す）
    if (mode === 'online') return;
    stateRef.current = createState(mode, session, puzzleIndex, dayRef.current);
    scoreRef.current = 0;
    myTurnsRef.current = 0;
    myTilesRef.current = 0;
    setMatchSummary(null);
    setScore(0);
    setSoloScore(null);
    startedAtRef.current = Date.now();
    nextEpoch();
    setLastClear(null);
    setCpuBusy(false);
    setShowResult(false);
    setEnding(false);
    setRatingChange(null);
    setRemainingMs(null);
    bump();
  }, [mode, session, puzzleIndex, clearTimers]);

  const myTurn =
    !state.finished && state.current === me && state.alive[me] && !cpuBusy;

  // 画面に渡す状態。エンジン上の席が逆のときだけ、入れ替えた写しを作る
  // （version は盤面が進むたびに上がる。エンジンは状態を書き換えで進めるので、参照では変化が分からない）
  const view = useMemo(
    () => (me === MY_SEAT ? state : mirrorState(state)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, me, version]
  );

  return {
    state: view,
    mode,
    myTurn,
    cpuBusy,
    remainingMs,
    lastClear,
    revealing: state.finished && !showResult,
    ending,
    endFxDone,
    showResult,
    record,
    ratingChange,
    matchSummary,
    score,
    soloScore,
    place,
    shareDrag,
    opponentDrag,
    resign,
    restart,
  };
}

/** モードごとの置き方 */
function placeFor(
  mode: GameMode, st: GameState, me: number, puzzleIndex: number, handIndex: number, row: number, col: number
): engine.PlaceResult {
  switch (mode) {
    case 'puzzle':
    case 'daily':
      return placeInPuzzle(st, handIndex, row, col);
    case 'trap':
      return placeInTrap(st, TRAP_PUZZLES[puzzleIndex] ?? TRAP_PUZZLES[0], handIndex, row, col);
    case 'cleanup':
      return placeInCleanup(st, handIndex, row, col);
    case 'survival':
      return placeInSurvival(st, handIndex, row, col);
    default:
      return engine.placePiece(st, me, handIndex, row, col);
  }
}

/**
 * 対局画面。
 *
 * 盤面は2人で共有していて、置いたブロックは色で誰のものか分かる。
 * 負けるのは「配られた手札をどこにも置けなくなったとき」。
 *
 * 画面に出すものは意図的に絞ってある。盤面・手札・手番が分かれば遊べるので、
 * 見出し・説明文・下のボタンは置いていない。
 *   ・手番は「盤面のふちの色」と1行の短い文で示す
 *   ・持ち時間は画面最上部の細い線と、右上の数字だけ
 *   ・対戦では、持ち時間の左に「自分 VS 相手」のアイコンと名前を小さく出す
 *   ・降参は、対戦では相手の手札の右横。ひとりで遊ぶモードでは右下
 *   ・手札は自分のものを盤面の下、相手のものを盤面の上に小さく出す。
 *     手番でない側には次の手番に配られる手札を見せ、薄くして区別する。
 *     その次に配られる手札（2つ先）は出さない
 *   ・ひとりで遊ぶモードも同じ画面を使う。上の1行に問題の番号・生き残った手番・消した数を出し、
 *     詰ませ問題では相手の手札の場所に「詰ませたい相手の手札」を出す。3分チャレンジの残り時間は対戦の持ち時間と同じ線と数字
 *
 * ここが受け持つのは、指の位置をマスに直して仮表示を出すところと、
 * 離した場所が置ける場所ならエンジンに伝えるところ。
 * 正しさの判定はエンジン側が持つ。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Animated,
  Easing,
  PixelRatio,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CONFIG, type Difficulty } from '../game/config';
import { canPlace, type EndReason, type HandItem } from '../game/engine';
import { CLEANUP_PUZZLES } from '../game/cleanupPuzzles';
import { clearsIfPlaced } from '../game/hint';
import { peekNextHands } from '../game/peek';
import { pieceByName } from '../game/puzzle';
import { PUZZLES } from '../game/puzzles';
import { PIECES } from '../game/pieces';
import { turnsUntilRise } from '../game/survival';
import { TIME_ATTACK_MS } from '../game/timeAttack';
import { TRAP_PUZZLES } from '../game/trapPuzzles';
import { CPU_SEAT, MY_SEAT, isPuzzleMode, useGame, type GameMode } from '../hooks/useGame';
import type { SoloScore } from '../hooks/soloRecords';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../i18n';
import type { OnlineSession } from '../online/session';
import { AdSlot } from '../ui/AdSlot';
import { Board, type BoardPreview, type BoardRect } from '../ui/Board';
import type { WinBurst as WinBurstInfo } from '../ui/endFx';
import { WinBurst } from '../ui/WinBurst';
import { amplifiedPoint, boardTargetFor, ghostPosition, previewCells } from '../ui/dragMath';
import { Hand, type Grab } from '../ui/Hand';
import { PieceView } from '../ui/PieceView';
import { VersusResult } from './VersusResult';
import { myCard, opponentCard, type PlayerCard } from './players';
import { useProfile } from '../hooks/useProfile';
import { useFriends } from '../hooks/useFriends';
import { Avatar } from '../ui/Avatar';
import { OpponentMenu } from '../ui/OpponentSheets';
import { CELL_GAP, COLORS, RADIUS, SPACING, readableOn, seatColor, seatTextColor, tintedBg, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from '../ui/theme';

/** 上段の「自分 VS 相手」のアイコンの大きさ */
const VS_AVATAR = 40;

/** 対戦で、相手の手札の右に取る幅（降参を置く） */
const THEIR_SIDE = 76;

/** 相手に送るドラッグの位置で「盤面の外」を表す印 */
const OFF_BOARD = -8;

/** 指の少し上にピースを出す。そうしないと置きたいマスが指で隠れる */
const DRAG_LIFT = 64;

interface Props {
  mode: GameMode;
  difficulty: Difficulty;
  /** オンライン対戦のときだけ。マッチした相手とのやり取り */
  session?: OnlineSession | null;
  /** 「もう一度」。渡さなければ同じモードでその場で打ち直す */
  onAgain?: () => void;
  /** 問題・詰ませ問題・盤面おそうじのとき、何問目か（0始まり） */
  puzzleIndex?: number;
  /** 対戦で、レートと戦績を動かすか（フリーマッチ・フレンドマッチでは false） */
  rated?: boolean;
  /** 問題をクリアしたあとの「次の問題」。最後の問題では渡さない */
  onNextPuzzle?: () => void;
  onExit: () => void;
}

interface DragState {
  handIndex: number;
  grab: Grab;
  /** 掴んだときの指の位置（感度の倍率は、ここからの動きにかける） */
  start: { x: number; y: number };
  /** ピースがあるものとして扱う位置（指の動きに感度の倍率をかけたもの） */
  page: { x: number; y: number };
  target: { row: number; col: number } | null;
  valid: boolean;
}

/** 残りがこれを切ったら、線と数字を赤くする */
const URGENT_MS = 30_000;

/** 持ち時間を「4:05」の形にする（言語によらず同じ書き方なので i18n には置かない） */
function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function GameScreen({
  mode, difficulty, session = null, onAgain, puzzleIndex = 0, rated = true, onNextPuzzle, onExit,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { t } = useI18n();
  const { haptics, dragGain } = useSettings();
  const game = useGame(mode, difficulty, haptics, session, puzzleIndex, rated);
  const { profile } = useProfile();
  // 上の「VS」の相手。押すと吹き出し（フレンド申請・プロフィール・チャット）
  const [opponentMenuAt, setOpponentMenuAt] = useState<{ x: number; y: number } | null>(null);
  const { preview: friendsPreview } = useFriends();
  const opponentCardView = useMemo(() => {
    const card = opponentCard(mode === 'cpu' ? difficulty : null, session, t);
    // 開発中の見本（サーバーが無いとき）だけ、CPU にもフレンドコードを持たせて「フレンド申請」を試せるようにする
    return __DEV__ && friendsPreview && mode === 'cpu' ? { ...card, code: 'CPUPREV2' } : card;
  }, [mode, difficulty, session, t, friendsPreview]);
  const { state } = game;

  const boardRect = useRef<BoardRect | null>(null);
  // 勝ったときの、盤面の外まで飛ぶブロック（試合終了の演出のあいだだけ）
  const [winBurst, setWinBurst] = useState<WinBurstInfo | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  // 離した瞬間の値を、描画の更新関数の外から読むために持つ。
  // setDrag の更新関数の中で置く処理を呼ぶと、Reactが更新関数を
  // 2回実行する場面で二重に置かれてしまう。
  const dragRef = useRef<DragState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ------------------------------------------------ 大きさを画面に合わせる */

  const boardSize = Math.min(width - SPACING.lg * 2, height * 0.46);
  // 手札は3枠。いちばん大きいピースが4マスなので、その幅で割り当てる
  const handCellSize = Math.max(
    12,
    Math.min(26, Math.floor((width - SPACING.lg * 2 - SPACING.sm * 2) / 3 / 4) - CELL_GAP)
  );

  // 相手の手札は小さく見せる（触れないので、形が分かれば足りる）。
  // 対戦では右に降参の幅（THEIR_SIDE）を取るので、残りの幅に3枠が収まる大きさにする
  const theirRoom = (width - SPACING.lg * 2 - THEIR_SIDE - SPACING.sm * 2) / 3;
  const theirCellSize = Math.max(8, Math.min(Math.round(handCellSize * 0.6), Math.floor((theirRoom - 3 * CELL_GAP) / 4)));

  /* ------------------------------------------------ 案内表示 */

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 1600);
  }, []);

  /* ------------------------------------------------ ドラッグ */

  // オンライン対戦で、ドラッグしている位置を相手に知らせる（マスが変わったときだけ送る。useGame の shareDrag）
  const shareDragRef = useRef(game.shareDrag);
  shareDragRef.current = game.shareDrag;
  const putDrag = useCallback((next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
    shareDragRef.current(
      next
        // 盤面の外にいるときは、掴んでいることだけ知らせる（マスは盤面の外の印）
        ? { handIndex: next.handIndex, row: next.target ? next.target.row : OFF_BOARD, col: next.target ? next.target.col : OFF_BOARD }
        : null
    );
  }, []);

  // 相手がいまドラッグしているピースの影（相手の色で薄く、盤面の上に出す）
  const opponentGhost: BoardPreview | null = useMemo(() => {
    const d = game.opponentDrag;
    if (!d || d.row === OFF_BOARD || state.current !== CPU_SEAT) return null;
    const item = state.hand[d.handIndex];
    if (!item || item.used) return null;
    return { cells: previewCells(item.cells, { row: d.row, col: d.col }), valid: true };
  }, [game.opponentDrag, state]);

  /** 指の位置から、ピースの左上が来るマスを求める（計算は ui/dragMath 側） */
  const targetFor = useCallback((page: { x: number; y: number }, grab: Grab) => {
    const rect = boardRect.current;
    if (!rect) return null;
    return boardTargetFor(page, grab, rect, DRAG_LIFT);
  }, []);

  const onDragStart = useCallback(
    (handIndex: number, grab: Grab, page: { x: number; y: number }) => {
      const item = state.hand[handIndex];
      if (!item || item.used) return;
      const target = targetFor(page, grab);
      const piece = PIECES[item.pieceId];
      putDrag({
        handIndex,
        grab,
        start: page,
        page,
        target,
        valid: target ? canPlace(state.board, piece, target.row, target.col) : false,
      });
    },
    [state, targetFor, putDrag]
  );

  const onDragMove = useCallback(
    (finger: { x: number; y: number }) => {
      const prev = dragRef.current;
      if (!prev) return;
      const item = state.hand[prev.handIndex];
      if (!item) return;
      // 感度：指が動いた量を倍にして、ピースを動かす（指を少し動かすだけで盤面に届く）
      const moved = amplifiedPoint(prev.start, finger, dragGain);
      const target = targetFor(moved, prev.grab);
      const piece = PIECES[item.pieceId];
      putDrag({
        ...prev,
        page: moved,
        target,
        valid: target ? canPlace(state.board, piece, target.row, target.col) : false,
      });
    },
    [state, targetFor, putDrag, dragGain]
  );

  const onDragEnd = useCallback(() => {
    const released = dragRef.current;
    putDrag(null);
    if (!released || !released.target || !released.valid) return;

    const error = game.place(released.handIndex, released.target.row, released.target.col);
    if (error) showToast(t.error[error]);
  }, [game, showToast, putDrag, t]);

  /* ------------------------------------------------ 降参 */

  // 対局中の「もどる」は置かず、抜けるときは右下の「降参」から。
  // 降参したら結果を出し、そこの「メニューへ」で戻る
  const handleSurrender = useCallback(() => {
    if (state.finished) return;
    Alert.alert(
      t.game.surrenderTitle,
      isPuzzleMode(mode) ? t.puzzles.surrenderBody
        : mode === 'survival' || mode === 'timeAttack' ? t.challenge.surrenderBodyScore
        : t.game.surrenderBodyVersus,
      [
        { text: t.common.cancel, style: 'cancel' },
        { text: t.game.surrender, style: 'destructive', onPress: () => game.resign() },
      ]
    );
  }, [mode, state.finished, game, t]);

  /* ------------------------------------------------ 仮表示 */

  const preview: BoardPreview | null = useMemo(() => {
    if (!drag || !drag.target) return null;
    const item = state.hand[drag.handIndex];
    if (!item) return null;
    const cells = previewCells(item.cells, drag.target);
    // 置ける場所なら、置いたら消えるブロックを先に知らせる（白く光らせる）
    const clears = drag.valid ? clearsIfPlaced(state.board, cells, state.clearRun) : undefined;
    return { cells, valid: drag.valid, clears };
  }, [drag, state]);

  /* ------------------------------------------------ 2人の手札 */

  // エンジンは手札を作り直さずに「置いた」印だけ書き換えるので、
  // そのままだと Hand（memo）が描き直されない。印が変わったら新しい配列にする
  const usedKey = state.hand.map((h) => (h.used ? 1 : 0)).join('');
  const currentHand = useMemo(() => [...state.hand], [state.hand, usedKey]);

  // これから配られる手札。自分の分を2つ先まで拾えるよう、人数の2倍の手番ぶん読む。
  // state は書き換えで進むので、配った枚数と手番の位置を目印に計算し直す
  const upcoming = useMemo(
    () => peekNextHands(state, state.playerCount * 2),
    [state.seed, state.drawCount, state.turnIndex, state.finished, state.alive.join()]
  );
  const upcomingOf = (seat: number) => upcoming.filter((u) => u.seat === seat).map((u) => u.hand);

  /** 大きく出す手札。手番の人は今の手札、そうでなければ次に配られる手札 */
  const handOf = (seat: number): HandItem[] => {
    if (seat === state.current) return currentHand;
    return upcomingOf(seat)[0] ?? NO_HAND;
  };
  const stuckOf = (seat: number) =>
    seat === state.current && (game.revealing || state.finished) ? state.stuckHand : [];

  /* ------------------------------------------------ 表示用の値 */

  const versus = mode === 'cpu' || mode === 'online';
  const puzzle = isPuzzleMode(mode);
  const timed = versus || mode === 'timeAttack';
  const turnColor = seatColor(state.current);
  // 文字に使うときは、明るい地の上で読める濃さにする（黄やライムでも読めるように）
  // 対戦では地をターンの人の色で染めるので、文字はその地の上で読める濃さにする
  const turnBg = versus && !state.finished ? tintedBg(seatColor(state.current)) : COLORS.bg;
  const turnTextColor = versus ? readableOn(seatColor(state.current), turnBg) : seatTextColor(state.current);
  const iLost = state.loser === MY_SEAT;
  const iWon = versus && state.winner === MY_SEAT;

  // 詰ませ問題で、詰ませたい相手の手札（上に出す）
  const trapPuzzle = mode === 'trap' ? TRAP_PUZZLES[puzzleIndex] ?? TRAP_PUZZLES[0] : null;
  const trapHand = useMemo(() => (trapPuzzle ? trapPuzzle.opponent.map(handItemOf) : NO_HAND), [trapPuzzle]);
  const today = useRef(new Date()).current;

  // 持ち時間はチェスと同じ方式。線と数字は、いま手番の人の残りを手番の色で出す
  // （3分チャレンジは残り時間）
  const fullMs = mode === 'timeAttack' ? TIME_ATTACK_MS : CONFIG.CLOCK_SECONDS * 1000;
  const timerRatio =
    game.remainingMs === null
      ? 0
      : Math.max(0, Math.min(1, game.remainingMs / fullMs));
  const urgent = game.remainingMs !== null && game.remainingMs <= URGENT_MS;

  /** 盤面の上に出す1行 */
  let statusLine: string;
  if (game.revealing && state.stuckHand.length > 0) {
    statusLine = iLost ? t.game.stuckYou : t.game.stuckThem;
  } else if (state.finished) {
    statusLine = '';
  } else if (game.cpuBusy) {
    statusLine = t.game.cpuThinking;
  } else if (versus) {
    statusLine = game.myTurn ? t.game.yourTurn : t.game.theirTurn;
  } else if (mode === 'trap') {
    statusLine = t.challenge.trapStatus;
  } else if (mode === 'cleanup') {
    statusLine = t.challenge.cleanupStatus;
  } else if (puzzle) {
    statusLine = t.puzzles.status;
  } else if (mode === 'survival') {
    const left = turnsUntilRise(state.turnNumber - 1);
    statusLine = left === 1 ? t.challenge.survivalRiseNext : t.challenge.survivalStatus(left);
  } else if (mode === 'timeAttack') {
    statusLine = t.challenge.timeAttackStatus;
  } else {
    statusLine = t.game.turnNumber(state.turnNumber);
  }

  /** 上段の真ん中に出す1行 */
  const header =
    mode === 'puzzle' ? t.puzzles.header(puzzleIndex + 1, PUZZLES.length)
    : mode === 'trap' ? t.challenge.trapHeader(puzzleIndex + 1, TRAP_PUZZLES.length)
    : mode === 'cleanup' ? t.challenge.cleanupHeader(puzzleIndex + 1, CLEANUP_PUZZLES.length)
    : mode === 'daily' ? t.challenge.dailyHeader(today.getMonth() + 1, today.getDate())
    : mode === 'survival' ? t.challenge.survivalHeader(Math.max(0, state.turnNumber - 1))
    : mode === 'timeAttack' ? t.challenge.timeAttackHeader(game.score)
    : null;

  // 決着後は押せないようにするが、場所は残して盤面が動かないようにする
  const surrenderButton = (
    <Pressable
      onPress={handleSurrender}
      disabled={state.finished}
      hitSlop={8}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.surrender,
        pressed && styles.surrenderPressed,
        pressed && BUTTON_SUNK,
        state.finished && styles.surrenderHidden,
      ]}
    >
      <Text style={styles.surrenderText}>{t.game.surrender}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* 対戦では、いまのターンの人の色で画面の地をうっすら染める（ターンが替わるとふわっと切り替わる） */}
      {versus ? <TurnBackdrop seat={state.finished ? null : state.current} /> : null}

      {/* 持ち時間は画面最上部の細い線で示す（縦を使わない） */}
      <View style={styles.timerTrack}>
        {timed && game.remainingMs !== null ? (
          <View
            style={[
              styles.timerFill,
              { width: `${timerRatio * 100}%`, backgroundColor: urgent ? COLORS.ng : turnColor },
            ]}
          />
        ) : null}
      </View>

      {/* ------------------------------------------------ 上段（1行だけ） */}
      <View style={styles.topRow}>
        {versus ? (
          // 対戦は、持ち時間の左に「自分 VS 相手」
          <VersusBar
            me={myCard(profile, t)}
            them={opponentCardView}
            current={state.finished ? null : state.current}
            bg={turnBg}
            onPressThem={setOpponentMenuAt}
          />
        ) : (
          // 右の時計と同じ幅をとって、問題の番号を真ん中に置く
          <View style={styles.topSide} />
        )}

        {header ? <Text style={styles.puzzleHeader}>{header}</Text> : null}

        <Text style={[styles.timerText, { color: urgent ? COLORS.ng : turnTextColor }]}>
          {timed && game.remainingMs !== null ? formatClock(game.remainingMs) : ''}
        </Text>
      </View>

      {/* ------------------------------------------------ 盤面 */}
      <View style={styles.middle}>
        {versus ? (
          // 相手の手札と、その右横に降参。手札は降参を除いた幅の真ん中（画面の真ん中より少し左）
          <View style={styles.theirRow}>
            <View
              style={[
                styles.theirHand,
                styles.theirHandInRow,
                { minHeight: 4 * theirCellSize + 3 * CELL_GAP },
                state.current !== CPU_SEAT && styles.handWaiting,
              ]}
            >
              <Hand
                hand={handOf(CPU_SEAT)}
                // 相手が掴んでいる手札は、掴んでいる見た目にする
                draggingIndex={state.current === CPU_SEAT && game.opponentDrag ? game.opponentDrag.handIndex : null}
                color={seatColor(CPU_SEAT)}
                cellSize={theirCellSize}
                enabled={false}
                stuckIndexes={stuckOf(CPU_SEAT)}
                onDragStart={onDragStart}
                onDragMove={onDragMove}
                onDragEnd={onDragEnd}
              />
            </View>
            <View style={[styles.theirSide, styles.theirSideRight]}>{surrenderButton}</View>
          </View>
        ) : null}
        {trapPuzzle ? (
          <View style={[styles.theirHand, { minHeight: 4 * theirCellSize + 3 * CELL_GAP }]}>
            <Hand
              hand={trapHand}
              color={seatColor(CPU_SEAT)}
              cellSize={theirCellSize}
              enabled={false}
              draggingIndex={null}
              onDragStart={onDragStart}
              onDragMove={onDragMove}
              onDragEnd={onDragEnd}
            />
          </View>
        ) : null}

        <Text
          style={[
            styles.status,
            { color: game.revealing ? COLORS.ng : state.finished ? COLORS.textFaint : turnTextColor },
          ]}
          numberOfLines={1}
        >
          {statusLine}
        </Text>

        <Board
          board={state.board}
          size={boardSize}
          preview={preview}
          opponentPreview={opponentGhost}
          clearing={game.lastClear}
          stuck={game.revealing && iLost}
          turnColor={state.finished ? undefined : turnColor}
          onMeasured={(rect) => { boardRect.current = rect; }}
          // 試合終了の演出：勝った人のマスの値（1 = 自分、2 = 相手）。
          // ひとりで遊ぶモードで失敗したとき（勝者なしで自分が負け）は、負けたときの演出にする
          ending={
            game.ending
              ? { winner: state.winner !== null ? state.winner + 1 : state.loser === MY_SEAT ? 2 : 0 }
              : null
          }
          onEndDone={game.endFxDone}
          onWinBurst={setWinBurst}
        />
      </View>

      {/* ------------------------------------------------ 手札 */}
      <View style={styles.handArea}>
        <View style={state.current !== MY_SEAT && styles.handWaiting}>
          <Hand
            hand={handOf(MY_SEAT)}
            color={seatColor(MY_SEAT)}
            cellSize={handCellSize}
            enabled={game.myTurn}
            stuckIndexes={stuckOf(MY_SEAT)}
            draggingIndex={drag ? drag.handIndex : null}
            onDragStart={onDragStart}
            onDragMove={onDragMove}
            onDragEnd={onDragEnd}
          />
        </View>
      </View>

      {/* ------------------------------------------------ 降参（ひとりで遊ぶモードは右下） */}
      {!versus ? <View style={styles.bottomRow}>{surrenderButton}</View> : null}

      <AdSlot />
      <View style={{ height: insets.bottom }} />

      {/* ------------------------------------------------ ドラッグ中のピース */}
      {/* 指を置くたびに GL を作るとちらつくので、ドラッグしていないあいだも隠して置いておく */}
      <DragGhost drag={drag} state={state} boardRect={boardRect.current} />

      {/* ------------------------------------------------ 案内 */}
      {toast ? (
        <View pointerEvents="none" style={[styles.toast, { bottom: insets.bottom + 120 }]}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      {/* ------------------------------------------------ 相手を押したときの吹き出しと、プロフィール・チャット */}
      {versus ? (
        <OpponentMenu card={opponentCardView} anchor={opponentMenuAt} onClose={() => setOpponentMenuAt(null)} />
      ) : null}

      {/* 勝ったとき、はじけたブロックが盤面を飛び出して画面の上の方まで跳ね上がる（演出のあいだだけ置く） */}
      {winBurst && game.ending && boardRect.current ? (
        <WinBurst burst={winBurst} boardRect={boardRect.current} onDone={() => setWinBurst(null)} />
      ) : null}

      {/* ------------------------------------------------ 結果 */}
      {game.showResult && puzzle ? (
        <PuzzleResult
          mode={mode}
          number={puzzleIndex + 1}
          cleared={state.winner === MY_SEAT}
          reason={state.reason}
          onNext={onNextPuzzle}
          onRetry={game.restart}
          onExit={onExit}
        />
      ) : null}
      {game.showResult && !puzzle ? (
        versus ? (
          <VersusResult
            won={iWon}
            reason={state.reason}
            iLost={iLost}
            turns={state.turnNumber}
            record={game.record}
            ratingChange={game.ratingChange}
            summary={game.matchSummary}
            rated={rated}
            opponent={opponentCard(mode === 'cpu' ? difficulty : null, session, t)}
            onAgain={onAgain ?? game.restart}
            onExit={onExit}
          />
        ) : (
          <ScoreResult
            mode={mode}
            reason={state.reason}
            score={game.soloScore}
            onAgain={onAgain ?? game.restart}
            onExit={onExit}
          />
        )
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ 部品 */

/** タイルがめくれて色が替わるまでの長さ（ミリ秒。試作 .expo/game-look/tile-speed.html の段階5「じっくり」） */
const TURN_FLIP_MS = 1200;
/** 地のタイルの横の数 */
const TURN_TILE_COLS = 8;

/**
 * いまのターンの人の色で、画面の地を染める（濃さは theme の TURN_TINT）。
 * ターンが替わると、地が大きなタイルに分かれ、新しくターンになった人の側
 * （自分は下、相手は上）から順にくるっとめくれて新しい色になる。試作は .expo/game-look/turn-change.html の案C。
 * めくれる動きは transform だけなので、ネイティブ側で動かせる。「動きを減らす」がオンなら、めくらずに替える。
 * seat が null（試合が終わった）なら、染めずに元の地に戻す。
 */
function TurnBackdrop({ seat }: { seat: number | null }) {
  const { width, height } = useWindowDimensions();
  const colorOf = (s: number | null) => (s === null ? COLORS.bg : tintedBg(seatColor(s)));
  // いま見えている地の色と、めくれている途中の新しい色
  const [shown, setShown] = useState(() => colorOf(seat));
  const [flip, setFlip] = useState<{ to: string; fromTop: boolean; key: number } | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const reduce = useRef(false);
  const target = colorOf(seat);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduce.current = v; });
  }, []);

  // めくれている途中の色（めくれ終わる前に次のターンが来たら、その色まではめくれたことにして次をめくる）
  const flipping = useRef<string | null>(null);

  useEffect(() => {
    if (target === shown && !flip) return;
    const base = flipping.current ?? shown;
    if (flipping.current) setShown(flipping.current);
    if (reduce.current || target === base) { flipping.current = null; setFlip(null); setShown(target); return; }
    // 相手のターンになったら上から、自分のターンになったら下からめくる
    flipping.current = target;
    setFlip({ to: target, fromTop: seat !== MY_SEAT, key: Date.now() });
    progress.setValue(0);
    const anim = Animated.timing(progress, { toValue: 1, duration: TURN_FLIP_MS, easing: Easing.linear, useNativeDriver: true });
    anim.start(({ finished }) => {
      if (!finished) return;
      flipping.current = null;
      setShown(target);
      setFlip(null);
    });
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const tile = width / TURN_TILE_COLS;
  const rows = Math.ceil(height / tile);
  // タイルのふちを画面の画素にそろえる。幅を8で割ると端数が出て、すき間が見えるところと見えないところができるため
  // （隣どうしは同じ画素の線を境にするので、すき間も重なりもできない）
  const edge = (n: number) => PixelRatio.roundToNearestPixel(n * tile);

  return (
    <View pointerEvents="none" style={[styles.turnBackdrop, { backgroundColor: shown }]}>
      {flip
        ? Array.from({ length: rows * TURN_TILE_COLS }, (_, i) => {
            const r = Math.floor(i / TURN_TILE_COLS);
            const c = i % TURN_TILE_COLS;
            // めくれる順番（新しい人の側から。列ごとに少しずらして、まっすぐな帯にならないようにする）
            const order = (flip.fromTop ? r : rows - 1 - r) / rows + ((c * 37) % TURN_TILE_COLS) / 80;
            const start = Math.min(0.6, order * 0.6);
            return (
              <Animated.View
                key={`${flip.key}-${i}`}
                style={{
                  position: 'absolute',
                  left: edge(c),
                  top: edge(r),
                  width: edge(c + 1) - edge(c),
                  height: edge(r + 1) - edge(r),
                  backgroundColor: flip.to,
                  backfaceVisibility: 'hidden',
                  transform: [
                    { perspective: 400 },
                    {
                      rotateX: progress.interpolate({
                        inputRange: [start, start + 0.4],
                        outputRange: ['90deg', '0deg'],
                        extrapolate: 'clamp',
                        easing: Easing.out(Easing.cubic),
                      }),
                    },
                  ],
                }}
              />
            );
          })
        : null}
    </View>
  );
}

/** ドラッグ中、指について来るピース */
function DragGhost({
  drag, state, boardRect,
}: { drag: DragState | null; state: ReturnType<typeof useGame>['state']; boardRect: BoardRect | null }) {
  const item = drag ? state.hand[drag.handIndex] : undefined;

  // 盤面の上にいるときは、盤面のマスと同じ大きさで見せる（置いた姿が分かる）
  const cellSize = boardRect ? boardRect.cellSize : 24;
  // いちばん大きいピース（4マス）が入る枠を取り、その中央にピースを描く
  const frame = 4 * cellSize + 3 * CELL_GAP;

  if (!drag || !item) {
    return (
      <View pointerEvents="none" style={[styles.ghost, { left: 0, top: 0 }]}>
        <PieceView
          cells={NO_CELLS}
          width={1}
          height={1}
          cellSize={cellSize}
          frame={frame}
          color={seatColor(state.current)}
          opacity={0}
        />
      </View>
    );
  }

  const color = drag.valid ? seatColor(state.current) : COLORS.ng;
  const { left, top } = ghostPosition(drag.page, drag.grab, cellSize, DRAG_LIFT);
  // ghostPosition はピースの左上を返すので、枠の左上に直す
  const pieceW = item.width * cellSize + (item.width - 1) * CELL_GAP;
  const pieceH = item.height * cellSize + (item.height - 1) * CELL_GAP;

  return (
    <View
      pointerEvents="none"
      style={[styles.ghost, { left: left - (frame - pieceW) / 2, top: top - (frame - pieceH) / 2 }]}
    >
      <PieceView
        cells={item.cells}
        width={item.width}
        height={item.height}
        cellSize={cellSize}
        frame={frame}
        color={color}
        opacity={0.9}
      />
    </View>
  );
}

/** 上段の「自分 VS 相手」。手番の人の名前を、その人の色で強める */
function VersusBar({
  me, them, current, bg, onPressThem,
}: {
  me: PlayerCard;
  them: PlayerCard;
  current: number | null;
  /** 画面の地の色（ターンの人の色で染めてある）。名前はこの上で読める濃さにする */
  bg: string;
  /** 相手の側を押したとき（押した場所。吹き出しを出す） */
  onPressThem?: (at: { x: number; y: number }) => void;
}) {
  const { t } = useI18n();
  const rating = (card: PlayerCard) => (card.rating === null ? '' : t.account.rating(card.rating));
  const side = (card: PlayerCard, seat: number) => (
    <View style={[styles.vsPlayer, current !== null && current !== seat && styles.vsIdle]}>
      <View style={[styles.vsAvatar, { borderColor: current === seat ? seatColor(seat) : 'transparent' }]}>
        <Avatar avatar={card.avatar} size={VS_AVATAR} />
      </View>
      <View style={styles.vsText2}>
        <Text style={[styles.vsName, { color: readableOn(seatColor(seat), bg) }]} numberOfLines={1}>{card.name}</Text>
        {card.rating !== null ? <Text style={styles.vsRating} numberOfLines={1}>{rating(card)}</Text> : null}
      </View>
    </View>
  );
  return (
    <View
      style={styles.vsBar}
      accessible
      accessibilityLabel={`${me.name} ${rating(me)} VS ${them.name} ${rating(them)}`}
    >
      {side(me, MY_SEAT)}
      <Text style={styles.vsText}>VS</Text>
      {/* 相手の側は押せる（フレンド申請・プロフィール・チャット） */}
      <Pressable
        onPress={(e) => onPressThem?.({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
        disabled={!onPressThem}
        accessibilityRole="button"
        accessibilityLabel={them.name}
        hitSlop={6}
        style={({ pressed }) => [styles.vsThem, pressed && styles.vsPressed]}
      >
        {side(them, CPU_SEAT)}
      </Pressable>
    </View>
  );
}

const NO_CELLS: readonly (readonly [number, number])[] = [];
const NO_HAND: HandItem[] = [];

function handItemOf(name: string): HandItem {
  const piece = pieceByName(name);
  return {
    pieceId: piece.id, name: piece.name, cells: piece.cells,
    width: piece.width, height: piece.height, size: piece.size, used: false,
  };
}

/** せり上がりサバイバルと3分チャレンジの結果。記録と自己ベストを出す */
function ScoreResult({
  mode, reason, score, onAgain, onExit,
}: {
  mode: GameMode;
  reason: EndReason | null;
  /** 保存が済むまでは null */
  score: SoloScore | null;
  onAgain: () => void;
  onExit: () => void;
}) {
  const { t } = useI18n();
  const fade = useRef(new Animated.Value(0)).current;
  Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();

  const survival = mode === 'survival';
  const value = score?.value ?? 0;
  const title = survival ? t.challenge.survivalTitle(value) : t.challenge.timeAttackTitle(value);
  const best = score
    ? t.challenge.best(survival ? t.challenge.turnsValue(score.best) : t.challenge.blocksValue(score.best))
    : '';

  return (
    <Animated.View style={[styles.overlay, { opacity: fade }]}>
      <View style={styles.overlayCard}>
        <Text style={[styles.overlayEyebrow, { color: COLORS.goldText }]}>
          {score?.isNew ? t.challenge.newBest : t.challenge.scoreEyebrow}
        </Text>
        <Text style={styles.overlayTitle}>{score ? title : ' '}</Text>
        <Text style={styles.overlayReason}>{t.challenge.scoreReason(reason)}</Text>
        <Text style={styles.overlayBest}>{best}</Text>

        <Pressable style={[styles.button, styles.buttonPrimary, styles.overlayButton]} onPress={onAgain}>
          <Text style={styles.buttonPrimaryText}>{t.common.playAgain}</Text>
        </Pressable>
        <Pressable style={[styles.button, styles.overlayButton]} onPress={onExit}>
          <Text style={styles.buttonText}>{t.common.toMenu}</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

/**
 * 問題・今日の1問・詰ませ問題・盤面おそうじの結果。
 * クリアなら「次の問題」、だめなら「もう一度」を大きく出す
 */
function PuzzleResult({
  mode, number, cleared, reason, onNext, onRetry, onExit,
}: {
  mode: GameMode;
  number: number;
  cleared: boolean;
  reason: EndReason | null;
  onNext?: () => void;
  onRetry: () => void;
  onExit: () => void;
}) {
  const { t } = useI18n();
  const fade = useRef(new Animated.Value(0)).current;
  Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();

  const primary = cleared && onNext
    ? { label: t.puzzles.next, onPress: onNext }
    : { label: t.puzzles.retry, onPress: onRetry };

  const c = t.challenge;
  let title: string;
  let why: string;
  if (cleared) {
    title = mode === 'trap' ? c.trapTitleClear(number)
      : mode === 'cleanup' ? c.cleanupTitleClear(number)
      : mode === 'daily' ? c.dailyTitleClear
      : t.puzzles.titleClear(number);
    why = mode === 'daily' ? c.dailyReasonClear
      : !onNext ? t.puzzles.allClear
      : mode === 'trap' ? c.trapReasonClear
      : mode === 'cleanup' ? c.cleanupReasonClear
      : t.puzzles.reasonClear;
  } else {
    title = reason === 'escaped' ? c.trapTitleMiss
      : reason === 'leftover' ? c.cleanupTitleMiss
      : t.puzzles.titleMiss;
    why = reason === 'resign' ? t.puzzles.reasonGaveUp
      : reason === 'escaped' ? c.trapReasonEscaped
      : reason === 'leftover' ? c.cleanupReasonLeftover
      : t.puzzles.reasonStuck;
  }
  // 今日の1問は一覧が無いので、戻る先はメニュー
  const exitLabel = mode === 'daily' ? t.common.toMenu : t.puzzles.toList;

  return (
    <Animated.View style={[styles.overlay, { opacity: fade }]}>
      <View style={styles.overlayCard}>
        <Text style={[styles.overlayEyebrow, { color: cleared ? COLORS.okText : COLORS.ng }]}>
          {cleared ? t.puzzles.eyebrowClear : t.puzzles.eyebrowMiss}
        </Text>
        <Text style={styles.overlayTitle}>{title}</Text>
        <Text style={styles.overlayReason}>{why}</Text>

        <Pressable style={[styles.button, styles.buttonPrimary, styles.overlayButton]} onPress={primary.onPress}>
          <Text style={styles.buttonPrimaryText}>{primary.label}</Text>
        </Pressable>
        {cleared ? (
          <Pressable style={[styles.button, styles.overlayButton]} onPress={onRetry}>
            <Text style={styles.buttonText}>{t.puzzles.retry}</Text>
          </Pressable>
        ) : null}
        <Pressable style={[styles.button, styles.overlayButton]} onPress={onExit}>
          <Text style={styles.buttonText}>{exitLabel}</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ 見た目 */

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  turnBackdrop: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },

  timerTrack: { height: 3, backgroundColor: 'transparent' },
  timerFill: { height: '100%' },

  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  topSide: { width: 76 },
  vsBar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginRight: SPACING.sm },
  vsPlayer: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  vsThem: { flexShrink: 1, borderRadius: 12 },
  vsPressed: { opacity: 0.6 },
  vsIdle: { opacity: 0.5 },
  vsAvatar: { borderWidth: 2, borderRadius: 13, padding: 1 },
  vsText2: { flexShrink: 1, gap: 1 },
  vsName: { fontSize: 14, fontWeight: '800' },
  vsRating: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  vsText: { color: COLORS.textFaint, fontSize: 12, fontWeight: '900', fontStyle: 'italic', marginHorizontal: SPACING.md },
  theirRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.lg },
  theirSide: { width: THEIR_SIDE },
  theirSideRight: { alignItems: 'flex-end' },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xs,
  },
  surrender: {
    ...BUTTON_RAISED_PLAIN,
    minHeight: 44,
    minWidth: 76,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  surrenderPressed: { backgroundColor: COLORS.surfaceRaised },
  surrenderHidden: { opacity: 0 },
  surrenderText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '700' },
  puzzleHeader: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  timerText: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: '700',
    width: 76,
    textAlign: 'right',
  },

  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACING.md },
  status: { fontSize: 14, fontWeight: '700', height: 20 },

  handArea: { alignItems: 'center', paddingBottom: SPACING.lg },
  theirHand: { alignItems: 'center', justifyContent: 'center' },
  theirHandInRow: { flex: 1 },
  // 手番でない側の手札は薄くして、今どちらの番かを分かるようにする
  handWaiting: { opacity: 0.45 },

  ghost: { position: 'absolute' },

  toast: {
    position: 'absolute',
    left: SPACING.xl,
    right: SPACING.xl,
    alignItems: 'center',
  },
  toastText: {
    backgroundColor: COLORS.surfaceRaised,
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },

  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(26,31,39,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  overlayCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
    alignItems: 'center',
  },
  overlayEyebrow: { fontSize: 13, fontWeight: '900', letterSpacing: 2 },
  overlayTitle: { color: COLORS.text, fontSize: 28, fontWeight: '800', marginTop: SPACING.xs },
  overlayReason: { color: COLORS.textMuted, fontSize: 13, marginTop: SPACING.xs, textAlign: 'center' },
  overlayBest: { color: COLORS.text, fontSize: 14, fontWeight: '700', marginTop: SPACING.sm },

  button: {
    ...BUTTON_RAISED_PLAIN,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xl,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  buttonText: { color: COLORS.textMuted, fontSize: 15, fontWeight: '700' },
  buttonPrimary: { ...BUTTON_RAISED, backgroundColor: COLORS.ok, borderColor: COLORS.ok },
  buttonPrimaryText: { color: COLORS.onAccent, fontSize: 15, fontWeight: '800' },
  overlayButton: { marginTop: SPACING.md, alignSelf: 'stretch' },
});

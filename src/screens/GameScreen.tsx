/**
 * 対局画面。
 *
 * 盤面は2人で共有していて、置いたブロックは色で誰のものか分かる。
 * 負けるのは「配られた手札をどこにも置けなくなったとき」。
 *
 * 画面に出すものは意図的に絞ってある。盤面・手札・手番が分かれば遊べるので、
 * 見出し・スコアの枠・説明文・下のボタンは置いていない。
 *   ・手番は「盤面のふちの色」と1行の短い文で示す
 *   ・持ち時間は画面最上部の細い線と、右上の数字だけ
 *   ・スコアは色の点と数字だけ
 *
 * ここが受け持つのは、指の位置をマスに直して仮表示を出すところと、
 * 離した場所が置ける場所ならエンジンに伝えるところ。
 * 正しさの判定はエンジン側が持つ。
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CONFIG, type Difficulty } from '../game/config';
import { canPlace, type EndReason } from '../game/engine';
import { PIECES } from '../game/pieces';
import { CPU_SEAT, MY_SEAT, useGame, type GameMode } from '../hooks/useGame';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../i18n';
import { AdSlot } from '../ui/AdSlot';
import { Board, type BoardPreview, type BoardRect } from '../ui/Board';
import { boardTargetFor, ghostPosition, previewCells } from '../ui/dragMath';
import { Hand, type Grab } from '../ui/Hand';
import { PieceView } from '../ui/PieceView';
import { CELL_GAP, COLORS, RADIUS, SPACING, seatColor } from '../ui/theme';

/** 指の少し上にピースを出す。そうしないと置きたいマスが指で隠れる */
const DRAG_LIFT = 64;

interface Props {
  mode: GameMode;
  difficulty: Difficulty;
  onExit: () => void;
}

interface DragState {
  handIndex: number;
  grab: Grab;
  page: { x: number; y: number };
  target: { row: number; col: number } | null;
  valid: boolean;
}

export function GameScreen({ mode, difficulty, onExit }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { t } = useI18n();
  const { haptics } = useSettings();
  const game = useGame(mode, difficulty, haptics);
  const { state } = game;

  const boardRect = useRef<BoardRect | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  // 離した瞬間の値を、描画の更新関数の外から読むために持つ。
  // setDrag の更新関数の中で置く処理を呼ぶと、Reactが更新関数を
  // 2回実行する場面で二重に置かれてしまう。
  const dragRef = useRef<DragState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ------------------------------------------------ 大きさを画面に合わせる */

  const boardSize = Math.min(width - SPACING.lg * 2, height * 0.46);
  // 手札は3枠。いちばん大きいピースが5マスなので、その幅で割り当てる
  const handCellSize = Math.max(
    12,
    Math.min(26, Math.floor((width - SPACING.lg * 2 - SPACING.sm * 2) / 3 / 5) - CELL_GAP)
  );

  /* ------------------------------------------------ 案内表示 */

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 1600);
  }, []);

  /* ------------------------------------------------ ドラッグ */

  const putDrag = useCallback((next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
  }, []);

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
        page,
        target,
        valid: target ? canPlace(state.board, piece, target.row, target.col) : false,
      });
    },
    [state, targetFor, putDrag]
  );

  const onDragMove = useCallback(
    (page: { x: number; y: number }) => {
      const prev = dragRef.current;
      if (!prev) return;
      const item = state.hand[prev.handIndex];
      if (!item) return;
      const target = targetFor(page, prev.grab);
      const piece = PIECES[item.pieceId];
      putDrag({
        ...prev,
        page,
        target,
        valid: target ? canPlace(state.board, piece, target.row, target.col) : false,
      });
    },
    [state, targetFor, putDrag]
  );

  const onDragEnd = useCallback(() => {
    const released = dragRef.current;
    putDrag(null);
    if (!released || !released.target || !released.valid) return;

    const error = game.place(released.handIndex, released.target.row, released.target.col);
    if (error) showToast(t.error[error]);
  }, [game, showToast, putDrag, t]);

  /* ------------------------------------------------ 対局を抜ける */

  const handleBack = useCallback(() => {
    // ソロと、決着したあとは、そのまま戻ってよい
    if (mode === 'solo' || state.finished) {
      onExit();
      return;
    }
    Alert.alert(t.game.quitTitle, t.game.quitBody, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.game.quitConfirm,
        style: 'destructive',
        onPress: () => { game.resign(); onExit(); },
      },
    ]);
  }, [mode, state.finished, onExit, game, t]);

  /* ------------------------------------------------ 仮表示 */

  const preview: BoardPreview | null = useMemo(() => {
    if (!drag || !drag.target) return null;
    const item = state.hand[drag.handIndex];
    if (!item) return null;
    return { cells: previewCells(item.cells, drag.target), valid: drag.valid };
  }, [drag, state]);

  /* ------------------------------------------------ 表示用の値 */

  const versus = mode === 'cpu';
  const turnColor = seatColor(state.current);
  const myScore = state.scores[MY_SEAT] ?? 0;
  const cpuScore = state.scores[CPU_SEAT] ?? 0;
  const iLost = state.loser === MY_SEAT;
  const iWon = versus && state.winner === MY_SEAT;

  const timerRatio =
    game.remainingMs === null
      ? 0
      : Math.max(0, Math.min(1, game.remainingMs / (CONFIG.TURN_SECONDS * 1000)));
  const urgent = game.remainingMs !== null && game.remainingMs <= 10000;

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
  } else {
    statusLine = t.game.turnNumber(state.turnNumber);
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* 持ち時間は画面最上部の細い線で示す（縦を使わない） */}
      <View style={styles.timerTrack}>
        {versus && game.remainingMs !== null ? (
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
        <Pressable onPress={handleBack} hitSlop={12}>
          <Text style={styles.backText}>{t.common.back}</Text>
        </Pressable>

        <View style={styles.scores}>
          <ScoreDot color={seatColor(MY_SEAT)} value={myScore} dim={!state.alive[MY_SEAT]} />
          {versus ? (
            <ScoreDot color={seatColor(CPU_SEAT)} value={cpuScore} dim={!state.alive[CPU_SEAT]} />
          ) : null}
        </View>

        <Text style={[styles.timerText, urgent && { color: COLORS.ng }]}>
          {versus && game.remainingMs !== null
            ? t.game.seconds((game.remainingMs / 1000).toFixed(0))
            : ''}
        </Text>
      </View>

      {/* ------------------------------------------------ 盤面 */}
      <View style={styles.middle}>
        <Text
          style={[
            styles.status,
            { color: game.revealing ? COLORS.ng : state.finished ? COLORS.textFaint : turnColor },
          ]}
          numberOfLines={1}
        >
          {statusLine}
        </Text>

        <Board
          board={state.board}
          size={boardSize}
          preview={preview}
          clearing={game.lastClear}
          stuck={game.revealing && iLost}
          turnColor={state.finished ? undefined : turnColor}
          onMeasured={(rect) => { boardRect.current = rect; }}
        />
      </View>

      {/* ------------------------------------------------ 手札 */}
      <View style={styles.handArea}>
        <Hand
          hand={state.hand}
          color={turnColor}
          cellSize={handCellSize}
          enabled={game.myTurn}
          stuckIndexes={game.revealing || state.finished ? state.stuckHand : []}
          draggingIndex={drag ? drag.handIndex : null}
          onDragStart={onDragStart}
          onDragMove={onDragMove}
          onDragEnd={onDragEnd}
        />
      </View>

      <AdSlot />
      <View style={{ height: insets.bottom }} />

      {/* ------------------------------------------------ ドラッグ中のピース */}
      {drag ? <DragGhost drag={drag} state={state} boardRect={boardRect.current} /> : null}

      {/* ------------------------------------------------ 案内 */}
      {toast ? (
        <View pointerEvents="none" style={[styles.toast, { bottom: insets.bottom + 120 }]}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      {/* ------------------------------------------------ 結果 */}
      {game.showResult ? (
        <ResultOverlay
          versus={versus}
          won={iWon}
          reason={state.reason}
          iLost={iLost}
          myScore={myScore}
          cpuScore={cpuScore}
          best={game.best}
          turns={state.turnNumber}
          record={game.record}
          onAgain={game.restart}
          onExit={onExit}
        />
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ 部品 */

function ScoreDot({ color, value, dim }: { color: string; value: number; dim: boolean }) {
  return (
    <View style={[styles.scoreDot, dim && styles.scoreDotDim]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.scoreValue, { color }]}>{value}</Text>
    </View>
  );
}

/** ドラッグ中、指について来るピース */
function DragGhost({
  drag, state, boardRect,
}: { drag: DragState; state: ReturnType<typeof useGame>['state']; boardRect: BoardRect | null }) {
  const item = state.hand[drag.handIndex];
  if (!item) return null;

  // 盤面の上にいるときは、盤面のマスと同じ大きさで見せる（置いた姿が分かる）
  const cellSize = boardRect ? boardRect.cellSize : 24;
  const color = drag.valid ? seatColor(state.current) : COLORS.ng;
  const { left, top } = ghostPosition(drag.page, drag.grab, cellSize, DRAG_LIFT);

  return (
    <View pointerEvents="none" style={[styles.ghost, { left, top }]}>
      <PieceView
        cells={item.cells}
        width={item.width}
        height={item.height}
        cellSize={cellSize}
        color={color}
        opacity={0.9}
      />
    </View>
  );
}

function ResultOverlay({
  versus, won, reason, iLost, myScore, cpuScore, best, turns, record, onAgain, onExit,
}: {
  versus: boolean;
  won: boolean;
  reason: EndReason | null;
  iLost: boolean;
  myScore: number;
  cpuScore: number;
  best: number;
  turns: number;
  record: { wins: number; losses: number };
  onAgain: () => void;
  onExit: () => void;
}) {
  const { t } = useI18n();
  const fade = useRef(new Animated.Value(0)).current;
  Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();

  const newBest = !versus && myScore >= best && myScore > 0;

  return (
    <Animated.View style={[styles.overlay, { opacity: fade }]}>
      <View style={styles.overlayCard}>
        <Text style={[styles.overlayEyebrow, { color: versus ? (won ? COLORS.ok : COLORS.ng) : COLORS.gold }]}>
          {versus ? (won ? t.result.eyebrowWin : t.result.eyebrowLose) : t.result.eyebrowSolo}
        </Text>
        <Text style={styles.overlayTitle}>
          {versus ? (won ? t.result.titleWin : t.result.titleLose) : t.result.titleSolo(myScore)}
        </Text>
        <Text style={styles.overlayReason}>
          {versus ? t.result.versusReason(iLost, reason, turns) : t.result.soloReason(turns)}
        </Text>

        {newBest ? <Text style={styles.overlayBest}>{t.result.newBest}</Text> : null}

        <View style={styles.overlayRows}>
          {versus ? (
            <>
              <OverlayRow label={t.result.yourScore} value={String(myScore)} color={seatColor(MY_SEAT)} />
              <OverlayRow label={t.result.theirScore} value={String(cpuScore)} color={seatColor(CPU_SEAT)} />
              <OverlayRow
                label={t.result.totalRecord}
                value={t.result.recordValue(record.wins, record.losses)}
              />
            </>
          ) : (
            <OverlayRow
              label={t.result.bestScore}
              value={String(Math.max(best, myScore))}
              color={COLORS.gold}
            />
          )}
        </View>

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

function OverlayRow({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.overlayRow}>
      <Text style={styles.overlayRowLabel}>{label}</Text>
      <Text style={[styles.overlayRowValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ 見た目 */

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },

  timerTrack: { height: 3, backgroundColor: 'transparent' },
  timerFill: { height: '100%' },

  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  backText: { color: COLORS.textMuted, fontSize: 15, fontWeight: '600', width: 76 },
  scores: { flexDirection: 'row', gap: SPACING.lg },
  scoreDot: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  scoreDotDim: { opacity: 0.4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  scoreValue: { fontSize: 17, fontWeight: '800' },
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
    backgroundColor: 'rgba(8,10,14,0.88)',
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
  overlayBest: { color: COLORS.gold, fontSize: 13, fontWeight: '800', marginTop: SPACING.sm },
  overlayRows: { alignSelf: 'stretch', marginTop: SPACING.lg, gap: SPACING.sm },
  overlayRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  overlayRowLabel: { color: COLORS.textMuted, fontSize: 13 },
  overlayRowValue: { color: COLORS.text, fontSize: 15, fontWeight: '800' },

  button: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xl,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  buttonText: { color: COLORS.textMuted, fontSize: 15, fontWeight: '700' },
  buttonPrimary: { backgroundColor: COLORS.ok, borderColor: COLORS.ok },
  buttonPrimaryText: { color: COLORS.bg, fontSize: 15, fontWeight: '800' },
  overlayButton: { marginTop: SPACING.md, alignSelf: 'stretch' },
});

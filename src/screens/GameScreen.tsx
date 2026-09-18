/**
 * 対局画面。
 *
 * 盤面は2人で共有していて、置いたブロックは色で誰のものか分かる。
 * 負けるのは「配られた手札をどこにも置けなくなったとき」。
 *
 * ここが受け持つのは、指の位置をマスに直して仮表示を出すところと、
 * 離した場所が置ける場所ならエンジンに伝えるところ。
 * 正しさの判定はエンジン側が持つ（UIは信用しない作りのまま移植している）。
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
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
import { useI18n } from '../i18n';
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
  const game = useGame(mode, difficulty);
  const { state } = game;

  const boardRect = useRef<BoardRect | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  // 離した瞬間の値を、描画の更新関数の外から読むために持つ。
  // setDrag の更新関数の中で置く処理を呼ぶと、Reactが更新関数を
  // 2回実行する場面（開発時のStrictModeなど）で二重に置かれてしまう。
  const dragRef = useRef<DragState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ------------------------------------------------ 大きさを画面に合わせる */

  const boardSize = Math.min(width - SPACING.lg * 2, height * 0.45);
  // 手札は3枠。いちばん大きいピースが5マスなので、その幅で割り当てる
  const handCellSize = Math.max(
    12,
    Math.min(24, Math.floor((width - SPACING.lg * 2 - SPACING.sm * 2) / 3 / 5) - CELL_GAP)
  );

  /* ------------------------------------------------ 案内表示 */

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 1600);
  }, []);

  /* ------------------------------------------------ ドラッグ */

  /** 指の位置から、ピースの左上が来るマスを求める（計算は ui/dragMath 側） */
  const targetFor = useCallback((page: { x: number; y: number }, grab: Grab) => {
    const rect = boardRect.current;
    if (!rect) return null;
    return boardTargetFor(page, grab, rect, DRAG_LIFT);
  }, []);

  /** ドラッグ状態を、描画用と ref の両方に入れる */
  const putDrag = useCallback((next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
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

  const remaining = state.hand.filter((h) => !h.used).length;
  const timerRatio =
    game.remainingMs === null ? 0 : Math.max(0, Math.min(1, game.remainingMs / (CONFIG.TURN_SECONDS * 1000)));
  const urgent = game.remainingMs !== null && game.remainingMs <= 10000;

  /** 手札の上に出す案内 */
  let handLabel: string;
  if (game.revealing && state.stuckHand.length > 0) {
    handLabel = iLost ? t.game.stuckYou : t.game.stuckThem;
  } else if (state.finished) {
    handLabel = t.game.matchOver;
  } else if (!versus) {
    handLabel = t.game.handSolo(remaining);
  } else if (game.myTurn) {
    handLabel = t.game.handYours(remaining);
  } else {
    handLabel = t.game.handTheirs(remaining);
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + SPACING.sm, paddingBottom: insets.bottom }]}>
      {/* ------------------------------------------------ 上段 */}
      <View style={styles.header}>
        <Pressable onPress={onExit} hitSlop={12} style={styles.backButton}>
          <Text style={styles.backText}>{t.common.back}</Text>
        </Pressable>
        <Text style={styles.headerTitle}>
          {versus ? t.game.cpuTitle(t.difficulty[difficulty]) : t.game.soloTitle}
        </Text>
        <View style={styles.backButton} />
      </View>

      {/* ------------------------------------------------ 対戦相手と点数 */}
      {versus ? (
        <View style={styles.players}>
          <ScoreCard
            name={t.game.you}
            score={myScore}
            color={seatColor(MY_SEAT)}
            active={state.current === MY_SEAT && !state.finished}
            dead={!state.alive[MY_SEAT]}
          />
          <Text style={styles.vs}>{t.common.vs}</Text>
          <ScoreCard
            name={t.game.cpu(t.difficulty[difficulty])}
            score={cpuScore}
            color={seatColor(CPU_SEAT)}
            active={state.current === CPU_SEAT && !state.finished}
            dead={!state.alive[CPU_SEAT]}
          />
        </View>
      ) : (
        <View style={styles.soloScore}>
          <View>
            <Text style={styles.soloScoreLabel}>{t.game.score}</Text>
            <Text style={styles.soloScoreValue}>{myScore}</Text>
          </View>
          <View style={styles.soloBest}>
            <Text style={styles.soloScoreLabel}>{t.game.best}</Text>
            <Text style={styles.soloBestValue}>{Math.max(game.best, myScore)}</Text>
          </View>
        </View>
      )}

      {/* ------------------------------------------------ 手番と持ち時間 */}
      <View style={styles.turnArea}>
        <Text style={[styles.turnLabel, { color: state.finished ? COLORS.textMuted : turnColor }]}>
          {state.finished
            ? (versus ? (iWon ? t.game.won : t.game.lost) : t.game.soloOver)
            : game.cpuBusy
              ? t.game.cpuThinking
              : versus
                ? (game.myTurn ? t.game.yourTurn : t.game.theirTurn)
                : t.game.turnNumber(state.turnNumber)}
        </Text>
        {versus && game.remainingMs !== null ? (
          <View style={styles.timerRow}>
            <View style={styles.timerTrack}>
              <View
                style={[
                  styles.timerFill,
                  { width: `${timerRatio * 100}%`, backgroundColor: urgent ? COLORS.ng : turnColor },
                ]}
              />
            </View>
            <Text style={[styles.timerText, urgent && { color: COLORS.ng }]}>
              {t.game.seconds((game.remainingMs / 1000).toFixed(1))}
            </Text>
          </View>
        ) : (
          <View style={styles.timerRow} />
        )}
      </View>

      {/* ------------------------------------------------ 盤面 */}
      <View style={styles.boardArea}>
        <Board
          board={state.board}
          size={boardSize}
          preview={preview}
          clearing={game.lastClear}
          stuck={game.revealing && iLost}
          onMeasured={(rect) => { boardRect.current = rect; }}
        />
      </View>

      {/* ------------------------------------------------ 手札 */}
      <View style={styles.handArea}>
        <Text style={[styles.handLabel, game.revealing && state.stuckHand.length > 0 && styles.handLabelStuck]}>
          {handLabel}
        </Text>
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

      {/* ------------------------------------------------ 下段 */}
      <View style={styles.footer}>
        {state.finished ? (
          <Pressable style={[styles.button, styles.buttonPrimary]} onPress={game.restart}>
            <Text style={styles.buttonPrimaryText}>{t.common.playAgain}</Text>
          </Pressable>
        ) : versus ? (
          <Pressable style={styles.button} onPress={game.resign}>
            <Text style={styles.buttonText}>{t.game.resign}</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.button} onPress={game.restart}>
            <Text style={styles.buttonText}>{t.game.restart}</Text>
          </Pressable>
        )}
      </View>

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

function ScoreCard({
  name, score, color, active, dead,
}: { name: string; score: number; color: string; active: boolean; dead: boolean }) {
  return (
    <View style={[styles.scoreCard, active && { borderColor: color }, dead && styles.scoreCardDead]}>
      <View style={styles.scoreCardTop}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={styles.scoreCardName} numberOfLines={1}>{name}</Text>
      </View>
      <Text style={[styles.scoreCardValue, { color }]}>{score}</Text>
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
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: SPACING.lg,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: { width: 78 },
  backText: { color: COLORS.textMuted, fontSize: 15, fontWeight: '600' },
  headerTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },

  players: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },
  vs: { color: COLORS.textFaint, fontSize: 12, fontWeight: '800' },
  scoreCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  scoreCardDead: { opacity: 0.45 },
  scoreCardTop: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  scoreCardName: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600', flexShrink: 1 },
  scoreCardValue: { fontSize: 22, fontWeight: '800', marginTop: 2 },

  soloScore: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
  },
  soloBest: { alignItems: 'flex-end' },
  soloScoreLabel: { color: COLORS.textFaint, fontSize: 11, fontWeight: '700' },
  soloScoreValue: { color: COLORS.text, fontSize: 32, fontWeight: '800' },
  soloBestValue: { color: COLORS.gold, fontSize: 20, fontWeight: '800' },

  turnArea: { marginTop: SPACING.md, minHeight: 46 },
  turnLabel: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
    height: 16,
  },
  timerTrack: {
    flex: 1,
    height: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceRaised,
    overflow: 'hidden',
  },
  timerFill: { height: '100%', borderRadius: RADIUS.pill },
  timerText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700', width: 46, textAlign: 'right' },

  boardArea: { alignItems: 'center', marginTop: SPACING.sm },

  handArea: { alignItems: 'center', marginTop: SPACING.lg, flex: 1, justifyContent: 'center' },
  handLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: SPACING.sm,
    textAlign: 'center',
  },
  handLabelStuck: { color: COLORS.ng, fontWeight: '700' },

  footer: { alignItems: 'center', paddingBottom: SPACING.sm },
  button: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xl,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    minWidth: 180,
    alignItems: 'center',
  },
  buttonText: { color: COLORS.textMuted, fontSize: 15, fontWeight: '700' },
  buttonPrimary: { backgroundColor: COLORS.ok, borderColor: COLORS.ok },
  buttonPrimaryText: { color: COLORS.bg, fontSize: 15, fontWeight: '800' },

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
  overlayButton: { marginTop: SPACING.md, alignSelf: 'stretch', minWidth: 0 },
});

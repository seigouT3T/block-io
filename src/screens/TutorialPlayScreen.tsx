/**
 * 遊び方。ホームの「遊び方」から開く。読むのではなく、実際に1手ずつ動かして覚えてもらう（30秒以内）。
 *
 * 1つの試合を途中から最後まで、案内つきで進める（盤面は最初から最後までつながっている）。
 *   1. 置く       … 手札のピースを、点滅しているところまで指で運んで置く
 *   2. 消す       … 縦か横に5つ並ぶと消える。点滅しているところに置いて消してみる
 *   3. 相手の番   … 相手（桃色）がピースを2つ、浮かせて運んで置く（自動）
 *   4. あなたの番 … 手札2つを点滅しているところに置くと、相手の次の手札がどこにも入らなくなって、あなたの勝ち
 *
 * 盤面・手札・ドラッグは対局画面と同じ部品（Board・Hand・dragMath）を使い、本番と同じ手ざわりにする。
 * 判定はエンジンの canPlace と clearLines をそのまま使う。右上の「とばす」でいつでも終われる。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CONFIG } from '../game/config';
import { SIZE, canPlace, clearLines, idx, type HandItem } from '../game/engine';
import { pieceByName } from '../game/puzzle';
import { END_OPP_HAND, ME, SCRIPT, START, THEM, cellsOf, type Move } from '../game/tutorial';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../i18n';
import { Board, type BoardPreview, type BoardRect } from '../ui/Board';
import { amplifiedPoint, boardTargetFor, ghostPosition, previewCells } from '../ui/dragMath';
import { Hand, type Grab } from '../ui/Hand';
import { PieceView } from '../ui/PieceView';
import {
  BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK, CELL_GAP, COLORS, RADIUS, SPACING, seatColor,
} from '../ui/theme';

const DRAG_LIFT = 64;

const toHandItem = (name: string): HandItem => {
  const p = pieceByName(name);
  return { pieceId: p.id, name: p.name, cells: p.cells, width: p.width, height: p.height, size: p.size, used: false };
};

/** 相手が1つ運んで置くまで */
const OPP_MOVE_MS = 1300;

interface DragState {
  handIndex: number;
  grab: Grab;
  start: { x: number; y: number };
  page: { x: number; y: number };
  target: { row: number; col: number } | null;
  valid: boolean;
}

interface Props {
  onExit: () => void;
  /** 終わりの「対戦してみる」 */
  onPlay: () => void;
}

export function TutorialPlayScreen({ onExit, onPlay }: Props) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { dragGain } = useSettings();

  const [turnIndex, setTurnIndex] = useState(0);
  const [board, setBoard] = useState<number[]>(START);
  // 自分の番で、まだ置いていない目標
  const [left, setLeft] = useState<Move[]>((SCRIPT[0] as { targets: Move[] }).targets);
  const [note, setNote] = useState<string | null>(null);
  const [clearing, setClearing] = useState<React.ComponentProps<typeof Board>['clearing']>(null);
  const [opp, setOpp] = useState<{ name: string; at: [number, number] } | null>(null);
  const [finished, setFinished] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [blink, setBlink] = useState(true);
  const dragRef = useRef<DragState | null>(null);
  const boardRect = useRef<BoardRect | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => { for (const id of timers.current) clearTimeout(id); }, []);

  const turn = SCRIPT[turnIndex];
  const hand = useMemo(() => left.map((m) => toHandItem(m.name)), [left]);
  const myTurn = turn.kind === 'me' && left.length > 0;

  const boardSize = Math.min(width - SPACING.lg * 2, height * 0.44);
  const handCellSize = Math.max(14, Math.min(26, Math.floor((width - SPACING.lg * 2) / 3 / 4) - CELL_GAP));

  // 置いてほしい場所を点滅させる
  useEffect(() => {
    if (!myTurn) return;
    setBlink(true);
    const id = setInterval(() => setBlink((b) => !b), 450);
    return () => clearInterval(id);
  }, [myTurn, turnIndex]);

  /* ------------------------------------------------ 次の番へ */

  const goTurn = (index: number) => {
    const next = SCRIPT[index];
    setTurnIndex(index);
    setNote(null);
    if (next.kind === 'me') { setLeft(next.targets); return; }
    setLeft([]);
    if (next.kind === 'opp') {
      // 1つずつ、盤面の上のふちから浮かせて運び、置く
      next.moves.forEach((m, i) => {
        const base = 400 + i * OPP_MOVE_MS;
        const steps = 6;
        for (let k = 0; k <= steps; k++) {
          const row = Math.round((m.row * k) / steps);
          const col = Math.round(((SIZE - 3) / 2) + ((m.col - (SIZE - 3) / 2) * k) / steps);
          later(() => setOpp({ name: m.name, at: [row, col] }), base + k * 120);
        }
        later(() => {
          setOpp(null);
          setBoard((b) => {
            const nb = b.slice();
            for (const [r, c] of cellsOf(m)) nb[idx(r, c)] = THEM;
            return nb;
          });
        }, base + steps * 120 + 350);
      });
      later(() => goTurn(index + 1), 400 + next.moves.length * OPP_MOVE_MS + 300);
    } else {
      later(() => setFinished(true), 2600);
    }
  };

  const restart = () => {
    for (const id of timers.current) clearTimeout(id);
    timers.current = [];
    setBoard(START);
    setClearing(null);
    setOpp(null);
    setFinished(false);
    goTurn(0);
  };

  /* ------------------------------------------------ ドラッグ（対局画面と同じ計算） */

  const putDrag = (next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
  };
  const targetFor = (page: { x: number; y: number }, grab: Grab) =>
    boardRect.current ? boardTargetFor(page, grab, boardRect.current, DRAG_LIFT) : null;
  const check = (handIndex: number, target: { row: number; col: number } | null) => {
    const item = hand[handIndex];
    return !!item && !!target && canPlace(board, pieceByName(item.name), target.row, target.col);
  };

  const onDragStart = (handIndex: number, grab: Grab, page: { x: number; y: number }) => {
    const target = targetFor(page, grab);
    putDrag({ handIndex, grab, start: page, page, target, valid: check(handIndex, target) });
  };
  const onDragMove = (finger: { x: number; y: number }) => {
    const prev = dragRef.current;
    if (!prev) return;
    const moved = amplifiedPoint(prev.start, finger, dragGain);
    const target = targetFor(moved, prev.grab);
    putDrag({ ...prev, page: moved, target, valid: check(prev.handIndex, target) });
  };
  const onDragEnd = () => {
    const d = dragRef.current;
    putDrag(null);
    if (!d || !d.target || !d.valid || turn.kind !== 'me') return;
    const goal = left[d.handIndex];
    // 決めてある場所でなければ置かせない（点滅しているところへ案内する）
    if (!goal || goal.row !== d.target.row || goal.col !== d.target.col) {
      setNote(turn.message === 'clear' ? t.tutorial.tryHint : t.tutorial.tryBlink);
      return;
    }
    const next = board.slice();
    for (const [r, c] of cellsOf(goal)) next[idx(r, c)] = ME;
    const cleared = clearLines(next, CONFIG.CLEAR_RUN);
    setBoard(next);
    if (cleared.count > 0) setClearing({ ...cleared, by: 0 });
    const rest = left.filter((_, i) => i !== d.handIndex);
    setLeft(rest);
    if (rest.length > 0) {
      setNote(t.tutorial.oneMore);
      return;
    }
    setNote(turn.message === 'place' ? t.tutorial.placed : turn.message === 'clear' ? t.tutorial.cleared : null);
    later(() => goTurn(turnIndex + 1), turn.message === 'clear' ? 1400 : turn.message === 'place' ? 900 : 300);
  };

  /* ------------------------------------------------ 表示 */

  const preview: BoardPreview | null = useMemo(() => {
    if (drag && drag.target) {
      const item = hand[drag.handIndex];
      if (item) return { cells: previewCells(item.cells, drag.target), valid: drag.valid };
    }
    if (myTurn && blink) return { cells: left.flatMap(cellsOf), valid: true };
    return null;
  }, [drag, hand, myTurn, blink, left]);

  const opponentPreview: BoardPreview | null = opp
    ? { cells: previewCells(pieceByName(opp.name).cells, { row: opp.at[0], col: opp.at[1] }), valid: true }
    : null;

  const message =
    note ??
    (turn.kind === 'opp' ? t.tutorial.oppTurn
      : turn.kind === 'end' ? t.tutorial.step4
      : turn.message === 'place' ? t.tutorial.step1
      : turn.message === 'clear' ? t.tutorial.step2
      : t.tutorial.myTurn);
  // 上の点：置く・消す・相手の番・あなたの番（最後）
  const progress = Math.min(turnIndex, 3);

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.top}>
        <View style={styles.dots}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.dot, i <= progress && styles.dotOn]} />
          ))}
        </View>
        <Pressable onPress={onExit} hitSlop={12} accessibilityRole="button">
          <Text style={styles.skip}>{t.tutorial.skip}</Text>
        </Pressable>
      </View>

      <View style={styles.messageBox}>
        <Text style={styles.message}>{message}</Text>
      </View>

      <View style={styles.middle}>
        {/* 最後：相手の次の手札（どれも入らないので赤く光る） */}
        <View style={styles.oppHand}>
          {turn.kind === 'end' ? (
            <Hand
              hand={END_OPP_HAND.map(toHandItem)}
              color={seatColor(1)}
              cellSize={Math.max(8, Math.round(handCellSize * 0.6))}
              enabled={false}
              stuckIndexes={[0, 1, 2]}
              draggingIndex={null}
              onDragStart={() => {}}
              onDragMove={() => {}}
              onDragEnd={() => {}}
            />
          ) : null}
        </View>
        <Board
          board={board}
          size={boardSize}
          preview={preview}
          opponentPreview={opponentPreview}
          clearing={clearing}
          stuck={turn.kind === 'end'}
          turnColor={turn.kind === 'opp' ? seatColor(1) : turn.kind === 'me' ? seatColor(0) : undefined}
          onMeasured={(rect) => { boardRect.current = rect; }}
        />
      </View>

      <View style={styles.handArea}>
        <Hand
          hand={hand}
          color={seatColor(0)}
          cellSize={handCellSize}
          enabled={myTurn}
          draggingIndex={drag ? drag.handIndex : null}
          onDragStart={onDragStart}
          onDragMove={onDragMove}
          onDragEnd={onDragEnd}
        />
      </View>

      {drag && hand[drag.handIndex] ? <Ghost drag={drag} item={hand[drag.handIndex]} cellSize={boardRect.current?.cellSize ?? 24} /> : null}

      {finished ? <Finish onPlay={onPlay} onAgain={restart} onExit={onExit} /> : null}
    </View>
  );
}

function Ghost({ drag, item, cellSize }: { drag: DragState; item: HandItem; cellSize: number }) {
  const frame = 4 * cellSize + 3 * CELL_GAP;
  const { left, top } = ghostPosition(drag.page, drag.grab, cellSize, DRAG_LIFT);
  const pieceW = item.width * cellSize + (item.width - 1) * CELL_GAP;
  const pieceH = item.height * cellSize + (item.height - 1) * CELL_GAP;
  return (
    <View pointerEvents="none" style={[styles.ghost, { left: left - (frame - pieceW) / 2, top: top - (frame - pieceH) / 2 }]}>
      <PieceView
        cells={item.cells}
        width={item.width}
        height={item.height}
        cellSize={cellSize}
        frame={frame}
        color={drag.valid ? seatColor(0) : COLORS.ng}
        opacity={0.9}
      />
    </View>
  );
}

function Finish({ onPlay, onAgain, onExit }: { onPlay: () => void; onAgain: () => void; onExit: () => void }) {
  const { t } = useI18n();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }).start(); }, [fade]);
  return (
    <Animated.View style={[styles.overlay, { opacity: fade }]}>
      <View style={styles.card}>
        <Text style={styles.cardEyebrow}>WIN</Text>
        <Text style={styles.cardTitle}>{t.tutorial.doneTitle}</Text>
        <Text style={styles.cardBody}>{t.tutorial.doneBody}</Text>
        <Pressable onPress={onPlay} accessibilityRole="button" style={({ pressed }) => [styles.primary, pressed && BUTTON_SUNK]}>
          <Text style={styles.primaryText}>{t.tutorial.play}</Text>
        </Pressable>
        <View style={styles.cardRow}>
          <Pressable onPress={onAgain} accessibilityRole="button" style={({ pressed }) => [styles.secondary, pressed && BUTTON_SUNK]}>
            <Text style={styles.secondaryText}>{t.tutorial.again}</Text>
          </Pressable>
          <Pressable onPress={onExit} accessibilityRole="button" style={({ pressed }) => [styles.secondary, pressed && BUTTON_SUNK]}>
            <Text style={styles.secondaryText}>{t.common.toMenu}</Text>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm, minHeight: 44 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 22, height: 6, borderRadius: 3, backgroundColor: COLORS.border },
  dotOn: { backgroundColor: COLORS.ok },
  skip: { color: COLORS.textMuted, fontSize: 15, fontWeight: '700' },
  messageBox: { paddingHorizontal: SPACING.xl, paddingTop: SPACING.md, minHeight: 72, justifyContent: 'center' },
  message: { color: COLORS.text, fontSize: 18, fontWeight: '800', textAlign: 'center', lineHeight: 26 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACING.md },
  oppHand: { minHeight: 56, justifyContent: 'center' },
  handArea: { alignItems: 'center', paddingBottom: SPACING.xl, minHeight: 120, justifyContent: 'center' },
  ghost: { position: 'absolute' },
  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(26,31,39,0.45)', alignItems: 'center', justifyContent: 'center', padding: SPACING.lg,
  },
  card: {
    width: '100%', maxWidth: 360, backgroundColor: COLORS.surface, borderRadius: RADIUS.card,
    padding: SPACING.xl, alignItems: 'center', gap: SPACING.sm,
  },
  cardEyebrow: { color: COLORS.okText, fontSize: 13, fontWeight: '900', letterSpacing: 2 },
  cardTitle: { color: COLORS.text, fontSize: 26, fontWeight: '900' },
  cardBody: { color: COLORS.textMuted, fontSize: 14, textAlign: 'center', lineHeight: 21, marginBottom: SPACING.sm },
  primary: {
    ...BUTTON_RAISED, alignSelf: 'stretch', height: 52, borderRadius: RADIUS.card, backgroundColor: COLORS.ok,
    alignItems: 'center', justifyContent: 'center',
  },
  primaryText: { color: COLORS.onAccent, fontSize: 17, fontWeight: '900' },
  cardRow: { flexDirection: 'row', gap: SPACING.sm, alignSelf: 'stretch', marginTop: SPACING.xs },
  secondary: {
    ...BUTTON_RAISED_PLAIN, flex: 1, height: 46, borderRadius: RADIUS.card, backgroundColor: COLORS.surface,
    borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center',
  },
  secondaryText: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
});

/**
 * ひとりで遊ぶモードの一覧。ホームの「ひとりで」から開く。
 *
 * 1行に1モード。左に小さな盤面（どんなモードか一目で分かるプレビュー）、右に名前・説明・進み具合。
 *   今日の1問 / 問題 / 詰ませ問題 / 盤面おそうじ … 決まった盤面に3つのピースを置き切る
 *   せり上がりサバイバル / 3分チャレンジ … 記録（自己ベスト）を伸ばす
 * ひとりで遊ぶモードを足すときはここに並べる。
 */
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CLEANUP_PUZZLES } from '../game/cleanupPuzzles';
import { dailyPuzzle, dayKey } from '../game/daily';
import { SIZE } from '../game/engine';
import { puzzleBoard } from '../game/puzzle';
import { PUZZLES } from '../game/puzzles';
import { JUNK, junkRow } from '../game/survival';
import { TRAP_PUZZLES } from '../game/trapPuzzles';
import { PUZZLE_COUNTS, useSoloProgress, type PuzzleSet } from '../hooks/soloRecords';
import { useI18n } from '../i18n';
import { BoardBackdrop } from '../ui/BoardBackdrop';
import { MiniBoard } from '../ui/MiniBoard';
import { COLORS, RADIUS, SPACING } from '../ui/theme';

/** 一覧から直接始めるモード */
export type SoloStart = 'daily' | 'survival' | 'timeAttack';

interface Props {
  onStart: (mode: SoloStart) => void;
  onOpenList: (set: PuzzleSet) => void;
}

const PREVIEW = 76;
const MINE = 1;

/** 盤面を文字で書いたもの（'#' = 置いてあるブロック）を、マスの値に直す */
function fromRows(rows: readonly string[], value: number): number[] {
  const board: number[] = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) board.push(rows[r]?.[c] === '#' ? value : 0);
  return board;
}

/** サバイバルのプレビュー。下の3行がせり上がったブロック、その上に自分のブロック */
function survivalPreview(): number[] {
  const board = fromRows(['........', '........', '........', '...#....', '..###...', '.##..#..'], MINE);
  for (let k = 0; k < 3; k++) {
    const row = junkRow(7, k);
    for (let c = 0; c < SIZE; c++) if (row[c]) board[(SIZE - 3 + k) * SIZE + c] = JUNK;
  }
  for (let c = 0; c < SIZE; c++) if (board[(SIZE - 3) * SIZE + c] === 0 && c % 3 === 0) board[(SIZE - 3) * SIZE + c] = MINE;
  return board;
}

/** 3分チャレンジのプレビュー。消える寸前の並び（5つ並び）が見える盤面 */
const TIME_ATTACK_PREVIEW = fromRows(
  ['........', '.#......', '.#..##..', '.#...#..', '.#####..', '.#......', '....##..', '........'],
  MINE
);

export function SoloScreen({ onStart, onOpenList }: Props) {
  const { t } = useI18n();
  const progress = useSoloProgress();
  const today = useMemo(() => new Date(), []);
  const doneToday = progress.dailyDays.has(dayKey(today));

  const previews = useMemo(
    () => ({
      daily: puzzleBoard(dailyPuzzle(today)),
      puzzle: puzzleBoard(PUZZLES[Math.min(progress.cleared.puzzle, PUZZLES.length - 1)]),
      trap: puzzleBoard(TRAP_PUZZLES[0]),
      cleanup: puzzleBoard(CLEANUP_PUZZLES[0]),
      survival: survivalPreview(),
      timeAttack: TIME_ATTACK_PREVIEW,
    }),
    [today, progress.cleared.puzzle]
  );

  const cleared = (set: PuzzleSet) => t.solo.progressCleared(progress.cleared[set], PUZZLE_COUNTS[set]);

  return (
    <View style={styles.root}>
      {/* 後ろにホームと同じ、ゆっくり動く盤面を敷く */}
      <BoardBackdrop />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <Text style={styles.screenTitle}>{t.solo.title}</Text>

        <ModeRow
          board={previews.daily}
          label={t.solo.daily}
          note={t.solo.dailyNote}
          progress={doneToday ? t.solo.dailyDoneToday : t.solo.dailyNotYet}
          highlight={doneToday}
          onPress={() => onStart('daily')}
        />
        <ModeRow
          board={previews.puzzle}
          label={t.solo.puzzles}
          note={t.solo.puzzlesNote}
          progress={cleared('puzzle')}
          onPress={() => onOpenList('puzzle')}
        />
        <ModeRow
          board={previews.trap}
          label={t.solo.trap}
          note={t.solo.trapNote}
          progress={cleared('trap')}
          onPress={() => onOpenList('trap')}
        />
        <ModeRow
          board={previews.cleanup}
          label={t.solo.cleanup}
          note={t.solo.cleanupNote}
          progress={cleared('cleanup')}
          onPress={() => onOpenList('cleanup')}
        />
        <ModeRow
          board={previews.survival}
          badge="↑"
          label={t.solo.survival}
          note={t.solo.survivalNote}
          progress={progress.survivalBest > 0 ? t.solo.progressBestTurns(progress.survivalBest) : t.solo.progressNoRecord}
          onPress={() => onStart('survival')}
        />
        <ModeRow
          board={previews.timeAttack}
          badge="3:00"
          label={t.solo.timeAttack}
          note={t.solo.timeAttackNote}
          progress={progress.timeAttackBest > 0 ? t.solo.progressBestBlocks(progress.timeAttackBest) : t.solo.progressNoRecord}
          onPress={() => onStart('timeAttack')}
        />
      </ScrollView>
    </View>
  );
}

function ModeRow({
  board, badge, label, note, progress, highlight = false, onPress,
}: {
  board: readonly number[];
  /** プレビューの右下に重ねる短い印 */
  badge?: string;
  label: string;
  note: string;
  progress: string;
  highlight?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}。${note}。${progress}`}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <MiniBoard board={board} size={PREVIEW}>
        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </MiniBoard>
      <View style={styles.cardText}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.note}>{note}</Text>
        <Text style={[styles.progress, highlight && styles.progressDone]}>{progress}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  scroll: { flex: 1 },
  content: { padding: SPACING.lg, gap: SPACING.md },

  screenTitle: { color: COLORS.text, fontSize: 24, fontWeight: '800', marginBottom: SPACING.xs },

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardPressed: { backgroundColor: COLORS.surfaceRaised },
  cardText: { flex: 1, gap: 3 },
  label: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  note: { color: COLORS.textMuted, fontSize: 12, lineHeight: 17 },
  progress: { color: COLORS.textFaint, fontSize: 12, fontWeight: '700', marginTop: 2 },
  progressDone: { color: COLORS.okText },
  chevron: { color: COLORS.textFaint, fontSize: 22, fontWeight: '400' },

  badge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.gold,
  },
  badgeText: { color: COLORS.onAccent, fontSize: 10, fontWeight: '900' },
});

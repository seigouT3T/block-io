/**
 * 手札。
 *
 * ランクマッチ・CPU対戦・ソロは3枚、パーティーマッチは1枚が配られる。
 * 自分の手番のときだけ、ここからピースを盤面へドラッグできる。
 *
 * ドラッグの状態そのものは GameScreen が持つ。ここは
 * 「どのピースの、どのマスを掴んだか」を伝えるところまでを受け持つ。
 */
import React, { useMemo } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';

import type { HandItem } from '../game/engine';
import { PieceView } from './PieceView';
import { CELL_GAP, COLORS, RADIUS, SPACING } from './theme';

/** 掴んだ位置（ピースの何行目・何列目か） */
export interface Grab {
  row: number;
  col: number;
}

interface Props {
  hand: HandItem[];
  /** 今の手番の人の色 */
  color: string;
  /** 手札のマスの大きさ */
  cellSize: number;
  /** 自分の手番で、まだ置けるときだけ true */
  enabled: boolean;
  /** 詰んだときに赤く光らせる手札の番号 */
  stuckIndexes?: number[];
  onDragStart: (handIndex: number, grab: Grab, page: { x: number; y: number }) => void;
  onDragMove: (page: { x: number; y: number }) => void;
  onDragEnd: () => void;
  /** ドラッグ中のピース（手札側では薄く見せる） */
  draggingIndex: number | null;
}

/** 手札1枠の幅。いちばん大きいピース（4マス）が入る大きさにしておく */
const SLOT_CELLS = 4;

const NO_CELLS: readonly (readonly [number, number])[] = [];

function HandComponent({
  hand,
  color,
  cellSize,
  enabled,
  stuckIndexes = [],
  onDragStart,
  onDragMove,
  onDragEnd,
  draggingIndex,
}: Props) {
  const slotSize = SLOT_CELLS * cellSize + (SLOT_CELLS - 1) * CELL_GAP;

  // ピースごとに PanResponder を作る。hand の中身が変わったら作り直す
  const responders = useMemo(
    () =>
      hand.map((item, index) =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => enabled && !item.used,
          onMoveShouldSetPanResponder: () => enabled && !item.used,

          onPanResponderGrant: (evt) => {
            const { locationX, locationY, pageX, pageY } = evt.nativeEvent;

            // 枠の中でピースは中央に置いてあるので、その分を引いてから
            // 「ピースの何行目・何列目を掴んだか」に直す
            const pieceW = item.width * cellSize + (item.width - 1) * CELL_GAP;
            const pieceH = item.height * cellSize + (item.height - 1) * CELL_GAP;
            const offsetX = (slotSize - pieceW) / 2;
            const offsetY = (slotSize - pieceH) / 2;

            const col = Math.floor((locationX - offsetX) / (cellSize + CELL_GAP));
            const row = Math.floor((locationY - offsetY) / (cellSize + CELL_GAP));

            onDragStart(
              index,
              {
                row: Math.max(0, Math.min(item.height - 1, row)),
                col: Math.max(0, Math.min(item.width - 1, col)),
              },
              { x: pageX, y: pageY }
            );
          },

          onPanResponderMove: (evt) => {
            onDragMove({ x: evt.nativeEvent.pageX, y: evt.nativeEvent.pageY });
          },

          onPanResponderRelease: onDragEnd,
          onPanResponderTerminate: onDragEnd,
        })
      ),
    [hand, enabled, cellSize, slotSize, onDragStart, onDragMove, onDragEnd]
  );

  return (
    <View style={styles.row}>
      {hand.map((item, index) => {
        const stuck = stuckIndexes.includes(index);
        const dragging = draggingIndex === index;

        return (
          <View
            // 枠ごとに GL を持つので、配り直しても作り直さないよう番号だけで見分ける
            key={index}
            {...responders[index].panHandlers}
            style={[
              styles.slot,
              { width: slotSize, height: slotSize },
              enabled && !item.used && styles.slotReady,
              stuck && styles.slotStuck,
            ]}
          >
            <PieceView
              cells={item.used ? NO_CELLS : item.cells}
              width={item.width}
              height={item.height}
              cellSize={cellSize}
              frame={slotSize}
              color={stuck ? COLORS.ng : color}
              opacity={dragging ? 0.25 : 1}
            />
            {item.used ? <Text style={styles.usedMark}>置いた</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  slotReady: {
    backgroundColor: COLORS.surfaceRaised,
  },
  slotStuck: {
    borderColor: COLORS.ng,
    borderWidth: 2,
  },
  usedMark: {
    position: 'absolute',
    color: COLORS.textFaint,
    fontSize: 11,
    fontWeight: '600',
  },
});

export const Hand = React.memo(HandComponent);

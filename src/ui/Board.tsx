/**
 * 盤面（9x9）。
 *
 * 置いたブロックは「誰が置いたか」の色で残る。2人で1つの盤面を共有するので、
 * 盤面を見ただけで取り合いの状況が分かるようにしている。
 *
 * ドラッグ中の仮表示（置ける＝緑・置けない＝赤）と、
 * ラインが消えたときの光らせる演出もここが持つ。
 *
 * 描画そのものは three.js（board3d.ts）で、ここは expo-gl の GLView に載せるだけ。
 */
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { SIZE } from '../game/engine';
import type { ClearResult } from '../game/engine';

/** 消えたラインと、そろえた人（画面上の席。0 = 自分、1 = 相手） */
type ClearEvent = ClearResult & { by: number };
import { createBoardScene, type BoardScene } from './board3d';
import type { WinBurst as WinBurstInfo } from './endFx';
import { cellSizeFor } from './dragMath';
import { COLORS, RADIUS } from './theme';

/** 画面上での盤面の位置と大きさ。ドラッグした指の位置をマスに直すのに使う */
export interface BoardRect {
  pageX: number;
  pageY: number;
  size: number;
  cellSize: number;
}

export interface BoardPreview {
  /** 仮表示するマス（盤外にはみ出したぶんは呼び出し側で除いてある） */
  cells: [number, number][];
  valid: boolean;
  /** そこに置いたら消える、すでにあるブロックのマスの番号（白く光らせて知らせる） */
  clears?: number[];
}

interface Props {
  board: number[];
  size: number;
  preview: BoardPreview | null;
  /** オンライン対戦で、相手がいまドラッグしているピースの影（相手の色で薄く出す） */
  opponentPreview?: BoardPreview | null;
  /** 直前に消えたライン。変わるたびに消える演出を流す */
  clearing: ClearEvent | null;
  /** 詰んだときに、置けなかったことを示すため盤面を赤く縁取る */
  stuck?: boolean;
  /**
   * 今の手番の色。ふちをこの色にして、誰の番かを示す。
   * 対局画面から文字の表示を減らしたぶん、ここで伝えている。
   */
  turnColor?: string;
  onMeasured?: (rect: BoardRect) => void;
  /**
   * 試合が終わったときの演出（盤面のブロックを全部消す）。true になったら1回流す。
   * winner は勝った人のマスの値（1 = 自分、2 = 相手、勝ち負けが無ければ 0）
   */
  ending?: { winner: number } | null;
  /** 試合終了の演出が終わった */
  onEndDone?: () => void;
  /** 勝ったとき、はじけたブロックを盤面の外まで飛ばすための情報（WinBurst.tsx に渡す） */
  onWinBurst?: (burst: WinBurstInfo) => void;
}

// マスの位置の計算は dragMath と共有する。
// ここと指の位置の計算がずれると「見た目と置ける場所が1マスずれる」ので、
// 式を2か所に書かないようにしている（3D描画の board3d.ts も同じ式を使う）。
export { cellOffset, cellSizeFor } from './dragMath';

function BoardComponent({
  board, size, preview, opponentPreview = null, clearing, stuck, turnColor, onMeasured, ending, onEndDone, onWinBurst,
}: Props) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const scene = useRef<BoardScene | null>(null);
  // GL の準備ができる前に届いた盤面も、準備ができた時点で描けるようにしておく
  const latest = useRef({ board, preview, opponentPreview });
  latest.current = { board, preview, opponentPreview };

  // エンジンは盤面の配列を作り直さずに中身を書き換えるので、board の参照では
  // 変化を見分けられない（CPUの手が描かれなくなる）。描画のたびに渡し、
  // 変わったかどうかは board3d 側が前回の写しと比べて決める
  useEffect(() => {
    scene.current?.update({ board, preview, opponentPreview });
  });

  // ブロックが消えたときの演出（1列まるごとなら派手な4種類、それ以外は静かな8種類からランダム。clearFx.ts / board3d.ts）
  useEffect(() => {
    if (!clearing || clearing.count === 0) return;
    scene.current?.playClear(clearing, clearing.by + 1);
  }, [clearing]);

  // 試合終了の演出（勝者の色に染まって打ち上がる。endFx.ts / board3d.ts）
  const onEndDoneRef = useRef(onEndDone);
  onEndDoneRef.current = onEndDone;
  const onWinBurstRef = useRef(onWinBurst);
  onWinBurstRef.current = onWinBurst;
  const endWinner = ending ? ending.winner : null;
  useEffect(() => {
    if (endWinner === null) return;
    // GL の準備ができていなければ演出は流せないので、すぐ終わったことにする
    if (!scene.current) { onEndDoneRef.current?.(); return; }
    scene.current.playEnd(
      endWinner,
      () => onEndDoneRef.current?.(),
      onWinBurstRef.current ? (b) => onWinBurstRef.current?.(b) : undefined
    );
  }, [endWinner]);

  useEffect(() => () => scene.current?.dispose(), []);

  const handleContextCreate = (gl: ExpoWebGLRenderingContext) => {
    scene.current?.dispose();
    scene.current = createBoardScene(gl as unknown as WebGL2RenderingContext, {
      size,
      pixelWidth: gl.drawingBufferWidth,
      pixelHeight: gl.drawingBufferHeight,
      endFrame: () => gl.endFrameEXP(),
    });
    scene.current.update(latest.current);
  };

  const handleLayout = (_e: LayoutChangeEvent) => {
    // 指の位置（画面座標）とマスを対応づけるので、画面上の絶対位置が必要になる
    ref.current?.measureInWindow((pageX, pageY, width) => {
      onMeasured?.({ pageX, pageY, size: width, cellSize: cellSizeFor(width) });
    });
  };

  return (
    <View
      ref={ref}
      onLayout={handleLayout}
      style={[
        styles.board,
        { width: size, height: size },
        turnColor ? { borderColor: turnColor, borderWidth: 2 } : null,
        stuck && styles.boardStuck,
      ]}
    >
      {/* 盤面の大きさが変わったら作り直す（座標の対応が size で決まるため） */}
      <GLView
        key={size}
        pointerEvents="none"
        style={[styles.gl, { width: size, height: size }]}
        onContextCreate={handleContextCreate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    backgroundColor: COLORS.boardBg,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    position: 'relative',
    overflow: 'hidden',
  },
  boardStuck: {
    borderColor: COLORS.ng,
    borderWidth: 2,
  },
  // マスは 2D のときと同じく、ふちの内側の左上を原点にして並べる
  gl: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});

export const Board = React.memo(BoardComponent);

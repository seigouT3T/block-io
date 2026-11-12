/**
 * ピース1枚の見た目。手札の表示と、ドラッグ中に指について来るピースの両方で使う。
 *
 * 描画は three.js（piece3d.ts）で、盤面と同じ立体のブロックに見せる。
 * 一辺 frame の正方形の枠を取り、その中央にピースを描く。
 * 枠の大きさが変わらないかぎり GL は作り直さないので、
 * 手札が配り直されたときやドラッグを始めたときにちらつかない。
 */
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { createPieceScene, type PieceScene } from './piece3d';
import { CELL_GAP } from './theme';

interface Props {
  cells: readonly (readonly [number, number])[];
  width: number;
  height: number;
  cellSize: number;
  color: string;
  /** 描く枠の一辺（pt）。ピースはこの中央に置く */
  frame: number;
  /** マスの間の隙間。盤面と合わせたいときに指定する */
  gap?: number;
  opacity?: number;
}

function PieceViewComponent({ cells, width, height, cellSize, color, frame, gap = CELL_GAP, opacity = 1 }: Props) {
  const scene = useRef<PieceScene | null>(null);
  // GL の準備ができる前に届いた中身も、準備ができた時点で描けるようにしておく
  const latest = useRef({ cells, width, height, color });
  latest.current = { cells, width, height, color };

  useEffect(() => {
    scene.current?.update({ cells, width, height, color });
  }, [cells, width, height, color]);

  useEffect(() => () => scene.current?.dispose(), []);

  const handleContextCreate = (gl: ExpoWebGLRenderingContext) => {
    scene.current?.dispose();
    scene.current = createPieceScene(gl as unknown as WebGL2RenderingContext, {
      frame,
      cellSize,
      gap,
      pixelWidth: gl.drawingBufferWidth,
      pixelHeight: gl.drawingBufferHeight,
      endFrame: () => gl.endFrameEXP(),
    });
    scene.current.update(latest.current);
  };

  return (
    // 触ったときの座標を手札の枠からの相対で取りたいので、
    // 中には触らせない（手札のドラッグ開始位置の計算に使う）
    <View pointerEvents="none" style={{ width: frame, height: frame, opacity }}>
      {/* 大きさが変わったら作り直す（ブロックの形が cellSize で決まるため） */}
      <GLView
        key={`${frame}-${cellSize}-${gap}`}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        onContextCreate={handleContextCreate}
      />
    </View>
  );
}

export const PieceView = React.memo(PieceViewComponent);

/**
 * 勝ったときに、はじけたブロックを盤面の外まで飛ばす重ね絵。対局画面のいちばん上に、画面いっぱいに敷く（触れない）。
 * 描画は burst3d.ts。試合終了の演出のあいだだけ置く（ふだんの対局では大きな絵を描かない）。
 *
 * 盤面（board3d.ts）が演出を始めるときに渡す WinBurst を受け取り、
 * 描けるようになったら burst.ready を立てる。盤面はそれを見て、はじけたあとを自分では描かなくなる。
 */
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import type { BoardRect } from './Board';
import { createBurstScene, type BurstScene } from './burst3d';
import type { WinBurst as WinBurstInfo } from './endFx';

interface Props {
  burst: WinBurstInfo;
  /** 盤面の画面上の位置（Board の onMeasured） */
  boardRect: BoardRect;
  /** 盤面のふちの太さ（マスの原点はふちの内側） */
  boardBorder?: number;
  /** 描き終わった（呼び出し側がこれを外す） */
  onDone: () => void;
}

export function WinBurst({ burst, boardRect, boardBorder = 1, onDone }: Props) {
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const scene = useRef<BurstScene | null>(null);
  const frame = useRef<number | null>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    scene.current?.dispose();
    scene.current = null;
    // 外されたら、盤面の中で描く方へ戻す
    burst.ready = false;
  }, [burst]);

  const handleContextCreate = (gl: ExpoWebGLRenderingContext) => {
    // 重ね絵の画面上の位置を測ってから、盤面との位置関係を決める
    root.current?.measureInWindow((x, y, width, height) => {
      scene.current?.dispose();
      scene.current = createBurstScene(gl as unknown as WebGL2RenderingContext, {
        width,
        height,
        pixelWidth: gl.drawingBufferWidth,
        pixelHeight: gl.drawingBufferHeight,
        offsetX: boardRect.pageX - x + boardBorder,
        offsetY: boardRect.pageY - y + boardBorder,
        burst,
        endFrame: () => gl.endFrameEXP(),
      });
      burst.ready = true;
      const loop = () => {
        const s = scene.current;
        if (!s) return;
        if (s.render(performance.now())) frame.current = requestAnimationFrame(loop);
        else done.current();
      };
      loop();
    });
  };

  return (
    <View ref={root} pointerEvents="none" style={styles.fill}>
      <GLView style={styles.fill} onContextCreate={handleContextCreate} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
});

/**
 * 画面全体を覆う、2色のブロックの幕。対戦前の画面（VersusIntro）の終わりと、対局画面の始まりをつなぐ。
 * 描画は three.js（curtain3d.ts）で、対局のブロックと同じ形・同じ光り方の立体のブロックにする。
 *
 *   crack … 桃色と青緑の面が、割れ目に近い行から外へ、立体のブロックにせり上がる。終わると画面はブロックで覆われたまま
 *   clear … ブロックで覆われた状態から、上の行から手前に倒れながら落ちて消え、下の画面（対局画面）が現れる
 *
 * 時間は呼び出し側が clock で渡す（その段階の始まりを 0 とした秒。始まる前は負）。
 * 毎フレーム clock を読んで描く。
 */
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { CLEAR_SECONDS, CRACK_SECONDS, createCurtainScene, type CurtainMode, type CurtainScene } from './curtain3d';

export { CLEAR_SECONDS, CRACK_SECONDS };

interface Props {
  mode: CurtainMode;
  /** いまが、その段階の始まりから何秒目か */
  clock: () => number;
}

export function BlockCurtain({ mode, clock }: Props) {
  const { width, height } = useWindowDimensions();
  const scene = useRef<CurtainScene | null>(null);
  const frame = useRef<number | null>(null);
  const clockRef = useRef(clock);
  clockRef.current = clock;

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    scene.current?.dispose();
    scene.current = null;
  }, []);

  const handleContextCreate = (gl: ExpoWebGLRenderingContext) => {
    scene.current?.dispose();
    scene.current = createCurtainScene(gl as unknown as WebGL2RenderingContext, {
      mode,
      width,
      height,
      pixelWidth: gl.drawingBufferWidth,
      pixelHeight: gl.drawingBufferHeight,
      endFrame: () => gl.endFrameEXP(),
    });
    const loop = () => {
      const s = scene.current;
      if (!s) return;
      const t = clockRef.current();
      s.render(t);
      const end = mode === 'crack' ? CRACK_SECONDS : CLEAR_SECONDS;
      // 終わったら止める（crack は覆ったまま、clear は消えたまま）
      if (t <= end + 0.05) frame.current = requestAnimationFrame(loop);
    };
    loop();
  };

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <GLView key={`${mode}-${width}-${height}`} style={StyleSheet.absoluteFill} onContextCreate={handleContextCreate} />
    </View>
  );
}

/**
 * 対局画面の上にかぶせて、ブロックの幕を上の行から消していく（VersusIntro の crack の続き）。
 * 消え終わったら onDone を呼ぶ（呼び出し側がこれを外す）。
 */
export function CurtainReveal({ onDone }: { onDone: () => void }) {
  const startedAt = useRef<number | null>(null);
  const finished = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    done.current();
  };
  useEffect(() => {
    // GL の準備が遅れても、決まった時間で必ず外す
    const id = setTimeout(finish, (CLEAR_SECONDS + 1.5) * 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const clock = () => {
    const now = Date.now();
    if (startedAt.current === null) startedAt.current = now;
    const t = (now - startedAt.current) / 1000;
    if (t > CLEAR_SECONDS + 0.04) setTimeout(finish, 0);
    return t;
  };
  return <BlockCurtain mode="clear" clock={clock} />;
}

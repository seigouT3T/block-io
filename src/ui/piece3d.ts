/**
 * ピース1枚の3D描画（three.js）。手札と、ドラッグ中に指について来るピースで使う。
 *
 * ブロックの形と光の当て方は盤面（board3d.ts）と同じにしてあり、
 * 手札から盤面へ持っていっても同じものに見える。
 *
 * 描画先は「枠」（正方形）で、ピースはその中央に描く。
 * 枠の大きさを固定しておけば、ピースが入れ替わっても GL を作り直さずに済む。
 * 中央に置くのは、手札の掴んだマスの計算（Hand.tsx）が同じ前提で書かれているため。
 */
import * as THREE from 'three';

import {
  BLOCK_HEIGHT,
  createBlockGeometry,
  createBlockMaterial,
  createLitScene,
  createRenderer,
} from './board3d';

export interface PieceSceneState {
  cells: readonly (readonly [number, number])[];
  width: number;
  height: number;
  color: string;
}

export interface PieceScene {
  update(state: PieceSceneState): void;
  dispose(): void;
}

interface Options {
  /** 枠の一辺（pt） */
  frame: number;
  cellSize: number;
  /** マスの間の隙間 */
  gap: number;
  /** 描画先の大きさ（px） */
  pixelWidth: number;
  pixelHeight: number;
  /** フレームを画面に出す（expo-gl の endFrameEXP）。ブラウザでは不要 */
  endFrame?: () => void;
}

export function createPieceScene(gl: WebGL2RenderingContext, opts: Options): PieceScene {
  const { frame, cellSize: cs, gap, pixelWidth, pixelHeight, endFrame } = opts;

  const renderer = createRenderer(gl, pixelWidth, pixelHeight);
  // 下の手札の枠や盤面が透けて見えるように、背景は塗らない
  renderer.setClearColor(0x000000, 0);

  // 盤面と同じく、左上が (0, 0)、画面の下向きを -y にとる
  const camera = new THREE.OrthographicCamera(0, frame, 0, -frame, 1, cs * 20);
  camera.position.set(0, 0, cs * 10);

  const scene = createLitScene();
  const geo = createBlockGeometry(cs);
  // ピースは1色なので、材質は全ブロックで1つを共有する
  const mat = createBlockMaterial();

  const blocks: THREE.Mesh[] = [];
  const step = cs + gap;

  const draw = () => {
    renderer.render(scene, camera);
    endFrame?.();
  };

  return {
    update({ cells, width, height, color }) {
      // 足りない分だけ作る（いちばん大きいピースでも4マス）
      while (blocks.length < cells.length) {
        const block = new THREE.Mesh(geo, mat);
        block.position.z = (cs * BLOCK_HEIGHT) / 2;
        scene.add(block);
        blocks.push(block);
      }

      const left = (frame - (width * cs + (width - 1) * gap)) / 2;
      const top = (frame - (height * cs + (height - 1) * gap)) / 2;
      blocks.forEach((block, i) => {
        block.visible = i < cells.length;
        if (!block.visible) return;
        const [r, c] = cells[i];
        block.position.x = left + c * step + cs / 2;
        block.position.y = -(top + r * step + cs / 2);
      });
      mat.color.set(color);

      draw();
    },

    dispose() {
      mat.dispose();
      geo.dispose();
      renderer.dispose();
    },
  };
}

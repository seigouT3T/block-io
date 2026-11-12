/**
 * 画面全体を覆う、2色のブロックの幕の3D描画（three.js）。対戦前の画面（VersusIntro）の終わりと、対局画面の始まりをつなぐ。
 *
 * ブロックの形・材質・光の当て方は盤面（board3d.ts）と同じものを使い、対局のブロックと同じに見せる。
 * マスは正方形（画面の幅を8で割った大きさ）で、真ん中（割れ目）から上が相手の桃色、下が自分の青緑。
 *
 *   crack … 割れ目に近い行から外へ、平たい板がせり上がって立体のブロックになり、すき間（盤面の暗い地）が見えてくる。
 *            終わると画面はブロックで覆われたまま
 *   clear … ブロックで覆われた状態から、上の行から手前に倒れながら落ちて消え、下の画面（対局画面）が現れる
 *
 * 時間（秒）は呼び出し側が render に渡す。0 がその段階の始まり。
 */
import * as THREE from 'three';

import { BLOCK_HEIGHT, createBlockGeometry, createLitScene, createRenderer } from './board3d';
import { COLORS, seatColor } from './theme';

export type CurtainMode = 'crack' | 'clear';

/** crack の長さ（最後のマスがブロックになり終わるまで。秒） */
export const CRACK_SECONDS = 0.5;
/** clear の長さ（最後の行が消え終わるまで。秒） */
export const CLEAR_SECONDS = 1.05;

/** マスの間のすき間（対局の盤面と同じくらい） */
const GAP = 3;
/** せり上がる前の板。少し大きくして、となりと重ねてすき間を見せない */
const FLAT_SCALE = 1.12;
const FLAT_DEPTH = 0.08;

interface Options {
  mode: CurtainMode;
  /** 画面の大きさ（pt） */
  width: number;
  height: number;
  /** 描画先の大きさ（px） */
  pixelWidth: number;
  pixelHeight: number;
  endFrame?: () => void;
}

export interface CurtainScene {
  /** t 秒目の姿を描く */
  render(t: number): void;
  dispose(): void;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
/** 行き過ぎてから戻る（ばね） */
const easeBack = (x: number) => {
  const c = 1.7;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};

interface Cell {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  x: number;
  y: number;
  /** 割れ目から何行目か（0 が割れ目に接する行） */
  fromSeam: number;
  /** 画面の上から何行目か */
  fromTop: number;
  col: number;
}

export function createCurtainScene(gl: WebGL2RenderingContext, opts: Options): CurtainScene {
  const { mode, width: w, height: h, pixelWidth, pixelHeight, endFrame } = opts;
  const cols = 8;
  const cs = w / cols;
  const half = Math.ceil(h / 2 / cs);
  const rowCount = half * 2;

  const renderer = createRenderer(gl, pixelWidth, pixelHeight);
  renderer.setClearColor(0x000000, 0);
  const camera = new THREE.OrthographicCamera(0, w, 0, -h, 1, cs * 40);
  camera.position.set(0, 0, cs * 20);
  const scene = createLitScene();

  const geo = createBlockGeometry(cs);
  const blockScale = (cs - GAP) / cs;
  const blockZ = (cs * BLOCK_HEIGHT) / 2;

  // 行ごとの暗い地（盤面と同じ色。ブロックのすき間に見える）
  const backGeo = new THREE.PlaneGeometry(w, cs + 0.5);
  const backs: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; fromSeam: number; fromTop: number }[] = [];

  const cells: Cell[] = [];
  for (let i = 0; i < rowCount; i++) {
    const top = i < half;
    const fromSeam = top ? half - 1 - i : i - half;
    const y = -(h / 2 + (i - half) * cs + cs / 2);
    const back = new THREE.Mesh(backGeo, new THREE.MeshBasicMaterial({ color: COLORS.boardBg, transparent: true }));
    back.position.set(w / 2, y, 0);
    scene.add(back);
    backs.push({ mesh: back, fromSeam, fromTop: i });
    for (let c = 0; c < cols; c++) {
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.45, color: seatColor(top ? 1 : 0), transparent: true });
      const mesh = new THREE.Mesh(geo, mat);
      const x = c * cs + cs / 2;
      mesh.position.set(x, y, blockZ);
      scene.add(mesh);
      cells.push({ mesh, x, y, fromSeam, fromTop: i, col: c });
    }
  }

  // 行の数が画面の大きさで変わっても、同じ長さで消え終わるようにする
  const rowStep = (CLEAR_SECONDS - 0.4) / rowCount;
  const crackAt = (fromSeam: number, col: number) => fromSeam * 0.026 + Math.abs(col - (cols - 1) / 2) * 0.01;

  const render = (t: number) => {
    if (mode === 'crack') {
      const shown = t >= 0;
      for (const b of backs) b.mesh.visible = shown && t >= crackAt(b.fromSeam, 0) - 0.04;
      for (const cell of cells) {
        const { mesh } = cell;
        mesh.visible = shown;
        if (!shown) continue;
        const p = clamp01((t - crackAt(cell.fromSeam, cell.col)) / 0.24);
        const k = easeBack(p);
        const xy = FLAT_SCALE + (blockScale - FLAT_SCALE) * k;
        const z = FLAT_DEPTH + (1 - FLAT_DEPTH) * k;
        mesh.scale.set(xy, xy, z);
        mesh.position.z = blockZ * z;
      }
    } else {
      for (const b of backs) {
        const start = 0.05 + b.fromTop * rowStep;
        b.mesh.material.opacity = 1 - clamp01((t - start - 0.12) / 0.22);
      }
      for (const cell of cells) {
        const { mesh } = cell;
        const start = 0.05 + cell.fromTop * rowStep;
        const p = clamp01((t - start) / 0.34);
        // 手前に倒れながら落ちて、小さくなって消える
        mesh.rotation.x = -1.25 * easeOut(p);
        mesh.position.y = cell.y - p * p * cs * 1.6;
        mesh.position.z = blockZ + p * cs * 1.5;
        const s = blockScale * (1 - 0.4 * p);
        mesh.scale.set(s, s, 1 - 0.4 * p);
        mesh.material.opacity = p < 0.45 ? 1 : 1 - (p - 0.45) / 0.55;
        mesh.visible = p < 1;
      }
    }
    renderer.render(scene, camera);
    endFrame?.();
  };

  return {
    render,
    dispose() {
      for (const cell of cells) cell.mesh.material.dispose();
      for (const b of backs) b.mesh.material.dispose();
      geo.dispose();
      backGeo.dispose();
      renderer.dispose();
    },
  };
}

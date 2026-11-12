/**
 * 勝ったときに、はじけたブロックを盤面の外まで飛ばす重ね絵（three.js）。WinBurst.tsx が画面いっぱいに敷く。
 *
 * 盤面の絵（board3d.ts）は盤面の大きさで切れるので、はじけたあとのブロックだけをここで描く。
 * 動きの式は endFx.ts の burstPose / fillBurstPose をそのまま使い、盤面の中と同じ時計（performance.now()）で進める。
 * 地は透明で、下の対局画面がそのまま見える。
 *
 * React Native を import しない。
 */
import * as THREE from 'three';

import { createBlockGeometry, createLitScene, createRenderer } from './board3d';
import { COL, createFxGeometries } from './clearFx';
import { burstPose, fillBurstPose, fillDelay, type WinBurst } from './endFx';

interface Options {
  /** 重ね絵の大きさ（pt） */
  width: number;
  height: number;
  pixelWidth: number;
  pixelHeight: number;
  /** 重ね絵の左上から見た、盤面のマスの原点（盤面の内側の左上）の位置（pt） */
  offsetX: number;
  offsetY: number;
  burst: WinBurst;
  endFrame?: () => void;
}

export interface BurstScene {
  /** now（performance.now()）の姿を描く。終わっていたら false */
  render(now: number): boolean;
  dispose(): void;
}

/** はじけ始めてから、ブロックごとにずらす遅れの幅（秒。endFx の waveBurst と同じ） */
const STAGGER = 0.2;

const WHITE = new THREE.Color(0xffffff);

export function createBurstScene(gl: WebGL2RenderingContext, opts: Options): BurstScene {
  const { width, height, pixelWidth, pixelHeight, offsetX, offsetY, burst, endFrame } = opts;
  const { cs, restZ, midX } = burst;

  const renderer = createRenderer(gl, pixelWidth, pixelHeight);
  renderer.setClearColor(0x000000, 0);
  // 盤面と同じ座標（盤面の左上が原点、下向きが -y）で、画面全体を映す
  const camera = new THREE.OrthographicCamera(-offsetX, width - offsetX, offsetY, offsetY - height, 1, cs * 80);
  camera.position.set(0, 0, cs * 40);
  const scene = createLitScene();

  const blockGeo = createBlockGeometry(cs);
  const fxGeo = createFxGeometries(cs);
  const winColor = new THREE.Color(burst.winColor);
  const gold = new THREE.Color(COL.gold);

  // 盤面の中と同じく、少しだけ白に寄せて明るく見せる（endFx の white: 0.15）
  const pieces = burst.pieces.map((p) => {
    const color = (p.gold ? gold : winColor).clone().lerp(WHITE, 0.15 * 0.85);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.45, transparent: true, color });
    mat.emissive.copy(WHITE).multiplyScalar(0.15 * 0.6);
    const m = new THREE.Mesh(blockGeo, mat);
    m.visible = false;
    scene.add(m);
    return { p, m };
  });
  const fills = burst.fills.map((e) => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.4, transparent: true, color: winColor });
    mat.emissive.copy(winColor).multiplyScalar(0.15);
    const m = new THREE.Mesh(fxGeo.quarter, mat);
    m.visible = false;
    m.renderOrder = 2;
    scene.add(m);
    return { e, m };
  });

  return {
    render(now) {
      const s = (now - burst.splitAt) / 1000;
      for (const { p, m } of pieces) {
        const t = s - p.rand * STAGGER;
        // はじけるまでは盤面の絵が描いている
        if (t <= 0) { m.visible = false; continue; }
        const o = burstPose(p.x, p.rand, t, cs, midX);
        m.visible = o.opacity > 0.01;
        m.position.set(p.x + o.dx, p.y + o.dy, restZ + cs * o.lift);
        m.scale.setScalar(Math.max(0.001, o.scale));
        m.rotation.set(0, o.ry, o.rz);
        m.material.opacity = o.opacity;
      }
      for (const { e, m } of fills) {
        const u = s - fillDelay(e.row, e.col);
        if (u <= 0) { m.visible = false; continue; }
        const f = fillBurstPose(e.x, e.row, e.col, u, cs, midX);
        m.visible = f.opacity > 0.01;
        m.position.set(e.x + f.dx, e.y + f.dy, restZ + cs * f.lift);
        m.scale.set(2 * f.scale, 2 * f.scale, 0.32 * f.scale);
        m.rotation.set(0, f.ry, f.rz);
        m.material.opacity = f.opacity;
      }
      renderer.render(scene, camera);
      endFrame?.();
      return now < burst.endAt;
    },
    dispose() {
      for (const { m } of [...pieces, ...fills]) m.material.dispose();
      blockGeo.dispose();
      for (const g of Object.values(fxGeo)) g.dispose();
      renderer.dispose();
    },
  };
}

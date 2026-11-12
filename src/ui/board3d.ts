/**
 * 盤面の3D描画（three.js）。
 *
 * カメラは真上から見下ろす正射影にして、1ワールド単位 = 1pt にしてある。
 * こうするとマスの位置は 2D のときと同じ cellOffset で決まり、
 * ドラッグ判定（dragMath.ts）とテストをそのまま使える。
 * 立体に見えるのはブロックの角の丸みに当たる光の差で、遠近はつけていない。
 *
 * React Native を import していないので、ブラウザの canvas でもそのまま描ける
 * （見た目の確認をブラウザで行うため）。
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { SIZE, type ClearResult, type ClearRun } from '../game/engine';
import {
  CLEAR_FX,
  clearFxPool,
  createFxGeometries,
  hash,
  startClearFx,
  type ClearFxKind,
  type FxCell,
  type FxKit,
  type FxLine,
  type FxMesh,
  type FxUpdate,
  type GhostCell,
  type GhostPose,
} from './clearFx';
import { END_FX, END_FX_KINDS, WIN_SPLIT, startEndFx, type EndCell, type EndFxKind, type WinBurst } from './endFx';
import { cellOffset, cellSizeFor } from './dragMath';
import { COLORS, cellColor } from './theme';

export interface BoardSceneState {
  board: readonly number[];
  /** 仮表示するマスと、置けるかどうか */
  preview: {
    cells: readonly (readonly [number, number])[];
    valid: boolean;
    /** そこに置いたら消えるマスの番号（すでにあるブロックと、置くピース自身）。白く光らせて知らせる */
    clears?: readonly number[];
  } | null;
  /** オンライン対戦で、相手がいまドラッグしているピースの影（相手の色で薄く、少し浮かせて出す） */
  opponentPreview?: { cells: readonly (readonly [number, number])[] } | null;
}

export interface BoardScene {
  update(state: BoardSceneState): void;
  /**
   * ブロックが消えたときの演出を流す。1列まるごと消えたら派手な4種類、それ以外は静かな8種類から毎回ランダムに選ぶ（clearFx.ts）。
   * clear はエンジンが返した消えた並びとマス。placedBy は消した人のマスの値（1 = 自分、2 = 相手）。
   * 置いた直後に消えたマスはそれまで盤面に無かったので、その色に使う
   */
  playClear(clear: Pick<ClearResult, 'runs' | 'cells'>, placedBy: number): void;
  /**
   * 試合が終わったときの演出を流し、盤面のブロックを全部消す（endFx.ts。今は「勝者の色に染まって打ち上がる」だけ）。
   * winner は勝った人のマスの値（1 = 自分、2 = 相手、勝ち負けが無ければ 0）。
   * ライン消しの演出の途中なら、それが終わってから始める。終わったら onDone を呼ぶ。
   * 消したあとも、次に盤面が変わるまでブロックは出さない。
   * 勝った（引き分けを含む）ときは、はじけたブロックを盤面の外まで飛ばせるよう、始めたときに onBurst へ情報を渡す
   */
  playEnd(winner: number, onDone: () => void, onBurst?: (burst: WinBurst) => void): void;
  dispose(): void;
}

interface Options {
  /** 盤面の一辺（pt） */
  size: number;
  /** 描画先の大きさ（px）。高解像度の画面では size より大きい */
  pixelWidth: number;
  pixelHeight: number;
  /** フレームを画面に出す（expo-gl の endFrameEXP）。ブラウザでは不要 */
  endFrame?: () => void;
}

// 形はマスの大きさに対する比で決める（手札の piece3d.ts・VS 画面の curtain3d.ts も同じ形を使う）
// 角を大きく丸めた薄いタイル（「つるっと角丸」。試作は .expo/block-look/tile-look.html の案K）。
// BLOCK_HEIGHT は全体の厚み、BLOCK_RADIUS は上から見た角の丸み、BLOCK_BEVEL はふちの丸み
export const BLOCK_HEIGHT = 0.14;
const BLOCK_RADIUS = 0.26;
const BLOCK_BEVEL = 0.05;
const TILE_HEIGHT = 0.06;
/** 仮表示は置いたブロックより少し浮かせる */
const PREVIEW_LIFT = 0.25;
/** 置いたブロックが落ちてくる高さと時間 */
const DROP_FROM = 1.6;
const DROP_MS = 170;

/** カメラの高さ。消える演出で手前へ飛ぶ破片（盤面からマス14個ぶんほど）が切れないようにする */
const CAMERA_Z = 30;

const WHITE = new THREE.Color(0xffffff);
const BLACK = new THREE.Color(0x000000);

/** 光の玉の模様（中心が白く、外へ透明になる円）。canvas が無い環境でも作れるように数値で作る */
export function createGlowTexture(): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = Math.min(1, Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2));
      const a = d < 0.25 ? 1 - (d / 0.25) * 0.3 : 0.7 * (1 - (d - 0.25) / 0.75);
      const i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(Math.max(0, a) * 255);
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

export function createBoardScene(gl: WebGL2RenderingContext, opts: Options): BoardScene {
  const { size, pixelWidth, pixelHeight, endFrame } = opts;
  const cs = cellSizeFor(size);

  const renderer = createRenderer(gl, pixelWidth, pixelHeight);
  renderer.setClearColor(COLORS.boardBg, 1);

  // 左上が (0, 0)、右下が (size, -size)。画面の下向きを -y にとる
  const camera = new THREE.OrthographicCamera(0, size, 0, -size, 1, cs * CAMERA_Z * 2);
  camera.position.set(0, 0, cs * CAMERA_Z);

  const scene = createLitScene();

  const tileGeo = new RoundedBoxGeometry(cs, cs, cs * TILE_HEIGHT, 2, cs * 0.03);
  const blockGeo = createBlockGeometry(cs);
  const tileMat = new THREE.MeshStandardMaterial({ color: COLORS.boardCell, roughness: 0.9 });

  const center = (i: number) => {
    const row = Math.floor(i / SIZE);
    const col = i % SIZE;
    return { x: cellOffset(col, cs) + cs / 2, y: -(cellOffset(row, cs) + cs / 2) };
  };
  const restZ = (cs * BLOCK_HEIGHT) / 2;

  const blocks: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  const previews: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];

  // 消える演出用。消えたマスは盤面から先に消えるので、同じ色の「代わり」を動かす
  const ghosts: FxMesh[] = [];
  const createGhost = (): FxMesh => {
    const m = new THREE.Mesh(blockGeo, new THREE.MeshStandardMaterial({ roughness: 0.45, transparent: true }));
    m.visible = false;
    m.renderOrder = 1;
    scene.add(m);
    return m;
  };
  const fxGeo = createFxGeometries(cs);
  const glowTex = createGlowTexture();
  // 点光源は最初から置いておく（演出のたびに足すと、全部のシェーダーが作り直されて一瞬止まる）
  const fxLight = new THREE.PointLight(0xffffff, 0, size * 1.2, 0);
  scene.add(fxLight);

  for (let i = 0; i < SIZE * SIZE; i++) {
    const { x, y } = center(i);

    const tile = new THREE.Mesh(tileGeo, tileMat);
    tile.position.set(x, y, -(cs * TILE_HEIGHT) / 2);
    scene.add(tile);

    const block = new THREE.Mesh(blockGeo, createBlockMaterial());
    block.position.set(x, y, restZ);
    block.visible = false;
    scene.add(block);
    blocks.push(block);

    const preview = new THREE.Mesh(
      blockGeo,
      new THREE.MeshStandardMaterial({ roughness: 0.45, transparent: true, depthWrite: false })
    );
    preview.position.set(x, y, restZ + cs * PREVIEW_LIFT);
    preview.visible = false;
    scene.add(preview);
    previews.push(preview);

    ghosts.push(createGhost());
  }

  // ---- 相手が持っているピース（空中に浮かせて、なめらかに動かす） ----
  // 相手がドラッグしている（CPU は置くまでの見せかけの）ピースを、盤面より高いところに浮かせて描く。
  // 届くのはマス単位の位置だが、毎フレーム少しずつ近づけるので、連続して動いているように見える。
  // 下の盤面には、ぼんやりした影を落として「浮いている」ことを分からせる
  const hoverGroup = new THREE.Group();
  hoverGroup.visible = false;
  scene.add(hoverGroup);
  const hoverMat = new THREE.MeshStandardMaterial({ roughness: 0.45, transparent: true, opacity: 0.92 });
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
  const shadowGeo = new THREE.PlaneGeometry(cs * 0.86, cs * 0.86);
  const hoverBlocks = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(blockGeo, hoverMat);
    m.visible = false;
    hoverGroup.add(m);
    return m;
  });
  const hoverShadows = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(shadowGeo, shadowMat);
    m.visible = false;
    scene.add(m);
    return m;
  });

  // ---- アニメーション ----
  // 動いているものがあるときだけ毎フレーム描く。止まっているあいだは描かない
  const drops = new Map<number, number>(); // マス → 落ち始めた時刻
  let fx: { start: number; duration: number; update: FxUpdate; onDone?: () => void } | null = null;
  let lastFxKind: ClearFxKind | null = null;
  let lastEndKind: EndFxKind | null = null;
  // ライン消しの途中で試合が終わったら、ライン消しが終わってから試合終了の演出を始める
  let pendingEnd: (() => void) | null = null;
  // 試合終了の演出で盤面を空にしたあと。次に盤面が変わるまでブロックを出さない
  let boardHidden = false;
  // 最後に置かれたマス（試合終了の演出の起点）
  let lastPlaced: number[] = [];
  // 直前の書き換えで、置いてあったブロックが消えたマスとその値（消える演出の色に使う）
  let vanished = new Map<number, number>();
  // 演出のあいだだけ置いた部品と、使った代わりのブロック。終わったら片付ける
  const temps: THREE.Object3D[] = [];
  const usedGhosts = new Set<FxMesh>();
  let shakeX = 0;
  let shakeY = 0;
  // 相手が持っているピース（いまの位置・行き先・形・見え具合）
  let hover: {
    x: number; y: number;
    /** 動く速さ（pt/秒） */
    vx: number; vy: number;
    target: { x: number; y: number };
    shape: (readonly [number, number])[];
    fade: number;
    leaving: boolean;
    born: number;
  } | null = null;
  let lastTick = performance.now();
  // 置いたら消えるブロック（ドラッグ中の予告）。光らせているあいだは毎フレーム描く。
  // 置くピースのマスは仮表示（previews）を、それ以外は置いてあるブロック（blocks）を光らせる
  let hint = new Set<number>();
  let hintMeshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  const HINT_BASE = 0.28;
  const HINT_PULSE = 0.16;

  const endFx = () => {
    for (const o of temps) {
      scene.remove(o);
      const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
      mat?.dispose();
    }
    temps.length = 0;
    for (const g of usedGhosts) g.visible = false;
    usedGhosts.clear();
    fxLight.intensity = 0;
    shakeX = shakeY = 0;
    fx = null;
  };

  /** 演出を始める（動いている演出があれば片付けてから） */
  const runFx = (duration: number, start: () => FxUpdate, onDone?: () => void) => {
    endFx();
    const update = start();
    fx = { start: performance.now(), duration, update, onDone };
    update(0);
    schedule();
  };

  const createKit = (cells: FxCell[], lines: FxLine[], origin: { x: number; y: number }): FxKit => {
    const mid = { x: size / 2, y: -size / 2 };
    const add = <T extends THREE.Object3D>(o: T): T => {
      scene.add(o);
      temps.push(o);
      return o;
    };
    return {
      cs, size, restZ, origin, mid, cells, lines, geo: fxGeo,
      ghost(k) {
        const m = ghosts[k.index];
        m.userData = { k };
        m.material.depthTest = true;
        usedGhosts.add(m);
        this.pose(m, {});
        return m;
      },
      pose(m, o: GhostPose) {
        const k = m.userData.k as GhostCell;
        const scale = o.scale ?? 1;
        const opacity = o.opacity ?? 1;
        m.visible = scale > 0.01 && opacity > 0.01;
        m.position.set(k.x + (o.dx ?? 0), k.y + (o.dy ?? 0), restZ + cs * (o.lift ?? 0));
        m.scale.setScalar(Math.max(0.001, scale));
        m.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
        const white = o.white ?? 0;
        m.material.color.copy(k.color).lerp(WHITE, white * 0.85);
        // 白く光らせるときは、光の当たり方によらず明るく見えるように自分でも光らせる
        m.material.emissive.copy(BLACK).lerp(WHITE, white * 0.6);
        m.material.opacity = opacity;
      },
      mesh(geo, color, glow = 0) {
        const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, transparent: true });
        mat.emissive.set(color).multiplyScalar(glow);
        const m = add(new THREE.Mesh(geo, mat));
        m.visible = false;
        m.renderOrder = 2;
        return m;
      },
      glow(x, y, color) {
        const s = add(new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
        })));
        s.position.set(x, y, restZ + cs * 2);
        s.renderOrder = 5;
        return s;
      },
      ring(color, opacity, x = origin.x, y = origin.y) {
        const m = add(new THREE.Mesh(fxGeo.ring, new THREE.MeshBasicMaterial({
          color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        })));
        m.position.set(x, y, restZ * 2 + 1);
        m.scale.setScalar(0.01);
        m.renderOrder = 4;
        return m;
      },
      beam(color, opacity) {
        const m = add(new THREE.Mesh(fxGeo.beam, new THREE.MeshBasicMaterial({
          color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false,
        })));
        m.renderOrder = 4;
        return m;
      },
      light(color) {
        fxLight.color.set(color);
        fxLight.intensity = 0;
        fxLight.position.set(origin.x, origin.y, cs * 2.5);
        return fxLight;
      },
      shake(amp, p) {
        shakeX = amp ? Math.sin(p * 97) * amp : 0;
        shakeY = amp ? Math.cos(p * 83) * amp : 0;
      },
    };
  };

  /** 演出を1コマ進める。終わったら false */
  const stepFx = (now: number): boolean => {
    if (!fx) return false;
    const p = (now - fx.start) / fx.duration;
    if (p < 1) { fx.update(p); return true; }
    const done = fx.onDone;
    endFx();
    done?.();
    if (pendingEnd) {
      const next = pendingEnd;
      pendingEnd = null;
      next();
      return true;
    }
    return false;
  };
  let frame: number | null = null;
  let disposed = false;

  const draw = () => {
    // 揺れはカメラを少しずらして出す
    camera.position.set(shakeX, shakeY, cs * CAMERA_Z);
    renderer.render(scene, camera);
    endFrame?.();
  };

  const tick = () => {
    frame = null;
    if (disposed) return;
    const now = performance.now();

    for (const [i, start] of drops) {
      const t = Math.min(1, (now - start) / DROP_MS);
      // 落ちきる直前で減速させる
      const eased = 1 - (1 - t) * (1 - t);
      blocks[i].position.z = restZ + cs * DROP_FROM * (1 - eased);
      if (t >= 1) drops.delete(i);
    }

    const fxRunning = stepFx(now);

    // 相手が持っているピースを、行き先へなめらかに近づける（空中に浮かせ、少し上下に揺らす）
    let hovering = false;
    if (hover) {
      // ばね（減衰がちょうどよい強さのもの）で追いかける。速さを持たせるので、行き先がマスごとに
      // 飛び飛びに変わっても止まったり急に動いたりせず、曲線を描いてなめらかにつながる
      const dt = Math.min(0.034, (now - lastTick) / 1000);
      const omega = 7;
      for (let sub = 0; sub < 2; sub++) {
        const h = dt / 2;
        const ax = omega * omega * (hover.target.x - hover.x) - 2 * omega * hover.vx;
        const ay = omega * omega * (hover.target.y - hover.y) - 2 * omega * hover.vy;
        hover.vx += ax * h;
        hover.vy += ay * h;
        hover.x += hover.vx * h;
        hover.y += hover.vy * h;
      }
      const dx = hover.vx * 0.12;
      const dy = hover.vy * 0.12;
      hover.fade = hover.leaving ? Math.max(0, hover.fade - dt * 8) : Math.min(1, hover.fade + dt * 5);
      const lift = cs * (1.6 + 0.12 * Math.sin((now - hover.born) / 260));
      hoverGroup.visible = hover.fade > 0.01;
      hoverGroup.position.set(hover.x, hover.y, restZ + lift);
      // 動いている向きに少し傾ける
      // 動いている向きに少し傾ける（速さに合わせて、なめらかに）
      hoverGroup.rotation.set(Math.max(-0.3, Math.min(0.3, (-dy / cs) * 0.3)), Math.max(-0.3, Math.min(0.3, (dx / cs) * 0.3)), 0);
      hoverMat.opacity = 0.92 * hover.fade;
      shadowMat.opacity = 0.28 * hover.fade;
      hoverBlocks.forEach((m, i) => {
        const cell = hover!.shape[i];
        m.visible = !!cell;
        if (cell) m.position.set(cell[1] * (cs + (cellOffset(1, cs) - cs)) + cs / 2, -(cell[0] * (cs + (cellOffset(1, cs) - cs)) + cs / 2), 0);
      });
      hoverShadows.forEach((m, i) => {
        const cell = hover!.shape[i];
        m.visible = !!cell && hoverGroup.visible;
        if (cell) {
          const step = cellOffset(1, cs);
          m.position.set(hover!.x + cell[1] * step + cs / 2 + cs * 0.12, hover!.y - (cell[0] * step + cs / 2) - cs * 0.12, restZ * 2 + 0.5);
        }
      });
      if (hover.leaving && hover.fade <= 0) {
        hover = null;
        hoverGroup.visible = false;
        for (const m of hoverShadows) m.visible = false;
      } else {
        hovering = true;
      }
    }
    lastTick = now;

    // 予告：消えるブロックを内側から白っぽく光らせ、ゆっくり明滅させる
    if (hint.size > 0) {
      const glow = HINT_BASE + HINT_PULSE * Math.sin(now / 200);
      for (const m of hintMeshes) m.material.emissiveIntensity = glow;
    }

    draw();
    if (drops.size > 0 || fxRunning || hint.size > 0 || hovering) schedule();
  };

  const schedule = () => {
    if (frame === null && !disposed) frame = requestAnimationFrame(tick);
  };

  // 盤面は呼び出し側で書き換えられることがあるので、参照ではなく写しを持つ
  let prevBoard: number[] | null = null;
  let prevPreviewKey = '';

  return {
    update({ board, preview, opponentPreview }) {
      const previewKey =
        (preview ? `${preview.valid}:${preview.cells.join(';')}:${(preview.clears ?? []).join(',')}` : '') +
        `|${opponentPreview ? opponentPreview.cells.join(';') : ''}`;
      const unchanged =
        prevBoard !== null &&
        previewKey === prevPreviewKey &&
        board.every((v, i) => v === prevBoard![i]);
      if (unchanged) return;
      prevPreviewKey = previewKey;

      const boardChanged = prevBoard === null || board.some((v, i) => v !== prevBoard![i]);
      if (boardChanged && boardHidden) {
        // 次の対局が始まった。試合終了の演出が残っていれば片付ける
        boardHidden = false;
        pendingEnd = null;
        endFx();
      }
      if (boardChanged && prevBoard) {
        const placed: number[] = [];
        for (let i = 0; i < SIZE * SIZE; i++) if (prevBoard[i] === 0 && board[i] !== 0) placed.push(i);
        if (placed.length > 0) lastPlaced = placed;
      }

      // 置いてあったブロックが消えたマスを覚えておく（直後に消える演出の色に使う）
      vanished = new Map();
      if (prevBoard) {
        for (let i = 0; i < SIZE * SIZE; i++) {
          if (prevBoard[i] !== 0 && board[i] === 0) vanished.set(i, prevBoard[i]);
        }
      }

      const previewAt = new Set<number>();
      if (preview) for (const [r, c] of preview.cells) previewAt.add(r * SIZE + c);
      const now = performance.now();

      for (let i = 0; i < SIZE * SIZE; i++) {
        const value = board[i];
        const block = blocks[i];
        // 仮表示のマスは、置いたブロックの代わりに仮表示だけを見せる（2D のときと同じ）
        block.visible = value !== 0 && !previewAt.has(i) && !boardHidden;
        if (value !== 0) block.material.color.set(cellColor(value));

        // 空いていたマスに置かれたら、上から落とす。最初の描画では落とさない
        if (prevBoard && prevBoard[i] === 0 && value !== 0) {
          block.position.z = restZ + cs * DROP_FROM;
          drops.set(i, now);
        }
        if (value === 0) {
          drops.delete(i);
          block.position.z = restZ;
        }

        const p = previews[i];
        p.visible = previewAt.has(i);
        if (p.visible) {
          // 置ける場所は自分の色（対局ごとに変わる色の組み合わせに合わせる）、置けない場所は赤
          p.material.color.set(preview!.valid ? cellColor(1) : COLORS.ng);
          p.material.opacity = preview!.valid ? 0.85 : 0.6;
        }
      }
      prevBoard = board.slice();

      // 相手が持っているピース：行き先（左上のマスと、その形）を決める。動かすのは tick
      if (opponentPreview && opponentPreview.cells.length > 0 && !boardHidden) {
        const rows = opponentPreview.cells.map(([r]) => r);
        const cols = opponentPreview.cells.map(([, c]) => c);
        const r0 = Math.min(...rows);
        const c0 = Math.min(...cols);
        const shape = opponentPreview.cells.map(([r, c]) => [r - r0, c - c0] as const);
        const target = { x: cellOffset(c0, cs), y: -cellOffset(r0, cs) };
        if (!hover) {
          // 新しく持った：盤面の上のふちの外から、ふわっと入ってくる
          hover = { x: target.x, y: target.y + cs * 3, vx: 0, vy: 0, target, shape, fade: 0, leaving: false, born: performance.now() };
        } else {
          hover.target = target;
          hover.shape = shape;
          hover.leaving = false;
        }
        hoverMat.color.set(cellColor(2));
        schedule();
      } else if (hover) {
        // 離した・置いた：その場で消える
        hover.leaving = true;
        schedule();
      }

      // 予告を入れ替える。前に光らせていたものはいったん消してから付け直す
      for (const m of hintMeshes) m.material.emissiveIntensity = 0;
      hint = new Set(preview && preview.valid ? preview.clears ?? [] : []);
      hintMeshes = [...hint].map((i) => (previewAt.has(i) ? previews[i] : blocks[i]));
      for (const m of hintMeshes) {
        m.material.emissive.set(0xffffff);
        m.material.emissiveIntensity = HINT_BASE;
      }

      if (drops.size > 0 || hint.size > 0) schedule();
      else draw();
    },

    playClear(clear, placedBy) {
      const list = [...clear.cells];
      if (list.length === 0) return;

      // マスごとに、それを含む並び（横を優先）
      const runOf = new Map<number, ClearRun>();
      for (const run of [...clear.runs].sort((a, b) => (a.dir === b.dir ? 0 : a.dir === 'row' ? -1 : 1))) {
        for (let k = run.start; k <= run.end; k++) {
          const i = run.dir === 'row' ? run.line * SIZE + k : k * SIZE + run.line;
          if (!runOf.has(i)) runOf.set(i, run);
        }
      }

      // 置いた場所 = 消えたマスのうち、直前まで盤面に無かったマス（置いた直後に消えた）
      const placed = list.filter((i) => !vanished.has(i));
      const from = placed.length > 0 ? placed : list;
      const originRow = from.reduce((n, i) => n + Math.floor(i / SIZE), 0) / from.length;
      const originCol = from.reduce((n, i) => n + (i % SIZE), 0) / from.length;

      const dist = (i: number) => Math.abs(Math.floor(i / SIZE) - originRow) + Math.abs((i % SIZE) - originCol);
      const maxDist = Math.max(1e-6, ...list.map(dist));

      const clampTo = (v: number, run: ClearRun | undefined) =>
        run ? Math.min(run.end, Math.max(run.start, v)) : v;
      const cells: FxCell[] = list.map((i) => {
        const row = Math.floor(i / SIZE);
        const col = i % SIZE;
        const run = runOf.get(i);
        const inRow = !run || run.dir === 'row';
        const { x, y } = center(i);
        return {
          index: i,
          x, y,
          color: new THREE.Color(cellColor(vanished.get(i) ?? placedBy)),
          line: inRow ? 'row' : 'col',
          along: inRow ? col : row,
          // 置いた場所を、この並びの上に寄せた位置（並びの外なら端）
          alongOrigin: clampTo(inRow ? originCol : originRow, run),
          distN: dist(i) / maxDist,
          rand: hash(row + 1, col + 1),
        };
      });

      // 稲妻などに使う、消えた並びの端から端まで（少しはみ出させる）
      const lines: FxLine[] = clear.runs.map((run): FxLine => {
        const first = run.dir === 'row' ? center(run.line * SIZE + run.start) : center(run.start * SIZE + run.line);
        const last = run.dir === 'row' ? center(run.line * SIZE + run.end) : center(run.end * SIZE + run.line);
        return run.dir === 'row'
          ? { kind: 'row', pos: first.y, from: first.x - cs * 0.7, to: last.x + cs * 0.7 }
          : { kind: 'col', pos: first.x, from: first.y + cs * 0.7, to: last.y - cs * 0.7 };
      });

      // 1列まるごと消えたら派手な演出、それ以外は静かな演出。同じものが2回続かないようにする
      const choices = clearFxPool(clear.runs, SIZE).filter((k) => k !== lastFxKind);
      const kind = choices[Math.floor(Math.random() * choices.length)];
      lastFxKind = kind;

      const origin = {
        x: cellOffset(originCol, cs) + cs / 2,
        y: -(cellOffset(originRow, cs) + cs / 2),
      };
      runFx(CLEAR_FX[kind], () => startClearFx(kind, createKit(cells, lines, origin)));
    },

    playEnd(winner, onDone, onBurst) {
      const start = () => {
        const board = prevBoard ?? [];
        const filled: number[] = [];
        for (let i = 0; i < SIZE * SIZE; i++) if (board[i]) filled.push(i);
        boardHidden = true;
        for (const b of blocks) b.visible = false;
        for (const p of previews) p.visible = false;
        drops.clear();
        if (filled.length === 0) { draw(); onDone(); return; }

        // 起点は最後に置いたピース（もう盤面に無ければ盤面の真ん中）
        const last = new Set(lastPlaced.filter((i) => board[i]));
        const mid = { x: size / 2, y: -size / 2 };
        const origin = last.size === 0 ? mid : (() => {
          let x = 0, y = 0;
          for (const i of last) { const p = center(i); x += p.x; y += p.y; }
          return { x: x / last.size, y: y / last.size };
        })();
        const raw = filled.map((i) => {
          const { x, y } = center(i);
          return { i, x, y, distO: Math.hypot(x - origin.x, y - origin.y), distM: Math.hypot(x - mid.x, y - mid.y) };
        });
        const maxO = Math.max(1e-6, ...raw.map((r) => r.distO));
        const maxM = Math.max(1e-6, ...raw.map((r) => r.distM));
        const cells: EndCell[] = raw.map(({ i, x, y, distO, distM }) => ({
          index: i, x, y,
          color: new THREE.Color(cellColor(board[i])),
          row: Math.floor(i / SIZE),
          last: last.has(i),
          value: board[i],
          rand: hash(Math.floor(i / SIZE) + 1, (i % SIZE) + 1),
          distO, distON: distO / maxO, distMN: distM / maxM,
        }));
        const winColor = new THREE.Color(winner ? cellColor(winner) : COLORS.gold);

        // 同じものが2回続かないように選ぶ（1種類しか無いときはそれを出す）
        const others = END_FX_KINDS.filter((k) => k !== lastEndKind);
        const choices = others.length > 0 ? others : END_FX_KINDS;
        const kind = choices[Math.floor(Math.random() * choices.length)];
        lastEndKind = kind;
        // 空いているマスと、波が盤面を渡りきる距離（最後のピースから一番遠いマスまで）
        const empties: { x: number; y: number; row: number; col: number }[] = [];
        let maxDist = 1e-6;
        for (let i = 0; i < SIZE * SIZE; i++) {
          const p = center(i);
          maxDist = Math.max(maxDist, Math.hypot(p.x - origin.x, p.y - origin.y));
          if (!board[i]) empties.push({ ...p, row: Math.floor(i / SIZE), col: i % SIZE });
        }
        // 勝った（引き分けを含む）ときは、はじけたあとを画面いっぱいの重ね絵に任せる
        const now = performance.now();
        const burst: WinBurst | undefined = onBurst && winner !== 2 ? {
          cs, restZ, midX: size / 2,
          winColor: winColor.getHex(),
          pieces: cells.map((k) => ({ x: k.x, y: k.y, rand: k.rand, gold: k.index % 3 === 0 })),
          fills: empties,
          splitAt: now + WIN_SPLIT * 1000,
          endAt: now + END_FX[kind],
          ready: false,
        } : undefined;
        runFx(
          END_FX[kind],
          () => startEndFx(kind, createKit([], [], origin), { cells, winner, winColor, empties, origin, maxDist, burst }),
          onDone
        );
        if (burst) onBurst?.(burst);
      };
      // ライン消しの途中なら、それが終わってから
      if (fx) pendingEnd = start;
      else start();
    },

    dispose() {
      disposed = true;
      pendingEnd = null;
      if (frame !== null) cancelAnimationFrame(frame);
      endFx();
      for (const m of [...blocks, ...previews, ...ghosts]) m.material.dispose();
      hoverMat.dispose();
      shadowMat.dispose();
      shadowGeo.dispose();
      for (const g of Object.values(fxGeo)) g.dispose();
      glowTex.dispose();
      tileMat.dispose();
      tileGeo.dispose();
      blockGeo.dispose();
      renderer.dispose();
    },
  };
}

/** 光の当て方。盤面と手札で同じにして、同じブロックに見せる */
export function createLitScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x303844, 1.9));
  // 左上の手前から当てて、ブロックの右下の縁に影を作る
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(-1, 1.2, 1.4);
  scene.add(sun);
  return scene;
}

/**
 * タイル1枚の形。上から見て角を大きく丸めた四角を押し出し、ふちを丸める。
 * 厚みの真ん中が z = 0（置くときは BLOCK_HEIGHT の半分だけ持ち上げる）
 */
export function createBlockGeometry(cellSize: number): THREE.BufferGeometry {
  const bevel = cellSize * BLOCK_BEVEL;
  const half = cellSize / 2 - bevel;
  const r = Math.min(cellSize * BLOCK_RADIUS - bevel, half - 0.001);
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);
  const depth = Math.max(0.001, cellSize * BLOCK_HEIGHT - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/** タイルの材質。表面につやのコーティングを重ねる */
export function createBlockMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.1 });
}

export function createRenderer(gl: WebGL2RenderingContext, width: number, height: number): THREE.WebGLRenderer {
  // three は canvas から大きさを読むので、expo-gl では形だけの canvas を渡す
  const canvas =
    (gl.canvas as HTMLCanvasElement | null) ??
    ({
      width,
      height,
      style: {},
      addEventListener: () => {},
      removeEventListener: () => {},
      clientWidth: width,
      clientHeight: height,
    } as unknown as HTMLCanvasElement);

  // expo-gl の WebGL2 context は `instanceof WebGLRenderingContext` が真になる作りで、
  // three（r163以降）はそれを WebGL1 とみなして例外を投げる。
  // 中身は WebGL2 なので、作るあいだだけ判定に使われる global を隠す。
  const g = globalThis as { WebGLRenderingContext?: unknown };
  const saved = g.WebGLRenderingContext;
  const isBrowserCanvas = gl.canvas != null;
  if (!isBrowserCanvas) g.WebGLRenderingContext = undefined;
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    return renderer;
  } finally {
    if (!isBrowserCanvas) g.WebGLRenderingContext = saved;
  }
}

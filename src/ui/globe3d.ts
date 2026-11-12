/**
 * マッチング画面の、点で描いた地球儀（three.js）。試作は .expo/matching/matching-globe.html。
 *
 *   search … 地球がゆっくり回り、あちこちで桃色の光（ほかのプレイヤー）が点いては消える
 *   found  … 回転がゆっくり止まって、相手のいる1点が正面に来る。その点が金色に光って輪が広がり、
 *            そこへ向かってぐんと寄っていく（カメラを近づける）。最後は呼び出し側が白く覆って、対戦前の画面へ
 *
 * 時間は呼び出し側が render に渡す（秒）。画面いっぱいに描き、地球の中心は centerY（上からの pt）に置く。
 * React Native を import しない。
 */
import * as THREE from 'three';

import { createGlowTexture, createRenderer } from './board3d';

/** 見つかってから回転が止まるまでと、寄りきるまで（秒） */
export const GLOBE_FOUND_SECONDS = 0.8;
export const GLOBE_ZOOM_SECONDS = 1.1;

const SPIN = 0.6; // 探している間の回転の速さ（ラジアン/秒）
const ZOOM_MAX = 14;

export interface GlobeScene {
  /**
   * t は探し始めてからの秒。found は見つかった時刻（秒。まだなら null）。
   * 戻り値は、寄るのが終わったか
   */
  render(t: number, found: number | null): boolean;
  dispose(): void;
}

interface Options {
  width: number;
  height: number;
  pixelWidth: number;
  pixelHeight: number;
  /** 地球の半径と、中心の位置（上からの pt） */
  radius: number;
  centerY: number;
  background: string;
  endFrame?: () => void;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const easeIn = (x: number) => clamp01(x) ** 3;

/** 陸か海か（でたらめな模様。試作と同じ式） */
const isLand = (latDeg: number, lonDeg: number) =>
  Math.sin(lonDeg * 0.07 + latDeg * 0.11) + Math.cos(lonDeg * 0.05 - latDeg * 0.09) > 0.4;

const onSphere = (r: number, lat: number, lon: number) =>
  new THREE.Vector3(r * Math.cos(lat) * Math.sin(lon), r * Math.sin(lat), r * Math.cos(lat) * Math.cos(lon));

export function createGlobeScene(gl: WebGL2RenderingContext, opts: Options): GlobeScene {
  const { width: w, height: h, pixelWidth, pixelHeight, radius: R, centerY, background, endFrame } = opts;
  const renderer = createRenderer(gl, pixelWidth, pixelHeight);
  renderer.setClearColor(new THREE.Color(background), 1);
  const ratio = pixelWidth / w;

  // 地球の中心を (0, 0) に置き、カメラをずらして画面の centerY に来るようにする
  const camera = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 1, R * 10);
  const baseY = centerY - h / 2;
  camera.position.set(0, baseY, R * 4);

  const scene = new THREE.Scene();
  const globe = new THREE.Group();
  scene.add(globe);

  // 裏側の点を隠すための、点より少し小さい球
  const ballGeo = new THREE.SphereGeometry(R * 0.99, 48, 32);
  const ballMat = new THREE.MeshBasicMaterial({ color: 0xe3e7ec });
  globe.add(new THREE.Mesh(ballGeo, ballMat));

  // 点
  const positions: number[] = [];
  const colors: number[] = [];
  const land = new THREE.Color(0x4a5260);
  const sea = new THREE.Color(0xb3bbc7);
  const lands: { lat: number; lon: number }[] = [];
  for (let lat = -75; lat <= 75; lat += 15) {
    for (let lon = 0; lon < 360; lon += 12) {
      const la = (lat * Math.PI) / 180;
      const lo = (lon * Math.PI) / 180;
      const p = onSphere(R, la, lo);
      positions.push(p.x, p.y, p.z);
      const c = isLand(lat, lon) ? land : sea;
      colors.push(c.r, c.g, c.b);
      if (isLand(lat, lon) && Math.abs(lat) <= 45) lands.push({ lat: la, lon: lo });
    }
  }
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  dotGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const dotMat = new THREE.PointsMaterial({ size: 3 * ratio, vertexColors: true, sizeAttenuation: false });
  globe.add(new THREE.Points(dotGeo, dotMat));

  // あちこちで点く桃色の光（輪と点）。地球と一緒に回る位置を、毎フレーム画面の手前に置き直す
  const ringGeo = new THREE.RingGeometry(0.75, 1, 40);
  const discGeo = new THREE.CircleGeometry(1, 24);
  const pings = Array.from({ length: 6 }, (_, k) => {
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff5d8f, transparent: true, depthTest: false }));
    const dot = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: 0xff5d8f, transparent: true, depthTest: false }));
    scene.add(ring, dot);
    return { ring, dot, lat: ((((k * 47) % 120) - 60) * Math.PI) / 180, lon: k * 1.9 };
  });

  // 相手のいる場所（陸の点からランダムに1つ）。金色の光と、広がる輪
  const target = lands[Math.floor(Math.random() * lands.length)] ?? { lat: 0.4, lon: 2.1 };
  const glowTex = createGlowTexture();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffc94a, transparent: true, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  scene.add(glow);
  const core = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: 0xfff4d0, transparent: true, depthTest: false }));
  scene.add(core);
  const goldRings = Array.from({ length: 3 }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, depthTest: false }));
    scene.add(m);
    return m;
  });

  const world = new THREE.Vector3();
  let foundRot: number | null = null;
  let stopRot = 0;

  const render = (t: number, found: number | null): boolean => {
    // 回転
    let rot = t * SPIN;
    if (found !== null) {
      if (foundRot === null) {
        foundRot = found * SPIN;
        // 目標の経度が正面（0）に来る角度のうち、今より先で一番近いもの
        const base = -target.lon;
        stopRot = base + Math.ceil((foundRot - base) / (Math.PI * 2)) * Math.PI * 2;
      }
      rot = foundRot + (stopRot - foundRot) * easeOut((t - found) / GLOBE_FOUND_SECONDS);
    }
    globe.rotation.y = rot;

    // 探している間の光
    for (const [k, p] of pings.entries()) {
      const visible = found === null;
      world.copy(onSphere(R, p.lat, p.lon)).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
      const ph = (t * 0.7 + k * 0.37) % 1;
      const show = visible && world.z > R * 0.1;
      p.ring.visible = p.dot.visible = show;
      if (!show) continue;
      p.ring.position.set(world.x, world.y, R * 1.5);
      p.ring.scale.setScalar(3 + ph * 10);
      p.ring.material.opacity = 1 - ph;
      p.dot.position.set(world.x, world.y, R * 1.5);
      p.dot.scale.setScalar(2.5);
    }

    // 見つかった点と、寄っていくカメラ
    let done = false;
    const zoomT = found === null ? -1 : t - found - GLOBE_FOUND_SECONDS;
    const zoom = zoomT < 0 ? 1 : 1 + (ZOOM_MAX - 1) * easeIn(zoomT / GLOBE_ZOOM_SECONDS);
    world.copy(onSphere(R, target.lat, target.lon)).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    const showTarget = found !== null;
    glow.visible = core.visible = showTarget;
    for (const r of goldRings) r.visible = showTarget;
    if (showTarget) {
      const since = t - found;
      const lit = easeOut(since / 0.3);
      glow.position.set(world.x, world.y, R * 1.6);
      glow.scale.setScalar((22 + 10 * lit) * (zoomT < 0 ? 1 : 1 + 2 * easeIn(zoomT / GLOBE_ZOOM_SECONDS)));
      glow.material.opacity = lit;
      core.position.set(world.x, world.y, R * 1.7);
      core.scale.setScalar(3.5 + 2 * lit);
      goldRings.forEach((m, i) => {
        const ph = (since * 1.4 + i / 3) % 1;
        m.position.set(world.x, world.y, R * 1.6);
        m.scale.setScalar(6 + ph * 26);
        m.material.opacity = (1 - ph) * lit * (zoomT < 0 ? 1 : 1 - clamp01(zoomT / 0.4));
      });
      // 寄る：見つかった点が画面の同じ場所に留まるように、カメラをずらしながら拡大する
      camera.zoom = zoom;
      camera.position.x = world.x - (world.x - 0) / zoom;
      camera.position.y = world.y - (world.y - baseY) / zoom;
      camera.updateProjectionMatrix();
      done = zoomT >= GLOBE_ZOOM_SECONDS;
    }

    renderer.render(scene, camera);
    endFrame?.();
    return done;
  };

  return {
    render,
    dispose() {
      ballGeo.dispose(); ballMat.dispose(); dotGeo.dispose(); dotMat.dispose();
      ringGeo.dispose(); discGeo.dispose(); glowTex.dispose();
      for (const p of pings) { p.ring.material.dispose(); p.dot.material.dispose(); }
      glow.material.dispose(); core.material.dispose();
      for (const r of goldRings) r.material.dispose();
      renderer.dispose();
    },
  };
}

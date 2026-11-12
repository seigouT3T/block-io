/**
 * 消える演出の選び方と、どの演出も最後まで動くこと（src/ui/clearFx.ts）。
 * 描画はしないので、three.js の部品だけを作って動かす。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/clear-fx.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  BIG_CLEAR_FX, CLEAR_FX, QUIET_CLEAR_FX, clearFxPool, createFxGeometries, startClearFx,
  type FxCell, type FxKit,
} from '../src/ui/clearFx.ts';

test('1列（8マス）まるごと消えたら派手な演出、5〜7つ並びなら静かな演出から選ぶ', () => {
  assert.equal(clearFxPool([{ start: 0, end: 7 }], 8), BIG_CLEAR_FX);
  assert.equal(clearFxPool([{ start: 2, end: 6 }, { start: 0, end: 7 }], 8), BIG_CLEAR_FX, '1本でも1列まるごとなら派手な方');
  assert.equal(clearFxPool([{ start: 1, end: 5 }], 8), QUIET_CLEAR_FX);
  assert.equal(clearFxPool([{ start: 0, end: 6 }], 8), QUIET_CLEAR_FX, '7つ並びは静かな方');
  assert.deepEqual([...BIG_CLEAR_FX].sort(), ['explode', 'fireworks', 'flipGold', 'melt']);
  assert.equal(QUIET_CLEAR_FX.length, 8);
  for (const k of QUIET_CLEAR_FX) assert.ok(CLEAR_FX[k] <= 500, `${k} は静かな演出なので短い`);
});

test('どの演出も最後まで動き、位置や明るさがおかしな値にならない', () => {
  const cs = 40, size = 8 * 43;
  const cells: FxCell[] = Array.from({ length: 5 }, (_, i) => ({
    index: 32 + 1 + i, x: (1 + i) * 43, y: -4 * 43, color: new THREE.Color(0x35d0ba),
    line: 'row', along: 1 + i, alongOrigin: 3, distN: Math.abs(i - 2) / 2, rand: i / 5,
  }));
  const light = new THREE.PointLight();
  for (const kind of [...BIG_CLEAR_FX, ...QUIET_CLEAR_FX]) {
    const meshes: THREE.Object3D[] = [];
    const kit = {
      cs, size, restZ: 10, origin: { x: 3 * 43, y: -4 * 43 }, mid: { x: size / 2, y: -size / 2 },
      cells, lines: [{ kind: 'row', pos: -4 * 43, from: 0, to: size }], geo: createFxGeometries(cs),
      ghost(k: FxCell) { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); m.userData = { k }; meshes.push(m); return m; },
      pose(m: THREE.Mesh, o: Record<string, number>) {
        const k = m.userData.k as FxCell;
        m.position.set(k.x + (o.dx ?? 0), k.y + (o.dy ?? 0), 10 + cs * (o.lift ?? 0));
        m.scale.setScalar(Math.max(0.001, o.scale ?? 1));
      },
      mesh(g: THREE.BufferGeometry, color: THREE.ColorRepresentation) { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color })); meshes.push(m); return m; },
      glow() { const s = new THREE.Sprite(new THREE.SpriteMaterial()); meshes.push(s); return s; },
      ring() { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); meshes.push(m); return m; },
      beam() { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); meshes.push(m); return m; },
      light() { return light; },
      shake(a: number) { assert.ok(Number.isFinite(a)); },
    } as unknown as FxKit;
    const update = startClearFx(kind, kit);
    for (let p = 0; p < 1; p += 0.02) update(p);
    for (const m of meshes) {
      assert.ok([m.position.x, m.position.y, m.position.z, m.scale.x].every(Number.isFinite), `${kind} の位置がおかしい`);
    }
    assert.ok(Number.isFinite(light.intensity), `${kind} の明るさがおかしい`);
  }
});

test('試合終了の演出は「色の波で塗り替えてから、はじける／崩れる」だけで、勝ち・負けとも最後まで動いて全部のブロックを消す', async () => {
  const { END_FX_KINDS, startEndFx } = await import('../src/ui/endFx.ts');
  assert.deepEqual(END_FX_KINDS, ['waveBurst']);
  const cells = Array.from({ length: 20 }, (_, i) => ({
    index: i, x: (i % 8) * 43, y: -Math.floor(i / 8) * 43, color: new THREE.Color(0xff5d8f), row: Math.floor(i / 8),
    last: i === 10, value: 2, rand: (i * 0.37) % 1, distO: i, distON: i / 19, distMN: i / 19,
  }));
  const ghosts: THREE.Mesh[] = [];
  const light = new THREE.PointLight();
  const kit = {
    cs: 40, size: 344, restZ: 10, origin: { x: 100, y: -100 }, mid: { x: 172, y: -172 }, cells: [], lines: [],
    geo: createFxGeometries(40),
    ghost(k: unknown) { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); m.userData = { k }; ghosts.push(m); return m; },
    pose(m: THREE.Mesh, o: Record<string, number>) { m.visible = (o.opacity ?? 1) > 0.01 && (o.scale ?? 1) > 0.01; },
    mesh(g: THREE.BufferGeometry) { return new THREE.Mesh(g, new THREE.MeshStandardMaterial()); },
    glow() { return new THREE.Sprite(new THREE.SpriteMaterial()); },
    ring() { return new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); },
    beam() { return new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); },
    light() { return light; },
    shake() {},
  } as unknown as FxKit;
  const empties = Array.from({ length: 44 }, (_, j) => ({ x: (j % 8) * 43, y: -(3 + Math.floor(j / 8)) * 43, row: 3 + Math.floor(j / 8), col: j % 8 }));
  for (const winner of [1, 2, 0]) {
    ghosts.length = 0;
    const meshes: THREE.Mesh[] = [];
    const k2 = { ...kit, mesh(g: THREE.BufferGeometry) { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ transparent: true })); m.visible = false; meshes.push(m); return m; } } as unknown as FxKit;
    const update = startEndFx('waveBurst', k2, {
      cells, winner, winColor: new THREE.Color(winner === 2 ? 0xff5d8f : 0x35d0ba), empties, origin: { x: 100, y: -100 }, maxDist: 400,
    });
    for (let p = 0; p < 1; p += 0.01) update(p);
    update(0.999);
    assert.equal(ghosts.filter((g) => g.visible).length, 0, `最後には全部のブロックが消えている（winner=${winner}）`);
    assert.equal(meshes.filter((m) => m.visible).length, 0, `空きマスに出したブロックも消えている（winner=${winner}）`);
    assert.equal(meshes.length, winner === 2 ? 0 : empties.length, '空きマスを染めるのは勝ったとき（と引き分け）だけ');
    for (const m of meshes) assert.ok([m.position.x, m.position.y, m.position.z].every(Number.isFinite));
    assert.ok(Number.isFinite(light.intensity));
  }
});

test('色の組み合わせ：対局ごとに選び直し、前回と同じものは続けて出さない。文字の色は明るい地で読める濃さ', async () => {
  const { COLOR_PAIRS, pickColorPair, seatColor, seatTextColor, readableOnLight } = await import('../src/ui/theme.ts');
  assert.ok(COLOR_PAIRS.length >= 5);
  let prev = pickColorPair();
  const seen = new Set([prev]);
  for (let i = 0; i < 200; i++) {
    const next = pickColorPair();
    assert.notEqual(next, prev, '同じ組み合わせが続いた');
    assert.equal(seatColor(0), COLOR_PAIRS[next].me);
    assert.equal(seatColor(1), COLOR_PAIRS[next].them);
    seen.add(next);
    prev = next;
  }
  assert.equal(seen.size, COLOR_PAIRS.length, 'どの組み合わせも出る');
  // 明るさの比が 3 以上（明るい地 #ECEEF1 の上）
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const l = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  };
  const bg = lum('#ECEEF1');
  for (const p of COLOR_PAIRS) {
    for (const c of [p.me, p.them]) {
      const t = readableOnLight(c);
      assert.ok((bg + 0.05) / (lum(t) + 0.05) >= 3, `${c} の文字色 ${t} が読みにくい`);
    }
  }
  assert.match(seatTextColor(0), /^#[0-9a-f]{6}$/);
});

/**
 * オンライン対戦のマッチングと対局中のやり取り（src/online）。
 *
 * EOS そのものはこの環境では動かせないので、ロビーとP2Pをメモリ上で真似た
 * 偽の通信（tests/fakeTransport.ts）で確かめる。
 * 時間はすべて縮めてある（本番は 20秒で時間切れ）。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/online.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import * as engine from '../src/game/engine.ts';
import { planTurn } from '../src/game/ai.ts';
import { createRng } from '../src/game/rng.ts';
import { pickFriendCode } from '../src/online/friend.ts';
import { RATING_WINDOWS, findMatch, ratingRangeAt, type MatchOptions, type MatchResult } from '../src/online/matchmaker.ts';
import { friendRoom } from '../src/online/transport.ts';
import { mirrorState } from '../src/online/mirror.ts';
import { decode, encode, readProfile, type Message } from '../src/online/protocol.ts';
import type { OnlineSession, SessionEvent } from '../src/online/session.ts';
import { FakeHub, FakeTransport } from './fakeTransport.ts';

const FAST: MatchOptions = {
  timeoutMs: 600,
  researchMs: 40,
  helloMs: 20,
  joinStaleMs: 150,
  session: { pingMs: 20, silenceMs: 400 },
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function sessionOf(result: MatchResult): OnlineSession {
  assert.equal(result.kind, 'matched');
  return (result as { kind: 'matched'; session: OnlineSession }).session;
}

/* ------------------------------------------------------------ マッチング */

test('同時に探し始めた2人がマッチし、席は別・種は同じになる', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');
  const b = new FakeTransport(hub, 'user-b');

  const [ra, rb] = await Promise.all([findMatch(a, FAST), findMatch(b, FAST)]);
  const sa = sessionOf(ra);
  const sb = sessionOf(rb);

  assert.notEqual(sa.mySeat, sb.mySeat);
  assert.equal(sa.seed, sb.seed);
  sa.close();
  sb.close();
});

test('遅れて来た人も、待っている人とマッチする', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');
  const b = new FakeTransport(hub, 'user-b');

  const pa = findMatch(a, FAST);
  await wait(200);
  const rb = await findMatch(b, FAST);
  const sa = sessionOf(await pa);
  const sb = sessionOf(rb);

  assert.equal(sa.mySeat, 0, '先に待っていた人が部屋主');
  assert.equal(sb.mySeat, 1);
  sa.close();
  sb.close();
});

test('相手がいなければ時間切れになり、作った部屋は片付けられる', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');

  const started = Date.now();
  const result = await findMatch(a, FAST);
  const elapsed = Date.now() - started;

  assert.equal(result.kind, 'timeout');
  assert.ok(elapsed >= 600 - 20, `時間いっぱい待つ（${elapsed}ms）`);
  assert.ok(elapsed < 600 + 300, `待ちすぎない（${elapsed}ms）`);
  await wait(30);
  assert.equal(hub.lobbies.size, 0, '部屋が残っていない');
});

test('ランクマッチとフリーマッチは、互いに見つけ合わない', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');
  const b = new FakeTransport(hub, 'user-b');
  const [ra, rb] = await Promise.all([
    findMatch(a, { ...FAST, room: 'rank' }),
    findMatch(b, { ...FAST, room: 'free' }),
  ]);
  assert.equal(ra.kind, 'timeout');
  assert.equal(rb.kind, 'timeout');
});

test('フレンドマッチ：部屋を作った人と、番号を入れた人だけがマッチする', async () => {
  const hub = new FakeHub();
  const host = new FakeTransport(hub, 'user-h');
  const friend = new FakeTransport(hub, 'user-f');
  const stranger = new FakeTransport(hub, 'user-s');
  const code = await pickFriendCode(host);
  assert.match(code, /^[0-9]{4}$/);

  const ph = findMatch(host, { ...FAST, timeoutMs: 2000, room: friendRoom(code), role: 'host' });
  // ランクマッチで探している人は、フレンドの部屋には入らない
  const rs = await findMatch(stranger, { ...FAST, timeoutMs: 200 });
  assert.equal(rs.kind, 'timeout');
  // 番号の違う部屋は見つからない（入るだけの側は部屋を作らない）
  const wrong = code === '0000' ? '0001' : '0000';
  const rw = await findMatch(friend, { ...FAST, timeoutMs: 200, room: friendRoom(wrong), role: 'join' });
  assert.equal(rw.kind, 'timeout');

  const sf = sessionOf(await findMatch(friend, { ...FAST, timeoutMs: 1000, room: friendRoom(code), role: 'join' }));
  const sh = sessionOf(await ph);
  assert.equal(sh.mySeat, 0);
  assert.equal(sf.mySeat, 1);
  assert.equal(sh.seed, sf.seed);
  sh.close();
  sf.close();
});

test('フレンドマッチ：使われている番号は避ける', async () => {
  const hub = new FakeHub();
  const host = new FakeTransport(hub, 'user-h');
  await host.createLobby(friendRoom('1234'));
  const seq = [0.1234, 0.5678];
  const code = await pickFriendCode(new FakeTransport(hub, 'user-x'), () => seq.shift() ?? 0.9);
  assert.equal(code, '5678');
});

test('同時に探し始めた6人が、3組に分かれてもれなくマッチする', async () => {
  for (let round = 0; round < 10; round++) {
    const hub = new FakeHub(3 + (round % 4));
    const users = Array.from({ length: 6 }, (_, i) => new FakeTransport(hub, `user-${round}-${i}`));
    const results = await Promise.all(users.map((u) => findMatch(u, FAST)));
    const sessions = results.map(sessionOf);

    // 種ごとに数えると、ちょうど2人ずつ・席は0と1
    const bySeed = new Map<number, OnlineSession[]>();
    for (const s of sessions) bySeed.set(s.seed, [...(bySeed.get(s.seed) ?? []), s]);
    assert.equal(bySeed.size, 3, `round ${round}: 3組`);
    for (const pair of bySeed.values()) {
      assert.deepEqual(pair.map((s) => s.mySeat).sort(), [0, 1]);
    }
    sessions.forEach((s) => s.close());
  }
});

test('やめると cancelled を返し、部屋を片付ける', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');
  const ctrl = new AbortController();

  const pending = findMatch(a, { ...FAST, signal: ctrl.signal });
  await wait(100);
  assert.equal(hub.lobbies.size, 1, '待っている間は部屋がある');
  ctrl.abort();

  assert.equal((await pending).kind, 'cancelled');
  await wait(30);
  assert.equal(hub.lobbies.size, 0);
});

test('ログインできなければ、すぐに failed を返す', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');
  a.login = () => Promise.reject(new Error('offline'));

  const started = Date.now();
  const result = await findMatch(a, FAST);
  assert.equal(result.kind, 'failed');
  assert.ok(Date.now() - started < 100);
});

test('入った部屋の主が start を返さなければ、あきらめて自分で部屋を作る', async () => {
  const hub = new FakeHub();
  // 部屋だけ作って応答しない人
  const ghost = new FakeTransport(hub, 'user-0-ghost');
  await ghost.createLobby('rank');
  const a = new FakeTransport(hub, 'user-a');
  const b = new FakeTransport(hub, 'user-b');

  const pa = findMatch(a, { ...FAST, timeoutMs: 1500 });
  await wait(250);
  const sb = sessionOf(await findMatch(b, { ...FAST, timeoutMs: 1500 }));
  const sa = sessionOf(await pa);
  assert.equal(sa.seed, sb.seed);
  sa.close();
  sb.close();
});

/* ------------------------------------------------------------ 対局中 */

test('マッチ後のやり取りは送った順に届き、相手が部屋を出たら切断を知らせる', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');
  const b = new FakeTransport(hub, 'user-b');
  const [sa, sb] = (await Promise.all([findMatch(a, FAST), findMatch(b, FAST)])).map(sessionOf);

  const got: SessionEvent[] = [];
  sb.subscribe((e) => got.push(e));

  sa.send({ t: 'move', n: 1, h: 0, r: 2, c: 3 });
  sa.send({ t: 'move', n: 1, h: 1, r: 5, c: 5 });
  sa.send({ t: 'resign' });
  await wait(60);
  assert.deepEqual(
    got.filter((e) => e.type === 'message').map((e) => (e as { message: Message }).message),
    [
      { t: 'move', n: 1, h: 0, r: 2, c: 3 },
      { t: 'move', n: 1, h: 1, r: 5, c: 5 },
      { t: 'resign' },
    ],
    'ping や hello は混ざらない'
  );

  sa.close();
  await wait(60);
  assert.deepEqual(got.at(-1), { type: 'disconnected' });
  sb.close();
});

test('何も届かなくなったら切断とみなす', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');
  const b = new FakeTransport(hub, 'user-b');
  const [sa, sb] = (await Promise.all([findMatch(a, FAST), findMatch(b, FAST)])).map(sessionOf);

  let lost = false;
  sb.subscribe((e) => { if (e.type === 'disconnected') lost = true; });
  // a の電波が切れた（送っても届かない）
  a.send = () => {};
  a.leaveLobby = () => Promise.resolve();
  await wait(550);
  assert.ok(lost);
  sa.close();
  sb.close();
});

test('2人が自分の手だけを送り合って最後まで打つと、両者の盤面が完全に一致する', async () => {
  for (let round = 0; round < 5; round++) {
    const hub = new FakeHub(1);
    const a = new FakeTransport(hub, `user-a${round}`);
    const b = new FakeTransport(hub, `user-b${round}`);
    const sessions = (await Promise.all([findMatch(a, FAST), findMatch(b, FAST)])).map(sessionOf);

    // それぞれが自分のエンジンを持ち、相手の手は届いたものだけで進める
    const players = sessions.map((s) => ({
      s,
      state: engine.createGame({ seed: s.seed, playerCount: 2, handSize: 3 }),
      rand: createRng(s.seed + s.mySeat),
    }));
    for (const p of players) {
      const opp = 1 - p.s.mySeat;
      p.s.subscribe((e) => {
        if (e.type !== 'message' || e.message.t !== 'move') return;
        const r = engine.placePiece(p.state, opp, e.message.h, e.message.r, e.message.c);
        assert.ok(r.ok, '相手の手は自分の盤面でも置ける');
      });
    }

    let guard = 0;
    while (!players[0].state.finished && guard++ < 400) {
      const mover = players.find((p) => p.state.current === p.s.mySeat && !p.state.finished);
      if (!mover) { await wait(5); continue; }
      const turn = mover.state.turnNumber;
      for (const m of planTurn(mover.state, mover.s.mySeat, 'normal', mover.rand)) {
        if (mover.state.finished || mover.state.turnNumber !== turn) break;
        const n = mover.state.turnNumber;
        const r = engine.placePiece(mover.state, mover.s.mySeat, m.handIndex, m.row, m.col);
        assert.ok(r.ok);
        mover.s.send({ t: 'move', n, h: m.handIndex, r: m.row, c: m.col });
      }
      // 相手に届くのを待つ
      await wait(8);
    }
    await wait(20);

    const [x, y] = players.map((p) => p.state);
    assert.ok(x.finished && y.finished, `round ${round}: 両方で決着している`);
    assert.deepEqual(x.board, y.board);
    assert.equal(x.winner, y.winner);
    assert.equal(x.turnNumber, y.turnNumber);
    sessions.forEach((s) => s.close());
  }
});

/* ------------------------------------------------------------ 表示・形式 */

test('席を入れ替えた写しは、もう一度入れ替えると元に戻り、元の状態は書き換えない', () => {
  const state = engine.createGame({ seed: 42, playerCount: 2, handSize: 3 });
  const plan = planTurn(state, state.current, 'normal', createRng(1));
  const mover = state.current;
  for (const m of plan) engine.placePiece(state, mover, m.handIndex, m.row, m.col);
  const before = JSON.stringify({ ...state, rand: null });

  const view = mirrorState(state);
  assert.equal(view.current, 1 - state.current);
  assert.ok(view.board.every((v, i) => v === (state.board[i] === 0 ? 0 : 3 - state.board[i])));
  assert.equal(view.hand, state.hand, '手札は同じ配列を渡す');

  const back = mirrorState(view);
  assert.equal(JSON.stringify({ ...back, rand: null }), before);
  assert.equal(JSON.stringify({ ...state, rand: null }), before);
});

test('形の正しくないメッセージ・版の違うメッセージは捨てる', () => {
  assert.deepEqual(decode(encode({ t: 'move', n: 3, h: 1, r: 4, c: 5 })), { t: 'move', n: 3, h: 1, r: 4, c: 5 });
  assert.equal(decode('not json'), null);
  assert.equal(decode(JSON.stringify({ v: 999, t: 'ping' })), null);
  assert.equal(decode(JSON.stringify({ v: 1, t: 'move', n: 1, h: 0.5, r: 0, c: 0 })), null);
  assert.equal(decode(JSON.stringify({ v: 1, t: 'start', seed: -1 })), null);
  assert.equal(decode(JSON.stringify({ v: 1, t: 'evil' })), null);
});

test('ドラッグの位置は別の通り道で送り、順番が入れ替わっても新しいものだけを受け取る', async () => {
  const hub = new FakeHub(5);
  const a = new FakeTransport(hub, 'user-a');
  const b = new FakeTransport(hub, 'user-b');
  const [sa, sb] = (await Promise.all([findMatch(a, FAST), findMatch(b, FAST)])).map(sessionOf);
  assert.equal(sa.canSendLatest, true);
  const got: number[] = [];
  sb.subscribe((e) => { if (e.type === 'message' && e.message.t === 'drag') got.push(e.message.s); });
  for (let s = 0; s < 30; s++) sa.sendLatest({ t: 'drag', n: 1, s, h: 0, r: s % 8, c: 2 });
  await wait(80);
  assert.ok(got.length > 0, '届いた');
  for (let i = 1; i < got.length; i++) assert.ok(got[i] > got[i - 1], '古い通し番号は受け取らない');
  // 置いた手（いつもの通り道）は、ドラッグの位置の後ろに並ばずに届く
  const moves: number[] = [];
  sb.subscribe((e) => { if (e.type === 'message' && e.message.t === 'move') moves.push(e.message.n); });
  sa.send({ t: 'move', n: 1, h: 0, r: 0, c: 0 });
  await wait(30);
  assert.deepEqual(moves, [1]);
  sa.close();
  sb.close();
});

test('ドラッグの位置のメッセージは、形のおかしなものを捨てる', () => {
  assert.deepEqual(decode(encode({ t: 'drag', n: 3, s: 7, h: -1, r: 0, c: 0 })), { t: 'drag', n: 3, s: 7, h: -1, r: 0, c: 0 });
  for (const bad of [
    { t: 'drag', n: 3, s: -1, h: 0, r: 0, c: 0 },
    { t: 'drag', n: 3, s: 1, h: 9, r: 0, c: 0 },
    { t: 'drag', n: 3, s: 1, h: 0, r: 99, c: 0 },
    { t: 'drag', n: 3, s: 1, h: 0, r: 0 },
  ]) {
    assert.equal(decode(JSON.stringify({ v: 1, ...bad })), null);
  }
});

test('プロフィールのフレンドコードは、形が正しければ受け取り、おかしければ付けない', () => {
  const a = '0'.repeat(81);
  assert.deepEqual(readProfile({ n: 'ゆうき', a, f: 'ABCD2345' }), { n: 'ゆうき', a, f: 'ABCD2345' });
  assert.deepEqual(readProfile({ n: 'ゆうき', a, f: 'abcd0000' }), { n: 'ゆうき', a }, '形の違うコードは付けない');
  assert.deepEqual(readProfile({ n: 'ゆうき', a }), { n: 'ゆうき', a });
});

/* ------------------------------------------------------------ レートの近い相手 */


test('レートの範囲は、探している時間に合わせて広がり、最後は誰とでも', () => {
  assert.deepEqual(ratingRangeAt(1000, 0), { min: 800, max: 1200 });
  assert.deepEqual(ratingRangeAt(1000, 6_000), { min: 500, max: 1500 });
  assert.deepEqual(ratingRangeAt(1000, 12_000), { min: 0, max: 2000 });
  assert.equal(ratingRangeAt(1000, 16_000), undefined);
  assert.equal(ratingRangeAt(undefined, 0), undefined, 'レートが無ければ範囲なし');
  assert.deepEqual(ratingRangeAt(100, 0), { min: 0, max: 300 }, '0 より下にはしない');
  assert.ok(RATING_WINDOWS.every((w, i) => i === 0 || w.untilMs > RATING_WINDOWS[i - 1].untilMs));
});

// テスト用に短くした範囲の広げ方（最初の 300ms は ±200、そのあと誰とでも）
const QUICK_WINDOWS = [{ untilMs: 300, spread: 200 }];

test('ランクマッチは、レートの近い人どうしが先に当たる', async () => {
  const hub = new FakeHub();
  const near1 = new FakeTransport(hub, 'user-n1');
  const near2 = new FakeTransport(hub, 'user-n2');
  const far = new FakeTransport(hub, 'user-far');
  const opts = { ...FAST, timeoutMs: 1500, ratingWindows: QUICK_WINDOWS };
  // 遠い人が先に部屋を作って待っていても、近い2人は互いに当たる
  const pFar = findMatch(far, { ...opts, rating: 2500 });
  await wait(40);
  const [r1, r2] = await Promise.all([findMatch(near1, { ...opts, rating: 1000 }), findMatch(near2, { ...opts, rating: 1100 })]);
  const s1 = sessionOf(r1), s2 = sessionOf(r2);
  assert.equal(s1.seed, s2.seed, '近い2人がマッチした');
  assert.equal(s1.opponentRating, 1100);
  assert.ok(near1.rangeSearches.length > 0 || near2.rangeSearches.length > 0, 'レートの範囲で探した');
  // 遠い人は相手がいないので時間切れ
  assert.equal((await pFar).kind, 'timeout');
  s1.close(); s2.close();
});

test('ランクマッチでも、時間がたつとレートの離れた人と当たる', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');
  const b = new FakeTransport(hub, 'user-b');
  const opts = { ...FAST, timeoutMs: 1500, ratingWindows: QUICK_WINDOWS };
  const [ra, rb] = await Promise.all([findMatch(a, { ...opts, rating: 100 }), findMatch(b, { ...opts, rating: 2800 })]);
  const sa = sessionOf(ra), sb = sessionOf(rb);
  assert.equal(sa.seed, sb.seed);
  sa.close(); sb.close();
});

test('フリーマッチはレートで絞らない', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');
  const b = new FakeTransport(hub, 'user-b');
  const opts = { ...FAST, room: 'free' as const, ratingWindows: QUICK_WINDOWS };
  const [ra, rb] = await Promise.all([findMatch(a, { ...opts, rating: 100 }), findMatch(b, { ...opts, rating: 2800 })]);
  sessionOf(ra).close(); sessionOf(rb).close();
  assert.equal(a.rangeSearches.length + b.rangeSearches.length, 0);
});

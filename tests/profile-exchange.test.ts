/**
 * 対戦の前に、お互いのプロフィール（ニックネームとアイコン）を受け渡す。
 * 相手のアプリは信用しないので、おかしな値は捨てて「対戦相手」として見せる。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/profile-exchange.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { findMatch, type MatchOptions, type MatchResult } from '../src/online/matchmaker.ts';
import { decode, encode, readProfile } from '../src/online/protocol.ts';
import type { OnlineSession } from '../src/online/session.ts';
import { TEMPLATES } from '../src/ui/avatars.ts';
import { FakeHub, FakeTransport } from './fakeTransport.ts';

const ICON_A = TEMPLATES[0];
const ICON_B = TEMPLATES[1];

test('プロフィールは hello と start に載り、そのまま読める', () => {
  assert.deepEqual(decode(encode({ t: 'hello', r: 900, p: { n: 'ブロック職人', a: ICON_A } })), {
    t: 'hello', r: 900, p: { n: 'ブロック職人', a: ICON_A },
  });
  assert.deepEqual(decode(encode({ t: 'start', seed: 5, p: { n: 'Player1234', a: ICON_B } })), {
    t: 'start', seed: 5, p: { n: 'Player1234', a: ICON_B },
  });
});

test('おかしなプロフィールは捨てる（メッセージそのものは通す）', () => {
  const bad = [
    { n: '', a: ICON_A },
    { n: 'a'.repeat(13), a: ICON_A },
    { n: 'ok', a: '8'.repeat(81) },
    { n: 'ok', a: ICON_A.slice(1) },
    { n: 3, a: ICON_A },
    'not an object',
  ];
  for (const p of bad) {
    assert.equal(readProfile(p), null, JSON.stringify(p));
    assert.deepEqual(decode(JSON.stringify({ v: 1, t: 'hello', r: 100, p })), { t: 'hello', r: 100 });
  }
  // 背景の色付き（82文字）も受け取れる。背景の番号が範囲外なら捨てる
  assert.deepEqual(readProfile({ n: 'ok', a: ICON_A + '5' }), { n: 'ok', a: ICON_A + '5' });
  assert.equal(readProfile({ n: 'ok', a: ICON_A + '9' }), null);
  // 改行などは落とし、前後の空白は除く
  assert.deepEqual(readProfile({ n: '  名前\n ', a: ICON_A }), { n: '名前', a: ICON_A });
});

const FAST: MatchOptions = {
  timeoutMs: 600, researchMs: 40, helloMs: 20, joinStaleMs: 150,
  session: { pingMs: 20, silenceMs: 400 },
  // ここではプロフィールのやり取りだけを見るので、レートで絞らない（レートの近さは online.test.ts で見る）
  ratingWindows: [],
};
const sessionOf = (r: MatchResult): OnlineSession => {
  assert.equal(r.kind, 'matched');
  return (r as { kind: 'matched'; session: OnlineSession }).session;
};

test('マッチすると、お互いに相手のプロフィールを受け取る', async () => {
  const hub = new FakeHub();
  const [ra, rb] = await Promise.all([
    findMatch(new FakeTransport(hub, 'user-a'), { ...FAST, rating: 1200, profile: { n: 'あお', a: ICON_A } }),
    findMatch(new FakeTransport(hub, 'user-b'), { ...FAST, rating: 800, profile: { n: 'もも', a: ICON_B } }),
  ]);
  const sa = sessionOf(ra), sb = sessionOf(rb);
  assert.deepEqual(sa.opponentProfile, { n: 'もも', a: ICON_B });
  assert.deepEqual(sb.opponentProfile, { n: 'あお', a: ICON_A });
  assert.equal(sa.opponentRating, 800);
  sa.close();
  sb.close();
});

test('相手がプロフィールを送ってこなければ null（「対戦相手」として見せる）', async () => {
  const hub = new FakeHub();
  const [ra, rb] = await Promise.all([
    findMatch(new FakeTransport(hub, 'user-a'), { ...FAST, profile: { n: 'あお', a: ICON_A } }),
    findMatch(new FakeTransport(hub, 'user-b'), FAST),
  ]);
  const sa = sessionOf(ra), sb = sessionOf(rb);
  assert.equal(sa.opponentProfile, null);
  assert.deepEqual(sb.opponentProfile, { n: 'あお', a: ICON_A });
  sa.close();
  sb.close();
});

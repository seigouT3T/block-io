/**
 * レート（Elo方式）と、オンライン対戦でのレートの受け渡し。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/rating.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  calcRating, convertOldRating, CPU_RATINGS, cpuForRating, nextRating, RATING_K, RATING_SCALE, RATING_START, sanitizeRating,
} from '../src/game/rating.ts';
import { parseRecord, serializeRecord } from '../src/hooks/record.ts';
import { findMatch, type MatchOptions, type MatchResult } from '../src/online/matchmaker.ts';
import { decode, encode } from '../src/online/protocol.ts';
import type { OnlineSession } from '../src/online/session.ts';
import { FakeHub, FakeTransport } from './fakeTransport.ts';

/* ------------------------------------------------------------ 計算 */

test('はじめたては0。同じレートどうしなら勝てば +44・負ければ −44', () => {
  assert.equal(RATING_START, 0);
  assert.equal(nextRating(1000, 1000, true), 1044);
  assert.equal(nextRating(1000, 1000, false), 956);
});

test('格上に勝つと大きく増え、格下に負けると大きく減る', () => {
  const upset = nextRating(1000, 2000, true) - 1000;
  const expected = nextRating(2000, 1000, true) - 2000;
  assert.ok(upset > 44 && expected < 44, `${upset} / ${expected}`);
  // 1000 下の相手に負けたときに減る量は、1000 上の相手に勝ったときに増える量と同じ
  assert.equal(1000 - nextRating(1000, 0, false), upset);
});

test('勝った側の増えた分と負けた側の減った分は同じで、0 未満にはならない', () => {
  for (const [w, l] of [[1000, 1000], [400, 2400], [2800, 300], [3000, 10]]) {
    const next = calcRating(w, l);
    if (next.loser > 0) assert.equal(next.winner - w, l - next.loser);
    assert.ok(next.loser >= 0);
  }
  assert.equal(nextRating(30, 30, false), 0, '同じレートどうしで負けると −44 だが、0 より下にはしない');
});

test('うまい人は3000くらいまで届く（master に58%勝てば 3000 前後で落ち着く）', () => {
  // master と打ち続けて、勝率 58% のときに増減が釣り合うレート
  const settle = CPU_RATINGS.master + RATING_SCALE * Math.log10(0.58 / 0.42);
  assert.ok(settle > 2900 && settle < 3200, String(settle));
  // 3000 でも 1勝の増加が 0 に丸められない（上が頭打ちにならない）
  assert.ok(nextRating(3000, CPU_RATINGS.master, true) > 3000);
});

test('Web版の calcRating と同じ形の式を、幅だけ5.5倍にして使っている', () => {
  // Web版はDBを読み込むので直接は呼ばず、式の部分が同じ形であることを確かめる
  const web = readFileSync(new URL('../../web_task_02/models/userModel.js', import.meta.url), 'utf8');
  assert.match(web, /const expected = 1 \/ \(1 \+ Math\.pow\(10, \(loserRating - winnerRating\) \/ 400\)\);/);
  assert.match(web, /loser: Math\.max\(0, loserRating - delta\)/);
  assert.equal(RATING_SCALE, 400 * 5.5);
  assert.equal(RATING_K, 16 * 5.5);
});

test('以前の物差し（1500始まり）のレートを今の物差しに直す', () => {
  assert.equal(convertOldRating(1400), 100);
  assert.equal(convertOldRating(1500), 650);
  assert.equal(convertOldRating(1700), 1750);
  assert.equal(convertOldRating(1000), 0, '下は 0 で止める');
});

test('おかしな値は初期値として扱う', () => {
  assert.equal(sanitizeRating(1620), 1620);
  for (const bad of [undefined, null, '1600', 1.5, -1, 10000, Number.NaN]) {
    assert.equal(sanitizeRating(bad), RATING_START);
  }
});

/* ------------------------------------------------------------ 受け渡し */

test('hello と start にレートを載せられ、おかしな値は捨てる', () => {
  assert.deepEqual(decode(encode({ t: 'hello', r: 1530 })), { t: 'hello', r: 1530 });
  assert.deepEqual(decode(encode({ t: 'start', seed: 7, r: 1470 })), { t: 'start', seed: 7, r: 1470 });
  // 載せていなければ、そのまま通す（相手は初期値として扱う）
  assert.deepEqual(decode(encode({ t: 'hello' })), { t: 'hello' });
  assert.deepEqual(decode(JSON.stringify({ v: 1, t: 'hello', r: 99999 })), { t: 'hello' });
  assert.deepEqual(decode(JSON.stringify({ v: 1, t: 'start', seed: 3, r: 'x' })), { t: 'start', seed: 3 });
});

const FAST: MatchOptions = {
  timeoutMs: 600,
  researchMs: 40,
  helloMs: 20,
  joinStaleMs: 150,
  session: { pingMs: 20, silenceMs: 400 },
};

function sessionOf(result: MatchResult): OnlineSession {
  assert.equal(result.kind, 'matched');
  return (result as { kind: 'matched'; session: OnlineSession }).session;
}

test('マッチすると、お互いに相手のレートを受け取る', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');
  const b = new FakeTransport(hub, 'user-b');

  const [ra, rb] = await Promise.all([
    findMatch(a, { ...FAST, rating: 1610 }),
    findMatch(b, { ...FAST, rating: 1420 }),
  ]);
  const sa = sessionOf(ra);
  const sb = sessionOf(rb);
  assert.equal(sa.opponentRating, 1420);
  assert.equal(sb.opponentRating, 1610);
  sa.close();
  sb.close();
});

test('相手がレートを送ってこなければ、初期値として扱う', async () => {
  const hub = new FakeHub();
  const a = new FakeTransport(hub, 'user-a');
  const b = new FakeTransport(hub, 'user-b');

  const [ra, rb] = await Promise.all([findMatch(a, { ...FAST, rating: 1610 }), findMatch(b, FAST)]);
  const sa = sessionOf(ra);
  const sb = sessionOf(rb);
  assert.equal(sa.opponentRating, RATING_START);
  assert.equal(sb.opponentRating, 1610);
  sa.close();
  sb.close();
});

/* ------------------------------------------------------------ CPU の強さ */

test('CPU の強さはレートに一番近いものになり、はじめたてなら easy', () => {
  assert.equal(CPU_RATINGS.easy, 100);
  assert.ok(RATING_START < CPU_RATINGS.easy, 'はじめたては、いちばん弱い CPU より下から');
  assert.ok(CPU_RATINGS.easy < CPU_RATINGS.normal && CPU_RATINGS.normal < CPU_RATINGS.hard && CPU_RATINGS.hard < CPU_RATINGS.master);
  assert.deepEqual(cpuForRating(RATING_START), { difficulty: 'easy', rating: 100 });
  const cases: [number, string][] = [
    [0, 'easy'], [524, 'easy'], [526, 'normal'], [1324, 'normal'], [1326, 'hard'],
    [2199, 'hard'], [2201, 'master'], [3000, 'master'],
  ];
  for (const [rating, difficulty] of cases) assert.equal(cpuForRating(rating).difficulty, difficulty, String(rating));
});

test('端末の戦績: 以前の物差しのレートは読むときに直り、保存し直すと二重には直さない', () => {
  assert.equal(parseRecord(JSON.stringify({ wins: 3, losses: 1, rating: 1532 })).rating, convertOldRating(1532));
  assert.equal(parseRecord(JSON.stringify({ wins: 0, losses: 0, rating: 1500 })).rating, RATING_START, '1局も打っていなければ 0 から');
  assert.equal(parseRecord(JSON.stringify({ wins: 2, losses: 0 })).rating, RATING_START, 'レートの無い古い記録');
  const saved = serializeRecord({ wins: 3, losses: 1, rating: 1156 });
  assert.equal(parseRecord(saved).rating, 1156);
});

test('強い CPU に勝つほど増え、弱い CPU に負けるほど減る', () => {
  const winVsHard = nextRating(1200, CPU_RATINGS.hard, true) - 1200;
  const winVsEasy = nextRating(1200, CPU_RATINGS.easy, true) - 1200;
  assert.ok(winVsHard > winVsEasy);
});

test('サーバーのアプリ用アカウントも同じ物差し（0始まり・K 88・幅 2200）', () => {
  const server = readFileSync(new URL('../../web_task_02/models/appAccountModel.js', import.meta.url), 'utf8');
  const m = /const APP_RATING = \{ START: (\d+), K: (\d+), SCALE: (\d+) \};/.exec(server);
  assert.ok(m, 'APP_RATING が見つからない');
  assert.deepEqual(m!.slice(1).map(Number), [RATING_START, RATING_K, RATING_SCALE]);
});

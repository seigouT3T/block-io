/**
 * フレンドとチャット（src/account/api.ts のフレンドの呼び出しと src/social/stamps.ts）。
 * サーバーの代わりに偽の fetch を使う。サーバー側は ../web_task_02/tools/test-app-api.js が確かめる。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/social.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ApiError, createApi } from '../src/account/api.ts';
import {
  INVITE_TTL_MS, MESSAGE_MAX, STAMPS, STAMP_ICONS, formatFriendCode, inviteAlive, isStamp, normalizeFriendCode,
} from '../src/social/stamps.ts';
import { FRIEND_CODE_LENGTH, FRIEND_HOST_TIMEOUT_MS } from '../src/online/friend.ts';

interface Seen { url: string; method: string; body: unknown; auth?: string }

function fakeApi(respond: (seen: Seen) => { status: number; body?: unknown }) {
  const calls: Seen[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    const seen: Seen = {
      url, method: String(init.method), body: init.body ? JSON.parse(String(init.body)) : undefined, auth: headers.Authorization,
    };
    calls.push(seen);
    const r = respond(seen);
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;
  return { api: createApi('https://example.com', impl), calls };
}

const server = readFileSync(new URL('../../web_task_02/models/appSocialModel.js', import.meta.url), 'utf8');

test('スタンプの種類と並びがサーバーと同じ', () => {
  const m = server.match(/const STAMPS = \[([^\]]*)\]/);
  assert.ok(m, 'サーバーの STAMPS が見つからない');
  const theirs = [...m[1].matchAll(/'([a-z]+)'/g)].map((x) => x[1]);
  assert.deepEqual(theirs, [...STAMPS]);
  for (const id of STAMPS) assert.ok(STAMP_ICONS[id], `${id} の絵が無い`);
  assert.equal(isStamp('gg'), true);
  assert.equal(isStamp('nope'), false);
});

test('メッセージの長さ・フレンドコードの文字・招待の部屋番号がサーバーと同じ', () => {
  assert.match(server, new RegExp(`const MESSAGE_MAX = ${MESSAGE_MAX};`));
  assert.match(server, /const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';/);
  assert.match(server, new RegExp(`INVITE_PATTERN = /\\^\\[0-9\\]\\{${FRIEND_CODE_LENGTH}\\}\\$/`));
  // 招待が使える時間は、部屋を作った側が待つ時間と同じ
  assert.equal(INVITE_TTL_MS, FRIEND_HOST_TIMEOUT_MS);
});

test('フレンドコードは小文字・区切り・全角でも受け付け、読み違えやすい文字は断る', () => {
  assert.equal(normalizeFriendCode('abcd-efgh'), 'ABCDEFGH');
  assert.equal(normalizeFriendCode(' ＡＢＣＤ ２３４５ '), 'ABCD2345');
  assert.equal(normalizeFriendCode('ABCD-EFG0'), null, '0 は使わない');
  assert.equal(normalizeFriendCode('ABCDEFGI'), null, 'I は使わない');
  assert.equal(normalizeFriendCode('ABC'), null);
  assert.equal(formatFriendCode('ABCDEFGH'), 'ABCD-EFGH');
});

test('招待は送ってから10分だけ使える', () => {
  const now = Date.parse('2026-11-09T12:00:00Z');
  assert.equal(inviteAlive('2026-11-09T11:55:00Z', now), true);
  assert.equal(inviteAlive('2026-11-09T11:49:00Z', now), false);
  assert.equal(inviteAlive('おかしな時刻', now), false);
});

test('フレンドの API は鍵を付けて正しい場所を呼び、コードは URL に埋め込める形にする', async () => {
  const { api, calls } = fakeApi((s) => {
    if (s.url.endsWith('/friends/requests')) return { status: 200, body: { status: 'requested' } };
    if (s.url.includes('/messages') && s.method === 'POST') {
      return { status: 200, body: { message: { id: 1, mine: true, kind: 'stamp', body: 'gg', at: '2026-11-09T00:00:00Z' } } };
    }
    if (s.url.includes('/messages')) return { status: 200, body: { messages: [], friend: { code: 'ABCD2345' } } };
    if (s.url.endsWith('/blocks') && s.method === 'GET') return { status: 200, body: { blocks: [] } };
    return { status: 204 };
  });
  assert.equal(await api.requestFriend('tok', 'ABCD2345'), 'requested');
  await api.acceptFriend('tok', 'ABCD2345');
  await api.messages('tok', 'ABCD2345', 12);
  await api.messages('tok', 'ABCD2345');
  const sent = await api.sendMessage('tok', 'ABCD2345', { kind: 'stamp', body: 'gg' });
  assert.equal(sent.body, 'gg');
  await api.report('tok', { code: 'ABCD2345', reason: 'abuse', messageId: 1 });
  await api.block('tok', 'ABCD2345');
  await api.unblock('tok', 'A/B');
  assert.deepEqual(calls.map((c) => `${c.method} ${c.url.replace('https://example.com/api', '')}`), [
    'POST /friends/requests',
    'POST /friends/ABCD2345/accept',
    'GET /friends/ABCD2345/messages?after=12',
    'GET /friends/ABCD2345/messages',
    'POST /friends/ABCD2345/messages',
    'POST /reports',
    'POST /blocks',
    'DELETE /blocks/A%2FB',
  ]);
  assert.ok(calls.every((c) => c.auth === 'Bearer tok'));
  assert.deepEqual(calls[5].body, { code: 'ABCD2345', reason: 'abuse', messageId: 1 });
});

test('送れない言葉・リンクは、そのコードのエラーになる', async () => {
  for (const code of ['ngWord', 'noLinks', 'friendNotFound', 'alreadyFriends']) {
    const { api } = fakeApi(() => ({ status: code === 'friendNotFound' ? 404 : 400, body: { error: code } }));
    await assert.rejects(
      api.sendMessage('tok', 'ABCD2345', { kind: 'text', body: 'x' }),
      (e: unknown) => e instanceof ApiError && e.code === code
    );
  }
});

test('ランキングは /api/ranking を呼び、ログイン中だけ鍵を付ける', async () => {
  const { api, calls } = fakeApi(() => ({ status: 200, body: { top: [], me: null, players: 0 } }));
  await api.ranking(null, 20);
  await api.ranking('tok');
  assert.equal(calls[0].url, 'https://example.com/api/ranking?limit=20');
  assert.equal(calls[0].auth, undefined);
  assert.equal(calls[1].url, 'https://example.com/api/ranking?limit=50');
  assert.equal(calls[1].auth, 'Bearer tok');
  // 名前で探すときは q に入れる（前後の空白は落とし、URL に埋め込める形にする）
  await api.ranking(null, 100, '  ゆう&き ');
  assert.equal(calls[2].url, `https://example.com/api/ranking?limit=100&q=${encodeURIComponent('ゆう&き')}`);
  await api.ranking(null, 100, '   ');
  assert.equal(calls[3].url, 'https://example.com/api/ranking?limit=100', '空白だけなら探さない');
});

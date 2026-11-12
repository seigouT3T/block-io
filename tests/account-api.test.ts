/**
 * アカウントの API クライアント（src/account/api.ts）。サーバーの代わりに偽の fetch を使う。
 * サーバー側は ../web_task_02/tools/test-app-api.js が確かめる。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/account-api.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ApiError, createApi } from '../src/account/api.ts';
import {
  BACKGROUNDS, EMPTY_AVATAR, PALETTE, TEMPLATES, avatarBackground, isValidAvatar, setAvatarBackground, setAvatarCell,
} from '../src/ui/avatars.ts';

interface Seen { url: string; method: string; headers: Record<string, string>; body: unknown }

function fakeFetch(respond: (seen: Seen) => { status: number; body?: unknown } | 'throw') {
  const calls: Seen[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    const seen: Seen = {
      url,
      method: String(init.method),
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(seen);
    const r = respond(seen);
    if (r === 'throw') throw new TypeError('Network request failed');
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const PROFILE = { nickname: 'Player1234', avatar: TEMPLATES[0], rating: 1500, wins: 0, losses: 0 };

test('サインインは /api/apple/signin に Apple のトークンと元の nonce を送る', async () => {
  const f = fakeFetch(() => ({ status: 200, body: { token: 'tok', profile: PROFILE } }));
  const api = createApi('https://example.com', f.impl);
  const r = await api.signIn({ identityToken: 'jwt', authorizationCode: 'code', rawNonce: 'raw' });
  assert.equal(r.token, 'tok');
  assert.equal(f.calls[0].url, 'https://example.com/api/apple/signin');
  assert.equal(f.calls[0].method, 'POST');
  assert.deepEqual(f.calls[0].body, { identityToken: 'jwt', authorizationCode: 'code', rawNonce: 'raw' });
  assert.equal(f.calls[0].headers.Authorization, undefined);
});

test('ログイン後の呼び出しには Bearer を付ける', async () => {
  const f = fakeFetch((seen) =>
    seen.method === 'DELETE' ? { status: 204 } : { status: 200, body: { profile: PROFILE, change: { before: 1500, after: 1516 } } }
  );
  const api = createApi('https://example.com', f.impl);
  await api.me('tok');
  const r = await api.reportResult('tok', { won: true, opponentRating: 1500 });
  assert.deepEqual(r.change, { before: 1500, after: 1516 });
  await api.deleteAccount('tok');
  assert.deepEqual(f.calls.map((c) => [c.method, c.url.replace('https://example.com', '')]), [
    ['GET', '/api/me'],
    ['POST', '/api/me/results'],
    ['DELETE', '/api/me'],
  ]);
  for (const c of f.calls) assert.equal(c.headers.Authorization, 'Bearer tok');
});

test('エラーはコードにして投げる。知らないコードと通信の失敗も区別する', async () => {
  const cases: [ReturnType<typeof fakeFetch>, string][] = [
    [fakeFetch(() => ({ status: 401, body: { error: 'unauthorized' } })), 'unauthorized'],
    [fakeFetch(() => ({ status: 400, body: { error: 'badNickname' } })), 'badNickname'],
    [fakeFetch(() => ({ status: 500, body: { error: 'somethingNew' } })), 'server'],
    [fakeFetch(() => ({ status: 502 })), 'server'],
    [fakeFetch(() => 'throw'), 'network'],
  ];
  for (const [f, code] of cases) {
    const api = createApi('https://example.com', f.impl);
    await assert.rejects(api.me('tok'), (e: unknown) => e instanceof ApiError && e.code === code);
  }
});

test('アイコンは9×9を81文字で表し、ひな形もすべてその形', () => {
  for (const tpl of TEMPLATES) assert.ok(isValidAvatar(tpl), tpl);
  assert.ok(isValidAvatar(EMPTY_AVATAR));
  for (const bad of ['', '0'.repeat(80), '0'.repeat(83), '0'.repeat(81) + '8', '8'.repeat(81), 'a'.repeat(81), 3, null]) {
    assert.equal(isValidAvatar(bad), false, String(bad));
  }
  const drawn = setAvatarCell(EMPTY_AVATAR, 40, 3);
  assert.equal(drawn[40], '3');
  assert.equal(drawn.replace('3', '0'), EMPTY_AVATAR);
  assert.equal(setAvatarCell(EMPTY_AVATAR, 81, 3), EMPTY_AVATAR, '盤の外は変えない');
});

test('背景の色は82文字目。81文字（以前のもの）は暗い地のまま', () => {
  assert.equal(avatarBackground(EMPTY_AVATAR), 0);
  const withBg = setAvatarBackground(TEMPLATES[2], 6);
  assert.equal(withBg.length, 82);
  assert.ok(isValidAvatar(withBg));
  assert.equal(avatarBackground(withBg), 6);
  assert.equal(withBg.slice(0, 81), TEMPLATES[2], '模様は変わらない');
  assert.equal(avatarBackground(setAvatarCell(withBg, 0, 3)), 6, 'マスを塗っても背景はそのまま');
  assert.equal(avatarBackground(setAvatarBackground(withBg, 1)), 1, '選び直せる');
  assert.equal(BACKGROUNDS.length, 8);
});

test('サーバーが受け付けるアイコンの決まり（色の数）がアプリと同じ', () => {
  const server = readFileSync(new URL('../../web_task_02/models/appAccountModel.js', import.meta.url), 'utf8');
  const colors = Number(/const AVATAR_COLORS = (\d+);/.exec(server)?.[1]);
  assert.equal(colors, PALETTE.length);
  assert.match(server, /const AVATAR_CELLS = 81;/);
  assert.equal(Number(/const AVATAR_BACKGROUNDS = (\d+);/.exec(server)?.[1]), BACKGROUNDS.length);
});

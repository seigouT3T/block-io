/**
 * 対戦履歴（src/hooks/matchHistory.ts の形の確かめと、件数の上限）。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/history.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { HISTORY_MAX, parseHistory, pushHistory, type HistoryEntry } from '../src/hooks/matchHistory.ts';

const entry = (n: number, extra: Partial<HistoryEntry> = {}): HistoryEntry => ({
  at: new Date(Date.UTC(2026, 10, 10, 12, n)).toISOString(),
  won: n % 2 === 0,
  reason: 'stuck',
  turns: 10 + n,
  opponent: { kind: 'cpu', level: 'normal' },
  ...extra,
});

test('新しいものが先頭に来て、20件を超えた古いものは捨てる', () => {
  let list: HistoryEntry[] = [];
  for (let n = 0; n < 25; n++) list = pushHistory(list, entry(n));
  assert.equal(HISTORY_MAX, 20);
  assert.equal(list.length, 20);
  assert.equal(list[0].turns, 10 + 24, '最新が先頭');
  assert.equal(list[19].turns, 10 + 5, '古い5件は捨てる');
});

test('保存を読むとき、形のおかしな行は捨てる', () => {
  const good = entry(1, { rating: { before: 100, after: 144 } });
  const online = entry(2, { opponent: { kind: 'online', name: 'ゆうき', rating: 900 } });
  const raw = JSON.stringify([
    good,
    online,
    { ...good, at: 'きのう' },
    { ...good, won: 'yes' },
    { ...good, opponent: { kind: 'cpu', level: 'god' } },
    { ...good, rating: { before: 'x', after: 1 } },
    null,
    42,
  ]);
  assert.deepEqual(parseHistory(raw), [good, online]);
  assert.deepEqual(parseHistory('壊れた保存'), []);
  assert.deepEqual(parseHistory(null), []);
});

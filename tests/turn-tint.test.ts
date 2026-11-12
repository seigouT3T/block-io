/**
 * 対戦画面の地を、ターンの人の色で染める（theme の TURN_TINT・tintedBg）。
 * どの色の組み合わせでも、染めた地の上で名前・ターン表示・時計の文字が読めることを確かめる。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/turn-tint.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { COLOR_PAIRS, COLORS, TURN_TINT, contrastRatio, readableOn, tintedBg } from '../src/ui/theme.ts';

test('地は、明るい地と席の色を TURN_TINT の割合で混ぜた色', () => {
  assert.equal(tintedBg(COLORS.bg).toLowerCase(), COLORS.bg.toLowerCase(), '地と同じ色を混ぜても変わらない');
  assert.equal(tintedBg('#000000', 1), '#000000');
  assert.equal(tintedBg('#FFFFFF', 0).toLowerCase(), COLORS.bg.toLowerCase());
  assert.ok(TURN_TINT > 0 && TURN_TINT < 1);
});

test('どの色の組み合わせでも、染めた地の上で両方の名前が読める（明るさの比 3.5 以上）', () => {
  for (const pair of COLOR_PAIRS) {
    for (const turn of [pair.me, pair.them]) {
      const bg = tintedBg(turn);
      for (const name of [pair.me, pair.them]) {
        const ratio = contrastRatio(readableOn(name, bg), bg);
        assert.ok(ratio >= 3.5, `${turn} の地に ${name} の文字: ${ratio.toFixed(2)}`);
      }
    }
  }
});

/**
 * テスト用のモジュール解決フック。
 *
 * src 配下は React Native（Metro）の慣習にあわせて拡張子なしで import している。
 * Node の ESM は拡張子を補ってくれないので、テストを走らせるときだけ
 * 「./config」→「./config.ts」のように解決してやる。
 *
 *   node --experimental-strip-types --import ./tests/ts-resolve.mjs --test tests/*.test.ts
 */
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

register('./ts-resolve-hooks.mjs', pathToFileURL('./tests/'));

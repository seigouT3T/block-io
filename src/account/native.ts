/**
 * ログインに使うネイティブモジュール（Appleでサインイン・キーチェーン・乱数とハッシュ）を、
 * あとから読み込む。
 *
 * これらを入れる前のビルドにも、EAS Update で新しい JS が届く（runtimeVersion が sdkVersion のため）。
 * 先頭で import すると、モジュールが無いビルドでは起動した瞬間に落ちるので、
 * ここで読み込みを試し、無ければ null を返してログインの入口を出さないようにする。
 */
import type * as AppleAuthenticationType from 'expo-apple-authentication';
import type * as CryptoType from 'expo-crypto';
import type * as SecureStoreType from 'expo-secure-store';

export interface AccountNative {
  AppleAuthentication: typeof AppleAuthenticationType;
  Crypto: typeof CryptoType;
  SecureStore: typeof SecureStoreType;
}

let cached: AccountNative | null | undefined;

export function loadAccountNative(): AccountNative | null {
  if (cached !== undefined) return cached;
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    cached = {
      AppleAuthentication: require('expo-apple-authentication') as typeof AppleAuthenticationType,
      Crypto: require('expo-crypto') as typeof CryptoType,
      SecureStore: require('expo-secure-store') as typeof SecureStoreType,
    };
    /* eslint-enable @typescript-eslint/no-require-imports */
  } catch {
    cached = null;
  }
  return cached;
}

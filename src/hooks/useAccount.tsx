/**
 * ログイン（Appleでサインイン）と、プロフィール（ニックネーム・アイコン・レート）。
 *
 * ログインしなくても今までどおり遊べる（ガイドライン5.1.1: アカウントが要らない機能に
 * ログインを強制しない）。ログインすると、レートはサーバーのアカウントで増減する。
 *
 * 使えるのは、サーバーの場所（EXPO_PUBLIC_API_URL）を入れてビルドした iOS だけ。
 * それ以外は status が 'unavailable' になり、ログインの入口を出さない。
 *
 * ネイティブモジュールは account/native.ts があとから読み込む（入っていない古いビルドでは使えない扱い）。
 *
 * ログインの鍵は SecureStore（キーチェーン）に置く。プロフィールは
 * 電波が無いときにも出せるように、最後に受け取ったものを AsyncStorage に控えておく。
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppleAuthenticationCredential } from 'expo-apple-authentication';

import { API_URL, ApiError, createApi, type Api, type Profile, type Ranking } from '../account/api';
import { loadAccountNative } from '../account/native';
import { loadLocalProfile } from './localProfile';

const TOKEN_KEY = 'blockio.account.token';
const PROFILE_KEY = 'block.io/account/profile';

export type AccountStatus = 'unavailable' | 'loading' | 'signedOut' | 'signedIn';

interface AccountValue {
  status: AccountStatus;
  profile: Profile | null;
  /** Appleでサインインする。やめたときは false（エラーにはしない） */
  signIn: () => Promise<boolean>;
  signOut: () => Promise<void>;
  updateProfile: (changes: { nickname?: string; avatar?: string }) => Promise<void>;
  /** アカウントを削除する（サーバーのデータを消し、この端末からもログアウトする） */
  deleteAccount: () => Promise<void>;
  /** 対戦の結果を送り、レートの増減を受け取る。ログインしていない・送れないときは null */
  reportResult: (won: boolean, opponentRating: number) => Promise<{ before: number; after: number } | null>;
  /**
   * ログインの鍵が要る API を呼ぶ（フレンドとチャットが使う）。ログインしていなければ unauthorized を投げ、
   * サーバーに鍵を断られたらログアウトする
   */
  withToken: <T>(run: (api: Api, token: string) => Promise<T>) => Promise<T>;
  /** ランキングを読む。サーバーが使えないビルドでは null を返す。ログイン中は自分の順位も入る */
  fetchRanking: (limit?: number, query?: string) => Promise<Ranking | null>;
}

const AccountContext = createContext<AccountValue | null>(null);

async function saveProfile(profile: Profile | null) {
  try {
    if (profile) await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    else await AsyncStorage.removeItem(PROFILE_KEY);
  } catch {
    // 控えが残せなくても動く
  }
}

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const native = useMemo(() => (API_URL && Platform.OS === 'ios' ? loadAccountNative() : null), []);
  const api = useMemo<Api | null>(() => (API_URL && native ? createApi(API_URL) : null), [native]);
  const [status, setStatus] = useState<AccountStatus>(api && Platform.OS === 'ios' ? 'loading' : 'unavailable');
  const [profile, setProfileState] = useState<Profile | null>(null);
  const token = useRef<string | null>(null);

  const setProfile = useCallback((next: Profile | null) => {
    setProfileState(next);
    void saveProfile(next);
  }, []);

  const forget = useCallback(async () => {
    token.current = null;
    setProfile(null);
    setStatus('signedOut');
    try {
      await native?.SecureStore.deleteItemAsync(TOKEN_KEY);
    } catch {
      // 消せなくても、次に使ったときサーバーに断られて消える
    }
  }, [native, setProfile]);

  /* ------------------------------------------------ 起動時 */

  useEffect(() => {
    if (!api || !native) return;
    const { AppleAuthentication, SecureStore } = native;
    let alive = true;
    (async () => {
      const available = await AppleAuthentication.isAvailableAsync().catch(() => false);
      if (!alive) return;
      if (!available) { setStatus('unavailable'); return; }

      let saved: string | null = null;
      try {
        saved = await SecureStore.getItemAsync(TOKEN_KEY);
      } catch {
        saved = null;
      }
      if (!alive) return;
      if (!saved) { setStatus('signedOut'); return; }
      token.current = saved;

      // まず控えを出し、そのあとサーバーの最新に置き換える
      try {
        const cached = await AsyncStorage.getItem(PROFILE_KEY);
        if (alive && cached) setProfileState(JSON.parse(cached) as Profile);
      } catch {
        // 控えが無くてもよい
      }
      if (alive) setStatus('signedIn');
      try {
        const fresh = await api.me(saved);
        if (alive) setProfile(fresh);
      } catch (e) {
        // 鍵が無効（サーバーで削除された等）ならログアウトする。電波が無いだけなら控えのまま
        if (alive && e instanceof ApiError && e.code === 'unauthorized') await forget();
      }
    })();
    return () => { alive = false; };
  }, [api, native, forget, setProfile]);

  /* ------------------------------------------------ 操作 */

  const signIn = useCallback(async () => {
    if (!api || !native) return false;
    const { AppleAuthentication, Crypto, SecureStore } = native;
    // 使い回し対策の乱数。Apple には SHA-256 したものを渡し、サーバーには元の値を送る
    const rawNonce = `${Crypto.randomUUID()}${Crypto.randomUUID()}`;
    const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
    let credential: AppleAuthenticationCredential;
    try {
      // 名前やメールは求めない（ニックネームはアプリの中で決めてもらう）
      credential = await AppleAuthentication.signInAsync({ requestedScopes: [], nonce: hashed });
    } catch (e) {
      if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return false;
      throw e;
    }
    if (!credential.identityToken) throw new ApiError('appleRejected', 0);

    const result = await api.signIn({
      identityToken: credential.identityToken,
      authorizationCode: credential.authorizationCode,
      rawNonce,
    });
    token.current = result.token;
    await SecureStore.setItemAsync(TOKEN_KEY, result.token);
    let next = result.profile;
    // 新しくできたアカウントには、それまで端末で使っていたニックネームとアイコンを引き継ぐ
    if (result.created) {
      const local = await loadLocalProfile();
      next = await api.updateProfile(result.token, { nickname: local.nickname, avatar: local.avatar }).catch(() => next);
    }
    setProfile(next);
    setStatus('signedIn');
    return true;
  }, [api, native, setProfile]);

  const signOut = useCallback(async () => {
    const current = token.current;
    if (api && current) await api.signOut(current).catch(() => {});
    await forget();
  }, [api, forget]);

  /** ログインの鍵が要る操作。断られたらログアウトする */
  const withToken = useCallback(
    async <T,>(run: (api: Api, token: string) => Promise<T>): Promise<T> => {
      const current = token.current;
      if (!api || !current) throw new ApiError('unauthorized', 401);
      try {
        return await run(api, current);
      } catch (e) {
        if (e instanceof ApiError && e.code === 'unauthorized') await forget();
        throw e;
      }
    },
    [api, forget]
  );

  const updateProfile = useCallback(
    async (changes: { nickname?: string; avatar?: string }) => {
      const next = await withToken((a, t) => a.updateProfile(t, changes));
      setProfile(next);
    },
    [withToken, setProfile]
  );

  const deleteAccount = useCallback(async () => {
    await withToken((a, t) => a.deleteAccount(t));
    await forget();
  }, [withToken, forget]);

  const reportResult = useCallback(
    async (won: boolean, opponentRating: number) => {
      if (!token.current) return null;
      try {
        const result = await withToken((a, t) => a.reportResult(t, { won, opponentRating }));
        setProfile(result.profile);
        return result.change;
      } catch {
        return null;
      }
    },
    [withToken, setProfile]
  );

  const fetchRanking = useCallback(
    async (limit = 50, query = '') => (api && status !== 'unavailable' ? api.ranking(token.current, limit, query) : null),
    [api, status]
  );

  const value = useMemo<AccountValue>(
    () => ({ status, profile, signIn, signOut, updateProfile, deleteAccount, reportResult, withToken, fetchRanking }),
    [status, profile, signIn, signOut, updateProfile, deleteAccount, reportResult, withToken, fetchRanking]
  );
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountValue {
  const value = useContext(AccountContext);
  if (!value) throw new Error('useAccount は AccountProvider の中で使う');
  return value;
}

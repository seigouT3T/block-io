/**
 * 画面に出すプロフィール（アイコン・ニックネーム・レート）。
 *
 *   ログイン中   … アカウント（サーバー）のもの
 *   それ以外     … 端末に保存したニックネームとアイコン（localProfile.ts）と、端末のレート
 *
 * ログインの仕組みが無いビルド（サーバーの場所を入れていない）でも、ホームにプロフィールを出せる。
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { avatarOrDefault } from '../ui/avatars';
import { loadLocalProfile, saveLocalProfile, type LocalProfile } from './localProfile';
import { useAccount } from './useAccount';
import { useSettings } from './useSettings';

export interface DisplayProfile {
  nickname: string;
  /** 9×9 のアイコン（81文字） */
  avatar: string;
  rating: number;
  wins: number;
  losses: number;
  /** アカウント（サーバー）のプロフィールか */
  fromAccount: boolean;
}

interface ProfileValue {
  /** 読み込むまでは null */
  profile: DisplayProfile | null;
  /** ニックネームとアイコンを変える。ログイン中はサーバーへ、それ以外は端末に保存する */
  save: (changes: { nickname?: string; avatar?: string }) => Promise<void>;
}

const ProfileContext = createContext<ProfileValue | null>(null);

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const account = useAccount();
  const { record } = useSettings();
  const [local, setLocal] = useState<LocalProfile | null>(null);

  useEffect(() => {
    let alive = true;
    void loadLocalProfile().then((p) => { if (alive) setLocal(p); });
    return () => { alive = false; };
  }, []);

  const signedIn = account.status === 'signedIn' && account.profile !== null;

  const profile = useMemo<DisplayProfile | null>(() => {
    if (signedIn) return { ...account.profile!, avatar: avatarOrDefault(account.profile!.avatar), fromAccount: true };
    if (!local) return null;
    return { ...local, rating: record.rating, wins: record.wins, losses: record.losses, fromAccount: false };
  }, [signedIn, account.profile, local, record]);

  const { updateProfile } = account;
  const save = useCallback(
    async (changes: { nickname?: string; avatar?: string }) => {
      const trimmed = changes.nickname?.trim();
      const clean = { ...changes, ...(trimmed !== undefined ? { nickname: trimmed } : {}) };
      if (signedIn) {
        await updateProfile(clean);
        return;
      }
      if (!local) return;
      const next = { ...local, ...clean };
      setLocal(next);
      await saveLocalProfile(next);
    },
    [signedIn, updateProfile, local]
  );

  const value = useMemo(() => ({ profile, save }), [profile, save]);
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileValue {
  const value = useContext(ProfileContext);
  if (!value) throw new Error('useProfile は ProfileProvider の中で使う');
  return value;
}

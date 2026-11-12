/**
 * 端末に保存するプロフィール（ニックネームとアイコン）。
 *
 * ログインしていなくてもホームにプロフィールを出すためのもの。
 * 初めて読むときに「Player1234」のような仮の名前とアイコンを作って保存する。
 * サインインして新しいアカウントができたときは、これをアカウントへ引き継ぐ（useAccount）。
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { NICKNAME_MAX } from '../account/api';
import { TEMPLATES, isValidAvatar, randomTemplate } from '../ui/avatars';

const KEY = 'block.io/profile/local';

export interface LocalProfile {
  nickname: string;
  /** 9×9 のアイコン（81文字。src/ui/avatars.ts） */
  avatar: string;
}

function randomProfile(): LocalProfile {
  return {
    nickname: `Player${1000 + Math.floor(Math.random() * 9000)}`,
    avatar: randomTemplate(),
  };
}

/** 使えるニックネームか（サーバーと同じ決まり: 前後の空白を除いて1〜12文字） */
export function validNickname(value: string): boolean {
  const length = [...value.trim()].length;
  return length >= 1 && length <= NICKNAME_MAX;
}

function parse(raw: string | null): LocalProfile | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<LocalProfile>;
    if (typeof data.nickname !== 'string' || !validNickname(data.nickname)) return null;
    // 以前は12種類から番号で選んでいた。番号のまま残っていれば、ひな形に置き換える
    const old = data.avatar as unknown;
    const avatar = isValidAvatar(old)
      ? old
      : typeof old === 'number' && Number.isInteger(old) && old >= 0 && old < TEMPLATES.length
        ? TEMPLATES[old]
        : TEMPLATES[0];
    return { nickname: data.nickname.trim(), avatar };
  } catch {
    return null;
  }
}

/** 保存されているプロフィール。無ければ作って保存する */
export async function loadLocalProfile(): Promise<LocalProfile> {
  try {
    const saved = parse(await AsyncStorage.getItem(KEY));
    if (saved) return saved;
  } catch {
    // 読めなければ作り直す
  }
  const fresh = randomProfile();
  await saveLocalProfile(fresh);
  return fresh;
}

export async function saveLocalProfile(profile: LocalProfile): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify({ nickname: profile.nickname.trim(), avatar: profile.avatar }));
  } catch {
    // 残せなくても、この起動中は出せる
  }
}

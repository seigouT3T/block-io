/**
 * 表示言語の切り替え。
 *
 * 初回は端末の言語設定に合わせ、以降は選んだ言語を端末に覚えておく。
 * ライブラリは入れていない（依存を増やさない方針。画面が2つで
 * 文言も多くないので、対応表と Context だけで足りる）。
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';

import { LANGS, STRINGS, type Lang, type Strings } from './strings';

export type { Lang, Strings } from './strings';
export { LANGS, STRINGS } from './strings';

const LANG_KEY = 'block.io/lang';

/** 端末の言語設定から、対応している言語を決める（分からなければ英語） */
export function deviceLang(): Lang {
  try {
    for (const locale of getLocales()) {
      const code = (locale.languageCode ?? '').toLowerCase();
      if (code === 'ja') return 'ja';
      if (code === 'en') return 'en';
    }
  } catch {
    // 端末の設定が読めなくても動くようにする
  }
  return 'en';
}

interface I18nValue {
  lang: Lang;
  t: Strings;
  setLang: (lang: Lang) => void;
  /** 保存してある言語を読み終えたか（読む前に画面を出すとちらつく） */
  ready: boolean;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(deviceLang);
  const [ready, setReady] = useState(false);

  // 前回選んだ言語を読み出す
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(LANG_KEY);
        if (alive && saved && (LANGS as string[]).includes(saved)) {
          setLangState(saved as Lang);
        }
      } catch {
        // 読めなければ端末の言語のまま使う
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => { alive = false; };
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    AsyncStorage.setItem(LANG_KEY, next).catch(() => {
      // 保存に失敗しても、この起動の間は切り替わっている
    });
  }, []);

  const value = useMemo<I18nValue>(
    () => ({ lang, t: STRINGS[lang], setLang, ready }),
    [lang, setLang, ready]
  );

  return React.createElement(I18nContext.Provider, { value }, children);
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n は I18nProvider の中でしか使えません');
  return value;
}

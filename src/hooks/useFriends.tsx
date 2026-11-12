/**
 * フレンドとチャット（サーバーは ../web_task_02 の routes/api.js）。
 *
 * プッシュ通知は使わず、アプリを開いている間だけサーバーに問い合わせて新着を知る。
 *   ・フレンドの一覧（届いた申請・未読の数） … FRIENDS_POLL_MS ごと
 *   ・開いているチャット … CHAT_POLL_MS ごと
 * アプリが裏に回っている間は問い合わせない（電池と通信量のため）。
 *
 * ログインしているときだけ動く（フレンドは「誰か」を覚える必要があるので、アカウントが前提）。
 *
 * 開発中（__DEV__）でサーバーが無いとき（Expo Go など）は、見本のフレンドで動くプレビューにする
 * （src/social/preview.ts。どこにも送らない）。公開ビルドでは使わない。
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { ApiError, type ChatMessage, type Friend, type FriendsOverview, type MessageKind, type ReportReason } from '../account/api';
import { createPreviewStore, previewStranger, type PreviewStore } from '../social/preview';
import { useAccount } from './useAccount';

const FRIENDS_POLL_MS = 15_000;
const CHAT_POLL_MS = 3_000;

interface FriendsValue {
  /** ログインしていて、フレンドが使えるか（プレビューのときも true） */
  available: boolean;
  /** 開発中の見本で動いている（サーバーにはつながっていない） */
  preview: boolean;
  /** まだ一度も読めていなければ null */
  overview: FriendsOverview | null;
  /** 届いた申請と未読メッセージの合計（ホームとプロフィールの印に使う） */
  badge: number;
  refresh: () => Promise<void>;
  request: (code: string) => Promise<'requested' | 'friends'>;
  accept: (code: string) => Promise<void>;
  decline: (code: string) => Promise<void>;
  remove: (code: string) => Promise<void>;
  block: (code: string) => Promise<void>;
  report: (code: string, reason: ReportReason, messageId?: number) => Promise<void>;
  blocks: () => Promise<Friend[]>;
  unblock: (code: string) => Promise<void>;
  /** プレビューのときのチャットの中身（useChat が使う） */
  previewStore: PreviewStore | null;
  /** プレビューのときに、中身を書き換えたら呼ぶ（一覧を描き直す） */
  previewChanged: () => void;
}

const FriendsContext = createContext<FriendsValue | null>(null);

/** アプリが前に出ている間だけ true */
function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

export function FriendsProvider({ children }: { children: React.ReactNode }) {
  const account = useAccount();
  const { withToken } = account;
  const signedIn = account.status === 'signedIn';
  const active = useAppActive();
  const [overview, setOverview] = useState<FriendsOverview | null>(null);
  const preview = __DEV__ && account.status === 'unavailable';
  const store = useRef<PreviewStore | null>(null);
  if (preview && !store.current) store.current = createPreviewStore();
  const previewChanged = useCallback(() => {
    if (store.current) setOverview({ ...store.current.overview });
  }, []);
  useEffect(() => { if (preview) previewChanged(); }, [preview, previewChanged]);

  const refresh = useCallback(async () => {
    if (!signedIn) return;
    try {
      setOverview(await withToken((api, token) => api.friends(token)));
    } catch {
      // 電波が無いときは前のまま
    }
  }, [signedIn, withToken]);

  useEffect(() => {
    if (preview) return;
    if (!signedIn) { setOverview(null); return; }
    if (!active) return;
    void refresh();
    const id = setInterval(() => void refresh(), FRIENDS_POLL_MS);
    return () => clearInterval(id);
  }, [preview, signedIn, active, refresh]);

  /** 操作して、一覧を読み直す */
  const act = useCallback(
    async <T,>(run: (token: string, api: Parameters<Parameters<typeof withToken>[0]>[0]) => Promise<T>) => {
      const result = await withToken((api, token) => run(token, api));
      await refresh();
      return result;
    },
    [withToken, refresh]
  );

  const value = useMemo<FriendsValue>(() => {
    const badge = overview
      ? overview.incoming.length + overview.friends.reduce((n, f) => n + f.unread, 0)
      : 0;
    if (preview && store.current) {
      const s = store.current;
      const o = s.overview;
      const drop = (code: string) => {
        o.friends = o.friends.filter((f) => f.code !== code);
        o.incoming = o.incoming.filter((f) => f.code !== code);
        o.outgoing = o.outgoing.filter((f) => f.code !== code);
        delete s.chats[code];
        previewChanged();
      };
      return {
        available: true,
        preview: true,
        overview,
        badge,
        refresh: async () => previewChanged(),
        request: async (code) => {
          if (code === o.code) throw new ApiError('friendSelf', 400);
          if (o.friends.some((f) => f.code === code)) throw new ApiError('alreadyFriends', 400);
          o.outgoing = [previewStranger(code), ...o.outgoing.filter((f) => f.code !== code)];
          previewChanged();
          return 'requested';
        },
        accept: async (code) => {
          const f = o.incoming.find((x) => x.code === code);
          o.incoming = o.incoming.filter((x) => x.code !== code);
          if (f) o.friends = [{ ...f, unread: 0 }, ...o.friends];
          previewChanged();
        },
        decline: async (code) => {
          o.incoming = o.incoming.filter((x) => x.code !== code);
          o.outgoing = o.outgoing.filter((x) => x.code !== code);
          previewChanged();
        },
        remove: async (code) => drop(code),
        block: async (code) => drop(code),
        report: async (code) => drop(code),
        blocks: async () => [],
        unblock: async () => {},
        previewStore: s,
        previewChanged,
      };
    }
    return {
      available: signedIn,
      preview: false,
      overview,
      badge,
      refresh,
      request: (code) => act((t, api) => api.requestFriend(t, code)),
      accept: (code) => act((t, api) => api.acceptFriend(t, code)),
      decline: (code) => act((t, api) => api.declineFriend(t, code)),
      remove: (code) => act((t, api) => api.removeFriend(t, code)),
      block: (code) => act((t, api) => api.block(t, code)),
      report: (code, reason, messageId) => act((t, api) => api.report(t, { code, reason, messageId })),
      blocks: () => withToken((api, t) => api.blocks(t)),
      unblock: (code) => act((t, api) => api.unblock(t, code)),
      previewStore: null,
      previewChanged,
    };
  }, [preview, signedIn, overview, refresh, act, withToken, previewChanged]);

  return <FriendsContext.Provider value={value}>{children}</FriendsContext.Provider>;
}

export function useFriends(): FriendsValue {
  const value = useContext(FriendsContext);
  if (!value) throw new Error('useFriends は FriendsProvider の中で使う');
  return value;
}

/* ------------------------------------------------------------------ 1人とのチャット */

export interface ChatValue {
  messages: ChatMessage[];
  /** 最初の読み込みが済んだか */
  loaded: boolean;
  /** 相手がフレンドでなくなった（外された・ブロックされた） */
  gone: boolean;
  send: (kind: MessageKind, body: string) => Promise<void>;
}

/** 開いている間、CHAT_POLL_MS ごとに新着を読む。読んだものは既読になる（サーバーが付ける） */
export function useChat(code: string): ChatValue {
  const { withToken } = useAccount();
  const { refresh, previewStore, previewChanged } = useFriends();
  const active = useAppActive();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [gone, setGone] = useState(false);
  const lastId = useRef(0);
  const busy = useRef(false);

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (incoming.length === 0) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const next = [...prev, ...incoming.filter((m) => !seen.has(m.id))].sort((a, b) => a.id - b.id);
      lastId.current = next.length ? next[next.length - 1].id : 0;
      return next;
    });
  }, []);

  const poll = useCallback(async () => {
    // プレビュー：見本の中身を読み、未読を0にする
    if (previewStore) {
      merge(previewStore.chats[code] ?? []);
      const f = previewStore.overview.friends.find((x) => x.code === code);
      if (f && f.unread > 0) { f.unread = 0; previewChanged(); }
      setLoaded(true);
      return;
    }
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await withToken((api, token) => api.messages(token, code, lastId.current));
      merge(r.messages);
      setLoaded(true);
    } catch (e) {
      if ((e as { code?: string }).code === 'friendNotFound') setGone(true);
      setLoaded(true);
    } finally {
      busy.current = false;
    }
  }, [withToken, code, merge, previewStore, previewChanged]);

  useEffect(() => {
    if (!active || gone) return;
    void poll();
    const id = setInterval(() => void poll(), CHAT_POLL_MS);
    return () => clearInterval(id);
  }, [active, gone, poll]);

  // 閉じたら一覧の未読の数を読み直す
  useEffect(() => () => { void refresh(); }, [refresh]);

  const send = useCallback(
    async (kind: MessageKind, body: string) => {
      if (previewStore) {
        if (kind === 'text' && /https?:|www\./i.test(body)) throw new ApiError('noLinks', 400);
        const message: ChatMessage = {
          id: previewStore.nextId++, mine: true, kind, body: kind === 'text' ? body.trim() : body, at: new Date().toISOString(),
        };
        (previewStore.chats[code] ??= []).push(message);
        merge([message]);
        return;
      }
      const message = await withToken((api, token) => api.sendMessage(token, code, { kind, body }));
      merge([message]);
    },
    [withToken, code, merge, previewStore]
  );

  return { messages, loaded, gone, send };
}

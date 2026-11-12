/**
 * フレンドとチャットのプレビュー（開発中だけ）。
 *
 * サーバー（EXPO_PUBLIC_API_URL）が無い開発中のビルド（Expo Go など）では、サインインができず
 * フレンドの画面が一切出ないので、見た目を確かめられない。そのときだけ、見本のフレンドを端末の中で動かす。
 * 公開ビルド（__DEV__ が false）では使わない（useFriends が切り替える）。
 *
 * 申請・承認・ブロック・送信はこの中の値を書き換えるだけで、どこにも送らない。
 * React Native を import しない。
 */
import type { ChatMessage, Friend, FriendsOverview, MessageKind } from '../account/api';
import { TEMPLATES } from '../ui/avatars';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

const person = (code: string, nickname: string, avatar: number, rating: number): Friend => ({
  code, nickname, avatar: TEMPLATES[avatar % TEMPLATES.length], rating,
});

export interface PreviewStore {
  overview: FriendsOverview;
  chats: Record<string, ChatMessage[]>;
  nextId: number;
}

export function createPreviewStore(): PreviewStore {
  const friends = [
    { ...person('KTRB4X7N', 'ゆうき', 1, 1240), unread: 2 },
    { ...person('PQ8MZD3H', 'ブロック職人', 2, 2310), unread: 0 },
    { ...person('W2NHC9RA', 'mika', 3, 640), unread: 0 },
    { ...person('BV6TJ4EQ', 'そら', 4, 980), unread: 1 },
    { ...person('HM3XK8WD', 'Ken', 5, 150), unread: 0 },
    { ...person('ZC7PR2GU', 'たろう', 6, 1720), unread: 0 },
  ];
  let id = 1;
  const msg = (mine: boolean, kind: MessageKind, body: string, ago: number): ChatMessage => ({
    id: id++, mine, kind, body, at: minutesAgo(ago),
  });
  const chats: Record<string, ChatMessage[]> = {
    KTRB4X7N: [
      msg(false, 'stamp', 'hello', 90),
      msg(true, 'text', 'よろしく！さっきの対戦楽しかった', 85),
      msg(false, 'text', '最後の詰ませ方すごかった', 6),
      msg(false, 'stamp', 'again', 5),
    ],
    PQ8MZD3H: [msg(true, 'stamp', 'gg', 300), msg(false, 'text', 'またやろう', 290)],
    BV6TJ4EQ: [msg(false, 'invite', '0427', 2)],
  };
  return {
    overview: {
      code: 'ABCD2345',
      friends,
      incoming: [person('NR5YE6TF', 'はると', 7, 420)],
      outgoing: [],
    },
    chats,
    nextId: id,
  };
}

/** 見本の申請相手（コードで申請したときに出す人） */
export function previewStranger(code: string): Friend {
  return person(code, 'ゲスト', code.charCodeAt(0), 100);
}

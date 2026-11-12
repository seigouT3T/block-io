/**
 * ホームの表題（ロゴ）の上に出す、フレンドの横並び（横にスクロールする）。
 *
 * アイコンとニックネームを並べ、未読があればアイコンの右上に数を出す。押すと「プロフィール」「チャット」の吹き出しが出る。
 * 並びの先頭は「＋」（フレンドの画面へ。追加・申請の確認はそこで行う）。届いた申請があれば「＋」に数を出す。
 * 並びは新しくやり取りした順（サーバーの並びのまま）。
 *
 * ログインしていないとき（フレンドが使えないとき）は何も出さない。
 */
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Friend } from '../account/api';
import { useFriends } from '../hooks/useFriends';
import { useI18n } from '../i18n';
import { Avatar } from './Avatar';
import { FriendMenu, type FriendMenuTarget } from './FriendMenu';
import { COLORS, RADIUS, SPACING } from './theme';

const AVATAR = 48;
/** 1人ぶんの幅のもと（実際の幅は並びの幅から決める） */
const ITEM_WIDTH = 64;
/**
 * 並びに見せる数。「＋」と4人をきれいに見せ、5人目を半分だけのぞかせて、横にスクロールできることを伝える
 */
const VISIBLE_ITEMS = 5.5;
const ITEM_GAP = SPACING.xs;
/** 読み込むまでも同じ高さを取り、出たときに下の表題やボタンが動かないようにする */
const HEIGHT = AVATAR + 30;
/** 台を含めた高さ（ホームがロゴの枠をこれと同じ高さにして、プレイボタンの位置をそろえる） */
export const FRIEND_STRIP_HEIGHT = HEIGHT + 8 * 2;

interface Props {
  onOpenChat: (friend: Friend) => void;
  onOpenProfile: (friend: Friend) => void;
  onOpenFriends: () => void;
}

export function FriendStrip({ onOpenChat, onOpenProfile, onOpenFriends }: Props) {
  const { t } = useI18n();
  const { available, overview } = useFriends();
  // 押したフレンドと場所。「プロフィール」「チャット」の吹き出しを出す
  const [menu, setMenu] = useState<FriendMenuTarget | null>(null);
  if (!available) return null;

  const requests = overview?.incoming.length ?? 0;

  // 並びの幅から1人ぶんの幅を決める（5人目が半分だけ見えるように）
  const [stripWidth, setStripWidth] = useState(0);
  const itemWidth = stripWidth > 0
    ? Math.max(AVATAR + 6, Math.min(ITEM_WIDTH + 12, (stripWidth - SPACING.sm - ITEM_GAP * Math.floor(VISIBLE_ITEMS)) / VISIBLE_ITEMS))
    : ITEM_WIDTH;
  const itemStyle = { width: itemWidth };
  const nameStyle = { maxWidth: itemWidth };

  return (
    <View style={styles.root} onLayout={(e) => setStripWidth(e.nativeEvent.layout.width)}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        accessibilityLabel={t.social.title}
      >
        <Pressable
          onPress={onOpenFriends}
          accessibilityRole="button"
          accessibilityLabel={requests > 0 ? `${t.social.title}、${t.social.incoming(requests)}` : t.social.title}
          style={({ pressed }) => [styles.item, itemStyle, pressed && styles.pressed]}
        >
          <View style={styles.add}>
            <Text style={styles.addText}>＋</Text>
          </View>
          {requests > 0 ? <Count n={requests} /> : null}
          <Text style={[styles.name, nameStyle]} numberOfLines={1}>{t.social.title}</Text>
        </Pressable>

        {(overview?.friends ?? []).map((f) => (
          <Pressable
            key={f.code}
            onPress={(e) => setMenu({ friend: f, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
            accessibilityRole="button"
            accessibilityLabel={f.unread > 0 ? `${f.nickname}、${t.social.unread(f.unread)}` : f.nickname}
            style={({ pressed }) => [styles.item, itemStyle, pressed && styles.pressed]}
          >
            <Avatar avatar={f.avatar} size={AVATAR} />
            {f.unread > 0 ? <Count n={f.unread} /> : null}
            <Text style={[styles.name, nameStyle]} numberOfLines={1}>{f.nickname}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <FriendMenu target={menu} onClose={() => setMenu(null)} onProfile={onOpenProfile} onChat={onOpenChat} />
    </View>
  );
}

function Count({ n }: { n: number }) {
  return (
    <View style={styles.count}>
      <Text style={styles.countText}>{n > 99 ? '99+' : n}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // 背景の盤面の上でも読めるように、表題と同じ地の台に載せる
  root: {
    alignSelf: 'stretch',
    height: FRIEND_STRIP_HEIGHT,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.card + 8,
  },
  // 右の端は詰めない（5人目が枠の端で切れて見えるように）
  row: { paddingLeft: SPACING.sm, paddingRight: SPACING.sm, paddingVertical: SPACING.sm, gap: ITEM_GAP },
  item: { alignItems: 'center', gap: 4 },
  pressed: { opacity: 0.6 },
  name: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },

  add: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR * 0.24,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  addText: { color: COLORS.textMuted, fontSize: 22, fontWeight: '700' },

  count: {
    position: 'absolute',
    top: -4,
    right: 2,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: COLORS.ng,
    borderWidth: 2,
    borderColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
});

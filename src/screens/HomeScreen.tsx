/**
 * ホーム。表題（ロゴ）と、大きな「プレイ」とその下に小さな3つ（ひとりで・チュートリアル・設定）のボタン（src/ui/MenuButtons.tsx）。
 * サーバーが使えるビルドでは、ボタンの左にランキング（ボタンと同じ高さ。src/ui/RankingPanel.tsx）を出す。
 * 左上にプロフィール（アイコン・ニックネーム・レート。押すとプロフィール画面へ）、右上に連続プレイ日数。
 * ログインしているときは、ロゴの上にフレンドが横に並ぶ（横にスクロール。押すと吹き出し。src/ui/FriendStrip.tsx）。
 * プロフィールのすぐ下から、フレンド・ロゴ・ボタンを上に詰めて並べる（プロフィールとのあいだは文字1つぶん）。
 *
 * 下タブは置かず、行き先をすべてここに集めた。
 * このゲームは起動してすぐ1局始められることが一番大事なので、
 * ボタンは同じ大きさの枠で並べ、「プレイ」だけを色で目立たせている。
 *
 * 背景には対局の途中のような盤面を薄く敷き、ゆっくりブロックが置かれたり行が消えたりする。
 * 「2色で1つの盤面を取り合うゲーム」だと開いた瞬間に分かるようにしている。
 */
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useI18n } from '../i18n';
import type { Friend } from '../account/api';
import { FRIEND_STRIP_HEIGHT, FriendStrip } from '../ui/FriendStrip';
import { MenuButtons } from '../ui/MenuButtons';
import { useRanking } from '../hooks/useRanking';
import { RankingPanel } from '../ui/RankingPanel';
import { RankCard } from '../ui/RankCard';
import { useProfile } from '../hooks/useProfile';
import { ProfileBadge } from '../ui/ProfileBadge';
import { StreakBadge } from '../ui/StreakBadge';
import { COLORS, RADIUS, SPACING } from '../ui/theme';
import { BoardBackdrop } from '../ui/BoardBackdrop';

interface Props {
  onPlay: () => void;
  onSolo: () => void;
  onTutorial: () => void;
  onSettings: () => void;
  onProfile: () => void;
  onFriends: () => void;
  onChat: (friend: Friend) => void;
  onFriendProfile: (friend: Friend) => void;
  onRanking: () => void;
}

export function HomeScreen({
  onPlay, onSolo, onTutorial, onSettings, onProfile, onFriends, onChat, onFriendProfile, onRanking,
}: Props) {
  const { t } = useI18n();
  const ranking = useRanking();
  // ランキングを出せないビルド（サーバーが無い）では、代わりに自分のランクを大きく出す。
  // 開発中（Expo Go など）の見本のランキングも、ここではランクの欄にする（サーバーの無いビルドと同じ見た目で確かめるため）
  const { profile } = useProfile();
  const showRanking = ranking.available && !ranking.preview;
  const showRankCard = !showRanking && !!profile;
  const besideButtons = showRanking || showRankCard;
  // 右のボタンの高さ（ランキングをこの高さにそろえる）
  const [actionsHeight, setActionsHeight] = useState(0);

  return (
    <View style={styles.root}>
      <BoardBackdrop />

      <View style={styles.profile}>
        <View style={styles.profileSlot}>
          <ProfileBadge onOpen={onProfile} />
        </View>
        <StreakBadge />
      </View>

      <View style={styles.content}>
        {/* プロフィールのすぐ下（文字1つぶん空けて）に、フレンド・ロゴ・ボタンを上から詰めて並べる */}
        <FriendStrip onOpenChat={onChat} onOpenProfile={onFriendProfile} onOpenFriends={onFriends} />
        <View style={styles.logoSlot}>
          <View style={styles.titleCard}>
            {/* 8文字あるので、狭い画面では少し小さくして1行に収める */}
            <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              TILE<Text style={styles.titleAccent}>DOWN</Text>
            </Text>
          </View>
        </View>

        {/* ランキングはボタンの左に、ボタン4つと同じ高さで並べる（出せないビルドでは、代わりに自分のランクの欄） */}
        <View style={[styles.menuRow, besideButtons && styles.menuRowWide]}>
        {showRanking ? (
          // ランキングの高さは、右のボタン（プレイの上から設定の下まで）にそろえる。
          // 載っている人が少なくても下まで伸ばし、多くてもはみ出さずに中でスクロールさせる
          <RankingPanel
            ranking={ranking}
            onPress={onRanking}
            style={actionsHeight > 0 ? { height: actionsHeight, flex: 1 } : styles.rankingWaiting}
          />
        ) : showRankCard ? (
          <RankCard
            rating={profile.rating}
            style={actionsHeight > 0 ? { height: actionsHeight, flex: 1 } : styles.rankingWaiting}
          />
        ) : null}
        {/* 盤面の上でも読めるように、ボタンはまとめて背景色の台に載せる */}
        <View
          style={[styles.actions, besideButtons && styles.actionsBeside]}
          onLayout={(e) => setActionsHeight(Math.round(e.nativeEvent.layout.height))}
        >
          {/* 大きなプレイと、アイコン付きの小さな3つ（src/ui/MenuButtons.tsx） */}
          <MenuButtons
            labels={{ play: t.home.play, solo: t.home.solo, tutorial: t.home.tutorial, settings: t.home.settings }}
            onPlay={onPlay}
            onSolo={onSolo}
            onTutorial={onTutorial}
            onSettings={onSettings}
          />
        </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },


  profile: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  profileSlot: { flexShrink: 1, alignItems: 'flex-start' },

  logoSlot: { alignSelf: 'stretch', height: FRIEND_STRIP_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  titleCard: {
    backgroundColor: COLORS.bg,
    borderRadius: 24,
    paddingHorizontal: SPACING.xl + 4,
    height: FRIEND_STRIP_HEIGHT,
    justifyContent: 'center',
  },
  title: {
    color: COLORS.text,
    fontSize: 52,
    fontWeight: '800',
    letterSpacing: -1.5,
  },
  titleAccent: { color: COLORS.okText },

  // 上から詰めて並べる。プロフィールの欄とフレンドの欄のあいだは、文字1つぶん（16pt）
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.xxl,
  },


  // ランキングの中身の量でボタンの高さが変わらないように、高さはボタンに合わせて数字で渡す（stretch にしない）
  menuRow: { width: '76%', flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
  // ボタンの高さを測るまでは、ランキングは見せない（高さが決まってから出す）
  rankingWaiting: { flex: 1, height: 0, opacity: 0 },
  menuRowWide: { width: '100%' },
  actionsBeside: { flex: 1.15 },
  // 台の色と余白は MenuButtons が持つ
  actions: { flex: 1 },

});

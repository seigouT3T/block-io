/**
 * 「プレイ」を押したあとのモード選択。
 *
 * ランクマッチを上に大きく出し、その下にフリーマッチとフレンドマッチを横に並べる。
 * それぞれにアイコン（Ionicons）を付ける：ランク＝トロフィー、フリー＝コントローラー、フレンド＝人2人。
 * 後ろにはホームと同じ、ゆっくり動く盤面（src/ui/BoardBackdrop.tsx）を敷く。
 * 下の空いたところには、全世界ランキング（各行のレートの横に、その人のランクの印）（src/ui/RankingPanel.tsx）を出す。
 *
 *   ランクマッチ … 相手を20秒探し、いなければボット対戦。レートが動く
 *   フリーマッチ … 同じく探すが、レートも戦績も動かない（ランクマッチの人とは当たらない）
 *   フレンドマッチ … 4桁の番号で友だちと対戦する。レートは動かない
 *
 * EOS が使えないビルド（Expo Go など）ではフレンドマッチを出さない（動かない項目は出さない。ガイドライン2.1）。
 * そのときランクマッチとフリーマッチは、探さずにそのままCPU対戦になる（App.tsx）。
 */
import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useRanking } from '../hooks/useRanking';
import { useI18n } from '../i18n';
import { BoardBackdrop } from '../ui/BoardBackdrop';
import { ButtonShine } from '../ui/ButtonShine';
import { RankingPanel } from '../ui/RankingPanel';
import { RankCard } from '../ui/RankCard';
import { GameCenterPanel } from '../ui/GameCenterPanel';
import { useGameCenter } from '../hooks/useGameCenter';
import { openLeaderboard } from '../gamecenter/gameCenter';
import { useProfile } from '../hooks/useProfile';
import { COLORS, RADIUS, SPACING, seatColor, BUTTON_RAISED, BUTTON_RAISED_PLAIN, BUTTON_SUNK } from '../ui/theme';

export type PlayMode = 'rank' | 'free' | 'friend';

interface Props {
  /** フレンドマッチを出すか（EOS が使えるビルドだけ） */
  friend: boolean;
  onPick: (mode: PlayMode) => void;
  onBack: () => void;
  /** ランキングの枠を押したとき */
  onRanking: () => void;
}

export function ModeSelectScreen({ friend, onPick, onBack, onRanking }: Props) {
  const { t } = useI18n();
  const ranking = useRanking(50);
  const { profile } = useProfile();
  // Game Center のランキング（サインインと、今のレートの送信もここで始める）
  const gc = useGameCenter(profile ? profile.rating : null);
  const showGameCenter = profile && (gc.status === 'ready' || gc.status === 'signedOut' || gc.preview);

  return (
    <View style={styles.root}>
      {/* 後ろにホームと同じ、ゆっくり動く盤面を敷く */}
      <BoardBackdrop />

      <Pressable onPress={onBack} hitSlop={12} style={styles.back} accessibilityRole="button">
        <Text style={styles.backText}>{t.common.back}</Text>
      </Pressable>

      <Text style={styles.title}>{t.modes.title}</Text>

      <View style={styles.list}>
        {/* ランクマッチがいちばん大事なので、上に大きく出す */}
        <Pressable
          onPress={() => onPick('rank')}
          accessibilityRole="button"
          accessibilityLabel={`${t.modes.rank}。${t.modes.rankNote}`}
          style={({ pressed }) => [styles.rank, pressed && styles.rankPressed, pressed && BUTTON_SUNK]}
        >
          {/* ホームの「プレイ」と同じく、ときどき光がすっと流れる */}
          <ButtonShine radius={RADIUS.card + 4} />
          {/* 右上に大きなトロフィー（メニューのボタンと同じ Ionicons） */}
          <Ionicons name="trophy" size={64} color="rgba(14,17,22,0.18)" style={styles.rankIcon} />
          <Ionicons name="trophy" size={28} color={COLORS.onAccent} />
          <Text style={styles.rankLabel}>{t.modes.rank}</Text>
          <Text style={styles.rankNote}>{t.modes.rankNote}</Text>
        </Pressable>

        {/* その下に、フリーマッチとフレンドマッチを横に並べる（フレンドマッチが出せないビルドではフリーマッチだけ） */}
        <View style={styles.row}>
          <ModeButton
            icon="game-controller"
            label={t.modes.free}
            note={t.modes.freeNote}
            color={COLORS.seats[1]}
            onPress={() => onPick('free')}
          />
          {friend ? (
            <ModeButton
              icon="people"
              label={t.modes.friend}
              note={t.modes.friendNote}
              color={COLORS.gold}
              onPress={() => onPick('friend')}
            />
          ) : null}
        </View>
      </View>

      {/* 下の空いたところに、全世界ランキング（ホームと同じもの。出せないビルドでは出さない） */}
      {showGameCenter ? (
        // Game Center が使えるビルドでは、全世界のランキングを Game Center で出す
        <GameCenterPanel
          board={gc.board}
          signedIn={gc.status === 'ready' || gc.preview}
          myRating={profile.rating}
          preview={gc.preview}
          onOpen={gc.status === 'ready' ? openLeaderboard : undefined}
          style={styles.rankCard}
        />
      ) : ranking.available && !ranking.preview ? (
        <RankingPanel ranking={ranking} style={styles.ranking} rankWidth={44} showRank onPress={onRanking} />
      ) : profile ? (
        // ランキングを出せないビルド（サーバーが無い）と、開発中の見本では、代わりに自分のランクを大きく出す
        <RankCard rating={profile.rating} style={styles.rankCard} />
      ) : null}
    </View>
  );
}

function ModeButton({
  icon, label, note, color, onPress,
}: { icon: keyof typeof Ionicons.glyphMap; label: string; note: string; color: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}。${note}`}
      style={({ pressed }) => [styles.mode, pressed && styles.modePressed, pressed && BUTTON_SUNK]}
    >
      <View style={[styles.stripe, { backgroundColor: color }]} />
      <View style={styles.modeText}>
        <Ionicons name={icon} size={22} color={color} />
        <Text style={styles.modeLabel} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
        <Text style={styles.modeNote}>{note}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: SPACING.lg, gap: SPACING.lg, overflow: 'hidden' },
  back: { alignSelf: 'flex-start' },
  backText: { color: COLORS.textMuted, fontSize: 15, fontWeight: '600' },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '800' },

  list: { gap: SPACING.md },
  ranking: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.card },
  rankCard: { flex: 1 },

  rank: {
    ...BUTTON_RAISED,
    minHeight: 168,
    backgroundColor: COLORS.ok,
    borderRadius: RADIUS.card + 4,
    padding: SPACING.xl,
    justifyContent: 'flex-end',
    gap: SPACING.xs,
  },
  rankPressed: { opacity: 0.85 },
  rankLabel: { color: COLORS.onAccent, fontSize: 30, fontWeight: '900' },
  rankIcon: { position: 'absolute', top: SPACING.lg, right: SPACING.lg },
  rankNote: { color: COLORS.onAccent, fontSize: 13, fontWeight: '600', opacity: 0.8 },

  row: { flexDirection: 'row', gap: SPACING.md },
  mode: {
    ...BUTTON_RAISED_PLAIN,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  modePressed: { backgroundColor: COLORS.surfaceRaised },
  // ボタンを切り抜かない（後ろの影が消えるため）ので、左の色の線の角は自分で丸める
  stripe: { width: 5, alignSelf: 'stretch', borderTopLeftRadius: RADIUS.card, borderBottomLeftRadius: RADIUS.card },
  modeText: { flex: 1, padding: SPACING.lg, gap: 3 },
  modeLabel: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  modeNote: { color: COLORS.textFaint, fontSize: 12 },
});

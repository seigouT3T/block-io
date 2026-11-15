/**
 * Game Center のランキングの欄（モード選択の下）。試作は .expo/rank/gamecenter-ranking.html の案B「自分の順位が主役」。
 *
 *   上：自分のランクの印・順位「#128」・「4,210人中・1,240」
 *   下：上位5人（順位・丸い写真・名前・その人のレートのランクの印・レート）
 *   いちばん下：「Game Center で全部見る ›」（押すと Game Center のランキングの画面）
 *
 * Game Center にサインインしていない人には、自分のランクの印と、設定アプリでサインインする案内を出す
 * （iOS は、断ったあとにアプリからサインインの画面を出し直せないため）。
 * 名前と写真は Game Center のもの（Apple が持つ）。写真が無い人は、名前の頭文字の丸。
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { GameCenterBoard, GameCenterEntry } from '../../modules/gamecenter';
import { rankOf } from '../game/rank';
import { useI18n } from '../i18n';
import { RANK_LOOKS, RankEmblem } from './RankEmblem';
import { COLORS, RADIUS, SPACING } from './theme';

const PHOTO = 22;
/** 写真が無い人の丸の色（名前から決める） */
const DOT_COLORS = ['#FF7A6B', '#5B7CFF', '#8BE04E', '#A97BFF', '#2EC4E6', '#FFC94A', '#FF5D8F'];

/** 3桁ごとに区切る（4210 → 4,210） */
const withCommas = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

interface Props {
  /** サインインしていれば読んだランキング（読む前は null） */
  board: GameCenterBoard | null;
  signedIn: boolean;
  /** 自分のレート（まだ順位が無いとき・サインインしていないときに使う） */
  myRating: number;
  preview?: boolean;
  onOpen?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function GameCenterPanel({ board, signedIn, myRating, preview = false, onOpen, style }: Props) {
  const { t } = useI18n();

  if (!signedIn) {
    const rank = rankOf(myRating);
    return (
      <View style={[styles.root, styles.center, style]} accessible accessibilityLabel={`${t.gameCenter.signedOut}。${t.gameCenter.signedOutHow}`}>
        <RankEmblem rank={rank} width={110} />
        <Text style={[styles.signedOutRank, { color: RANK_LOOKS[rank].hi }]}>{t.rank.names[rank]}</Text>
        <Text style={styles.signedOut}>{t.gameCenter.signedOut}</Text>
        <Text style={styles.signedOutHow}>{t.gameCenter.signedOutHow}</Text>
      </View>
    );
  }

  const me = board?.me ?? null;
  const myRank = rankOf(me ? me.score : myRating);
  return (
    <Pressable
      onPress={onOpen}
      disabled={!onOpen}
      accessibilityRole={onOpen ? 'button' : undefined}
      accessibilityLabel={t.gameCenter.openAll}
      style={({ pressed }) => [styles.root, style, pressed && onOpen ? styles.pressed : null]}
    >
      {/* 自分の順位 */}
      <View style={styles.meTop}>
        <RankEmblem rank={myRank} width={56} />
        <View style={styles.meText}>
          <Text style={styles.position}>{me ? t.gameCenter.position(me.rank) : t.gameCenter.unranked}</Text>
          {board ? (
            <Text style={styles.ofTotal} numberOfLines={1}>
              {t.gameCenter.ofTotal(withCommas(board.total), withCommas(me ? me.score : myRating))}
            </Text>
          ) : null}
        </View>
        {preview ? <Text style={styles.preview}>{t.gameCenter.preview}</Text> : null}
      </View>

      {/* 上位の人 */}
      <View style={styles.list}>
        {(board?.entries ?? []).map((e) => (
          <Row key={`${e.rank}-${e.playerId}`} entry={e} mine={!!me && e.playerId === me.playerId} />
        ))}
      </View>

      {onOpen ? (
        <View style={styles.foot}>
          <View style={styles.gcMark} />
          <Text style={styles.footText}>{t.gameCenter.openAll}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function Row({ entry, mine }: { entry: GameCenterEntry; mine: boolean }) {
  const dot = DOT_COLORS[(entry.name.charCodeAt(0) || 0) % DOT_COLORS.length];
  return (
    <View style={[styles.row, mine && styles.rowMine]}>
      <Text style={styles.rank}>{entry.rank}</Text>
      {entry.photo ? (
        <Image source={{ uri: entry.photo }} style={styles.photo} />
      ) : (
        <View style={[styles.photo, { backgroundColor: dot }]}>
          <Text style={styles.photoText}>{(entry.name[0] ?? '?').toUpperCase()}</Text>
        </View>
      )}
      <Text style={[styles.name, mine && styles.nameMine]} numberOfLines={1}>{entry.name}</Text>
      <RankEmblem rank={rankOf(entry.score)} width={26} animated={false} />
      <Text style={styles.score}>{withCommas(entry.score)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: '#141B25',
    borderRadius: RADIUS.card,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.sm + 2,
    gap: SPACING.xs + 2,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.85 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: SPACING.lg },
  meTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: 4,
    paddingBottom: SPACING.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.15)',
  },
  meText: { flex: 1, minWidth: 0 },
  position: { color: '#FFFFFF', fontSize: 24, lineHeight: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  ofTotal: { color: '#A8B3C2', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  preview: { color: COLORS.gold, fontSize: 10, fontWeight: '800' },
  list: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 3, paddingHorizontal: 4, borderRadius: 8 },
  rowMine: { backgroundColor: 'rgba(53,208,186,0.18)' },
  rank: { width: 22, textAlign: 'right', color: '#A8B3C2', fontSize: 12, fontWeight: '900', fontVariant: ['tabular-nums'] },
  photo: { width: PHOTO, height: PHOTO, borderRadius: PHOTO / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photoText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  name: { flex: 1, minWidth: 0, color: '#E8EDF4', fontSize: 13, fontWeight: '700' },
  nameMine: { color: '#5BE3CF', fontWeight: '900' },
  score: { color: '#A8B3C2', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'], minWidth: 38, textAlign: 'right' },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 2 },
  // Game Center の印の代わりの、小さな色の四角
  gcMark: { width: 14, height: 14, borderRadius: 4, backgroundColor: '#9B7BFF', borderWidth: 2, borderColor: '#5AD1FF' },
  footText: { color: '#A8B3C2', fontSize: 12, fontWeight: '800' },
  signedOutRank: { fontSize: 16, fontWeight: '900' },
  signedOut: { color: '#C9D2DE', fontSize: 12, fontWeight: '700', textAlign: 'center', lineHeight: 18, marginTop: 4 },
  signedOutHow: { color: '#8E98AA', fontSize: 11, fontWeight: '700', textAlign: 'center' },
});

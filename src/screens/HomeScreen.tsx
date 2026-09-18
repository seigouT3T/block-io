/**
 * メニュー画面。
 *
 * このゲームの分かりにくいところは「盤面を相手と共有している」という点なので、
 * 遊び方の説明をここで先に済ませてしまう。
 * （初見だと、ふつうのひとり用ブロックパズルだと思われてしまう）
 *
 * 動かない「準備中」のボタンは置かない。オンライン対戦は動くようになってから出す。
 */
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { DIFFICULTY_LABEL, DIFFICULTY_NOTE } from '../game/ai';
import type { Difficulty } from '../game/config';
import type { GameMode } from '../hooks/useGame';
import { COLORS, RADIUS, SPACING, seatColor } from '../ui/theme';

const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard'];

interface Props {
  onStart: (mode: GameMode, difficulty: Difficulty) => void;
}

export function HomeScreen({ onStart }: Props) {
  const insets = useSafeAreaInsets();
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [record, setRecord] = useState({ wins: 0, losses: 0 });
  const [soloBest, setSoloBest] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rec, best] = await AsyncStorage.multiGet([
          'block.io/record',
          'block.io/best/solo',
        ]);
        if (!alive) return;
        if (rec[1]) setRecord(JSON.parse(rec[1]));
        const b = Number(best[1]);
        if (Number.isFinite(b)) setSoloBest(b);
      } catch {
        // 記録が読めなくても遊べる
      }
    })();
    return () => { alive = false; };
  }, []);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.xl, paddingBottom: insets.bottom + SPACING.xl },
      ]}
    >
      {/* ------------------------------------------------ 表題 */}
      <View style={styles.titleBlock}>
        <View style={styles.logoRow}>
          <View style={[styles.logoBlock, { backgroundColor: seatColor(0) }]} />
          <View style={[styles.logoBlock, { backgroundColor: seatColor(1) }]} />
          <View style={[styles.logoBlock, { backgroundColor: seatColor(0) }]} />
        </View>
        <Text style={styles.title}>block.io</Text>
        <Text style={styles.tagline}>1つの盤面を取り合うブロックパズル</Text>
      </View>

      {/* ------------------------------------------------ 遊び方 */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>遊び方</Text>
        <Rule
          index="1"
          text="8×8の盤面を相手と共有します。自分が置いたブロックは青緑、相手のブロックは桃色で残ります。"
        />
        <Rule
          index="2"
          text="手番が来たら、配られた3枚をすべて盤面に置きます。行か列が埋まると、その列が消えます。"
        />
        <Rule
          index="3"
          text="配られた手札をどこにも置けなくなった人が負け。相手が置きにくい形を残すのが狙い目です。"
        />
        <Text style={styles.ruleNote}>
          消すと盤面が空きますが、その空きは次に置く相手も使えます。消すか、埋めて詰ませるかの読み合いになります。
        </Text>
      </View>

      {/* ------------------------------------------------ CPU対戦 */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>CPU対戦</Text>
        <Text style={styles.cardNote}>相手の強さを選んでください</Text>

        <View style={styles.difficultyRow}>
          {DIFFICULTIES.map((d) => {
            const selected = d === difficulty;
            return (
              <Pressable
                key={d}
                onPress={() => setDifficulty(d)}
                style={[styles.difficultyButton, selected && styles.difficultyButtonOn]}
              >
                <Text style={[styles.difficultyLabel, selected && styles.difficultyLabelOn]}>
                  {DIFFICULTY_LABEL[d]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.difficultyNote}>{DIFFICULTY_NOTE[difficulty]}</Text>

        <Pressable style={[styles.button, styles.buttonPrimary]} onPress={() => onStart('cpu', difficulty)}>
          <Text style={styles.buttonPrimaryText}>対戦をはじめる</Text>
        </Pressable>

        {record.wins + record.losses > 0 ? (
          <Text style={styles.recordText}>
            通算 {record.wins}勝 {record.losses}敗
          </Text>
        ) : null}
      </View>

      {/* ------------------------------------------------ ソロ */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>ひとりで練習</Text>
        <Text style={styles.cardNote}>
          持ち時間なし。詰むまでスコアを伸ばします。置き方を試すのに向いています。
        </Text>
        <Pressable style={styles.button} onPress={() => onStart('solo', difficulty)}>
          <Text style={styles.buttonText}>練習をはじめる</Text>
        </Pressable>
        {soloBest > 0 ? <Text style={styles.recordText}>最高スコア {soloBest}</Text> : null}
      </View>
    </ScrollView>
  );
}

function Rule({ index, text }: { index: string; text: string }) {
  return (
    <View style={styles.rule}>
      <Text style={styles.ruleIndex}>{index}</Text>
      <Text style={styles.ruleText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  content: { paddingHorizontal: SPACING.lg, gap: SPACING.lg },

  titleBlock: { alignItems: 'center', gap: SPACING.xs },
  logoRow: { flexDirection: 'row', gap: 5, marginBottom: SPACING.sm },
  logoBlock: { width: 18, height: 18, borderRadius: 5 },
  title: { color: COLORS.text, fontSize: 36, fontWeight: '800', letterSpacing: -0.5 },
  tagline: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600' },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  cardTitle: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  cardNote: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19 },

  rule: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'flex-start' },
  ruleIndex: {
    color: COLORS.bg,
    backgroundColor: COLORS.textFaint,
    fontSize: 11,
    fontWeight: '900',
    width: 18,
    height: 18,
    borderRadius: 9,
    textAlign: 'center',
    lineHeight: 18,
    overflow: 'hidden',
  },
  ruleText: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19, flex: 1 },
  ruleNote: {
    color: COLORS.textFaint,
    fontSize: 12,
    lineHeight: 18,
    marginTop: SPACING.xs,
    fontStyle: 'italic',
  },

  difficultyRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.xs },
  difficultyButton: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.surfaceRaised,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  difficultyButtonOn: { borderColor: COLORS.ok, backgroundColor: 'rgba(53,208,186,0.12)' },
  difficultyLabel: { color: COLORS.textMuted, fontSize: 14, fontWeight: '700' },
  difficultyLabelOn: { color: COLORS.ok },
  difficultyNote: { color: COLORS.textFaint, fontSize: 12, textAlign: 'center' },

  button: {
    marginTop: SPACING.sm,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.surfaceRaised,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  buttonText: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  buttonPrimary: { backgroundColor: COLORS.ok, borderColor: COLORS.ok },
  buttonPrimaryText: { color: COLORS.bg, fontSize: 15, fontWeight: '800' },

  recordText: { color: COLORS.textFaint, fontSize: 12, textAlign: 'center', marginTop: SPACING.xs },
});

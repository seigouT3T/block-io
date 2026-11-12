/**
 * 1行に収まらない文字を、右から左へゆっくり流して全部読めるようにする（電光掲示板のように）。
 * 収まるときは流さずにそのまま出す。流すときは、少し止まってから流し、途切れずにつながるよう同じ文字を2つ並べる。
 * 「動きを減らす」の設定では流さず、はみ出たぶんは「…」で切る。
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, Easing, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';

/** 流れる速さ（pt / 秒）と、文字のあいだ・止まる時間 */
const SPEED = 28;
const GAP = 28;
const PAUSE_MS = 1400;

interface Props {
  text: string;
  style?: StyleProp<TextStyle>;
  /** 枠の大きさ（入れ物に合わせるなら flex: 1 のまま。決まった幅にするときに渡す） */
  boxStyle?: StyleProp<ViewStyle>;
  /** 収まるときの寄せ方（順位の数字は右寄せ） */
  align?: 'left' | 'right';
}

export function MarqueeText({ text, style, boxStyle, align = 'left' }: Props) {
  const [box, setBox] = useState(0);
  const [width, setWidth] = useState(0);
  const [reduce, setReduce] = useState(false);
  const x = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((r) => { if (alive) setReduce(r); });
    return () => { alive = false; };
  }, []);

  const overflow = box > 0 && width > box + 1 && !reduce;
  // 測った幅は小数になるので、切り上げて少し足す（ぎりぎりだと最後の文字が次の行へ回る）
  const textWidth = Math.ceil(width) + 2;

  useEffect(() => {
    x.setValue(0);
    if (!overflow) return;
    const distance = textWidth + GAP;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(PAUSE_MS),
        Animated.timing(x, { toValue: -distance, duration: (distance / SPEED) * 1000, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(x, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [overflow, textWidth, x]);

  return (
    <View
      style={[styles.box, boxStyle, align === 'right' && !overflow ? styles.right : null]}
      onLayout={(e) => setBox(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={text}
    >
      {/* 文字のもとの幅を測る（枠の幅に縮められないよう、広い入れ物の中で測る） */}
      <View style={styles.measure} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text style={style} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>{text}</Text>
      </View>
      {overflow ? (
        // 流す文字は、測った幅をそのまま持たせて折り返さないようにする（枠の幅に縮められると改行されてしまう）
        <Animated.View style={[styles.track, { width: textWidth * 2 + GAP, transform: [{ translateX: x }] }]}>
          <Text style={[style, styles.noShrink, { width: textWidth }]} numberOfLines={1}>{text}</Text>
          <View style={{ width: GAP }} />
          <Text style={[style, styles.noShrink, { width: textWidth }]} numberOfLines={1}>{text}</Text>
        </Animated.View>
      ) : (
        <Text style={style} numberOfLines={1}>{text}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, overflow: 'hidden' },
  right: { alignItems: 'flex-end' },
  measure: { position: 'absolute', left: 0, top: 0, width: 2000, flexDirection: 'row', opacity: 0 },
  track: { flexDirection: 'row', alignSelf: 'flex-start' },
  noShrink: { flexShrink: 0 },
});

/**
 * 大事なボタンの上を、ときどき光がすっと流れる飾り（3.2秒ごと）。
 * ホームの「プレイ」（MenuButtons.tsx）と、マッチ選択画面の「ランクマッチ」（ModeSelectScreen.tsx）で使う。
 *
 * ボタンの中に最初の子として置く。ボタンいっぱいに広がり、ボタンの角の丸みで切り抜く（触れない）。
 * ボタン本体は切り抜かない（切り抜くと、下にずらした影 BUTTON_RAISED が消えるため）。
 * 「動きを減らす」の設定では流さない。
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

const SHINE_WIDTH = 60;
const DELAY_MS = 1900;
const SWEEP_MS = 1300;

export function ButtonShine({ radius }: { radius: number }) {
  const shine = useRef(new Animated.Value(0)).current;
  // ボタンの幅に合わせて、左の外から右の外まで流す
  const [width, setWidth] = useState(0);

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive || reduce) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.delay(DELAY_MS),
          Animated.timing(shine, { toValue: 1, duration: SWEEP_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(shine, { toValue: 0, duration: 0, useNativeDriver: true }),
        ])
      );
      loop.start();
    });
    return () => { alive = false; loop?.stop(); };
  }, [shine]);

  return (
    <View
      pointerEvents="none"
      style={[styles.clip, { borderRadius: radius }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.shine,
            {
              // 流れていないあいだは見せない（止まっている位置がボタンにかかって、線が見えてしまうことがあるため）
              opacity: shine.interpolate({ inputRange: [0, 0.001, 0.92, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-SHINE_WIDTH * 2.6, width + SHINE_WIDTH * 1.5] }) },
                { rotate: '18deg' },
              ],
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  shine: { position: 'absolute', top: -40, bottom: -40, width: SHINE_WIDTH, backgroundColor: 'rgba(255,255,255,0.45)' },
});

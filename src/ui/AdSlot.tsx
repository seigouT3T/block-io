/**
 * 画面下の広告枠。
 *
 * v1.0では広告を入れないので、何も描かず高さも取らない。
 * 「広告」と書いた空の箱を置くと、App Store の審査で
 * 動作しない機能（ガイドライン2.1）とみなされるため。
 *
 * v1.1で AdMob を入れるときは、FEATURES.ads を true にして
 * ここに BannerAd を差し込む。置き場所はこのままでよい。
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { FEATURES } from '../config/features';
import { COLORS } from './theme';

/** バナー広告の高さ（AdMob の標準バナー） */
export const AD_HEIGHT = 50;

export function AdSlot() {
  if (!FEATURES.ads) return null;

  return (
    <View style={styles.slot}>
      {/*
        v1.1でここに入れる：
          import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
          <BannerAd unitId={...} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} />
      */}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    height: AD_HEIGHT,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

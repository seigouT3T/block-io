/**
 * レートの画面の、次のランクまでの帯（試作は .expo/rank/rating-bar.html の案B「光る太い帯」）。
 * 太く、つやのある帯。中身はランクの色で、左の濃い色から右の明るい色へ。上につやの線。
 * 伸びている間は、先が白く光りながら進む（止まったら光を弱める）。
 * 負けて縮んだときは、減った分を赤くうっすら残す。
 *
 * 色の移り変わりは react-native-svg で描く（入っていないビルドでは、1色で塗る）。
 */
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { loadSvg } from './RankEmblem';

const HEIGHT = 22;
const R = HEIGHT / 2;
const TIP = 26;

interface Look {
  hi: string;
  mid: string;
  lo: string;
}

interface Props {
  /** 塗る長さ（0〜1） */
  fill: number;
  /** 減った分（fill の右に赤くうっすら。0〜1） */
  lost?: number;
  look: Look;
  /** 伸びている途中か（先を光らせる） */
  moving: boolean;
}

let gid = 0;

export function GlossBar({ fill, lost = 0, look, moving }: Props) {
  const [width, setWidth] = useState(0);
  const [id] = useState(() => `gb${gid++}`);
  const S = loadSvg();
  const w = Math.max(0, Math.min(1, fill)) * width;
  const lw = Math.max(0, Math.min(1 - fill, lost)) * width;

  return (
    <View style={styles.track} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {lw > 0 ? <View style={[styles.lost, { left: Math.max(0, w - R), width: lw + R }]} /> : null}
      {w > 0 ? (
        <View style={[styles.fill, { width: Math.max(w, HEIGHT) }]}>
          {S ? (
            <S.Svg width={Math.max(w, HEIGHT)} height={HEIGHT}>
              <S.Defs>
                <S.LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
                  <S.Stop offset="0" stopColor={look.lo} />
                  <S.Stop offset="0.6" stopColor={look.mid} />
                  <S.Stop offset="1" stopColor={look.hi} />
                </S.LinearGradient>
              </S.Defs>
              <S.Rect x={0} y={0} width={Math.max(w, HEIGHT)} height={HEIGHT} rx={R} fill={`url(#${id})`} />
            </S.Svg>
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: look.mid, borderRadius: R }]} />
          )}
          {/* 上のつや */}
          <View style={styles.gloss} />
        </View>
      ) : null}
      {/* 伸びている先の光 */}
      {w > 0 ? <View pointerEvents="none" style={[styles.tip, { left: w - TIP / 2, opacity: moving ? 1 : 0.35 }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    alignSelf: 'stretch',
    height: HEIGHT,
    borderRadius: R,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.35)',
    overflow: 'hidden',
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: R, overflow: 'hidden' },
  gloss: { position: 'absolute', left: 6, right: 6, top: 3, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)' },
  lost: { position: 'absolute', top: 0, bottom: 0, borderRadius: R, backgroundColor: 'rgba(255,122,122,0.4)' },
  // 先の光：白い丸をぼかした代わりに、白を重ねて薄くしたもの
  tip: {
    position: 'absolute',
    top: (HEIGHT - TIP) / 2 - 1,
    width: TIP,
    height: TIP,
    borderRadius: TIP / 2,
    backgroundColor: 'rgba(255,255,255,0.55)',
    shadowColor: '#FFFFFF',
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
});

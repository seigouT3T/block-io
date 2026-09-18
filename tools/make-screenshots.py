#!/usr/bin/env python3
"""
実機で撮ったスクリーンショットを、App Store の規定寸法に整える。

    python3 tools/make-screenshots.py <入力フォルダ> [出力フォルダ]

App Store Connect は6.9インチiPhone用の1セットだけを要求するようになっていて、
縦向きなら 1320x2868 / 1290x2796 / 1260x2736 のいずれかであれば受け付けられる。
ここでは推奨の 1320x2868 に揃える。

手持ちのiPhoneが6.9インチでなくても、撮った画像を縦横比を保ったまま拡大し、
足りない分をアプリの背景色で埋めることで規定の寸法にできる。
画面の内容を引き伸ばして歪ませないようにしてある。
"""
from __future__ import annotations

import os
import sys
from PIL import Image

# App Store Connect が受け付ける6.9インチiPhoneの縦向き寸法のうち、推奨のもの
TARGET_W = 1320
TARGET_H = 2868

# src/ui/theme.ts の背景色と合わせる（余白がアプリの続きに見えるようにする）
BG_TOP = (20, 26, 34)
BG_BOTTOM = (14, 17, 22)

VALID_EXT = {'.png', '.jpg', '.jpeg', '.heic'}


def background(width: int, height: int) -> Image.Image:
    """
    アプリと同じ、上から下へ暗くなる背景。
    1ピクセル幅の帯を作って横に伸ばす（1枚ずつ全画素を塗ると遅い）。
    """
    strip = Image.new('RGB', (1, height))
    pixels = strip.load()
    for y in range(height):
        t = y / max(1, height - 1)
        pixels[0, y] = tuple(round(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3))
    return strip.resize((width, height), Image.NEAREST)


def fit(source: Image.Image) -> Image.Image:
    """縦横比を保ったまま、規定の寸法に収める"""
    canvas = background(TARGET_W, TARGET_H)

    scale = min(TARGET_W / source.width, TARGET_H / source.height)
    new_size = (max(1, round(source.width * scale)), max(1, round(source.height * scale)))
    resized = source.convert('RGB').resize(new_size, Image.LANCZOS)

    canvas.paste(
        resized,
        ((TARGET_W - new_size[0]) // 2, (TARGET_H - new_size[1]) // 2),
    )
    return canvas


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1

    src_dir = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else 'docs/screenshots'

    if not os.path.isdir(src_dir):
        print(f'入力フォルダが見つかりません: {src_dir}')
        return 1

    names = sorted(
        n for n in os.listdir(src_dir)
        if os.path.splitext(n)[1].lower() in VALID_EXT
    )
    if not names:
        print(f'{src_dir} に画像がありません（{"/".join(sorted(VALID_EXT))}）')
        return 1

    os.makedirs(out_dir, exist_ok=True)

    for index, name in enumerate(names, start=1):
        try:
            with Image.open(os.path.join(src_dir, name)) as source:
                if source.height < source.width:
                    print(f'   飛ばした（横向き）: {name}')
                    continue
                result = fit(source)
        except OSError as err:
            # HEIC は Pillow だけでは開けないことがある
            print(f'  開けなかった: {name} ({err})')
            continue

        out_name = f'{index:02d}.png'
        result.save(os.path.join(out_dir, out_name), 'PNG')
        print(f'  {name} -> {out_name} ({TARGET_W}x{TARGET_H})')

    print()
    print(f'{out_dir} に書き出した。App Store Connect の')
    print('「6.9インチディスプレイ」の枠に、この画像をまとめてアップロードする。')
    print('2枚以上10枚以下。1枚目が検索結果に出るので、対戦中の画面にすること。')
    return 0


if __name__ == '__main__':
    sys.exit(main())

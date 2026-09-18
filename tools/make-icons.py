#!/usr/bin/env python3
"""
アプリアイコンとスプラッシュ画像を作る。

    python3 tools/make-icons.py

図案の考え方:
  このゲームの見分けがつく点は「1つの盤面を2人で取り合う」ところなので、
  盤面の枡目の上に、自分の色（青緑）と相手の色（桃色）の塊を
  点対称に置いた形にしている。小さく表示されても
  「ブロックのパズル」「2人でやるもの」が読み取れることを狙っている。

  iOS のアイコンは角丸も余白もシステム側が付けるので、
  ここでは角を丸めず、透明も使わない（App Store の審査で弾かれる条件）。
"""
from __future__ import annotations

import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')

# src/ui/theme.ts と同じ色を使う
BG_TOP = (20, 26, 34)
BG_BOTTOM = (14, 17, 22)
GRID_LINE = (38, 46, 57)
TEAL = (53, 208, 186)
PINK = (255, 93, 143)

GRID = 4  # 4x4 の枡目に見立てる

# 枡目のどこを塗るか。'a' = 自分の色、'b' = 相手の色、'.' = 空き
# 点対称になるように置いている（web版の盤面が点対称だったのに合わせた）
SHAPE = [
    'aa..',
    '.aa.',
    '.bb.',
    '..bb',
]


def vertical_gradient(size: int, top: tuple[int, int, int], bottom: tuple[int, int, int]) -> Image.Image:
    """上から下へ色が変わる背景を作る"""
    image = Image.new('RGB', (size, size), bottom)
    draw = ImageDraw.Draw(image)
    for y in range(size):
        t = y / max(1, size - 1)
        draw.line(
            [(0, y), (size, y)],
            fill=tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3)),
        )
    return image


def draw_blocks(
    draw: ImageDraw.ImageDraw,
    size: int,
    *,
    margin_ratio: float,
    show_grid: bool,
) -> None:
    """枡目と、その上のブロックを描く"""
    margin = size * margin_ratio
    area = size - margin * 2
    gap = area * 0.035
    cell = (area - gap * (GRID - 1)) / GRID
    radius = cell * 0.22

    for row in range(GRID):
        for col in range(GRID):
            x0 = margin + col * (cell + gap)
            y0 = margin + row * (cell + gap)
            box = (x0, y0, x0 + cell, y0 + cell)
            kind = SHAPE[row][col]

            if kind == 'a':
                draw.rounded_rectangle(box, radius=radius, fill=TEAL)
            elif kind == 'b':
                draw.rounded_rectangle(box, radius=radius, fill=PINK)
            elif show_grid:
                # 空きマスは、盤面があることが分かるていどに薄く描く
                draw.rounded_rectangle(
                    box, radius=radius, outline=GRID_LINE, width=max(1, round(size * 0.006))
                )


def make_icon(size: int = 1024) -> Image.Image:
    """App Store とホーム画面に出るアイコン（透明なし・角丸なし）"""
    image = vertical_gradient(size, BG_TOP, BG_BOTTOM)
    draw = ImageDraw.Draw(image)
    draw_blocks(draw, size, margin_ratio=0.13, show_grid=True)
    return image


def make_splash(size: int = 1024) -> Image.Image:
    """起動画面に重ねる絵。背景色は app.json 側で付けるので透明にする"""
    image = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw_blocks(draw, size, margin_ratio=0.18, show_grid=False)
    return image


def make_android_foreground(size: int = 1024) -> Image.Image:
    """Android のアイコンは外周が切られるので、内側に寄せて描く"""
    image = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw_blocks(draw, size, margin_ratio=0.28, show_grid=False)
    return image


def make_android_monochrome(size: int = 1024) -> Image.Image:
    """テーマアイコン用の1色版"""
    image = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    margin = size * 0.28
    area = size - margin * 2
    gap = area * 0.035
    cell = (area - gap * (GRID - 1)) / GRID
    radius = cell * 0.22
    for row in range(GRID):
        for col in range(GRID):
            if SHAPE[row][col] == '.':
                continue
            x0 = margin + col * (cell + gap)
            y0 = margin + row * (cell + gap)
            draw.rounded_rectangle(
                (x0, y0, x0 + cell, y0 + cell), radius=radius, fill=(255, 255, 255, 255)
            )
    return image


def save(image: Image.Image, name: str) -> None:
    path = os.path.normpath(os.path.join(OUT, name))
    image.save(path, 'PNG')
    print(f'{name}: {image.size[0]}x{image.size[1]} {image.mode}')


def main() -> None:
    save(make_icon(1024), 'icon.png')
    save(make_splash(1024), 'splash-icon.png')
    save(make_android_foreground(1024), 'android-icon-foreground.png')
    save(make_android_monochrome(1024), 'android-icon-monochrome.png')

    # Android の背景は単色でよい
    save(Image.new('RGB', (1024, 1024), BG_BOTTOM), 'android-icon-background.png')

    # Web 用の小さいアイコン
    save(make_icon(1024).resize((48, 48), Image.LANCZOS), 'favicon.png')


if __name__ == '__main__':
    main()

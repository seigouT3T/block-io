#!/usr/bin/env python3
"""
撮った元画像（440x956pt を3倍で撮った 1320x2868）から、App Store 用の画像を作る。

    python3 compose.py pick  picks.json <候補のフォルダ> <元画像のフォルダ> <lang>   # 選んだ元画像を写す
    python3 compose.py build picks.json <元画像のフォルダ> <出力フォルダ> <lang>

見た目は3種類:
  plain … 画面そのまま（ステータスバーだけ足す）
  light … 明るい地に見出し、その下に画面
  dark  … 暗い地に見出し、その下に画面
寸法は 6.9インチ（1320x2868）と 6.5インチ（1284x2778）。
"""
from __future__ import annotations

import json
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.environ.get('FONT') or os.path.join(os.environ.get('WORK', HERE), 'fonts', 'NotoSansJP-VF.ttf')
TEAL = (53, 208, 186)
PINK = (255, 93, 143)
SIZES = {'69': (1320, 2868), '65': (1284, 2778)}


def font(size: float, weight: int) -> ImageFont.FreeTypeFont:
    f = ImageFont.truetype(FONT, round(size))
    try:
        f.set_variation_by_axes([weight])
    except Exception:
        pass
    return f


# ------------------------------------------------------------------ ステータスバー

def status_bar(img: Image.Image, width_pt: float = 440) -> Image.Image:
    """iPhone 16 Pro Max の縦向きのステータスバー（9:41・電波・Wi-Fi・電池）。地の明るさで黒か白にする"""
    img = img.convert('RGB')
    s = img.width / width_pt
    top = img.crop((0, 0, img.width, round(54 * s))).resize((1, 1), Image.BOX).getpixel((0, 0))
    lum = (0.2126 * top[0] + 0.7152 * top[1] + 0.0722 * top[2]) / 255
    c = (0, 0, 0) if lum > 0.55 else (255, 255, 255)
    faint = tuple(round(v * 0.6 + t * 0.4) for v, t in zip(c, top))

    d = ImageDraw.Draw(img)
    cy = 31 * s
    # 時刻（左の島の中央）
    f = font(17.5 * s, 640)
    d.text((86 * s, cy), '9:41', font=f, fill=c, anchor='mm')
    # 電波（4本）
    x0 = 330 * s
    for i in range(4):
        h = (4.5 + 2.6 * i) * s
        d.rounded_rectangle((x0 + i * 5.2 * s, cy + 6 * s - h, x0 + i * 5.2 * s + 3.3 * s, cy + 6 * s), radius=1 * s, fill=c)
    # Wi-Fi（扇形3本）
    wx, wy = 362 * s, cy + 6.3 * s
    for r, w in ((12.5, 2.4), (8.2, 2.4)):
        d.arc((wx - r * s, wy - r * s, wx + r * s, wy + r * s), 225, 315, fill=c, width=round(w * s))
    d.pieslice((wx - 3.6 * s, wy - 3.6 * s, wx + 3.6 * s, wy + 3.6 * s), 225, 315, fill=c)
    # 電池
    bx, by = 383 * s, cy - 6.5 * s
    d.rounded_rectangle((bx, by, bx + 25 * s, by + 13 * s), radius=4 * s, outline=faint, width=max(1, round(1.1 * s)))
    d.rounded_rectangle((bx + 2 * s, by + 2 * s, bx + 23 * s, by + 11 * s), radius=2.5 * s, fill=c)
    d.rounded_rectangle((bx + 26.3 * s, by + 4.3 * s, bx + 27.8 * s, by + 8.7 * s), radius=0.8 * s, fill=faint)
    return img


# ------------------------------------------------------------------ 見出し付き

def tile_backdrop(w: int, h: int, base, colors, alpha: float, seed: int) -> Image.Image:
    """ホームの地と同じ、ところどころ色の付いたタイルを敷いた背景"""
    rnd = random.Random(seed)
    img = Image.new('RGB', (w, h), base)
    d = ImageDraw.Draw(img)
    cell = w / 8
    gap = cell * 0.09
    for r in range(int(h / cell) + 1):
        for c in range(8):
            x, y = c * cell, r * cell
            if rnd.random() < 0.22:
                col = rnd.choice(colors)
                fill = tuple(round(b * (1 - alpha) + v * alpha) for b, v in zip(base, col))
            else:
                fill = tuple(round(b * 0.93 + (255 if sum(base) < 200 else 0) * 0.07) for b in base)
            d.rounded_rectangle((x + gap, y + gap, x + cell - gap, y + cell - gap), radius=cell * 0.16, fill=fill)
    return img


def draw_caption(canvas: Image.Image, text: str, box, color, accent, max_size: float, weight: int):
    """{ } で囲んだところを差し色にして、行ごとに中央に描く。入らなければ小さくする"""
    d = ImageDraw.Draw(canvas)
    x0, y0, x1, y1 = box
    lines = text.split('\n')
    size = max_size
    while True:
        f = font(size, weight)
        widths = [d.textlength(l.replace('{', '').replace('}', ''), font=f) for l in lines]
        if max(widths) <= (x1 - x0) or size < 30:
            break
        size -= 2
    line_h = size * 1.28
    total = line_h * len(lines)
    y = y0 + ((y1 - y0) - total) / 2
    for line, width in zip(lines, widths):
        x = x0 + ((x1 - x0) - width) / 2
        on = False
        for part in line.replace('}', '{').split('{'):
            if part:
                d.text((x, y + line_h / 2), part, font=f, fill=accent if on else color, anchor='lm')
                x += d.textlength(part, font=f)
            on = not on
        y += line_h


def framed(raw: Image.Image, caption: str, theme: str, seed: int) -> Image.Image:
    W, H = SIZES['69']
    if theme == 'light':
        base, text, accent = (236, 238, 241), (20, 26, 34), (18, 150, 128)
        bg = tile_backdrop(W, H, base, [TEAL, PINK], 0.16, seed)
        bezel = (24, 28, 35)
    else:
        base, text, accent = (14, 17, 22), (255, 255, 255), TEAL
        bg = tile_backdrop(W, H, base, [TEAL, PINK], 0.22, seed)
        bezel = (46, 52, 62)

    # 見出しのまわりは地の色に溶かして、文字を読みやすくする
    fade = Image.new('L', (1, H), 0)
    for y in range(H):
        t = y / 900
        fade.putpixel((0, y), round(255 * max(0.0, min(1.0, 1.15 - t)) ** 1.2) if y < 900 else 0)
    bg.paste(Image.new('RGB', (W, H), base), (0, 0), fade.resize((W, H)))

    scale = 0.785
    sw, sh = round(W * scale), round(H * scale)
    sx, sy = (W - sw) // 2, H - sh - 64
    screen = raw.resize((sw, sh), Image.LANCZOS)
    radius = round(118 * scale)
    pad = 14

    # 影
    shadow = Image.new('L', (W, H), 0)
    ImageDraw.Draw(shadow).rounded_rectangle((sx - pad, sy - pad + 18, sx + sw + pad, sy + sh + pad + 18), radius=radius + pad, fill=110 if theme == 'light' else 160)
    shadow = shadow.filter(ImageFilter.GaussianBlur(28))
    bg.paste((0, 0, 0), (0, 0), shadow)

    d = ImageDraw.Draw(bg)
    d.rounded_rectangle((sx - pad, sy - pad, sx + sw + pad, sy + sh + pad), radius=radius + pad, fill=bezel)
    mask = Image.new('L', (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, sw - 1, sh - 1), radius=radius, fill=255)
    bg.paste(screen, (sx, sy), mask)

    draw_caption(bg, caption, (70, 110, W - 70, sy - pad - 40), text, accent, 92, 850)
    return bg


def fit_to(img: Image.Image, size) -> Image.Image:
    """縦横比を保って収め、余りを端の色で埋める（6.5インチ用）"""
    w, h = size
    k = min(w / img.width, h / img.height)
    nw, nh = round(img.width * k), round(img.height * k)
    small = img.resize((nw, nh), Image.LANCZOS)
    edge = img.crop((0, img.height // 3, 2, img.height // 3 * 2)).resize((1, 1), Image.BOX).getpixel((0, 0))
    out = Image.new('RGB', size, edge)
    out.paste(small, ((w - nw) // 2, (h - nh) // 2))
    return out


def main():
    cmd, picks_path = sys.argv[1], sys.argv[2]
    picks = json.load(open(picks_path, encoding='utf-8'))
    if cmd == 'pick':
        # 候補の中から picks.json で選んだ元画像を、名前を付けて写す
        src, dst, lang = sys.argv[3:6]
        os.makedirs(dst, exist_ok=True)
        for p in picks:
            name = p['file'][lang] if isinstance(p['file'], dict) else p['file']
            Image.open(os.path.join(src, name + '.png')).save(os.path.join(dst, p['name'] + '.png'), optimize=True)
        return
    raw_dir, out_dir, lang = sys.argv[3:6]
    for i, p in enumerate(picks, 1):
        raw = status_bar(Image.open(os.path.join(raw_dir, p['name'] + '.png')))
        variants = {
            'plain': raw,
            'light': framed(raw, p['caption'][lang], 'light', i),
            'dark': framed(raw, p['caption'][lang], 'dark', i),
        }
        for style, img in variants.items():
            for key, size in SIZES.items():
                d = os.path.join(out_dir, style, key)
                os.makedirs(d, exist_ok=True)
                out = img if size == img.size else fit_to(img, size)
                out.save(os.path.join(d, f'{i:02d}.png'), optimize=True)
        print(lang, i, p['name'])


if __name__ == '__main__':
    main()

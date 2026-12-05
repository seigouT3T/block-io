#!/usr/bin/env python3
"""
record.mjs が録ったコマから App Preview（886x1920・30fps・H.264・無音のステレオAAC）を作る。

    PYTHONPATH=../pylib python3 make_video.py rec/ja out/ja/preview.mp4 [--plan]

場面は4つをつなぐ（つなぎ目は 0.2 秒で重ねる）:
  A. ホーム → モード選択 → VS → 対局が始まるところ
  B. いちばん多く消えた自分の番
  C. それに続く相手の番（2倍速。相手が掴んでいるピースの影が動く）
  D. 決め手になった最後の1手 → 相手が詰む → WIN → レート
"""
from __future__ import annotations

import bisect
import json
import os
import subprocess
import sys

import imageio_ffmpeg
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compose import status_bar  # noqa: E402

FPS = 30
SIZE = (886, 1920)
XFADE = 6  # つなぎ目で重ねるコマ数


def virtual_clock(rates):
    """実時間 → ページ内の時間"""
    pts = []  # (実時間, その時点のページ内の時間, 倍率)
    v = 0.0
    prev_at, prev_rate = None, 1.0
    for r in rates:
        if prev_at is not None:
            v += (r['at'] - prev_at) * prev_rate
        pts.append((r['at'], v, r['rate']))
        prev_at, prev_rate = r['at'], r['rate']
    starts = [p[0] for p in pts]

    def conv(t):
        i = max(0, bisect.bisect_right(starts, t) - 1)
        at, v0, rate = pts[i]
        return v0 + (t - at) * rate
    return conv


def main():
    rec, out = sys.argv[1], sys.argv[2]
    plan_only = '--plan' in sys.argv
    log = json.load(open(os.path.join(rec, 'log.json')))
    vt = virtual_clock(log['rates'])
    frames = sorted(((vt(f['at']), f['file']) for f in log['frames']))
    ftimes = [f[0] for f in frames]
    marks = [dict(m, v=vt(m['at'])) for m in log['marks']]
    def first(name):
        return next(m for m in marks if m['name'] == name)
    my_turns = [m for m in marks if m['name'] == 'myTurn']
    drags = [m for m in marks if m['name'] == 'drag']
    end = first('end')
    stop = first('stop')

    intro = first('intro')
    last_drag = max(m['v'] for m in drags if m['v'] < end['v'])
    # A：ホーム → モード選択 → VS → 対局が始まるところ
    seg_a = (first('home')['v'], intro['v'] + 3.4, 1.0)
    # D：決め手になった最後の1手 → 相手が詰む → WIN → レート
    seg_d = (last_drag - 0.5, stop['v'], 1.0)
    # B：A と D の間で、いちばん多く消えた自分の番。C：それに続く相手の番（2倍速）
    turns = [m for m in my_turns if seg_a[1] + 0.5 < m['v'] and m['v'] + 12 < seg_d[0]]
    def cleared(m):
        nxt = min([t['v'] for t in my_turns if t['v'] > m['v']] or [m['v'] + 9])
        return sum(c['cells'] for c in marks if c['name'] == 'clear' and m['v'] <= c['v'] < nxt)
    segs = [seg_a]
    if turns:
        best = max(turns, key=cleared)
        nxt = min(t['v'] for t in my_turns if t['v'] > best['v'])
        segs.append((best['v'], best['v'] + 4.4, 1.0))
        segs.append((best['v'] + 4.4, nxt - 0.1, 2.0))
    segs.append(seg_d)

    total = sum((b - a) / sp for a, b, sp in segs) - XFADE / FPS * (len(segs) - 1)
    print('segments', [(round(a, 2), round(b, 2), sp) for a, b, sp in segs], 'total', round(total, 2))
    for m in marks:
        print(f"  {m['v']:7.2f} {m['name']} {({k: v for k, v in m.items() if k not in ('name', 'at', 'v')})}")
    if plan_only:
        return

    # 30 秒を超えるなら、全体を少し速く流す
    speed = max(1.0, total / 29.6)
    if speed > 1:
        print('speed', round(speed, 3))

    def frame_at(v):
        i = max(0, bisect.bisect_right(ftimes, v) - 1)
        return frames[i][1]

    cache = {}
    def load(name):
        if name not in cache:
            if len(cache) > 40:
                cache.clear()
            img = Image.open(os.path.join(rec, 'frames', name)).convert('RGB')
            if img.size != SIZE:
                img = img.resize(SIZE, Image.LANCZOS)
            cache[name] = status_bar(img, 443)
        return cache[name]

    seq = []  # 各場面のコマ（ファイル名）
    for a, b, sp in segs:
        sp *= speed
        n = int(round((b - a) / sp * FPS))
        seq.append([frame_at(a + i * sp / FPS) for i in range(n)])

    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [ff, '-y', '-loglevel', 'error',
           '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{SIZE[0]}x{SIZE[1]}', '-r', str(FPS), '-i', '-',
           '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
           '-shortest',
           '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.0', '-pix_fmt', 'yuv420p',
           '-b:v', '10M', '-maxrate', '12M', '-bufsize', '24M', '-r', str(FPS),
           '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2',
           '-movflags', '+faststart', out]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    count = 0
    for k, s in enumerate(seq):
        body = s if k == 0 else s[XFADE:]
        if k > 0:
            # つなぎ目：前の場面の最後と、次の場面の最初を重ねる
            prev_tail = seq[k - 1][-XFADE:]
            for j in range(XFADE):
                a = load(prev_tail[j]); b = load(s[j])
                p.stdin.write(Image.blend(a, b, (j + 1) / (XFADE + 1)).tobytes()); count += 1
        for name in (body[:-XFADE] if k < len(seq) - 1 else body):
            p.stdin.write(load(name).tobytes()); count += 1
    p.stdin.close()
    p.wait()
    print('wrote', out, count, 'frames', round(count / FPS, 2), 's')


if __name__ == '__main__':
    main()

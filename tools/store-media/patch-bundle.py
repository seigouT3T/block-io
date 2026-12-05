#!/usr/bin/env python3
"""
撮影用に、Web向けに書き出したバンドルの「写し」に2か所だけ手を入れる。リポジトリのコードは変えない。

    python3 patch-bundle.py <書き出したフォルダ>

1. 色の組み合わせを選べるようにする（window.__forcePair）
   pickColorPair は「前回と同じ組み合わせを避ける」作りで、最初の値が 0 なので、
   起動して最初の対局は必ず 0（青緑×桃色）以外になる。ストアの画は基本の青緑×桃色にそろえたいので固定する。
2. 手番の地を、めくらずに替える（window.__instantTurn）
   「視差効果を減らす」がオンのときと同じ経路。GPU の無い環境（ヘッドレス Chrome）では
   144枚のタイルの3D回転が数秒かかったり止まったりして、自分の番なのに相手の色の地のまま撮れてしまうため。
   色の出方は同じで、めくれる動きだけが無くなる。

書き換える箇所は minify 後の文字列で探す。見つからなければ止まる（アプリ側が変わったら直す）。
"""
import glob
import os
import sys

PATCHES = [
    (
        'e.pickColorPair=function(t=Math.random){if(n.length>1){',
        'e.pickColorPair=function(t=Math.random){if(typeof window!=="undefined"&&window.__forcePair!=null){o=window.__forcePair;return o}if(n.length>1){',
    ),
    (
        'if(y.current&&f(y.current),S.current||C===t)return y.current=null,p(null),void f(C);',
        'if(y.current&&f(y.current),S.current||window.__instantTurn||C===t)return y.current=null,p(null),void f(C);',
    ),
]


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    files = glob.glob(os.path.join(sys.argv[1], '_expo', 'static', 'js', 'web', 'index-*.js'))
    if len(files) != 1:
        raise SystemExit(f'バンドルが見つからない: {files}')
    path = files[0]
    src = open(path, encoding='utf-8').read()
    for old, new in PATCHES:
        if src.count(new) == 1:
            continue
        if src.count(old) != 1:
            raise SystemExit(f'書き換える箇所が見つからない（アプリ側が変わった？）: {old[:60]}…')
        src = src.replace(old, new)
    open(path, 'w', encoding='utf-8').write(src)
    print('patched', path)
    return 0


if __name__ == '__main__':
    sys.exit(main())

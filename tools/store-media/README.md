# ストア用のスクリーンショットと App Preview（Mac・実機なし）

アプリを Web 向けに書き出し、ヘッドレス Chrome で **アプリのコードそのもの** を動かして撮る。
CPU 戦は本当に打っている（盤面と手札を React の木から読み、`src/game/engine.ts` で手を選び、
`Hand` に渡っているドラッグの処理を指と同じ順で呼ぶ）。アプリのコードには手を入れない。

できるもの（`store-media/` に出る）

| | 寸法 | 中身 |
|---|---|---|
| `screenshots/<lang>/<見た目>/69/` | 1320×2868 | 6.9インチ用（必須の1セット） |
| `screenshots/<lang>/<見た目>/65/` | 1284×2778 | 6.5インチ用（求められたときだけ） |
| `preview/app-preview-<lang>.mp4` | 886×1920・30fps | App Preview。H.264 High 4.0（上限 12Mbps。実際は 6Mbps 前後）・無音のステレオAAC・30秒以内 |
| `raw/<lang>/` | 1320×2868 | 合成前の元画像（ステータスバーなし）。見出しを変えるときはここから作り直す |

見た目は3種類。`plain`（画面そのまま）・`light`（明るい地に見出し）・`dark`（暗い地に見出し）。

## 作り方

```bash
tools/store-media/make.sh            # 書き出し → 撮影 → 録画（日英で1時間ほど）
# $WORK/raw/candidates-ja.png などで候補を見て、tools/store-media/picks.json の file を選び直す
tools/store-media/make.sh compose    # 選んだ元画像を store-media/raw に写して合成
tools/store-media/make.sh video      # 動画
```

見出しの文言だけ変えるときは `picks.json` の caption を直して `make.sh compose`（撮り直し不要。
ただし compose は `$WORK/raw` から写し直すので、`$WORK` を消していたら build だけ走らせる：
`python3 tools/store-media/compose.py build tools/store-media/picks.json store-media/raw/ja store-media/screenshots/ja ja`）。

`$WORK`（標準は `/tmp/tiledown-store-media`）に道具（playwright-core・serve-handler・imageio-ffmpeg）と
フォントを入れる。アプリの `package.json` は変えない。Chrome は `npx playwright install chromium` で入るもの。

## 実機と違うところ（撮るために合わせているところ）

- **フォント**：iPhone のヒラギノ・SF Pro の代わりに Noto Sans JP。英字は SF Pro より1割ほど幅広いので、
  `adjustsFontSizeToFit` の代わりの縮小で、英字だけ少し余計に縮めてよいことにしている（`lib.mjs` の `fit`）
- **ステータスバー**：Web には無いので `compose.py` が描く（9:41・電波・Wi-Fi・電池。地の明るさで黒か白）
- **safe area**：iPhone 16 Pro Max の縦向き（上62・下34）を差し込んでいる
- **色の組み合わせ**：基本の青緑×桃色に固定（`patch-bundle.py`。アプリは起動して最初の対局で必ず別の組み合わせになるため）
- **手番の地**：めくれる動きなしで替える（`patch-bundle.py`。GPU の無い環境では144枚の3D回転が数秒かかったり止まったりして、
  自分の番なのに相手の色の地のまま撮れてしまうため。「視差効果を減らす」のときと同じ見え方）
- **スローモーション**：消える演出（0.3〜0.46秒）や決着の演出を撮るため、ページ内の時計を遅くしている。
  動画も時計を 0.15 倍で録って、`make_video.py` が等速に戻している（描画が遅くてもコマが足りるように）
- **タッチの丸**：動画では、シミュレータのタッチ表示のような丸を指の位置に出す

`patch-bundle.py` は minify 後の文字列で差し替え箇所を探す。アプリ側を変えて見つからなくなったら止まるので、そのときは直す。

## 確かめたこと

- App Store Connect の寸法：スクショ 1320×2868（6.9インチ）、App Preview 886×1920・15〜30秒・30fps 以下
- 撮った画は、全部その版のアプリで実際に起きた画面（作った盤面ではない）

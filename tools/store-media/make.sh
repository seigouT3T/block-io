#!/bin/bash
# ストア用のスクリーンショットと App Preview を作る（Mac・実機なし）。くわしくは README.md
#
#   tools/store-media/make.sh            # 書き出し → 撮影 → 録画（1時間ほど）。終わったら候補を見て picks.json を直す
#   tools/store-media/make.sh compose    # picks.json の元画像を store-media/raw に写して、合成する
#   tools/store-media/make.sh video      # 録ったコマから動画を作る
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
export REPO=$(cd "$HERE/../.." && pwd)
export WORK=${WORK:-${TMPDIR:-/tmp}/tiledown-store-media}
OUT=${OUT:-$REPO/store-media}
LANGS=${LANGS:-"ja en"}
STEP=${1:-capture}
mkdir -p "$WORK"

# ---------------------------------------------------------------- 道具（作業フォルダに入れる。アプリの依存は増やさない）
if [ ! -d "$WORK/node_modules/playwright-core" ]; then
  npm i --prefix "$WORK" --no-save --no-package-lock playwright-core@1.65.2 serve-handler@6.1.6 >/dev/null
fi
if [ ! -d "$WORK/pylib/imageio_ffmpeg" ]; then
  pip install -q --target "$WORK/pylib" imageio-ffmpeg
fi
export CHROME=${CHROME:-$(ls -d "$HOME"/.cache/ms-playwright/chromium-*/chrome-linux64/chrome 2>/dev/null | tail -1)}
# 日本語のフォント（ヒラギノに近い Noto Sans JP）。WSL なら Windows に入っているものを使う
FONT_SRC=${FONT_SRC:-/mnt/c/Windows/Fonts/NotoSansJP-VF.ttf}
mkdir -p "$WORK/fonts"
[ -f "$WORK/fonts/NotoSansJP-VF.ttf" ] || cp "$FONT_SRC" "$WORK/fonts/"
cat > "$WORK/fonts.conf" <<CONF
<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
 <include ignore_missing="yes">/etc/fonts/fonts.conf</include>
 <dir>$WORK/fonts</dir>
 <cachedir>$WORK/fontcache</cachedir>
 <alias binding="strong"><family>sans-serif</family><prefer><family>Noto Sans JP</family></prefer></alias>
 <alias binding="strong"><family>system-ui</family><prefer><family>Noto Sans JP</family></prefer></alias>
 <alias binding="strong"><family>-apple-system</family><prefer><family>Noto Sans JP</family></prefer></alias>
</fontconfig>
CONF

run() { (cd "$HERE" && node --no-warnings --experimental-strip-types --import ./ts-loader.mjs "$@"); }

# ---------------------------------------------------------------- 書き出し → 撮影 → 録画
if [ "$STEP" = capture ]; then
  [ -x "$CHROME" ] || { echo "Chrome が無い。npx playwright install chromium を先に"; exit 1; }
  rm -rf "$WORK/web"
  (cd "$REPO" && npx expo export --platform web --output-dir "$WORK/web" >/dev/null)
  python3 "$HERE/patch-bundle.py" "$WORK/web"
  node "$HERE/serve.js" "$WORK/web" 8099 >/dev/null 2>&1 &
  SERVER=$!
  trap 'kill $SERVER 2>/dev/null' EXIT
  sleep 1
  for l in $LANGS; do run shoot.mjs "$l" "$WORK/raw/$l"; done
  for l in $LANGS; do run record.mjs "$l" "$WORK/rec/$l"; done
  for l in $LANGS; do python3 "$HERE/sheet.py" "$WORK/raw/candidates-$l.png" 10 "$WORK/raw/$l/*.png"; done
  echo "候補の一覧: $WORK/raw/candidates-*.png → 使う元画像を picks.json に書いて、make.sh compose"
fi

# ---------------------------------------------------------------- 合成
if [ "$STEP" = compose ]; then
  for l in $LANGS; do
    python3 "$HERE/compose.py" pick "$HERE/picks.json" "$WORK/raw/$l" "$OUT/raw/$l" "$l"
    python3 "$HERE/compose.py" build "$HERE/picks.json" "$OUT/raw/$l" "$OUT/screenshots/$l" "$l"
  done
fi

# ---------------------------------------------------------------- 動画
if [ "$STEP" = video ]; then
  for l in $LANGS; do
    PYTHONPATH="$WORK/pylib" python3 "$HERE/make_video.py" "$WORK/rec/$l" "$OUT/preview/app-preview-$l.mp4"
  done
fi

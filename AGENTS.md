# block.io

1つの盤面を2人で取り合うブロックパズル（Expo SDK 57 / React Native 0.86 / TypeScript）。
`../web_task_02`（Web版）のゲームロジックを移植したもの。全体像は `README.md`。

## Expo のバージョン

Expo は変わりやすい。コードを書く前に
<https://docs.expo.dev/versions/v57.0.0/> の該当ページを確認する。

## 触る前に知っておくこと

### `src/game/` に React Native を import しない

`src/game/` は Node でもそのまま動く純粋なロジックにしてある。
v1.1でオンライン対戦を足すとき、同じファイルをサーバー側でも使うため。
ここに `react-native` や `expo-*` を持ち込むとその前提が壊れる。

### Web版と判定が一致していることを崩さない

`src/game/{engine,pieces,rng}.ts` は Web版（`../web_task_02/game/`）と
判定が完全に一致している。`tests/engine-parity.test.ts` が毎回それを確認する。

この一致が崩れると、オンライン対戦を足したときに
「アプリでは置けたのにサーバーに弾かれる」という追いにくい不具合になる。
ルールを変えるときは **Web版と両方そろえる**か、意図的に分けると決めてから変える。

スコア（`scores` / `combo`）だけはアプリ側で足したもので、Web版には無い。

### 表示する文言は src/i18n にだけ置く

日本語と英語を切り替える。`src/game/` と `src/ui/` は文言を持たない。

エンジンは `'cannotPlace'` のようなコードを返し、`src/i18n/strings.ts` が
それを言葉にする。難易度の表示名も同じ理由で `src/game/ai.ts` ではなく i18n 側にある。

数を埋め込む文は関数にしてある（`handYours: (left) => ...`）。
単語をつなぎ合わせると英語が不自然になるため、**文をまるごと訳す**。
新しい文言を足すときは `Strings` に型として足せば、
訳し忘れた言語があると型チェックで落ちる。

### 盤面の座標計算を2か所に書かない

マスの位置を出す式は `src/ui/dragMath.ts` にだけ置き、`Board.tsx` は
そこから再exportしている。描画とドラッグ判定で式が分かれると
「見えている場所と違うマスに置かれる」というずれ方をする。

### 使えない機能は「項目ごと出さない」

`src/config/features.ts` で切り替える。グレーアウトや「準備中」の表示にしない。
動作しないUIは App Store の審査でガイドライン2.1に触れる。

  ・`online` … ランクマッチ・プライベートマッチ・ランキング（サーバー待ち）
  ・`ads`  … 画面下の広告枠（v1.1）

画面自体は作ってあるので、フラグを true にすれば出る。

### 画面を足すときは要素を増やさない

UIが複雑すぎるという指摘を受けて、一度大きく削ってある。
ホームは表題とボタン1つ、対局画面は盤面・手札・1行の手番表示だけ。
手番は盤面のふちの色、持ち時間は画面最上部の細い線で示していて、
そのぶん文字を減らしている。新しい情報を足す前に、
既存の表示に載せられないか考える。

### ネイティブモジュールを増やすときは慎重に

この環境（Linux / WSL2）では実機もシミュレータも動かせない。
ビルドの失敗を実機で切り分けられないので、依存は意図的に最小限にしてある
（`react-native-reanimated` と `react-native-gesture-handler` は一度入れたが、
RN標準の `PanResponder` + `Animated` で足りたため外した）。

## 確認のしかた

```bash
npm test                          # 27件。Web版との一致・座標変換・CPU・スコア
npm run typecheck                 # アプリ側とテスト側の両方
npx expo export --platform ios    # iOS向けにバンドルできるか（Mac不要・import漏れが分かる）
```

### 実機で見る

この環境（WSL2）はネットワークが分離されているので、同一Wi-Fiでも直接はつながらない。
トンネル経由にする。

```bash
npm run start:tunnel    # = expo start --tunnel
```

出てくる `exp://...exp.direct` を iPhone の Expo Go で開くと実機で動き、
ファイルを保存するたびに反映される。UIを直すときはこれを立てたまま作業する。

テストは Node の型ストリッピングで直接 `.ts` を走らせている。
`src` 側は Metro の慣習にあわせて拡張子なしで import しているので、
テスト実行時だけ `tests/ts-resolve.mjs` が `.ts` を補っている。

実機タップの確認ができないぶん、指の位置とマスの対応は
`tests/drag.test.ts` が全ピース×全位置×全掴みマスを総当たりで見ている。
ドラッグ周りを変えたらここを必ず通す。

## 公開関連

- `docs/submission-runbook.md` … Macなしで公開するまでの手順
- `docs/app-store-listing.md` … App Store Connect に貼る内容
- `docs/index.html` … サポートURL用のページ（アプリ紹介・遊び方・問い合わせ先。日英）
- `docs/privacy.html` … プライバシーポリシー（日英）

連絡先は `blockio.support@gmail.com`。GitHub Pages の `/docs` を公開すると、
`index.html` がサポートURL、`privacy.html` がプライバシーポリシーURLになる。

v1.0は通信を一切しない。これは意図的な判断で、
アカウント削除機能（ガイドライン5.1.1(v)）とサーバー費用とサーバー障害リスクを
まとめて回避している。通信を足すときは `docs/submission-runbook.md` の
「v1.1」の節にある追加要件を先に読む。

`app.json` の `ios.bundleIdentifier` は一度公開すると変更できない。

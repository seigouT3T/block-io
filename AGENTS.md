# Tiledown

1つの盤面を2人で取り合うブロックパズル（Expo SDK 58 / React Native 0.88 / TypeScript）。
`../web_task_02`（Web版）のゲームロジックを移植したもの。全体像は `README.md`。

名前は block.io → tile.io → Tiledown と変えてきた。**変えたのは表示名だけ**で、次のものは古い名前のまま残している（変えると困るため）。

  ・端末に保存するキー（`'block.io/...'`・`blockio.account.token`）… 変えると記録・設定・ログインが消える
  ・バンドルID `com.seigou.blockio`・scheme・SKU・EAS のプロジェクト … 一度公開すると変えられない／つながりが切れる
  ・オンラインの部屋の属性 `BLOCKIO` … 変えると古い版の人とマッチしなくなる
  ・連絡先 `blockio.support@gmail.com` … 実在のメールアドレス

## Expo のバージョン

Expo は変わりやすい。コードを書く前に
<https://docs.expo.dev/versions/v58.0.0/> の該当ページを確認する。

## 触る前に知っておくこと

### `src/game/` に React Native を import しない

`src/game/` は Node でもそのまま動く純粋なロジックにしてある。
v1.1でオンライン対戦を足すとき、同じファイルをサーバー側でも使うため。
ここに `react-native` や `expo-*` を持ち込むとその前提が壊れる。

### ルール：8×8・縦か横に5つ並んだら消える

2人対戦（CPU・オンライン）と「ひとりで」のどのモードも、縦か横にブロックが5つ以上並ぶと色に関係なく消える（`CONFIG.CLEAR_RUN`）。
Web版のパーティーマッチだけは1列（8マス）そろったら消える（対局ごとの `clearRun`。`createGame` は1人なら1列そろい、2人なら5つ並びを選び、
ひとりで遊ぶモードは `clearRun` を渡して5つ並びにしている）。
5つ並びにしたのは、CPUどうしを打たせて「強い側が勝ちやすい」ルールを比べた結果
（強い CPU の勝率が、1列そろいの 61% から 7割前後に上がり、1局の長さはほぼ変わらない）。ルールを変えたら CPU のレートも測り直す。
消える演出は `src/ui/clearFx.ts`。1列（8マス）まるごと消えたときだけ派手な4種類（爆発・花火・パタパタ反転・溶けて沈む）、
それ以外（5〜7つ並び）は静かな8種類（0.3〜0.46秒）からランダムに出す（`clearFxPool`）。

### Web版と判定が一致していることを崩さない

`src/game/{engine,pieces,rng}.ts` は Web版（`../web_task_02/game/`）と
判定が完全に一致している。`tests/engine-parity.test.ts` が毎回それを確認する。

この一致が崩れると、オンライン対戦を足したときに
「アプリでは置けたのにサーバーに弾かれる」という追いにくい不具合になる。
ルールを変えるときは **Web版と両方そろえる**か、意図的に分けると決めてから変える。

### 表示する文言は src/i18n にだけ置く

日本語と英語を切り替える。`src/game/` と `src/ui/` は文言を持たない。

エンジンは `'cannotPlace'` のようなコードを返し、`src/i18n/strings.ts` が
それを言葉にする。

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

  ・`online` … ランキング（サーバー待ち）
  ・`quickMatch` … EOS でのオンライン対戦（ランクマッチ・フリーマッチは相手を20秒探し、いなければボット対戦。フレンドマッチ）
  ・`ads`  … 画面下の広告枠（v1.1）

画面自体は作ってあるので、フラグを true にすれば出る。

### 画面を足すときは要素を増やさない

UIが複雑すぎるという指摘を受けて、一度大きく削ってある。
ホームは左上のプロフィール・右上の連続プレイ日数（どのモードでも1局終えた日を数える）と、ログイン中だけ表題の上にフレンドの横並び、表題と、ボタン4つ（大きな「プレイ」と、その下にアイコン付きの小さな「ひとりで」「遊び方」「設定」。`src/ui/MenuButtons.tsx`。サーバーが使えるビルドでは、その左にボタンと同じ高さの全世界ランキング。マッチ選択画面の下にも出す。`src/ui/RankingPanel.tsx`・サーバーの `GET /api/ranking`）、対局画面は盤面・手札・1行の手番表示だけ。
下タブは置かない。
手番は盤面のふちの色と画面の地の色（対戦ではターンの人の色で45%染め、替わるとタイルが1.2秒かけてめくれる。`GameScreen` の `TurnBackdrop`）、持ち時間（チェスと同じ方式で1人3分）は画面最上部の細い線と右上の「2:45」で示していて、
そのぶん文字を減らしている。新しい情報を足す前に、
既存の表示に載せられないか考える。

### オンライン対戦（EOS）

`src/online/` がマッチングと対局中のやり取り。`src/game/` と同じく React Native を import しない
（`eosTransport.ts` だけが例外で、ネイティブモジュールをつなぐ）。
サーバーは持たず、2人が同じ種からエンジンを動かして手だけを送り合う。
手番の人がドラッグしている位置も、相手の画面に薄い影として見せる（`drag`）。これは置いた手とは別の通り道（EOS のチャンネル1・UnreliableUnordered）で、
マスが変わったときだけ1秒に10回まで送り、受け取る側は通し番号の新しいものだけ使う。届かなくても対局には影響しない。
ネイティブの `sendUnreliable` を足す前のビルドには無いので、その場合は送らない（`session.canSendLatest`）。
**エンジンの判定が端末ごとにずれると対局が壊れる**ので、ここでも `src/game/` の一致が前提になる。

対戦の前に、お互いのプロフィール（ニックネームとアイコン。サインインしていればフレンドコードも）とレートを hello / start に載せて送り合い、
「VS」の画面（`src/screens/VersusIntro.tsx`）と結果の画面に出す。相手から届いたものは `readProfile` で確かめ、
おかしなものは捨てて「対戦相手」として出す。対戦中に上の相手を押すと、フレンド申請・プロフィール・チャット（フレンドのときだけ）の吹き出しが出る（`src/ui/OpponentSheets.tsx`）。**他の利用者が作ったものを見せるので、公開前に通報・ブロックが要る**
（`docs/submission-runbook.md` のガイドライン1.2の行）。

EOS の本体は `modules/eos/`（自作のネイティブモジュール）。**Expo Go には入らない**ので、
EOS が無いビルドでは、ランクマッチ・フリーマッチは相手を探さずに CPU 対戦になる（開発中だけは、マッチング画面の地球儀の演出を見本として流してから CPU 対戦にする。`MatchingScreen` の `demo`）。本物の対戦を確かめるには開発ビルドが要る。マッチング画面の地球儀は `src/ui/globe3d.ts`。

「プレイ」を押すとモードを選ぶ（`src/screens/ModeSelectScreen.tsx`）。

  ・ランクマッチ … レートが動く。相手がいなければボット対戦（ボット対戦でもレートが動く）
  ・フリーマッチ … レートも戦績も動かない。ランクマッチの人とは当たらない
  ・フレンドマッチ … 部屋を作った側に出る4桁の番号を、相手が入れて入る（`FriendMatchScreen.tsx`・`src/online/friend.ts`）。レートは動かない

ランクマッチは、作る部屋に自分のレートを付け（ロビーの属性 `RATING`）、探す側はレートの範囲で絞る。範囲は探している時間で広げる（5秒まで±200、10秒まで±500、15秒まで±1000、そのあと誰とでも。`src/online/matchmaker.ts` の `RATING_WINDOWS`）。
ネイティブの `searchLobbiesInRange` / `createLobbyWithRating` を足す前のビルドでは、レートを見ずに探す。
部屋の種類はロビーの属性で分けている（`rank-v1` / `free-v1` / `friend-1234-v1`。`transport.ts` の `RoomKind`）。
SDK の置き場所・認証情報・ビルドのしかたは `docs/eos-setup.md`。

### 「ひとりで」のモード

「ひとりで」を押すと、小さな盤面のプレビュー付きでモードが並ぶ（`src/screens/SoloScreen.tsx`）。
以前の「ひとりで練習」は無くした。

| モード | 中身 | 記録 |
|---|---|---|
| 今日の1問 | `daily.ts` が日付で365問（`dailyPuzzles.ts`）から1問選ぶ。決まりは「問題」と同じ | 解いた日 |
| 問題 | 下の節 | 解いた番号 |
| 詰ませ問題 | 3つ置き切ったあと、相手の次の手札3つ（盤面の上に出す）がどう置いても置き切れなければクリア（`challenges.ts`・`trapPuzzles.ts`） | 解いた番号 |
| 盤面おそうじ | 3つ置き切って盤面が空ならクリア（`challenges.ts`・`cleanupPuzzles.ts`） | 解いた番号 |
| せり上がりサバイバル | 手札を置き切るたびに1手番。決まった手番ごとに下から穴あきの灰色の行（`JUNK`）が上がる。間隔は生き残るほど短くなる（`survival.ts`） | 最高の手番 |
| 3分チャレンジ | 3分で消したブロックの数（`timeAttack.ts`。時間は `useGame` が数える） | 最高の数 |

記録は端末に保存する（`src/hooks/soloRecords.ts`）。今日の1問・詰ませ問題・盤面おそうじも生成したデータで、
`tests/challenges.test.ts` が「答えのとおりに置くとクリアになる」「今日の1問はどれも解けて、消さないと解けない」を確かめる。
作り直すときは（数分かかる。種は固定なので同じものができる）

```bash
MODE=trap    node --experimental-strip-types --import ./tests/ts-resolve.mjs tools/make-challenges.ts > src/game/trapPuzzles.ts
MODE=cleanup node --experimental-strip-types --import ./tests/ts-resolve.mjs tools/make-challenges.ts > src/game/cleanupPuzzles.ts
MODE=daily   node --experimental-strip-types --import ./tests/ts-resolve.mjs tools/make-challenges.ts > src/game/dailyPuzzles.ts
```

### 問題（ひとりで → 問題）は生成したデータ

`src/game/puzzles.ts` は `tools/make-puzzles.ts` が作ったもの。手で書き換えない。
盤面やピースのルールを変えたら作り直す（`tests/puzzles.test.ts` が「解ける」「ラインを消さないと解けない」
「易しい順」を毎回確かめるので、ずれたらそこで落ちる）。

```bash
node --experimental-strip-types --import ./tests/ts-resolve.mjs tools/make-puzzles.ts > src/game/puzzles.ts
```

### レートは端末に保存している

CPU対戦とオンライン対戦で、勝てば増え・負ければ減る（Elo方式、`src/game/rating.ts`）。
**はじめたては0、うまい人は3000くらい**の物差し。式は Web版の `calcRating`（`../web_task_02/models/userModel.js`）と
同じ形で、幅だけ5.5倍（400→2200、K 16→88。同じレートどうしなら ±44）。**Web版の users のレート（1500始まり）とは別物**で、
`src/game/config.ts` の `RATING_START` / `RATING_K` はWeb版のためのもの。サーバーのアプリ用アカウント（`APP_RATING`）は
アプリと同じ数字にしてあり、`tests/rating.test.ts` が食い違いを見つける。
以前の物差しで端末に保存されたレートは、読むときに直す（`convertOldRating`。1500→650）。
CPU（とボット）の強さは対局を始めるときの自分のレートに一番近いもの（easy 100・normal 950・hard 1700・master 2700。`cpuForRating`。CPUどうしの勝率から決めた数字なので、ピースやルールを変えたら測り直す）で、そのレートを相手として計算する。オンラインでは hello / start に自分のレートを載せて送り合う。
サーバーが無いので、レートは各端末に保存した自己申告の値になる（ランキングに使うならサーバー側で持ち直す）。

### ランク（レート500ごと）

レートを500ごとに7つのランクに分ける（ブロンズ・シルバー・ゴールド・プラチナ・ダイヤモンド・マスター・レジェンド。`src/game/rank.ts` の `rankOf`）。
下がったらすぐ下のランクに戻る（降格の猶予は無い）。名前は `strings` の `rank.names`。
ランクの印（`src/ui/RankEmblem.tsx`）は、モード選択画面の全世界ランキングの欄で、各行のレートの横に出す（`RankingPanel` の `showRank`。並ぶので印は動かさない）。そこから開くランキングの画面（`RankingScreen`）の行にも出す。
ランキングを出せないビルド（サーバーが無い。EOS だけのビルドなど）では、ランキングの場所（ホームのボタンの左・モード選択の下）に、自分のランクを大きく出す（`src/ui/RankCard.tsx`。印・ランク名・レート・次のランクまでの帯）。開発中（Expo Go）の見本のランキングのときも、ホームとモード選択ではこの欄を出す。
印は真ん中に厚みのある立体のタイル、左右にタイルの羽根・上に冠のタイル・まわりに光で、ランクが上がるほど豪華になる
（試作は `.expo/rank/rank-tile-glow.html`）。描画は `react-native-svg`（SVG のぼかしは使わず、光は円形のグラデーション）。
`react-native-svg` はあとから足したネイティブの部品なので、`RankEmblem` は登録されているかを確かめてから読み込み、
無いビルドではランクの色のタイルだけを描く。

### Game Center のランキング

サーバーを持たずに全世界のランキングを出すため、Game Center を使う（`src/gamecenter/gameCenter.ts`・ネイティブは `modules/gamecenter/`）。
モード選択の下の欄は、Game Center が使えるビルドでは `GameCenterPanel`（自分の順位・参加人数・上位5人・押すと Game Center の画面）、
サインインしていなければ設定アプリでのサインインの案内、モジュールが無いビルドでは今までどおり（サーバーのランキングかランクの欄）。
レートは、ランクマッチで動いたときとモード選択を開いたときに、ランキング `tiledown.rating` へ送る。Expo Go では見本を出す。
App Store Connect でのランキングの作り方は `docs/gamecenter-setup.md`。

### ログイン（Appleでサインイン）とプロフィール

ホームの左上にプロフィール（アイコン・ニックネーム・レート）。押すとプロフィール画面で、ニックネームを変えられる。プロフィール画面のアイコンを押すと、アイコンを描く画面（`src/screens/AvatarDesignScreen.tsx`。9×9 に自由にブロックを置く）が全画面で開く。
**ログインしていなくても出す**（端末に保存したニックネームとアイコン + 端末のレート。`src/hooks/useProfile.tsx`）。
「Appleでサインイン」のボタンはプロフィール画面の「アカウント」欄に置く。初めてサインインしたときは、端末のニックネームとアイコンをアカウントへ引き継ぐ。
サーバーは `../web_task_02` の `routes/api.js`（アカウントは Web版の users とは別の `app_accounts`）。

- サーバーの場所はビルド時の `EXPO_PUBLIC_API_URL`。**入れなければ「アカウント」欄ごと出ない**（iOS 以外も出ない）。プロフィール自体は出る
- ログインしなくても全部遊べる（ログインの強制はガイドライン5.1.1に触れる）
- ログイン中のレートはサーバーのアカウントで増減する（対局はサーバーを通らないので自己申告）。
  ログインしていないときは今までどおり端末のレート
- アイコンは写真ではなく、9×9 のマスに自由にブロックを置いて作る（`src/ui/AvatarEditor.tsx`）。
  保存は81文字の文字列（'0' が空き、'1'〜'7' が `PALETTE` の色）+ 82文字目に背景の色（`BACKGROUNDS` の番号。無ければ暗い地）。
  **色の並びを変えない・足すときは末尾に**。背景の数を変えたらサーバーの `AVATAR_BACKGROUNDS` とオンラインの `AVATAR_PATTERN` も合わせる。
  色の数を変えたらサーバーの `AVATAR_COLORS` も合わせる（`tests/account-api.test.ts` が食い違いを見つける）
- アカウント削除はプロフィール画面にある（ガイドライン5.1.1(v)）
- `expo-apple-authentication` / `expo-secure-store` / `expo-crypto` は `src/account/native.ts` が**あとから読み込む**。
  これらが入る前のビルドにも EAS Update で JS が届くので、先頭で import すると古いビルドが起動時に落ちる
- 公開前にやること（プライバシーポリシー・App Privacy・サーバーの設置）は `docs/submission-runbook.md` の「v1.1：ログインを足すとき」

サーバー側の確認は `../web_task_02` で `node --test tools/test-app-api.js`（偽の Apple の鍵で、署名・nonce・削除まで見る）。

### フレンドとチャット（ログインしているときだけ）

プロフィール画面の「フレンド」か、ホームの表題の上のフレンドの並び（横スクロール。`src/ui/FriendStrip.tsx`）から開く
（`FriendsScreen.tsx` → `ChatScreen.tsx`）。並びはログインしているときだけ出し、先頭の「＋」でフレンドの画面、
フレンドを押すとチャット。申請や未読の数は並びとプロフィールのアイコンの赤い点に出す。

- 相手は**フレンドコード**（8文字。0/O・1/I/L は使わない）で指す。アカウントの番号は外に出さない
- 申請 → 承認でフレンド。チャットはフレンドどうしだけ。自由入力（200文字）・スタンプ（`src/social/stamps.ts`）・対戦の招待
- 対戦の招待は、フレンドマッチの部屋を作ってその4桁を `invite` として送る。受けた側は「参加する」でその部屋に入る（10分まで）
- **プッシュ通知は使わない**。アプリを開いている間だけ問い合わせる（一覧15秒・開いているチャット3秒。`useFriends.tsx`）
- **他の利用者が書いたものを見せるので、ガイドライン1.2の仕組みを全部持っている**。崩さないこと
  - 決まりへの同意（初めてフレンドを開いたとき）
  - 送れない言葉とリンクの判定。サーバーの `api/ngWords.js` で、ニックネームにも同じ判定をかける
  - メッセージの長押しで通報。右上の「…」から人の通報・ブロック・フレンドを外す
  - 通報は文面を写して残り、通報した相手は自動でブロックされる。運営は `node tools/app-reports.js` で見て、24時間以内に対応する
- スタンプを足すときは末尾に足し、サーバーの `STAMPS` にも足す（`tests/social.test.ts` が食い違いを見つける）
- サーバーは `models/appSocialModel.js`。アカウントを消すと、その人のフレンド・申請・メッセージ・通報も消える（ON DELETE CASCADE）

### ネイティブモジュールを増やすときは慎重に

この環境（Linux / WSL2）では実機もシミュレータも動かせない。
ビルドの失敗を実機で切り分けられないので、依存は意図的に最小限にしてある
（`react-native-reanimated` と `react-native-gesture-handler` は一度入れたが、
RN標準の `PanResponder` + `Animated` で足りたため外した）。
ランクの印のために `react-native-svg`（Expo SDK 58 に入っている版。Expo Go でも動く）を足した。
アイコンは `@expo/vector-icons`（Ionicons）を使う。フォントで描く JS だけのパッケージで、使う `expo-font` は expo に最初から入っているので、ネイティブの部品は増えない。

## 確認のしかた

```bash
npm test                          # 135件。Web版との一致・座標変換・CPU・手札の先読みと配り方・マッチングと対局の同期・問題・ひとりで遊ぶモード・レート・アカウントのAPI・消える決まりと消える演出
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

ドラッグには感度（指が動いた量の何倍ピースを動かすか）があり、設定のつまみで 1〜2倍を 0.1 刻みで選べる（標準 1.3倍。
`dragMath.ts` の `DEFAULT_DRAG_GAIN` / `normalizeDragGain` / `amplifiedPoint`、つまみは `src/ui/GainSlider.tsx`）。倍率は掴んだ位置からの動きにかけ、描く位置と置くマスの両方に使う。

実機タップの確認ができないぶん、指の位置とマスの対応は
`tests/drag.test.ts` が全ピース×全位置×全掴みマスを総当たりで見ている。
ドラッグ周りを変えたらここを必ず通す。

## 公開関連

- `docs/submission-runbook.md` … Macなしで公開するまでの手順
- `docs/app-store-listing.md` … App Store Connect に貼る内容
- `docs/index.html` … サポートURL用のページ（アプリ紹介・遊び方・問い合わせ先。日英）
- `docs/privacy.html` … プライバシーポリシー（日英）
- `store-media/` … ストアに上げるスクリーンショットと App Preview（日英）。作り方は `tools/store-media/README.md`
  （Web 向けに書き出したアプリをヘッドレス Chrome で動かし、CPU 戦を自動で打って撮る。Mac・実機不要）

連絡先は `blockio.support@gmail.com`。GitHub Pages の `/docs` を公開すると、
`index.html` がサポートURL、`privacy.html` がプライバシーポリシーURLになる。

v1.0は通信を一切しない（EOS の対戦は、SDK と認証情報を入れてビルドしたときだけ有効になる）。これは意図的な判断で、
アカウント削除機能（ガイドライン5.1.1(v)）とサーバー費用とサーバー障害リスクを
まとめて回避している。通信を足すときは `docs/submission-runbook.md` の
「v1.1」の節にある追加要件を先に読む。

`app.json` の `ios.bundleIdentifier` は一度公開すると変更できない。

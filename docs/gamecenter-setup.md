# Game Center のランキングを使えるようにする

サーバーを持たずに、全世界のランキングを Game Center で出す。モード選択の下の欄（`src/ui/GameCenterPanel.tsx`）に、
自分の順位・参加人数・上位5人を出し、押すと Game Center のランキングの画面が開く。
レートは対局のあとと、モード選択を開いたときに送る（`src/gamecenter/gameCenter.ts`）。

アプリ側は用意してある:

| もの | 場所 |
|---|---|
| ネイティブモジュール（サインイン・送る・読む・画面を開く） | `modules/gamecenter/`（Swift） |
| Game Center の権限（entitlements） | `plugins/withGameCenter.js`（`app.config.js` で読む） |
| ランキングの ID | `tiledown.rating`（`src/gamecenter/gameCenter.ts` の `LEADERBOARD_ID`） |

**Expo Go では動かない**（ネイティブモジュールが無い）。Expo Go と開発中のビルドでモジュールが無いときは、見本のランキングを出す。
本物は preview か production のビルドで確かめる。

## 1. App Store Connect で Game Center を入れる（自分でやる）

1. https://appstoreconnect.apple.com → アプリ（Tiledown）→ **機能（Features / Services）** → **Game Center**
2. **ランキング（Leaderboards）** の ＋ → **クラシック（Classic Leaderboard）**（リセットされない。Recurring は決まった間隔で消えるので使わない）→ **単独のランキング**
   - 参照名: `Rating`（何でもよい）
   - **ランキング ID: `tiledown.rating`**（アプリと同じにする。あとから変えられない）
   - スコアの書式: **整数**（Integer）
   - 並び順: **高い順**（High to Low）
   - スコアの範囲（任意）: 0 〜 9999（レートの範囲。おかしな値をはじける）
   - スコアの送信: **最新のスコアを残す**（Most Recent Score）。レートは負けると下がるので、最高ではなく今のレートで順位を決める
3. **ローカリゼーション**を足す
   - 日本語: 表示名「レート」・書式「整数」
   - 英語: 表示名「Rating」
4. 保存する

（初めての Game Center の設定では、アプリのバージョンの画面で「Game Center」にチェックを入れ、ランキングを選んでから審査に出す）

## 2. ビルドする

Game Center の権限とネイティブモジュールが増えたので、**新しいビルドが要る**（EAS Update だけでは古いビルドに入らない。古いビルドでは今までどおりランクの欄が出る）。

```bash
eas build -p ios --profile preview      # まず手元の iPhone で確かめる
```

iPhone の「設定 → Game Center」でサインインしていると、アプリを開いたとき（モード選択を開いたとき）にランキングが読まれる。
初めはランキングに誰もいないので、1局（ランクマッチ）打つと自分が載る。

## 3. 確かめること

- モード選択の下に、自分の順位（`#1` など）と参加人数・上位の人が出る
- 押すと Game Center のランキングの画面が開き、「完了」で戻る
- Game Center からサインアウトしていると、「設定アプリ →「Game Center」でサインイン」の案内が出る
- ランクマッチを打つと、レートが送られて順位が変わる

## 知っておくこと

- レートは端末で計算した値を送る（自己申告）。おかしな値の人は、App Store Connect のランキングの画面から外せる
- 名前と写真は Game Center のもの。Apple が持っているので、アプリでは集めていない（プライバシーの申告は増えない）
- 名前での検索はできない（Game Center に無い）

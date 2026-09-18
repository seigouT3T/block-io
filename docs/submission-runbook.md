# Macなしで App Store に出すまでの手順

この環境（Windows / WSL2・Linux）だけで最後まで進められる。
iOSのビルドだけは Expo のクラウド上のMacが代わりに行う。

---

## 0. 全体像と費用

```
  このPC                    Expo のクラウド              Apple
  ┌──────────┐              ┌──────────┐              ┌──────────────┐
  │ コード    │ eas build →  │ macOS で  │ eas submit → │ App Store    │
  │ 素材      │              │ ビルド・署名│              │ Connect      │
  └──────────┘              └──────────┘              └──────────────┘
                                                        ↓ 審査（1〜3日）
                                                       公開
```

| 項目 | 費用 | 必須 |
|---|---|---|
| Apple Developer Program | 年額 12,980円 | **必須** |
| EAS Build | 無料枠あり（混雑時は待ち時間が長い） | 必須 |
| サーバー | 0円（v1.0は通信しないため） | 不要 |

**Macは1度も必要ない。**

---

## 1. Apple Developer Program に登録する

<https://developer.apple.com/programs/enroll/> から登録する。

### 事前に用意するもの

- 2ファクタ認証を有効にした Apple ID
- 本人確認書類（運転免許証など。個人での登録では求められることがある）
- 支払い用のクレジットカード

### 先に決めておくこと：個人 か 組織 か

**ここは後から変えるのが面倒なので、登録前に決める。**

| | 個人（Individual） | 組織（Organization） |
|---|---|---|
| ストアに表示される販売者名 | **自分の本名** | 法人名・屋号 |
| 必要なもの | 本人確認書類 | D-U-N-S番号（取得に数日〜） |
| 登録までの目安 | 即日〜数日 | 1〜2週間 |

> **本名がApp Storeのページに公開される**点は先に知っておいたほうがよい。
> 本名を出したくない場合は、個人事業主として屋号でD-U-N-S番号を取り、
> 組織として登録する必要がある（そのぶん時間がかかる）。

登録が承認されるまでビルドの署名ができないので、**ここから先に進めておく**とよい。

---

## 2. このPCの準備

```bash
# Expo のアカウントを作る（無料）
npm install -g eas-cli
eas login          # アカウントが無ければ https://expo.dev/signup で作る
eas whoami         # ログインできているか確認
```

プロジェクト側は設定済み（`eas.json` / `app.json` が入っている）。

### バンドルIDを決める

`app.json` の `ios.bundleIdentifier` が `com.seigou.blockio` になっている。
これはApp Store上で世界で一意でなければならず、**一度公開すると変更できない**。
このままでよければ何もしなくてよい。変えるなら今のうちに。

```bash
# 自分のものに変えたい場合
sed -i 's/com\.seigou\.blockio/com.example.blockio/g' app.json
```

---

## 3. 署名の準備（App Store Connect APIキー方式を推奨）

`eas credentials` は Apple ID とパスワードでも通せるが、
2ファクタ認証のコード入力を何度も求められて詰まりやすい。
**APIキーを作って渡すほうが確実。**

1. <https://appstoreconnect.apple.com> → 「ユーザとアクセス」→「統合」タブ
2. 「App Store Connect API」→ キーを生成（アクセス権は **App Manager** 以上）
3. `.p8` ファイルをダウンロード（**1回しかダウンロードできない**ので保管する）
4. 「キーID」と「issuer ID」を控える

```bash
eas credentials
#   → platform: iOS
#   → profile: production
#   → 「App Store Connect API Key」を選び、控えた3点（.p8 / Key ID / Issuer ID）を登録
#   → 続けて「All: Set up all required credentials」で証明書とプロビジョニングを自動生成させる
```

証明書とプロビジョニングプロファイルはEAS側が作って預かってくれる。
自分で Keychain を触る必要はない（これがMac不要になっている理由）。

---

## 4. 提出用ビルドを作る

```bash
# 事前確認（このPCでできる）
npm test                                   # 27件すべて通ることを確認
npm run typecheck                          # 型エラーが無いことを確認
npx expo export --platform ios             # iOS向けにバンドルできることを確認

# 本番ビルド（Expo のクラウド上のMacで実行される）
eas build --profile production --platform ios
```

- 無料枠は順番待ちがある。混雑していると開始まで待つ（画面に待ち順が出る）
- 完了すると `.ipa` が作られ、ダウンロードURLが表示される
- **ダウンロードしなくてよい。次の `eas submit` がEAS上のビルドを直接送れる**

### 実機で確認したい場合

```bash
eas build --profile preview --platform ios
```
表示されるQRコードをiPhoneで読むとインストールできる（要：デバイス登録）。
**スクリーンショットはこのビルドで撮るのが確実。**

もっと手軽に見たいだけなら Expo Go でもよい：
```bash
npx expo start          # 出たQRを iPhone の Expo Go で読む
```

---

## 5. App Store Connect にアプリを登録する

<https://appstoreconnect.apple.com> → 「マイApp」→ 「+」→「新規App」

| 欄 | 入力 |
|---|---|
| プラットフォーム | iOS |
| 名前 | `block.io` |
| プライマリ言語 | 日本語 |
| バンドルID | `com.seigou.blockio`（手順4のビルドで自動登録されている） |
| SKU | `blockio-ios-001` |
| ユーザアクセス | フルアクセス |

---

## 6. ビルドをアップロードする

```bash
eas submit --profile production --platform ios
```

手順3でAPIキーを登録済みなら、そのまま通る。
アップロード後、App Store Connect 側で処理されるまで **10〜30分**かかる。
「ビルド」欄に出てこない間は待つ。

---

## 7. ストア掲載情報を埋める

`docs/app-store-listing.md` に、貼り付けるだけの形で全部書いてある。

埋める順番:

1. **スクリーンショット**（6.9インチ用1セットのみ・2〜10枚）
   ```bash
   # iPhoneで撮った画像を規定寸法に整える
   python3 tools/make-screenshots.py <撮った画像のフォルダ> docs/screenshots
   ```
   → できた `docs/screenshots/*.png` をアップロード
   → **1枚目は必ず「対戦中で盤面に2色が混ざっている画面」**にする

2. **プロモーションテキスト・説明文・キーワード** → `docs/app-store-listing.md` から転記

3. **サポートURL / プライバシーポリシーURL**
   - `docs/privacy.html` の `<<YOUR_CONTACT_EMAIL>>` を自分の連絡先に置き換える
   - GitHub Pages などに公開してURLを入力

4. **App Privacy** → 「データを収集しません」を選ぶ（1問で終わる）

5. **年齢制限** → 全項目「なし」→ 4+

6. **「Appの審査に関する情報」** → `docs/app-store-listing.md` の文面を貼る
   （このアプリが対戦ゲームであることを審査担当者に伝えるため。**省略しないこと**）

---

## 8. 審査に出す

「審査へ提出」を押す。だいたい1〜3日で結果が来る。

---

## つまずきやすいところ

### ビルドが署名で失敗する

Apple Developer Program の承認が終わっていないと証明書が作れない。
承認メールが来てから `eas credentials` をやり直す。

### 「ビルド」欄にアップロードしたビルドが出てこない

Apple側の処理待ち。10〜30分は待つ。
それでも出ない場合、登録したメールアドレスにApple から
「Missing Compliance」などの警告メールが届いていないか確認する。

### リジェクトされたときに想定される指摘

| 指摘 | 原因と対応 |
|---|---|
| **4.3(b) Design: Spam** | 「既存のブロックパズルと区別がつかない」という指摘。**このアプリで最も可能性が高いリジェクト理由。**「Appの審査に関する情報」欄と1枚目のスクリーンショットで、盤面共有型の対戦ゲームであることを伝えられているか見直す。返信では「盤面を共有し、相手を詰ませることが勝利条件であり、スコアを競うソロパズルとは勝敗条件そのものが異なる」点を具体的に説明する |
| **4.1 Copycats** | アイコンや配色が既存タイトルに似ていると指摘された場合。現在の配色（暗い背景＋青緑/桃色）は意図的に一般的なブロックパズルと変えてあるが、さらに変更を求められたら従う |
| **2.1 App Completeness** | 動作しない箇所があるという指摘。「準備中」の表示を置いていないので通常は出ない |
| **5.2.1 商標** | アプリ名やキーワードに他社タイトル名が入っている場合。入れていないので通常は出ない |

リジェクトは珍しいことではない。App Store Connect の Resolution Center で
指摘内容に具体的に答えて再提出すれば進む。

---

## v1.1：オンライン対戦を足すとき

`web_task_02` のサーバー（Express + Socket.IO + SQLite）がそのまま使える。
ただし追加で必要になる作業がある。

### サーバー側

- 恒久ホスティング（`trycloudflare` の一時URLでは公開アプリには使えない）
  - WebSocketを常時つなぐので、無料枠のスリープするサービスは相性が悪い
  - Fly.io（SQLite用の永続ボリューム・WebSocket対応）が構成上いちばん近い。月2〜5ドル程度
- Cookieセッションからトークン認証への変更（React Nativeとの相性）
- EJSを返している画面をJSON APIに追加対応させる
- `SESSION_SECRET` を環境変数から必ず読ませる

### App Store 側で追加になる要件

| 要件 | 内容 |
|---|---|
| **アプリ内アカウント削除**（ガイドライン5.1.1(v)） | アカウント登録があるアプリでは**必須**。無いとリジェクトされる |
| プライバシーポリシーの更新 | ユーザー名とプレイ記録を「収集」することになる |
| App Privacy の回答変更 | 「データを収集しません」から変更が必要 |
| CPU対戦の維持 | 公開直後は対戦相手がいない。マッチングが成立しないと審査担当者が評価できないので、CPU対戦は残しておく |

### アプリ側

`src/game/engine.ts` はサーバーと共有できるように、React Native にも Node にも
依存しない純粋なロジックにしてある。web版のエンジンと判定が完全に一致することは
`tests/engine-parity.test.ts` で毎回確認している（この一致が崩れると
「自分の画面では置けたのにサーバーに弾かれる」という不具合になる）。

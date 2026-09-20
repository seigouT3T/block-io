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
| サイトの公開（GitHub Pages） | 0円 | 必須（プライバシーポリシーとサポートのURL）|
| サーバー | 0円（v1.0は通信しないため） | 不要 |

**実費は年12,980円だけ。**

**Macは1度も必要ない。**

---

## 1. Apple Developer Program に登録する

<https://developer.apple.com/programs/enroll/> から登録する。

### 事前に用意するもの

- 2ファクタ認証を有効にした Apple ID
- 本人確認書類（運転免許証など。個人での登録では求められることがある）
- 支払い用のクレジットカード

### 決定：個人（Individual）として登録する

本名がApp Storeの販売者名として公開されることを了承したうえで、個人登録にした。
屋号で出す組織登録も検討したが、開業届・D-U-N-S番号・独自ドメインのサイトと
メールアドレスが必要で、1〜2週間かかるため見送った。

| | 個人（Individual）← これ | 組織（Organization） |
|---|---|---|
| ストアに表示される販売者名 | **本名** | 屋号・法人名 |
| 必要なもの | Apple ID・本人確認書類・カード | 開業届・屋号・D-U-N-S番号・独自ドメインのサイトとメール |
| 登録までの目安 | 即日〜数日 | 1〜2週間 |
| 追加費用 | なし | ドメイン代 年1,500円程度 |

#### 了承した内容

- 本名がApp Storeの製品ページに「販売者」として表示され、検索にかかる
- AppBrain / Sensor Tower などのアプリ情報サイトが自動で転載する
- **あとから組織アカウントへ移行しても、販売者名が本名のまま残るという報告がある**
  （<https://developer.apple.com/forums/thread/813734>）。実質的に取り消せないものとして扱う

#### 広告を入れるときの注意（重要）

個人アカウントで広告収入があると、EUのデジタルサービス法（DSA）上
**トレーダー**に該当し、Appleは製品ページに**住所と電話番号**を公開する義務を負う。
個人なので、それは**自宅住所と個人の電話番号**になる。

**EU27カ国を配信対象から外す方針を必ず維持すること**（`docs/app-store-listing.md` の
「配信地域」の節）。公開の条件は配信地域なので、EUで配信しなければ公開されない。

名前が出ることと住所が出ることは別の判断。ここを混ぜない。

### サポートURLとプライバシーポリシーURL

個人登録ではAppleに独自ドメインを求められないが、
**App Storeへの提出には両方のURLが必須**。GitHub Pages で無料でまかなえる。

1. GitHubにリポジトリを作り、`docs/privacy.html` を置く
2. リポジトリの Settings → Pages で公開する
3. `https://<ユーザー名>.github.io/<リポジトリ名>/privacy.html` がプライバシーポリシーURLになる
4. サポートURLは、連絡先を書いた簡単なページで足りる

連絡先は `blockio.support@gmail.com` を記入済み。そのまま公開してよい。

## 2. このPCの準備

```bash
# Expo のアカウントを作る（無料）
npm install -g eas-cli
eas login          # アカウントが無ければ https://expo.dev/signup で作る
eas whoami         # ログインできているか確認
```

プロジェクト側は設定済み（`eas.json` / `app.json` が入っている）。

### バンドルIDを決める

`app.json` の `ios.bundleIdentifier` は **`com.seigou.blockio` で確定**。

App Store上で世界で一意であればよく、実在するドメインに合わせる必要はない。
**一度公開すると変更できない**ので、ここを書き換えないこと。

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
   - GitHub Pages で `/docs` を公開する（連絡先は記入済み）
   - サポートURL: `https://<ユーザー名>.github.io/<リポジトリ名>/`
   - プライバシーポリシーURL: 同上 + `/privacy.html`

4. **App Privacy** → 「データを収集しません」を選ぶ（1問で終わる）

5. **年齢制限** → 全項目「なし」→ 4+

6. **「Appの審査に関する情報」** → `docs/app-store-listing.md` の文面を貼る
   （このアプリが対戦ゲームであることを審査担当者に伝えるため。**省略しないこと**）

7. **配信地域から EU27カ国を外す**
   「価格および配信状況」→「配信地域」で、EU加盟27カ国のチェックを外す。
   v1.1で広告を入れると、EUでは住所と電話番号が公開されるため。
   **v1.0の時点から外しておく**（あとから停止すると既存のEUユーザーが
   アップデートできなくなる）。詳細は `docs/app-store-listing.md` の「配信地域」。
   イギリス・スイス・ノルウェーはEU加盟国ではないので外さない。

8. **トレーダーステータスを申告** → v1.0は**非トレーダー**
   EUで配信しなくても申告欄は埋める必要がある。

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

## 審査を通さずに更新する（EAS Update）

`expo-updates` を入れてあるので、**JavaScriptの変更だけなら審査なしで配信できる**。

```bash
eas update --branch production --message "手札の大きさを調整"
```

Appleが認めている根拠は、ネイティブ層が変わらないこと。

> App Store Review Guideline 3.3.2 permits executing downloaded code through Apple's own
> frameworks when it does not change the app's primary purpose or introduce features you
> did not disclose in review. **Bug fixes, copy changes, and layout tweaks are firmly inside the lines.**

| 変更内容 | OTAで配信できるか |
|---|---|
| UIの調整・レイアウト・色 | ○ |
| 文言の修正・翻訳の直し | ○ |
| CPUの強さの調整、ルールの数値 | ○ |
| バグ修正・画面の追加 | ○ |
| **ネイティブモジュールの追加（AdMob など）** | ✕ ビルドと審査が必要 |
| **権限の追加・iOS最低バージョンの変更** | ✕ ビルドと審査が必要 |
| **アプリの主目的を変える機能** | ✕ ガイドライン違反 |

`runtimeVersion` は `sdkVersion` 方式にしてある。Expo SDK を上げると
互換性が切れるので、そのときは新しいバイナリのビルドと審査が必要になる。

### 最初のビルドの前にやること

`eas build` か `eas update:configure` を初めて実行すると、
EAS のプロジェクトが作られて `app.json` に配信先のURLと
プロジェクトIDが書き込まれる。**それまでOTA配信は動かない**（設定だけ入れてある状態）。

### 審査なしで変えられるストア情報

**プロモーションテキスト（170字）だけは、審査もバイナリも不要で即時反映される。**

> Promotional text can be edited directly in App Store Connect and goes live immediately
> — no new build, no App Review cycle.

アプリ名・サブタイトル・キーワード・説明文・スクリーンショットは、
いずれも新しいバージョンの提出＝審査が必要。
**変わりうる情報はプロモーションテキストに寄せておく。**

---

## v1.1：広告を入れるとき

v1.0はあえて広告なしで出す。理由は
「完成・検証済みの構成のまま、いちばん単純な審査に通す」ため。
リジェクトされたときに原因を切り分けやすく、
ダウンロード数を見てから収益化の是非を判断できる。

### 追加で必要になること

| 項目 | 内容 |
|---|---|
| ネイティブモジュール | `react-native-google-mobile-ads` / `expo-build-properties` / （ATTを使うなら）`expo-tracking-transparency` |
| **プライバシーポリシーの全面書き直し** | 現在の `docs/privacy.html` は「通信しない・収集しない」と書いてある。広告を入れるとこの内容は**虚偽になる** |
| App Privacy の再申告 | 「収集しません」の1問では終わらなくなる |
| ATT（追跡許可ダイアログ） | パーソナライズ広告（IDFA利用）なら必須 |
| UMP同意フロー | EEA向けには非パーソナライズでも必要 |
| 年齢制限まわり | 4+ のままにするなら AdMob 側で `maxAdContentRating` を設定する |
| ストア説明文の修正 | 「広告なし」「機内モードでも遊べます」の記述を直す |

> Appleの規定: "Your label must reflect **all data collection that happens from your app binary,
> including data collected by SDKs you did not write**."
>
> AdMobは端末識別子・IPアドレス・広告接触データを収集するので、申告が必要になる。

**ATTを避けたい場合は、非パーソナライズ広告のみにすればIDFAを使わずに済む。**
収益は落ちるが、審査で見られる面は小さくなる。

### 配信地域

広告収入があるとDSA上のトレーダーに該当し、EUでは住所と電話番号が公開される。
**EU27カ国は v1.0 の時点から配信対象外にしてある**（`docs/app-store-listing.md` の
「配信地域」の節）。この方針を維持するかぎり、住所は公開されない。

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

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
| 独自ドメイン | 年1,500円程度 | **必須**（組織登録・サポートURL・プライバシーポリシーURLを兼ねる）|
| EAS Build | 無料枠あり（混雑時は待ち時間が長い） | 必須 |
| D-U-N-S番号 | 0円（東京商工リサーチ経由） | 組織登録に必須 |
| 開業届 | 0円 | 組織登録に必須 |
| サーバー | 0円（v1.0は通信しないため） | 不要 |

**Macは1度も必要ない。**

---

## 1. Apple Developer Program に登録する

<https://developer.apple.com/programs/enroll/> から登録する。

### 事前に用意するもの

- 2ファクタ認証を有効にした Apple ID
- 本人確認書類（運転免許証など。個人での登録では求められることがある）
- 支払い用のクレジットカード

### 決定：組織（Organization）として登録する

**個人で登録すると本名がApp Storeの販売者名として公開される**ため、
屋号で出せる組織アカウントで登録する方針にした。

| | 個人（Individual） | 組織（Organization）← これ |
|---|---|---|
| ストアに表示される販売者名 | **自分の本名** | 屋号 |
| 必要なもの | 本人確認書類 | 開業届・屋号・D-U-N-S番号・独自ドメインのサイトとメール |
| 登録までの目安 | 即日〜数日 | 1〜2週間 |

> **個人で先に登録して後から組織へ移行するのは避ける。**
> 移行しても販売者名が本名のまま残るという報告がAppleの開発者フォーラムにある。
> 最初から組織で登録するほうが確実。
> <https://developer.apple.com/forums/thread/813734>

#### Appleの規定と実際の運用のずれ

Appleの公式規定は、個人事業主は組織登録の対象外としている。

> "If you are a sole proprietor/single-person business, you must join as an individual
> and your legal name will appear as the seller."
>
> "We don't accept DBAs, fictitious businesses, trade names, or branches."

日本の個人事業主は法人格を持たず、屋号は trade name にあたるので、
文面どおりなら対象外。ただし**開業届 + 屋号 + D-U-N-S番号で組織登録できた記録が
2026年に複数公開されている**。D-U-N-S番号の登録内容が事業体の証明として通るためとみられる。

**グレーゾーンであり、落ちる可能性は残る**ことは承知して進める。
落ちた場合は個人登録に切り替えられる（そのときは本名が出る）。

#### 手順

1. **開業届を税務署へ提出**（無料・e-Taxでも可）。ここで**屋号を決める**
2. **D-U-N-S番号を申請** — 東京商工リサーチ（D&Bの日本窓口）経由
   - 発行まで**最大5営業日**、D&BからAppleへの連携にさらに**最大2営業日**
   - 2026年の実例では、申請から組織登録完了まで約12日
3. **独自ドメインを取得し、サイトとメールを用意**（次の節）
4. D-U-N-S番号が発行されたら、組織としてApple Developer Programに登録

### 独自ドメインのサイトとメール（組織登録の必須要件）

Appleの要件は緩くない。

> "Your organization's website must be **publicly available and functional**, and its domain name
> must be associated with your organization. Links to social media webpages or websites that
> **contain minimal content** or display a message from a domain registrar won't be accepted."
>
> "Your work email address needs to be **associated with your organization's domain name**."

つまり Gmail や Yahoo メールは使えず、プライバシーポリシー1枚だけのサイトも
「中身が薄い」と見られる可能性がある。

ただしドメインは1つで4役を兼ねられるので、追加費用は年1,500円程度で済む。

```
独自ドメイン
  ├─ サイト本体      → 組織登録の「独自ドメインの実体あるサイト」要件
  ├─ privacy.html    → App Store のプライバシーポリシーURL（必須）
  ├─ support ページ  → App Store のサポートURL（必須）
  └─ ドメインのメール → 組織登録の「組織ドメインのメールアドレス」要件
```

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

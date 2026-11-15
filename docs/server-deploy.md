# サーバーを動かす手順（Google Cloud の無料枠）

ランキング・ログイン（Appleでサインイン）・フレンドとチャットは、サーバー（`../web_task_02`）が要る。
アプリは**ビルドしたときの `EXPO_PUBLIC_API_URL`** を見て、サーバーがあればこれらを出す（無ければ出さない）。
リリースしているかどうかとは関係ない。

サーバーは Express + Socket.IO + SQLite。データベースは1つのファイルなので、**消えない置き場所**と、**眠らずに動き続けるマシン**が要る。
そのため Google Cloud の**無料枠（e2-micro の VM を1台、期限なし）**で動かす。

```
iPhone のアプリ ── https://tiledown.duckdns.org ──▶ Caddy（HTTPS） ──▶ サーバー本体（Docker） ──▶ SQLite（ボリューム）
```

## 無料の範囲（2026年時点。必ず公式の「Free Tier」のページで確かめる）

- **e2-micro を1台**（vCPU 2・メモリ 1GB）。**リージョンは us-west1（オレゴン）・us-central1（アイオワ）・us-east1（サウスカロライナ）のどれか**。日本に一番近いのは **us-west1**
- **標準永続ディスク（Standard persistent disk）30GB まで**（「バランス」や「SSD」を選ぶとお金がかかる）
- 外への通信は月 1GB まで無料（このサーバーの使い方なら、ふつうは超えない）
- 外部 IP や通信量で、わずかに請求が出ることがある → **予算のアラート（例: 100円）を必ず作る**（手順2）
- 初めての人には、90日・300ドルぶんの無料トライアルのクレジットも付く（終わっても無料枠はそのまま使える）

設定とスクリプトは `../web_task_02/deploy/vm/` にある（Ubuntu の VM ならどこでも使える）。

| ファイル | 中身 |
|---|---|
| `docker-compose.yml` | サーバー本体と Caddy を動かす。データベースはボリューム `tiledown_tiledown_data` の `/data/blockio.db` |
| `Caddyfile` | `DOMAIN` を HTTPS にしてサーバーへつなぐ（証明書は自動で取って更新） |
| `.env.example` | 設定の見本。VM の上で `.env` になる（リポジトリに入れない） |
| `setup-server.sh` | VM の準備（メモリが少なければスワップ 2GB・Docker・80/443・自動更新・毎日のデータベースの控え・`.env` を作る） |
| `deploy.sh` | 手元から VM へ送って起動する。更新のときも同じものを流す |
| `add-apple-key.sh` | Appleでサインインの鍵（.p8）を VM の `.env` に入れる |

本番（`NODE_ENV=production`）では、`SESSION_SECRET` が無いとサーバーは起動しない（`setup-server.sh` が自動で作る）。

---

## 1. Google Cloud を使えるようにする（自分でやる）

1. https://console.cloud.google.com にログイン（Google アカウント）→ 無料トライアルを始める（クレジットカードの登録が要る）
2. 上の「プロジェクトを選択」→ **新しいプロジェクト**（例: `tiledown`）
3. メニュー → **Compute Engine** を開く（初回は「API を有効にする」を押す。少し待つ）

## 2. 予算のアラートを作る（勝手に課金されないように）

メニュー → **お支払い（Billing）** → **予算とアラート** → 予算を作成 → 金額 **100円**・しきい値 50% / 100% でメール。

## 3. SSH の鍵を作る（手元の WSL で）

```bash
ssh-keygen -t ed25519 -f ~/.ssh/tiledown_vm -N "" -C tiledown
cat ~/.ssh/tiledown_vm.pub     # これを次の手順で貼る（公開してよい方の鍵）
```

`-C tiledown` の `tiledown` が、VM にログインするときのユーザー名になる。

## 4. VM を作る（Google Cloud の画面で）

Compute Engine → **VM インスタンス** → **インスタンスを作成**

| 項目 | 選ぶもの |
|---|---|
| 名前 | `tiledown-server` |
| リージョン | **us-west1（オレゴン）**（ゾーンはどれでもよい） |
| マシンの構成 | 汎用 → **E2** → **e2-micro** |
| ブートディスク（「変更」） | OS **Ubuntu**・バージョン **Ubuntu 24.04 LTS（x86/64）**・ディスクの種類 **標準永続ディスク**・サイズ **30GB** |
| ファイアウォール | **HTTP トラフィックを許可**・**HTTPS トラフィックを許可** の両方にチェック |
| セキュリティ → SSH 鍵を管理 | **項目を追加** → 手順3の `.pub` の中身を貼る（ユーザー名 `tiledown` と出る） |

**作成** → 一覧の **外部 IP** を控える（例: `34.12.34.56`）。

### 外部 IP を固定する（おすすめ）

VPC ネットワーク → **IP アドレス** → その外部 IP の「…」→ **静的 IP アドレスに昇格**。
VM を止めて動かし直しても IP が変わらなくなる（使っている間は無料枠の扱いになるかを、請求の画面で確かめる）。

## 5. サーバーの名前を取る（DuckDNS・無料）

1. https://www.duckdns.org に GitHub などでログイン
2. 好きな名前（例: `tiledown`）で **add domain** → `tiledown.duckdns.org` ができる
3. **current ip** に VM の外部 IP を入れて **update ip**

## 6. サーバーを送って起動する（手元の WSL で）

```bash
cd ../web_task_02
deploy/vm/deploy.sh tiledown@34.12.34.56 ~/.ssh/tiledown_vm tiledown.duckdns.org
```

初回はスワップと Docker を入れて、サーバーのイメージを作るので数分〜10分かかる（e2-micro は遅い）。終わったら:

```bash
curl https://tiledown.duckdns.org/api/ranking
# → {"top":[],"me":null,"players":0} が返れば OK（証明書を取るまで、最初の数十秒はつながらないことがある）
```

サーバーのコードを直したときは、同じ `deploy.sh` を流し直せば更新される（3つ目の名前は省いてよい）。

## 7. Appleでサインインの鍵を入れる

Apple は、アカウントを削除したときに「Appleでサインイン」の連携も取り消す（revoke）ことを求めている。

1. https://developer.apple.com/account → Certificates, IDs & Profiles → **Keys** → ＋
2. 名前を付け、**Sign in with Apple** にチェック → Configure で App ID（`com.seigou.blockio`）を選ぶ → 作る
3. **.p8 ファイルは1度だけダウンロードできる**ので保存する。**Key ID** を控える
4. Membership のページで **Team ID** を控える
5. VM に入れる（鍵の中身はチャットに貼らないこと）:

```bash
deploy/vm/add-apple-key.sh tiledown@34.12.34.56 ~/.ssh/tiledown_vm ~/Downloads/AuthKey_XXXXXXXXXX.p8 （Team ID） （Key ID）
```

## 8. アプリにサーバーの場所を入れてビルドする

```bash
cd ios_app_01_blockio
eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://tiledown.duckdns.org --visibility plaintext
eas env:create --environment preview    --name EXPO_PUBLIC_API_URL --value https://tiledown.duckdns.org --visibility plaintext

# まず試しのビルドで、ログイン・ランキング・フレンドを確かめる
eas build -p ios --profile preview
```

Expo Go では「Appleでサインイン」の相手が Expo Go になるので、公開サーバーではログインできない。確かめるのは preview のビルドで。

## 9. 公開する前にそろえること（App Store）

`docs/submission-runbook.md` の「v1.1：ログインを足すとき」に詳しく書いてある。要点:

- **プライバシーポリシー**（`docs/privacy.html`）を書き直す。今の「収集しない・通信しない」は虚偽になる。サーバーが米国にあることも書く
- **App Privacy** の回答を変える（ユーザーID・ニックネーム・チャット・ゲームの成績を、機能のため・ユーザーに紐づけて）
- **通報を24時間以内に見る体制**（ガイドライン1.2）。毎日、下の「通報を見る」を流す
- **年齢区分**の質問で「ユーザー生成コンテンツ」「チャット」に「はい」
- 審査のメモに、ログインしなくても遊べること・通報とブロックの場所を書く

## 困ったとき

```bash
SSH="ssh -i ~/.ssh/tiledown_vm tiledown@34.12.34.56"
$SSH "cd tiledown-server/deploy/vm && sudo docker compose logs --tail 100 app"     # サーバーのログ
$SSH "cd tiledown-server/deploy/vm && sudo docker compose logs --tail 50 caddy"    # HTTPS（証明書）のログ
$SSH "cd tiledown-server/deploy/vm && sudo docker compose exec app node tools/app-reports.js"   # 通報を見る
scp -i ~/.ssh/tiledown_vm tiledown@34.12.34.56:/var/backups/tiledown/blockio-$(date +%Y%m%d).db .  # 今日の控えを手元へ
```

| こと | 見るところ |
|---|---|
| `https://…` が開かない | VM の「HTTP/HTTPS を許可」・DuckDNS の IP・caddy のログ |
| SSH でつながらない | ユーザー名（鍵の `-C` の名前）・外部 IP・鍵のファイル |
| サーバーが起動しない | app のログに `SESSION_SECRET が設定されていません` → VM の `deploy/vm/.env` |
| 請求が来た | 予算のアラート・ディスクの種類（標準か）・リージョン（米国の3つか）・マシン（e2-micro か） |

---

### 別の方法

- **Oracle Cloud Always Free**：同じ `deploy/vm/` のスクリプトで動く（VM の Security List で 80/443 を開ける）
- **Fly.io（月 2〜5 ドル）**：`../web_task_02` の `Dockerfile` と `fly.toml` で動く（`fly apps create` → `fly volumes create tiledown_data --region nrt --size 1` → `fly secrets set SESSION_SECRET=…` → `fly deploy`）

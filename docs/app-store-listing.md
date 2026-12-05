# App Store Connect 入力内容

App Store Connect の各欄にそのまま貼れる形でまとめてある。
文字数はApple側の上限に収まるよう数えてある（全角も1文字として数える方式）。

`<<...>>` は自分で埋める必要があるところ。

---

## 基本情報

| 欄 | 入力する内容 |
|---|---|
| App名（30字以内） | `Tiledown` |
| サブタイトル（30字以内） | `1つの盤面を奪い合う対戦パズル` （15字） |
| バンドルID | `com.seigou.blockio` |
| SKU | `blockio-ios-001` |
| プライマリ言語 | 日本語 |
| カテゴリ（主） | ゲーム → パズル |
| カテゴリ（副） | ゲーム → ボード |
| 価格 | 無料 |
| App内課金 | なし |
| 年齢制限 | 4+ |
| 配信地域 | **EU27カ国を除外**（理由は下記「配信地域」の節）|

### 重要：カテゴリ選択の理由

副カテゴリに**「ボード」を選ぶ**こと。「パズル」単独だと、審査側から
ひとり用ブロックパズルの類似アプリとして見られやすい。
このアプリの中身は「盤面を共有する対戦ゲーム」なので、
ボードゲームに寄せたほうが実態に合っていて、かつガイドライン4.3(b)の
「既存アプリと区別がつかない」という指摘を受けにくい。

---

## プロモーションテキスト（170字以内・審査なしで後から変更できる）

```
盤面はひとつ。相手が置いたブロックが、そのままあなたの邪魔になります。
自分が置けなくなった時点で負け。消して稼ぐか、埋めて詰ませるか。
CPUと対戦できます。通信なし・広告なしでどこでも遊べます。
```
（約120字）

---

## 説明文（4000字以内）

```
Tiledown は、ひとつの盤面を相手と奪い合うブロックパズルです。

■ ふつうのブロックパズルとの違い

盤面は8×8のひとつだけ。それを対戦相手と共有します。
あなたが置いたブロックは青緑、相手のブロックは桃色で盤面に残り続けます。
つまり、相手が置いた形がそのままあなたの置き場所を削っていきます。

負ける条件はひとつだけ。「配られた手札をどこにも置けなくなったとき」です。
相手を先に詰ませたほうが勝ちます。

■ 消すか、詰ませるか

縦か横にブロックが5つ以上並ぶと、色に関係なく消えます。
ただし、消すと盤面が空きます。そしてその空きは、次に置く相手も使えます。

自分が楽になる手は、相手も楽にしてしまう。
逆に、盤面をわざと埋めて隙間を細かく散らせば、相手は大きなピースを置けなくなります。
けれど埋めすぎれば、次の自分のターンで自分が置けなくなります。

この「消したいのに消したくない」というせめぎ合いが、このゲームの中心です。

■ CPU対戦

CPUは盤面を見て、こちらが置きにくい形を作ってきます。

■ ひとりで

毎日変わる「今日の1問」、相手の手札を置けなくする「詰ませ問題」、盤面を空にする「盤面おそうじ」、
下からブロックがせり上がる「サバイバル」、3分でいくつ消せるかの「3分チャレンジ」。

■ そのほか

・通信は一切しません。機内モードでも遊べます
・広告なし、App内課金なし
・アカウント登録なし。起動してすぐ遊べます
・日本語と英語に対応
・24種類のピース形（1マスから4マス、四角・カギ形・T字・L字・S/Z）

■ ルールのまとめ

1. 8×8の盤面を相手と共有します
2. ターンが来たら、配られた3枚をすべて盤面に置きます
3. 縦か横に5つ以上並ぶと消えます
4. 持ち時間は1人3分。チェスと同じで、自分のターンの間だけ減ります。0になったら負けです
5. 手札をどこにも置けなくなった人が負けです
```
（約900字）

---

## キーワード（100字以内・カンマ区切り・スペースなし）

```
対戦パズル,ブロックパズル,ブロック,パズル,詰み,頭脳,思考,ボードゲーム,2人対戦,CPU対戦,オフライン,無料
```
（66字）

**入れてはいけない語**: 他社アプリ名（とくに競合タイトル名）は
ガイドライン5.2.1と商標の問題になるので絶対に入れない。

---

## 英語ローカライズ（English）

アプリが日英対応になったので、App Store Connect の「Appローカリゼーション」で
**English (U.S.) を追加する**。日本語が主言語、英語が追加言語。

追加しないと英語圏の検索に出ず、説明文も日本語のまま表示される。

### 基本情報（English）

| 欄 | 入力する内容 |
|---|---|
| App Name（30字以内） | `Tiledown` |
| Subtitle（30字以内） | `Two players, one shared board` （29字） |

### Promotional Text（170字以内）

```
One board, shared. Every block your opponent drops eats into the space you have left.
Run out of places to play and you lose. Play the CPU. No ads, offline.
```

### Description（4000字以内）

```
Tiledown is a block puzzle you play against someone else — on the same board.

WHAT MAKES IT DIFFERENT

There is one 8x8 board, and you share it. Your blocks stay teal, your opponent's stay pink,
and both sit there for the rest of the match. Every piece they place eats into the space you
have left.

There is only one way to lose: you are dealt three pieces and none of them fit anywhere.
You win by leaving your opponent a board they cannot play on.

CLEAR, OR TRAP THEM

Fill a row or a column and it clears. But clearing opens the board up — and that space is
there for your opponent too, because they play next.

The move that saves you saves them. Fill the board instead, scatter the gaps small enough
that nothing large fits, and your opponent is the one who runs out. Fill too much and you
are the one with nowhere to go on your next turn.

That is the whole game: do you clear, or do you squeeze?

A CPU OPPONENT

The CPU reads the board and plays to leave you shapes that are hard to place.

PRACTICE ALONE

No clock, no opponent. Keep placing until you run out of moves. Good for learning the
piece shapes (in this mode only, a full row or column of 8 clears).

ALSO

- No network connection at all. Works in airplane mode
- No ads, no in-app purchases
- No account, no sign-up. Open it and play
- Japanese and English
- Twenty-four piece shapes, from single squares to four-square lines, squares, corners,
  T, L, S and Z

THE RULES

1. You share one 8x8 board with your opponent
2. On your turn, place all three pieces you are dealt
3. Five or more blocks in a row, across or down, clear
4. Each player has 3 minutes in total, and your clock only runs on your turn, as in chess. Run out and you lose
5. If none of your pieces fit anywhere, you lose
```

### Keywords（100字以内・カンマ区切り・スペースなし）

```
block puzzle,versus,2 player,brain,strategy,board game,offline,vs cpu,tactics,blocks,grid,duel
```
（94字）

### What's New（English）

```
First release.

- Play against the CPU
- Solo modes: daily puzzle, trap puzzles, board cleanup, rising survival and a 3-minute challenge
- No network, no ads, no account
```

### 「Appの審査に関する情報」は英語で書く

審査担当者は英語圏にいることが多い。日本語の文面とあわせて、
**英語でも同じ内容を書いておく**ほうが確実に読まれる。

```
This app requires no login and works immediately on launch.
It makes no network connections, so no connectivity is needed to review it.

WHAT WE'D LIKE YOU TO NOTICE

The core of this app is the CPU match mode. Both players share a single 9x9 board,
and the blocks each side places remain on that same board. A player loses when none
of the three pieces they are dealt can be placed anywhere.

Unlike a conventional single-player block puzzle, there is no score. The win condition
is making your opponent unable to move. Because the board is shared, clearing a
line opens up space for your opponent as well, which is the central trade-off.

The rules are explained under "Tutorial" on the home screen.
```

---

## URL

| 欄 | 入力する内容 |
|---|---|
| サポートURL（必須） | `https://<<GitHubユーザー名>>.github.io/<<リポジトリ名>>/` |
| プライバシーポリシーURL（必須） | `https://<<同上>>/privacy.html` |
| マーケティングURL（任意） | 空欄でよい |

個人登録では独自ドメインは不要。**GitHub Pages に `docs/` を公開すれば両方まかなえる。**

| ファイル | 用途 |
|---|---|
| `docs/index.html` | サポートURL。アプリの紹介・遊び方・問い合わせ先（日英） |
| `docs/privacy.html` | プライバシーポリシーURL（日英） |

### 公開の手順

1. GitHubにリポジトリを作り、このプロジェクトを push する
2. Settings → Pages → Source を「Deploy from a branch」、ブランチを `main`、
   フォルダを **`/docs`** にする
3. 数分後に `https://<ユーザー名>.github.io/<リポジトリ名>/` で見られるようになる

連絡先は `blockio.support@gmail.com` を記入済み（両ファイルともリンクになっている）。
**このアドレスの受信を実際に確認できる状態にしておくこと。**
審査でサポートURLは開かれるし、公開後は不具合報告がここに届く。

---

## App Privacy（プライバシー質問）の回答

これは v1.0（通信なし）の場合の回答。

| 質問 | 回答 |
|---|---|
| このAppはデータを収集しますか？ | **いいえ（No, we do not collect data from this app）** |

これ1問で終わる。以降の詳細な質問は出てこない。
端末内に戦績を保存しているが、外部に送信しないため
Appleの定義では「収集」にあたらない。

> オンライン対戦を追加したら回答が変わる。
> アカウント（ユーザー名）とプレイ記録が「収集」になり、
> あわせてアプリ内アカウント削除機能が必須になる（ガイドライン5.1.1(v)）。

---

## 年齢制限（Age Rating）の回答

全項目「なし / None」で 4+ になる。

| 質問 | 回答 |
|---|---|
| 暴力表現（漫画/現実的） | なし |
| 性的表現・ヌード | なし |
| 冒涜的表現・下品なユーモア | なし |
| アルコール・タバコ・薬物 | なし |
| ホラー・恐怖的表現 | なし |
| ギャンブル | なし |
| コンテスト | なし |
| 医療・治療情報 | なし |
| 制限のないWebアクセス | なし |
| ユーザー生成コンテンツ | なし |

---

## 輸出コンプライアンス

`app.json` に `ITSAppUsesNonExemptEncryption: false` を設定済み。
通信を一切しないため、暗号化の申告は不要。
App Store Connect で追加の質問は出ない。

---

## 配信地域（EU27カ国を除外する）

App Store Connect の「価格および配信状況」→「配信地域」で、**EU加盟27カ国のチェックを外す**。

### 理由

v1.1で広告を入れる予定があるため。広告収入があるとEUのデジタルサービス法（DSA）上
**トレーダー**に該当し、Appleは製品ページに**住所と電話番号を公開する義務**を負う。
**個人アカウントで登録しているので、それは自宅住所と個人の電話番号になる。**

販売者名として本名が出ることは了承済みだが、住所と電話番号は別の判断。
この配信地域の設定が、それを切り分けている唯一の手段なので**外さないこと**。

> "Apple will publish this information on your App Store product page
> **when your app is distributed in any of the 27 territories of the EU**."

公開の条件は**配信地域**なので、EUで配信しなければ公開されない。
Appleに住所を渡すこと自体は非公開（支払い情報と同じ扱い）。

### v1.0の時点から外すこと

v1.0は広告がないので、EUで配信しても住所は公開されない。
それでも**最初から外す**。あとからEU配信を停止すると、すでに
インストールしたEUのユーザーがアップデートも再ダウンロードもできなくなるため。
最初から出さなければ誰も困らない。

### 損失について

UIが日本語のみなので、EU市場の実質的な損失はほとんどない。
あとで方針を変えてEUを足すことは（住所公開を受け入れれば）いつでもできる。
**危険な方向に不可逆ではない**ので、迷ったら外しておくほうが安全。

### 混同しやすい地域

- **イギリス・スイス・ノルウェー・アイスランドはEU加盟国ではない**ので、外す必要はない
- 外すのはEU加盟27カ国

---

## トレーダーステータスの申告

**EUで配信しなくても、申告そのものは必須。**

> "Even if you don't distribute apps in the EU, you'll still need to declare a trader status."

| バージョン | 申告内容 |
|---|---|
| v1.0（広告なし・課金なし） | **非トレーダー**。収益化していないため |
| v1.1（広告あり） | **トレーダー**。広告収入は「trade, business, craft or profession」にあたる |

2025年2月18日以降、申告していないアプリはEUストアから削除される運用になっている。
EUを外していても App Store Connect 上で申告欄は埋める。

---

## スクリーンショット

必要なのは **6.9インチiPhone用の1セットだけ**（2〜10枚）。
以前のように複数サイズを用意する必要はなく、Appleが小さい機種向けに自動で縮小する。
`supportsTablet: false` にしてあるので、**iPad用は不要**。

### いまの素材（store-media/）

8×8・Tiledown の画面で撮り直したもの。`tools/store-media/`（README あり）が、アプリを Web 向けに書き出して
ヘッドレス Chrome で CPU 戦を本当に打ち、撮影・録画する。Mac も実機も要らない。

| | 場所 | 寸法 |
|---|---|---|
| 6.9インチ（必須） | `store-media/screenshots/<ja・en>/<見た目>/69/01〜08.png` | 1320×2868 |
| 6.5インチ（求められたときだけ） | `store-media/screenshots/<ja・en>/<見た目>/65/01〜08.png` | 1284×2778 |
| App Preview | `store-media/preview/app-preview-<ja・en>.mp4` | 886×1920・30fps・30秒以内 |

見た目は3種類（`plain` 画面そのまま・`light` 明るい地に見出し・`dark` 暗い地に見出し）。使うものを1つ選んで上げる。
日本語のページには `ja`、英語のページには `en` を上げる。

| # | 画面 | 見出し（ja / en） |
|---|---|---|
| 1 | 自分の番・ドラッグ中（置くと消えるブロックが光る） | ひとつの盤面を ふたりで奪い合う / Two players. One shared board. |
| 2 | ドラッグ中（両方の色が混ざった5つ並びが光る） | 縦か横に5つ並べば消える 色は関係なし / Line up 5 in a row to clear. Any color counts. |
| 3 | 相手が置けなくなった瞬間 | 相手の置き場所を なくせば勝ち / Leave your rival nowhere to move |
| 4 | 結果（WIN） | 1局3分の 真剣勝負 / 3-minute matches, chess-clock style |
| 5 | レートが上がる画面 | 勝ってレートを上げ ランクを目指せ / Win to raise your rating and climb the ranks |
| 6 | VS の画面 | すぐに対戦 相手の強さはレートに合わせて / Jump right in. The CPU matches your rating |
| 7 | ひとりで遊ぶモードの一覧 | ひとりでも 毎日の1問・詰ませ問題・サバイバル / Solo modes: daily puzzle, traps, survival |
| 8 | ホーム | ランクも、連続プレイも ひと目でわかる / Your rank and streak, at a glance |

**1枚目が検索結果に出る（1〜3枚目が並ぶ）。** 盤面に青緑と桃色が混ざった対戦の画面を先頭にしている。
4.3(b)（既存パズルと区別がつかない）への反論材料が一目で伝わるかどうかに直結する。

見出しの文言は `tools/store-media/picks.json`。直したら `tools/store-media/make.sh compose`（撮り直し不要）。

### App Preview（動画）

ホーム → モード選択 → VS → ラインが消える自分の番 → 相手の番（2倍速）→ 相手が詰む → WIN → レート。
音は入れていない（無音のステレオ音声トラックだけ入れてある）。H.264 High・AAC・30fps。
App Preview はアプリの画面を録ったものに限られる（作り物の画面は不可）ので、見出しや字幕は入れていない。

### 以前の素材（docs/screenshots/・docs/screenshots-65/・screenshots-src/）

9×9 の盤面・block.io の頃に実機で撮ったもの。今の画面と違うので使わない。

## 「Appの審査に関する情報」欄

審査担当者に読まれる欄。ここの書き方でリジェクトを避けられることがある。

```
このアプリはログイン不要で、起動してすぐ遊べます。
通信は一切行わないため、ネットワーク環境は不要です。

【ご確認いただきたい点】
本アプリの中心はCPUとの対戦モードです。9×9の盤面を対戦相手と共有し、
互いが置いたブロックが同じ盤面に残ります。配られた手札をどこにも
置けなくなったプレイヤーが負けになります。

一般的なひとり用ブロックパズルとは異なりスコアは無く、
「相手を先に詰ませる」ことが勝利条件です。盤面を共有しているため、
ラインを消して盤面を空けると相手も有利になる、という駆け引きがあります。

ホーム画面の「遊び方」に遊び方を記載していますので、あわせてご確認ください。
```

---

## バージョン情報（What's New）

初回リリースなので次のとおり。

```
Tiledown 初回リリースです。

・CPU対戦
・ひとりで遊ぶモード（今日の1問・詰ませ問題・盤面おそうじ・サバイバル・3分チャレンジ）
・通信なし・広告なし・アカウント登録なし
```

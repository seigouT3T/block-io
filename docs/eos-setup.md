# EOS（Epic Online Services）で対戦を動かすまで

「プレイ」を押す → 相手を20秒探す → 見つからなければボット対戦、の流れを実機で動かすための手順。

コードはそろっているが、**EOS の SDK 本体と認証情報が無いと動かない**（その間は今までどおり、
「プレイ」でそのまま CPU 対戦になる）。また、この環境（WSL2）ではネイティブ部分をビルドできないので、
**最初の EAS ビルドでコンパイルエラーが出る可能性がある**。出たらログを貼ってもらえれば直す。

## しくみ（どこに何があるか）

| 場所 | 役割 |
|---|---|
| `src/online/matchmaker.ts` | 20秒探す。EOS のロビー（2人部屋）を待ち合わせ場所にする |
| `src/online/session.ts` | 対局中の送受信と切断の検出（2秒ごとの ping、12秒届かなければ切断） |
| `src/online/protocol.ts` | 送り合うメッセージ。盤面は送らず「どの手札をどこに置いたか」だけ |
| `src/online/mirror.ts` | 参加した側（エンジン上の席1）にも「自分は青緑」と見せる |
| `src/screens/MatchingScreen.tsx` | 探している画面と、「ボットと対戦します」の案内 |
| `modules/eos/` | EOS のネイティブモジュール（Objective-C で SDK を包み、Swift で JS に出す） |
| `plugins/withEos.js` + `app.config.js` | 環境変数の認証情報を Info.plist に書く |

サーバーは持たない。2人とも同じ種（seed）からエンジンを動かし、手だけを P2P で送り合う。
P2P は EOS のリレーに固定している（対戦相手に IP アドレスを見せないため）。

## 1. Epic の開発者ポータルで用意する

<https://dev.epicgames.com/portal> にログインし、次を作る。画面の名前は変わることがあるので、
見当たらなければ近い項目を探す。

1. **プロダクトを作る**（Product）。Product ID・Sandbox ID・Deployment ID が発行される
2. **クライアントを作る**（Product Settings → Clients）
   - クライアントポリシーは、**Connect・Lobbies・P2P を使える**ものを選ぶ
     （プリセットの「Peer2Peer」が近い。サーバー用の強い権限を持つポリシーは選ばない。値がアプリに埋め込まれるため）
   - Client ID と Client Secret が発行される
3. ログインは **Device ID**（端末ID）を使う。利用者にアカウント登録はさせない
4. **SDK をダウンロード**する（iOS 用 C SDK）

## 2. SDK を置く

ダウンロードした SDK の中から iOS 用のフレームワークを、次のどちらかの形で置く。

```
modules/eos/ios/EOSSDK/EOSSDK.framework      ← SDK/Bin/IOS/EOSSDK.framework をそのまま
modules/eos/ios/EOSSDK/EOSSDK.xcframework    ← xcframework で配られている場合
```

- このフォルダは `.gitignore` 済み（SDK を公開リポジトリに載せないため）
- EAS Build へは `.easignore` 経由で送られる（`.easignore` があると EAS は `.gitignore` を見ない）
- 置いていなければ、`pod install` で警告が出て **SDK なしでビルドされる**（失敗はしない）
- v1.19.2.1 で確認済み。**xcframework を置く**（`SDK/Bin/IOS/EOSSDK.xcframework` をそのままコピー）。
  中身は実機用（arm64）だけでシミュレータ用が無いので、シミュレータ向けビルドはできない
  （`eas.json` の development も `simulator: false`）
- `EOSBridge.m` は v1.19.2.1 のヘッダに対して構文チェック済み（Linux の clang で、
  Foundation は代わりの最小ヘッダを使ったもの）。Swift 側と実際のリンクは EAS ビルドで初めて確かめる

## 3. 認証情報を EAS に登録する

```bash
eas env:set --environment development --name EOS_PRODUCT_ID    --value <Product ID>    --visibility plaintext
eas env:set --environment development --name EOS_SANDBOX_ID    --value <Sandbox ID>    --visibility plaintext
eas env:set --environment development --name EOS_DEPLOYMENT_ID --value <Deployment ID> --visibility plaintext
eas env:set --environment development --name EOS_CLIENT_ID     --value <Client ID>     --visibility plaintext
eas env:set --environment development --name EOS_CLIENT_SECRET --value <Client Secret> --visibility sensitive
```

preview・production で使うときは `--environment` を変えて同じものを登録する。
1つでも欠けると、そのビルドはオンライン対戦なしになる。

## 4. 開発ビルドを作って実機に入れる

EOS はネイティブモジュールなので **Expo Go では動かない**。開発ビルド（development client）を作る。

```bash
eas build --profile development --platform ios
```

できたビルドを iPhone に入れたあとは、今までどおり `npm run start:tunnel` で JS を差し替えながら作業できる
（開いたビルドが開発サーバーにつなぐ）。

対戦の確認には **端末が2台**要る（同じ端末どうしはマッチしない）。
1台だけなら、20秒待って「ボットと対戦します」が出ることを確かめられる。

## 5. ストアに出す前に（v1.0 からの変化）

`docs/submission-runbook.md` の「v1.1：EOSで対戦を足すとき」を読む。
v1.0 は「通信しない・収集しない」で申告しているので、**そのまま出すとプライバシーポリシーと申告が事実と食い違う**。
EOS の SDK 自体のプライバシーマニフェスト（`PrivacyInfo.xcprivacy`）は、ユーザーID・ゲームプレイの内容・
パフォーマンスデータ・製品の操作などを「収集する」と宣言している。App Store のプライバシー表示もこれに合わせる。

## 既知の制限

- 20秒が過ぎる直前に部屋へ入れた場合は、相手から返事が来るまで最大5秒延びる
  （片方だけが対局を始めてしまうのを防ぐため）
- 相手がアプリを閉じた・電波が切れた場合は、12秒後に相手の切断負けになる
- アプリを裏に回すと iOS が通信を止めるので、対局中に裏へ回すと切断扱いになる
- 「もう一度」はマッチングからやり直す（同じ相手との再戦は無い）

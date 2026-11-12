/**
 * 出す機能の切り替え。
 *
 * 作ってあるが、まだ出せない機能をここで止める。
 * 動かないボタンや「準備中」の表示を置くと、App Store の審査で
 * ガイドライン2.1（動作しない機能）に触れるため、
 * 使えないものは**グレーアウトではなく、項目ごと出さない**。
 */
export const FEATURES = {
  /**
   * ランキング（サーバーが要る）。
   *
   * サーバー（../web_task_02 の Express + Socket.IO）を恒久ホスティングし、
   * トークン認証とアカウント削除機能を足してから true にする。
   * 詳細は docs/submission-runbook.md の「v1.1：オンライン対戦を足すとき」。
   *
   * ランキングはホームのボタンの左に出す（src/ui/RankingPanel.tsx）。このフラグではなく、
   * サーバーの場所（EXPO_PUBLIC_API_URL）を入れてビルドしたかで出し分ける（useRanking）。
   * 今はこのフラグで止めているものは無い
   */
  online: false,

  /*
   * ログイン（Appleでサインイン）とプロフィールは、ここではなく
   * ビルド時の EXPO_PUBLIC_API_URL の有無で出し分ける（src/account/api.ts の API_URL）。
   * サーバーの場所が無いビルドでは、ホームのプロフィール欄ごと出ない。
   */

  /**
   * EOS（Epic Online Services）でのオンライン対戦。「プレイ」→ ランクマッチ・フリーマッチは相手を20秒探し、
   * 見つからなければボット対戦にする。フレンドマッチは4桁の番号で友だちと対戦する。
   *
   * true でも、EOS が使えないビルドではフレンドマッチを出さず、ランクマッチ・フリーマッチはそのまま CPU対戦になる:
   *   ・Expo Go（ネイティブモジュール modules/eos が入っていない）
   *   ・EOS の認証情報（環境変数 EOS_*）を入れずにビルドしたもの
   * 判定は src/online/eosTransport.ts の getOnlineTransport()。
   *
   * 上の online（ランキング。サーバーが要る）とは別物。
   * 公開ビルドで使う前に、プライバシーポリシーと App Privacy の申告を直すこと
   * （docs/submission-runbook.md「v1.1：EOSで対戦を足すとき」）。
   */
  quickMatch: true,

  /**
   * 画面下の広告枠。
   *
   * false の間は枠ごと出さない（高さも取らない）。
   * v1.1で AdMob を入れるときに true にし、AdSlot の中身を差し替える。
   */
  ads: false,
} as const;

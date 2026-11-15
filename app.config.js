/**
 * app.json に、ビルド時の環境変数から作る設定を足す。
 *
 * EOS（Epic Online Services）の認証情報はリポジトリに入れず、環境変数で渡す。
 *   ローカル:  .env.local に書く（.gitignore 済み）
 *   EAS Build: `eas env:set` で登録する（docs/eos-setup.md）
 *
 * 入れなければ、オンライン対戦なしのビルドになる（今までと同じ動き）。
 */
module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    // Game Center（全世界のランキング）を使えるようにする
    './plugins/withGameCenter',
    [
      './plugins/withEos',
      {
        productId: process.env.EOS_PRODUCT_ID,
        sandboxId: process.env.EOS_SANDBOX_ID,
        deploymentId: process.env.EOS_DEPLOYMENT_ID,
        clientId: process.env.EOS_CLIENT_ID,
        clientSecret: process.env.EOS_CLIENT_SECRET,
      },
    ],
  ],
});

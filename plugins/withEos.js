/**
 * EOS（Epic Online Services）の認証情報を、iOS の Info.plist に書き込む。
 * modules/eos/ios/EOSBridge.m がここから読む。
 *
 * 値は app.config.js が環境変数（EOS_PRODUCT_ID など）から渡す。
 * 1つでも欠けていれば何も書かない。そのビルドではオンライン対戦が出ない
 * （EOSBridge の isConfigured が NO になり、「プレイ」でそのまま CPU 対戦になる）。
 *
 * ClientSecret はアプリに埋め込まれる。EOS の「GameClient」用のクライアントポリシーは
 * アプリに入れて配る前提のもの（サーバー用の権限を持たせたクライアントの値は入れないこと）。
 */
const { withInfoPlist } = require('expo/config-plugins');

const KEYS = {
  productId: 'EOSProductId',
  sandboxId: 'EOSSandboxId',
  deploymentId: 'EOSDeploymentId',
  clientId: 'EOSClientId',
  clientSecret: 'EOSClientSecret',
};

module.exports = function withEos(config, options = {}) {
  const complete = Object.keys(KEYS).every((k) => typeof options[k] === 'string' && options[k].length > 0);
  if (!complete) return config;

  return withInfoPlist(config, (cfg) => {
    for (const [option, plistKey] of Object.entries(KEYS)) {
      cfg.modResults[plistKey] = options[option];
    }
    return cfg;
  });
};

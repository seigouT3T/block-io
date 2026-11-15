/**
 * Game Center を使えるようにする（アプリの entitlements に com.apple.developer.game-center を足す）。
 * EAS Build がこれを見て、App ID に Game Center の機能を付ける。
 * ランキングそのもの（ID: tiledown.rating）は App Store Connect で作る（docs/gamecenter-setup.md）。
 */
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = function withGameCenter(config) {
  return withEntitlementsPlist(config, (cfg) => {
    cfg.modResults['com.apple.developer.game-center'] = true;
    return cfg;
  });
};

# EOS（Epic Online Services）のネイティブモジュール。
#
# EOS の SDK 本体は Epic の開発者ポータルからしか入手できないので、リポジトリには入れていない。
# 手順は docs/eos-setup.md。次のどちらかの形で modules/eos/ios/EOSSDK/ に置く:
#
#   modules/eos/ios/EOSSDK/EOSSDK.xcframework   （新しい SDK）
#   modules/eos/ios/EOSSDK/EOSSDK.framework     （SDK の SDK/Bin/IOS/EOSSDK.framework）
#
# 置いていなければ、SDK なしでビルドする（BLOCKIO_HAS_EOS を定義しない）。
# そのときアプリはオンライン対戦を出さず、「プレイ」でそのまま CPU 対戦になる。

sdk_dir = File.join(__dir__, 'EOSSDK')
xcframework = File.join(sdk_dir, 'EOSSDK.xcframework')
framework = File.join(sdk_dir, 'EOSSDK.framework')

# EOSBridge.m は <EOSSDK/...> で読む。同梱フレームワークのフレームワーク検索パスは CocoaPods が足すので、
# ヘッダの場所をここで指定する必要はない。
# 配布されている xcframework は実機（ios-arm64）だけで、シミュレータ用が入っていない。
# そのため EAS の development プロファイルも simulator: false のままにする。
sdk_path =
  if File.directory?(xcframework) then 'EOSSDK/EOSSDK.xcframework'
  elsif File.directory?(framework) then 'EOSSDK/EOSSDK.framework'
  end
has_sdk = !sdk_path.nil?

Pod::Spec.new do |s|
  s.name           = 'Eos'
  s.version        = '0.1.0'
  s.summary        = 'Epic Online Services (Connect / Lobby / P2P) for Tiledown'
  s.description    = 'A minimal wrapper of the EOS C SDK used for quick matchmaking in Tiledown.'
  s.license        = 'MIT'
  s.author         = 'seigou'
  s.homepage       = 'https://github.com/seigouT3T'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '*.{h,m,swift}'
  s.public_header_files = 'EOSBridge.h'

  xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule',
  }

  if has_sdk
    # 動的フレームワーク。アプリへの埋め込みは CocoaPods の [CP] Embed Pods Frameworks が行う
    s.vendored_frameworks = sdk_path
    xcconfig['GCC_PREPROCESSOR_DEFINITIONS'] = '$(inherited) BLOCKIO_HAS_EOS=1'
  else
    Pod::UI.warn '[Eos] modules/eos/ios/EOSSDK に EOS SDK がありません。オンライン対戦なしでビルドします（docs/eos-setup.md）'
  end

  s.pod_target_xcconfig = xcconfig
end

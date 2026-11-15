# Game Center（GameKit）のネイティブモジュール。
# サインイン・ランキングへのスコアの送信と読み込み・Game Center のランキングの画面を開く、だけを受け持つ。
Pod::Spec.new do |s|
  s.name           = 'GameCenter'
  s.version        = '0.1.0'
  s.summary        = 'Game Center (GameKit) leaderboards for Tiledown'
  s.description    = 'A minimal wrapper of GameKit: authenticate, submit and load leaderboard scores, and show the Game Center leaderboard.'
  s.license        = 'MIT'
  s.author         = 'seigou'
  s.homepage       = 'https://github.com/seigouT3T'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'GameKit'

  s.source_files = '**/*.{h,m,swift}'
end

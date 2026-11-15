// Game Center（GameKit）を JS に出す Expo モジュール。JS 側の型は modules/gamecenter/index.ts。
//
//   authenticate()                … サインインする（まだなら、iOS のサインインの画面を出す）。結果を返す
//   submitScore(id, score)         … ランキングにスコア（レート）を送る
//   loadTop(id, count)             … 全世界の上位 count 人と、自分の順位・参加人数を読む（写真は小さな PNG を base64 で）
//   showLeaderboard(id)            … Game Center のランキングの画面を開く
//
// どれも iOS 14 以降の GameKit の API（アプリは iOS 16.4 以上）。

import ExpoModulesCore
import GameKit
import UIKit

public class GameCenterModule: Module {
  /// Game Center の画面を閉じるための受け手（画面が開いている間、持っておく）
  private var dismisser: Dismisser?

  public func definition() -> ModuleDefinition {
    Name("GameCenter")

    Function("isAuthenticated") { () -> Bool in
      GKLocalPlayer.local.isAuthenticated
    }

    AsyncFunction("authenticate") { (promise: Promise) in
      var settled = false
      let finish: (Bool, String?) -> Void = { ok, message in
        if settled { return }
        settled = true
        let player = GKLocalPlayer.local
        let signedIn = ok && player.isAuthenticated
        promise.resolve([
          "authenticated": signedIn,
          "playerId": signedIn ? player.gamePlayerID as Any : NSNull(),
          "displayName": signedIn ? player.displayName as Any : NSNull(),
          "error": message.map { $0 as Any } ?? NSNull(),
        ] as [String: Any])
      }
      DispatchQueue.main.async {
        let player = GKLocalPlayer.local
        if player.isAuthenticated { finish(true, nil); return }
        // サインインの結果は何度か呼ばれることがある（画面を出す → サインインできた、など）。最初に決まったものを返す
        player.authenticateHandler = { [weak self] viewController, error in
          if let viewController {
            // サインインの画面を出す。閉じたあと、もう一度この受け手が呼ばれる
            self?.appContext?.utilities?.currentViewController()?.present(viewController, animated: true)
            return
          }
          if let error { finish(false, error.localizedDescription); return }
          finish(GKLocalPlayer.local.isAuthenticated, nil)
        }
      }
    }

    AsyncFunction("submitScore") { (leaderboardId: String, score: Int, promise: Promise) in
      guard GKLocalPlayer.local.isAuthenticated else {
        promise.reject("ERR_GC_NOT_SIGNED_IN", "Game Center にサインインしていません")
        return
      }
      GKLeaderboard.submitScore(score, context: 0, player: GKLocalPlayer.local, leaderboardIDs: [leaderboardId]) { error in
        if let error {
          promise.reject("ERR_GC_SUBMIT", error.localizedDescription)
        } else {
          promise.resolve(nil)
        }
      }
    }

    AsyncFunction("loadTop") { (leaderboardId: String, count: Int, promise: Promise) in
      guard GKLocalPlayer.local.isAuthenticated else {
        promise.reject("ERR_GC_NOT_SIGNED_IN", "Game Center にサインインしていません")
        return
      }
      GKLeaderboard.loadLeaderboards(IDs: [leaderboardId]) { boards, error in
        guard let board = boards?.first else {
          promise.reject("ERR_GC_LOAD", error?.localizedDescription ?? "leaderboard not found")
          return
        }
        let n = max(1, min(50, count))
        board.loadEntries(for: .global, timeScope: .allTime, range: NSRange(location: 1, length: n)) { local, entries, total, error in
          if let error, entries == nil {
            promise.reject("ERR_GC_LOAD", error.localizedDescription)
            return
          }
          let list = entries ?? []
          // 写真を読む（上位の人と自分）。読めなかった人は写真なし
          var photos: [String: String] = [:]
          let lock = NSLock()
          let group = DispatchGroup()
          var players: [GKPlayer] = list.map { $0.player }
          if let local { players.append(local.player) }
          for player in players {
            group.enter()
            player.loadPhoto(for: .small) { image, _ in
              if let data = image?.pngData() {
                lock.lock()
                photos[player.gamePlayerID] = "data:image/png;base64," + data.base64EncodedString()
                lock.unlock()
              }
              group.leave()
            }
          }
          group.notify(queue: .main) {
            let toDict: (GKLeaderboard.Entry) -> [String: Any] = { entry in
              [
                "rank": entry.rank,
                "score": entry.score,
                "name": entry.player.displayName,
                "playerId": entry.player.gamePlayerID,
                "photo": photos[entry.player.gamePlayerID].map { $0 as Any } ?? NSNull(),
              ]
            }
            promise.resolve([
              "total": total,
              "me": local.map { toDict($0) as Any } ?? NSNull(),
              "entries": list.map(toDict),
            ] as [String: Any])
          }
        }
      }
    }

    AsyncFunction("showLeaderboard") { (leaderboardId: String, promise: Promise) in
      DispatchQueue.main.async { [weak self] in
        guard let self, let top = self.appContext?.utilities?.currentViewController() else {
          promise.reject("ERR_GC_UI", "画面を開けませんでした")
          return
        }
        let controller = GKGameCenterViewController(leaderboardID: leaderboardId, playerScope: .global, timeScope: .allTime)
        let dismisser = Dismisser { [weak self] in self?.dismisser = nil }
        self.dismisser = dismisser
        controller.gameCenterDelegate = dismisser
        top.present(controller, animated: true)
        promise.resolve(nil)
      }
    }
  }
}

/// Game Center の画面の「完了」で閉じる
private final class Dismisser: NSObject, GKGameCenterControllerDelegate {
  private let onDone: () -> Void
  init(onDone: @escaping () -> Void) { self.onDone = onDone }
  func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
    gameCenterViewController.dismiss(animated: true)
    onDone()
  }
}

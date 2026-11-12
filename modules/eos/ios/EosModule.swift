// EOS（Epic Online Services）を JS に出す Expo モジュール。
// 中身は EOSBridge（Objective-C）がすべて受け持ち、ここは受け渡しだけ。
// JS 側の型は modules/eos/index.ts。

import ExpoModulesCore

public class EosModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Eos")

    Events("onPacket", "onMemberJoined", "onMemberLeft")

    OnCreate {
      let bridge = EOSBridge.shared
      bridge.onPacket = { [weak self] peerId, data in
        self?.sendEvent("onPacket", ["peerId": peerId, "data": data])
      }
      bridge.onMemberJoined = { [weak self] lobbyId, userId in
        self?.sendEvent("onMemberJoined", ["lobbyId": lobbyId, "userId": userId])
      }
      bridge.onMemberLeft = { [weak self] lobbyId, userId in
        self?.sendEvent("onMemberLeft", ["lobbyId": lobbyId, "userId": userId])
      }
    }

    Function("isConfigured") { () -> Bool in
      EOSBridge.shared.isConfigured()
    }

    AsyncFunction("login") { (promise: Promise) in
      EOSBridge.shared.login { userId, error in
        if let userId {
          promise.resolve(userId)
        } else {
          promise.reject("ERR_EOS_LOGIN", error ?? "login failed")
        }
      }
    }

    AsyncFunction("searchLobbies") { (key: String, value: String, maxResults: Int, promise: Promise) in
      EOSBridge.shared.searchLobbies(key: key, value: value, maxResults: UInt32(max(1, maxResults))) { lobbies, error in
        if let lobbies {
          promise.resolve(lobbies)
        } else {
          promise.reject("ERR_EOS_SEARCH", error ?? "search failed")
        }
      }
    }

    AsyncFunction("createLobby") { (key: String, value: String, maxMembers: Int, promise: Promise) in
      EOSBridge.shared.createLobby(key: key, value: value, maxMembers: UInt32(max(2, maxMembers))) { lobbyId, error in
        if let lobbyId {
          promise.resolve(lobbyId)
        } else {
          promise.reject("ERR_EOS_CREATE", error ?? "create failed")
        }
      }
    }

    // レートの近い相手を探す（前からある searchLobbies / createLobby は、古い JS のためにそのまま残す）
    AsyncFunction("searchLobbiesInRange") { (key: String, value: String, maxResults: Int, minRating: Int, maxRating: Int, promise: Promise) in
      EOSBridge.shared.searchLobbies(key: key, value: value, maxResults: UInt32(max(1, maxResults)), minRating: Int64(minRating), maxRating: Int64(maxRating)) { lobbies, error in
        if let lobbies {
          promise.resolve(lobbies)
        } else {
          promise.reject("ERR_EOS_SEARCH", error ?? "search failed")
        }
      }
    }

    AsyncFunction("createLobbyWithRating") { (key: String, value: String, maxMembers: Int, rating: Int, promise: Promise) in
      EOSBridge.shared.createLobby(key: key, value: value, maxMembers: UInt32(max(2, maxMembers)), rating: Int64(rating)) { lobbyId, error in
        if let lobbyId {
          promise.resolve(lobbyId)
        } else {
          promise.reject("ERR_EOS_CREATE", error ?? "create failed")
        }
      }
    }

    AsyncFunction("joinLobby") { (lobbyId: String, promise: Promise) in
      EOSBridge.shared.joinLobby(lobbyId) { error in
        if let error {
          promise.reject("ERR_EOS_JOIN", error)
        } else {
          promise.resolve(nil)
        }
      }
    }

    AsyncFunction("leaveLobby") { (lobbyId: String, promise: Promise) in
      EOSBridge.shared.leaveLobby(lobbyId) { error in
        if let error {
          promise.reject("ERR_EOS_LEAVE", error)
        } else {
          promise.resolve(nil)
        }
      }
    }

    Function("send") { (peerId: String, data: String) in
      EOSBridge.shared.send(to: peerId, data: data)
    }

    Function("sendUnreliable") { (peerId: String, data: String) in
      EOSBridge.shared.sendUnreliable(to: peerId, data: data)
    }
  }
}

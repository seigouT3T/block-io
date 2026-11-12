// EOS（Epic Online Services）の C SDK を、Swift から呼べる形に包む。
//
// EOS の iOS SDK（EOSSDK.framework）には Swift 用の module map が無く、
// コールバックは「C関数ポインタ + void* ClientData」の形なので、
// Swift から直接呼ぶより Objective-C で包むほうが素直に書ける。
//
// このヘッダには EOS のヘッダを含めない（Swift 側に C の型を見せない）。
// 呼び出しはすべてメインスレッドに移してから行う。EOS は Tick を呼ぶスレッドで
// コールバックを返すので、Tick もメインスレッドで回している。

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

typedef void (^EOSBridgeStringCompletion)(NSString *_Nullable value, NSString *_Nullable error);
typedef void (^EOSBridgeLobbiesCompletion)(NSArray<NSDictionary<NSString *, NSString *> *> *_Nullable lobbies,
                                           NSString *_Nullable error);
typedef void (^EOSBridgeVoidCompletion)(NSString *_Nullable error);

@interface EOSBridge : NSObject

@property (class, nonatomic, readonly) EOSBridge *shared;

/// P2P で相手から届いた（peerId, data）
@property (nonatomic, copy, nullable) void (^onPacket)(NSString *peerId, NSString *data);
/// 自分のいるロビーに誰かが入った（lobbyId, userId）
@property (nonatomic, copy, nullable) void (^onMemberJoined)(NSString *lobbyId, NSString *userId);
/// 自分のいるロビーから誰かが抜けた（lobbyId, userId）。ロビーが閉じたときは userId が "*"
@property (nonatomic, copy, nullable) void (^onMemberLeft)(NSString *lobbyId, NSString *userId);

/// EOS の SDK が組み込まれていて、Info.plist に認証情報があるか
- (BOOL)isConfigured NS_SWIFT_NAME(isConfigured());

/// 端末IDでログインする（アカウント登録なし）。ProductUserId を返す
- (void)loginWithCompletion:(EOSBridgeStringCompletion)completion NS_SWIFT_NAME(login(completion:));

- (void)searchLobbiesWithKey:(NSString *)key
                       value:(NSString *)value
                  maxResults:(uint32_t)maxResults
                  completion:(EOSBridgeLobbiesCompletion)completion
    NS_SWIFT_NAME(searchLobbies(key:value:maxResults:completion:));

/// レートの範囲（minRating 以上 maxRating 以下）も条件にして探す。minRating < 0 ならレートは見ない
- (void)searchLobbiesWithKey:(NSString *)key
                       value:(NSString *)value
                  maxResults:(uint32_t)maxResults
                   minRating:(int64_t)minRating
                   maxRating:(int64_t)maxRating
                  completion:(EOSBridgeLobbiesCompletion)completion
    NS_SWIFT_NAME(searchLobbies(key:value:maxResults:minRating:maxRating:completion:));

- (void)createLobbyWithKey:(NSString *)key
                     value:(NSString *)value
                maxMembers:(uint32_t)maxMembers
                completion:(EOSBridgeStringCompletion)completion
    NS_SWIFT_NAME(createLobby(key:value:maxMembers:completion:));

/// レートも属性として付けた部屋を作る（rating < 0 なら付けない）
- (void)createLobbyWithKey:(NSString *)key
                     value:(NSString *)value
                maxMembers:(uint32_t)maxMembers
                    rating:(int64_t)rating
                completion:(EOSBridgeStringCompletion)completion
    NS_SWIFT_NAME(createLobby(key:value:maxMembers:rating:completion:));

- (void)joinLobby:(NSString *)lobbyId completion:(EOSBridgeVoidCompletion)completion
    NS_SWIFT_NAME(joinLobby(_:completion:));

- (void)leaveLobby:(NSString *)lobbyId completion:(EOSBridgeVoidCompletion)completion
    NS_SWIFT_NAME(leaveLobby(_:completion:));

- (void)sendTo:(NSString *)peerId data:(NSString *)data NS_SWIFT_NAME(send(to:data:));
/// 届かなくてもよい・順番も問わない送り方（ドラッグ中の位置など、新しいものだけ使うもの）。置いた手とは別の通り道（チャンネル1）
- (void)sendUnreliableTo:(NSString *)peerId data:(NSString *)data NS_SWIFT_NAME(sendUnreliable(to:data:));

@end

NS_ASSUME_NONNULL_END

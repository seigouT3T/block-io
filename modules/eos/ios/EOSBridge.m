// EOS（Epic Online Services）の C SDK の包み。説明は EOSBridge.h。
//
// 使っている EOS の機能は3つだけ。
//   Connect … 端末IDでログイン（アカウント登録なし。ProductUserId を得る）
//   Lobby   … 2人部屋を作る・探す・入る・出る（マッチングの待ち合わせ場所）
//   P2P     … 対局中の手のやり取り（ReliableOrdered）
//
// SDK が組み込まれていないビルド（modules/eos/ios/EOSSDK に SDK を置かずにビルドした場合）では
// BLOCKIO_HAS_EOS が定義されず、下の空の実装が使われる。isConfigured が NO を返すので
// アプリはオンライン対戦を出さず、そのまま CPU 対戦になる。ビルド自体は通る。

#import "EOSBridge.h"

#if BLOCKIO_HAS_EOS

#import <UIKit/UIKit.h>

// SDK のヘッダどうしが <EOSSDK/...> で参照し合うので、こちらも同じ形で読む
#include <EOSSDK/eos_sdk.h>
#include <EOSSDK/eos_logging.h>
#include <EOSSDK/eos_connect.h>
#include <EOSSDK/eos_lobby.h>
#include <EOSSDK/eos_p2p.h>

/// P2P のソケット名。両者で同じでないとつながらない
static const char *const kSocketName = "BLOCKIO";
/// ロビーの分類（EOS 上の必須項目）
static const char *const kBucketId = "blockio:quick";

#pragma mark - ClientData の受け渡し

// EOS の非同期呼び出しは void* ClientData を1つ持ち回る。
// Objective-C のオブジェクトを渡すときに所有権を移し、コールバック側で引き取る。
static void *EOSRetain(id obj) { return (__bridge_retained void *)obj; }
static id EOSTake(void *clientData) { return (__bridge_transfer id)clientData; }
static id EOSPeek(void *clientData) { return (__bridge id)clientData; }

static NSString *EOSResultString(EOS_EResult result) {
  const char *s = EOS_EResult_ToString(result);
  return s ? [NSString stringWithUTF8String:s] : [NSString stringWithFormat:@"EOS error %d", (int)result];
}

static NSString *_Nullable EOSUserIdString(EOS_ProductUserId userId) {
  if (!userId) return nil;
  char buffer[EOS_PRODUCTUSERID_MAX_LENGTH + 1] = {0};
  int32_t length = (int32_t)sizeof(buffer);
  if (EOS_ProductUserId_ToString(userId, buffer, &length) != EOS_Success) return nil;
  return [NSString stringWithUTF8String:buffer];
}

/// 1回の呼び出しに付いて回る情報
@interface EOSCall : NSObject
@property (nonatomic, copy) id completion;
@property (nonatomic, assign) EOS_HLobbySearch search;
@property (nonatomic, copy) NSString *key;
@property (nonatomic, copy) NSString *value;
/// 部屋に付けるレート（rating < 0 なら付けない）
@property (nonatomic, assign) int64_t rating;
@end
@implementation EOSCall
@end

/// 部屋に付けるレートの属性の名前（レートの近い相手を探すのに使う）
static const char *kRatingKey = "RATING";

#pragma mark - 本体

@interface EOSBridge ()
@property (nonatomic, assign) EOS_HPlatform platform;
@property (nonatomic, assign) EOS_ProductUserId localUser;
@property (nonatomic, strong, nullable) NSTimer *ticker;
/// 直前の検索で見つけたロビー（入るときに LobbyDetails が要る）
@property (nonatomic, strong) NSMutableDictionary<NSString *, NSValue *> *found;
/// 自分が部屋主のロビー（出るときは閉じる）
@property (nonatomic, strong) NSMutableSet<NSString *> *owned;
/// ログインが終わるのを待っている呼び出し
@property (nonatomic, strong) NSMutableArray<EOSBridgeStringCompletion> *loginWaiters;
@property (nonatomic, assign) BOOL notificationsReady;
- (void)deliverLogin:(nullable NSString *)userId error:(nullable NSString *)error;
- (void)handleMemberStatus:(const EOS_Lobby_LobbyMemberStatusReceivedCallbackInfo *)info;
- (void)acceptConnectionFrom:(EOS_ProductUserId)remote;
- (void)finishCreate:(NSString *)lobbyId call:(EOSCall *)call;
- (void)collectSearch:(EOSCall *)call;
@end

@implementation EOSBridge

+ (EOSBridge *)shared {
  static EOSBridge *instance;
  static dispatch_once_t once;
  dispatch_once(&once, ^{ instance = [EOSBridge new]; });
  return instance;
}

- (instancetype)init {
  if ((self = [super init])) {
    _found = [NSMutableDictionary new];
    _owned = [NSMutableSet new];
    _loginWaiters = [NSMutableArray new];
  }
  return self;
}

static void onMain(dispatch_block_t block) {
  if ([NSThread isMainThread]) block();
  else dispatch_async(dispatch_get_main_queue(), block);
}

static NSString *_Nullable infoString(NSString *key) {
  id value = [[NSBundle mainBundle] objectForInfoDictionaryKey:key];
  return [value isKindOfClass:[NSString class]] && [value length] > 0 ? value : nil;
}

- (BOOL)isConfigured {
  return infoString(@"EOSProductId") && infoString(@"EOSSandboxId") && infoString(@"EOSDeploymentId") &&
         infoString(@"EOSClientId") && infoString(@"EOSClientSecret");
}

#pragma mark 起動と Tick

static void EOS_CALL onLog(const EOS_LogMessage *message) {
  NSLog(@"[EOS] %s: %s", message->Category, message->Message);
}

/// 初回だけ SDK を起こす。失敗したら理由を返す
- (nullable NSString *)ensurePlatform {
  if (self.platform) return nil;
  if (![self isConfigured]) return @"EOS is not configured";

  EOS_InitializeOptions init = {0};
  init.ApiVersion = EOS_INITIALIZE_API_LATEST;
  init.ProductName = "Tiledown";
  NSString *version = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"CFBundleShortVersionString"] ?: @"1.0";
  init.ProductVersion = version.UTF8String;
  EOS_EResult result = EOS_Initialize(&init);
  if (result != EOS_Success && result != EOS_AlreadyConfigured) return EOSResultString(result);

  EOS_Logging_SetCallback(&onLog);
  EOS_Logging_SetLogLevel(EOS_LC_ALL_CATEGORIES, EOS_LOG_Warning);

  EOS_Platform_Options options = {0};
  options.ApiVersion = EOS_PLATFORM_OPTIONS_API_LATEST;
  options.ProductId = infoString(@"EOSProductId").UTF8String;
  options.SandboxId = infoString(@"EOSSandboxId").UTF8String;
  options.DeploymentId = infoString(@"EOSDeploymentId").UTF8String;
  options.ClientCredentials.ClientId = infoString(@"EOSClientId").UTF8String;
  options.ClientCredentials.ClientSecret = infoString(@"EOSClientSecret").UTF8String;
  options.bIsServer = EOS_FALSE;
  // モバイルにはオーバーレイが無い
  options.Flags = EOS_PF_DISABLE_OVERLAY;
  options.CacheDirectory = NSTemporaryDirectory().UTF8String;
  self.platform = EOS_Platform_Create(&options);
  if (!self.platform) return @"EOS_Platform_Create failed";

  // EOS は Tick を呼んだスレッドでコールバックを返す。ここではメインスレッドで回す
  self.ticker = [NSTimer timerWithTimeInterval:0.05 target:self selector:@selector(tick) userInfo:nil repeats:YES];
  [[NSRunLoop mainRunLoop] addTimer:self.ticker forMode:NSRunLoopCommonModes];

  NSNotificationCenter *center = [NSNotificationCenter defaultCenter];
  [center addObserver:self selector:@selector(didEnterBackground) name:UIApplicationDidEnterBackgroundNotification object:nil];
  [center addObserver:self selector:@selector(willEnterForeground) name:UIApplicationWillEnterForegroundNotification object:nil];
  return nil;
}

- (void)didEnterBackground {
  if (self.platform) EOS_Platform_SetApplicationStatus(self.platform, EOS_AS_BackgroundSuspended);
}

- (void)willEnterForeground {
  if (self.platform) EOS_Platform_SetApplicationStatus(self.platform, EOS_AS_Foreground);
}

- (void)tick {
  if (!self.platform) return;
  EOS_Platform_Tick(self.platform);
  [self drainPackets];
}

#pragma mark ログイン（Connect・端末ID）

static void EOS_CALL onCreateUser(const EOS_Connect_CreateUserCallbackInfo *info) {
  if (!EOS_EResult_IsOperationComplete(info->ResultCode)) return;
  EOSBridge *bridge = EOSTake(info->ClientData);
  if (info->ResultCode == EOS_Success) {
    bridge.localUser = info->LocalUserId;
    [bridge deliverLogin:EOSUserIdString(info->LocalUserId) error:nil];
  } else {
    [bridge deliverLogin:nil error:EOSResultString(info->ResultCode)];
  }
}

static void EOS_CALL onConnectLogin(const EOS_Connect_LoginCallbackInfo *info) {
  if (!EOS_EResult_IsOperationComplete(info->ResultCode)) return;
  EOSBridge *bridge = EOSTake(info->ClientData);
  if (info->ResultCode == EOS_Success) {
    bridge.localUser = info->LocalUserId;
    [bridge deliverLogin:EOSUserIdString(info->LocalUserId) error:nil];
    return;
  }
  if (info->ResultCode == EOS_InvalidUser && info->ContinuanceToken) {
    // この端末IDに結びついた利用者がまだいない。作る
    EOS_Connect_CreateUserOptions options = {0};
    options.ApiVersion = EOS_CONNECT_CREATEUSER_API_LATEST;
    options.ContinuanceToken = info->ContinuanceToken;
    EOS_Connect_CreateUser(EOS_Platform_GetConnectInterface(bridge.platform), &options, EOSRetain(bridge), &onCreateUser);
    return;
  }
  [bridge deliverLogin:nil error:EOSResultString(info->ResultCode)];
}

static void connectLogin(EOSBridge *bridge) {
  EOS_Connect_Credentials credentials = {0};
  credentials.ApiVersion = EOS_CONNECT_CREDENTIALS_API_LATEST;
  credentials.Type = EOS_ECT_DEVICEID_ACCESS_TOKEN;
  credentials.Token = NULL;

  EOS_Connect_UserLoginInfo loginInfo = {0};
  loginInfo.ApiVersion = EOS_CONNECT_USERLOGININFO_API_LATEST;
  loginInfo.DisplayName = "Player";

  EOS_Connect_LoginOptions options = {0};
  options.ApiVersion = EOS_CONNECT_LOGIN_API_LATEST;
  options.Credentials = &credentials;
  options.UserLoginInfo = &loginInfo;
  EOS_Connect_Login(EOS_Platform_GetConnectInterface(bridge.platform), &options, EOSRetain(bridge), &onConnectLogin);
}

static void EOS_CALL onCreateDeviceId(const EOS_Connect_CreateDeviceIdCallbackInfo *info) {
  if (!EOS_EResult_IsOperationComplete(info->ResultCode)) return;
  EOSBridge *bridge = EOSTake(info->ClientData);
  // 作った・すでにある、のどちらでもログインに進める
  if (info->ResultCode == EOS_Success || info->ResultCode == EOS_DuplicateNotAllowed) {
    connectLogin(bridge);
  } else {
    [bridge deliverLogin:nil error:EOSResultString(info->ResultCode)];
  }
}

- (void)loginWithCompletion:(EOSBridgeStringCompletion)completion {
  onMain(^{
    if (self.localUser) {
      completion(EOSUserIdString(self.localUser), nil);
      return;
    }
    NSString *error = [self ensurePlatform];
    if (error) { completion(nil, error); return; }

    [self.loginWaiters addObject:[completion copy]];
    if (self.loginWaiters.count > 1) return;   // ログイン中。終わったらまとめて返す

    EOS_Connect_CreateDeviceIdOptions options = {0};
    options.ApiVersion = EOS_CONNECT_CREATEDEVICEID_API_LATEST;
    options.DeviceModel = [UIDevice currentDevice].model.UTF8String;
    EOS_Connect_CreateDeviceId(EOS_Platform_GetConnectInterface(self.platform), &options, EOSRetain(self), &onCreateDeviceId);
  });
}

- (void)deliverLogin:(nullable NSString *)userId error:(nullable NSString *)error {
  if (userId) [self setUpNotifications];
  NSArray<EOSBridgeStringCompletion> *waiters = [self.loginWaiters copy];
  [self.loginWaiters removeAllObjects];
  for (EOSBridgeStringCompletion waiter in waiters) waiter(userId, userId ? nil : (error ?: @"login failed"));
}

#pragma mark 通知（ロビーの出入り・P2P の接続要求）

static EOS_P2P_SocketId makeSocket(void) {
  EOS_P2P_SocketId socket = {0};
  socket.ApiVersion = EOS_P2P_SOCKETID_API_LATEST;
  strncpy(socket.SocketName, kSocketName, sizeof(socket.SocketName) - 1);
  return socket;
}

static void EOS_CALL onMemberStatus(const EOS_Lobby_LobbyMemberStatusReceivedCallbackInfo *info) {
  [(EOSBridge *)EOSPeek(info->ClientData) handleMemberStatus:info];
}

static void EOS_CALL onConnectionRequest(const EOS_P2P_OnIncomingConnectionRequestInfo *info) {
  [(EOSBridge *)EOSPeek(info->ClientData) acceptConnectionFrom:info->RemoteUserId];
}

- (void)setUpNotifications {
  if (self.notificationsReady) return;
  self.notificationsReady = YES;

  EOS_Lobby_AddNotifyLobbyMemberStatusReceivedOptions memberOptions = {0};
  memberOptions.ApiVersion = EOS_LOBBY_ADDNOTIFYLOBBYMEMBERSTATUSRECEIVED_API_LATEST;
  EOS_Lobby_AddNotifyLobbyMemberStatusReceived(EOS_Platform_GetLobbyInterface(self.platform), &memberOptions,
                                               (__bridge void *)self, &onMemberStatus);

  // 知らない相手と直接つながると、互いのIPアドレスが見えてしまう。
  // 必ず EOS のリレーを通す（手番制なので、遅れが少し増えても困らない）
  EOS_P2P_SetRelayControlOptions relayOptions = {0};
  relayOptions.ApiVersion = EOS_P2P_SETRELAYCONTROL_API_LATEST;
  relayOptions.RelayControl = EOS_RC_ForceRelays;
  EOS_P2P_SetRelayControl(EOS_Platform_GetP2PInterface(self.platform), &relayOptions);

  EOS_P2P_SocketId socket = makeSocket();
  EOS_P2P_AddNotifyPeerConnectionRequestOptions requestOptions = {0};
  requestOptions.ApiVersion = EOS_P2P_ADDNOTIFYPEERCONNECTIONREQUEST_API_LATEST;
  requestOptions.LocalUserId = self.localUser;
  requestOptions.SocketId = &socket;
  EOS_P2P_AddNotifyPeerConnectionRequest(EOS_Platform_GetP2PInterface(self.platform), &requestOptions,
                                         (__bridge void *)self, &onConnectionRequest);
}

- (void)handleMemberStatus:(const EOS_Lobby_LobbyMemberStatusReceivedCallbackInfo *)info {
  NSString *lobbyId = info->LobbyId ? [NSString stringWithUTF8String:info->LobbyId] : nil;
  NSString *userId = EOSUserIdString(info->TargetUserId) ?: @"*";
  if (!lobbyId) return;
  switch (info->CurrentStatus) {
    case EOS_LMS_JOINED:
      if (self.onMemberJoined) self.onMemberJoined(lobbyId, userId);
      break;
    case EOS_LMS_LEFT:
    case EOS_LMS_DISCONNECTED:
    case EOS_LMS_KICKED:
      if (self.onMemberLeft) self.onMemberLeft(lobbyId, userId);
      break;
    case EOS_LMS_CLOSED:
      [self.owned removeObject:lobbyId];
      if (self.onMemberLeft) self.onMemberLeft(lobbyId, @"*");
      break;
    default:
      break;
  }
}

- (void)acceptConnectionFrom:(EOS_ProductUserId)remote {
  // 相手を選ばずに受ける。届いた中身は JS 側で相手のIDと形式を確かめてから使う
  EOS_P2P_SocketId socket = makeSocket();
  EOS_P2P_AcceptConnectionOptions options = {0};
  options.ApiVersion = EOS_P2P_ACCEPTCONNECTION_API_LATEST;
  options.LocalUserId = self.localUser;
  options.RemoteUserId = remote;
  options.SocketId = &socket;
  EOS_P2P_AcceptConnection(EOS_Platform_GetP2PInterface(self.platform), &options);
}

#pragma mark ロビーを探す

static void EOS_CALL onSearchFound(const EOS_LobbySearch_FindCallbackInfo *info) {
  if (!EOS_EResult_IsOperationComplete(info->ResultCode)) return;
  EOSCall *call = EOSTake(info->ClientData);
  EOSBridgeLobbiesCompletion completion = call.completion;
  if (info->ResultCode == EOS_Success || info->ResultCode == EOS_NotFound) {
    [[EOSBridge shared] collectSearch:call];
  } else {
    EOS_LobbySearch_Release(call.search);
    completion(nil, EOSResultString(info->ResultCode));
  }
}

static EOS_Lobby_AttributeData makeAttribute(const char *key, const char *value) {
  EOS_Lobby_AttributeData attribute = {0};
  attribute.ApiVersion = EOS_LOBBY_ATTRIBUTEDATA_API_LATEST;
  attribute.Key = key;
  attribute.Value.AsUtf8 = value;
  attribute.ValueType = EOS_AT_STRING;
  return attribute;
}

- (void)searchLobbiesWithKey:(NSString *)key
                       value:(NSString *)value
                  maxResults:(uint32_t)maxResults
                  completion:(EOSBridgeLobbiesCompletion)completion {
  [self searchLobbiesWithKey:key value:value maxResults:maxResults minRating:-1 maxRating:-1 completion:completion];
}

/// レートの範囲（minRating 以上 maxRating 以下）も条件にして探す。minRating < 0 ならレートは見ない
- (void)searchLobbiesWithKey:(NSString *)key
                       value:(NSString *)value
                  maxResults:(uint32_t)maxResults
                   minRating:(int64_t)minRating
                   maxRating:(int64_t)maxRating
                  completion:(EOSBridgeLobbiesCompletion)completion {
  onMain(^{
    if (!self.localUser) { completion(nil, @"not logged in"); return; }
    EOS_HLobby lobby = EOS_Platform_GetLobbyInterface(self.platform);

    EOS_Lobby_CreateLobbySearchOptions searchOptions = {0};
    searchOptions.ApiVersion = EOS_LOBBY_CREATELOBBYSEARCH_API_LATEST;
    searchOptions.MaxResults = maxResults;
    EOS_HLobbySearch search = NULL;
    EOS_EResult result = EOS_Lobby_CreateLobbySearch(lobby, &searchOptions, &search);
    if (result != EOS_Success) { completion(nil, EOSResultString(result)); return; }

    EOS_Lobby_AttributeData attribute = makeAttribute(key.UTF8String, value.UTF8String);
    EOS_LobbySearch_SetParameterOptions parameter = {0};
    parameter.ApiVersion = EOS_LOBBYSEARCH_SETPARAMETER_API_LATEST;
    parameter.Parameter = &attribute;
    parameter.ComparisonOp = EOS_CO_EQUAL;
    result = EOS_LobbySearch_SetParameter(search, &parameter);
    if (result != EOS_Success) {
      EOS_LobbySearch_Release(search);
      completion(nil, EOSResultString(result));
      return;
    }

    // レートの範囲。部屋に付けた RATING が minRating 以上・maxRating 以下のものだけ
    if (minRating >= 0) {
      int64_t bounds[2] = { minRating, maxRating };
      EOS_EComparisonOp ops[2] = { EOS_CO_GREATERTHANOREQUAL, EOS_CO_LESSTHANOREQUAL };
      for (int i = 0; i < 2; i++) {
        EOS_Lobby_AttributeData ratingAttr = {0};
        ratingAttr.ApiVersion = EOS_LOBBY_ATTRIBUTEDATA_API_LATEST;
        ratingAttr.Key = kRatingKey;
        ratingAttr.Value.AsInt64 = bounds[i];
        ratingAttr.ValueType = EOS_AT_INT64;
        EOS_LobbySearch_SetParameterOptions ratingParam = {0};
        ratingParam.ApiVersion = EOS_LOBBYSEARCH_SETPARAMETER_API_LATEST;
        ratingParam.Parameter = &ratingAttr;
        ratingParam.ComparisonOp = ops[i];
        result = EOS_LobbySearch_SetParameter(search, &ratingParam);
        if (result != EOS_Success) {
          EOS_LobbySearch_Release(search);
          completion(nil, EOSResultString(result));
          return;
        }
      }
    }

    EOSCall *call = [EOSCall new];
    call.completion = completion;
    call.search = search;

    EOS_LobbySearch_FindOptions find = {0};
    find.ApiVersion = EOS_LOBBYSEARCH_FIND_API_LATEST;
    find.LocalUserId = self.localUser;
    EOS_LobbySearch_Find(search, &find, EOSRetain(call), &onSearchFound);
  });
}

- (void)releaseFound {
  for (NSValue *value in self.found.allValues) EOS_LobbyDetails_Release((EOS_HLobbyDetails)value.pointerValue);
  [self.found removeAllObjects];
}

- (void)collectSearch:(EOSCall *)call {
  EOSBridgeLobbiesCompletion completion = call.completion;
  [self releaseFound];

  NSMutableArray<NSDictionary<NSString *, NSString *> *> *lobbies = [NSMutableArray new];
  EOS_LobbySearch_GetSearchResultCountOptions countOptions = {0};
  countOptions.ApiVersion = EOS_LOBBYSEARCH_GETSEARCHRESULTCOUNT_API_LATEST;
  uint32_t count = EOS_LobbySearch_GetSearchResultCount(call.search, &countOptions);

  for (uint32_t i = 0; i < count; i++) {
    EOS_LobbySearch_CopySearchResultByIndexOptions copyOptions = {0};
    copyOptions.ApiVersion = EOS_LOBBYSEARCH_COPYSEARCHRESULTBYINDEX_API_LATEST;
    copyOptions.LobbyIndex = i;
    EOS_HLobbyDetails details = NULL;
    if (EOS_LobbySearch_CopySearchResultByIndex(call.search, &copyOptions, &details) != EOS_Success || !details) continue;

    EOS_LobbyDetails_CopyInfoOptions infoOptions = {0};
    infoOptions.ApiVersion = EOS_LOBBYDETAILS_COPYINFO_API_LATEST;
    EOS_LobbyDetails_Info *info = NULL;
    BOOL keep = NO;
    if (EOS_LobbyDetails_CopyInfo(details, &infoOptions, &info) == EOS_Success && info) {
      NSString *lobbyId = info->LobbyId ? [NSString stringWithUTF8String:info->LobbyId] : nil;
      NSString *ownerId = EOSUserIdString(info->LobbyOwnerUserId);
      if (lobbyId && ownerId && info->AvailableSlots > 0) {
        [lobbies addObject:@{ @"id" : lobbyId, @"ownerId" : ownerId }];
        self.found[lobbyId] = [NSValue valueWithPointer:details];
        keep = YES;
      }
      EOS_LobbyDetails_Info_Release(info);
    }
    if (!keep) EOS_LobbyDetails_Release(details);
  }

  EOS_LobbySearch_Release(call.search);
  completion(lobbies, nil);
}

#pragma mark ロビーを作る

static void EOS_CALL onUpdateLobby(const EOS_Lobby_UpdateLobbyCallbackInfo *info) {
  if (!EOS_EResult_IsOperationComplete(info->ResultCode)) return;
  EOSCall *call = EOSTake(info->ClientData);
  EOSBridgeStringCompletion completion = call.completion;
  NSString *lobbyId = info->LobbyId ? [NSString stringWithUTF8String:info->LobbyId] : nil;
  if (info->ResultCode == EOS_Success && lobbyId) {
    completion(lobbyId, nil);
  } else {
    // 属性を付けられなかった部屋は誰にも見つけてもらえないので、閉じて失敗にする
    if (lobbyId) [[EOSBridge shared] leaveLobby:lobbyId completion:^(NSString *_Nullable error) {}];
    completion(nil, EOSResultString(info->ResultCode));
  }
}

static void EOS_CALL onCreateLobby(const EOS_Lobby_CreateLobbyCallbackInfo *info) {
  if (!EOS_EResult_IsOperationComplete(info->ResultCode)) return;
  EOSCall *call = EOSTake(info->ClientData);
  EOSBridgeStringCompletion completion = call.completion;
  if (info->ResultCode != EOS_Success || !info->LobbyId) {
    completion(nil, EOSResultString(info->ResultCode));
    return;
  }
  [[EOSBridge shared] finishCreate:[NSString stringWithUTF8String:info->LobbyId] call:call];
}

- (void)createLobbyWithKey:(NSString *)key
                     value:(NSString *)value
                maxMembers:(uint32_t)maxMembers
                completion:(EOSBridgeStringCompletion)completion {
  [self createLobbyWithKey:key value:value maxMembers:maxMembers rating:-1 completion:completion];
}

/// レートも属性として付けた部屋を作る（rating < 0 なら付けない）
- (void)createLobbyWithKey:(NSString *)key
                     value:(NSString *)value
                maxMembers:(uint32_t)maxMembers
                    rating:(int64_t)rating
                completion:(EOSBridgeStringCompletion)completion {
  onMain(^{
    if (!self.localUser) { completion(nil, @"not logged in"); return; }
    EOS_Lobby_CreateLobbyOptions options = {0};
    options.ApiVersion = EOS_LOBBY_CREATELOBBY_API_LATEST;
    options.LocalUserId = self.localUser;
    options.MaxLobbyMembers = maxMembers;
    options.PermissionLevel = EOS_LPL_PUBLICADVERTISED;
    options.bPresenceEnabled = EOS_FALSE;
    options.bAllowInvites = EOS_FALSE;
    options.BucketId = kBucketId;
    options.bDisableHostMigration = EOS_TRUE;
    options.bEnableRTCRoom = EOS_FALSE;

    EOSCall *call = [EOSCall new];
    call.completion = completion;
    call.key = key;
    call.value = value;
    call.rating = rating;
    EOS_Lobby_CreateLobby(EOS_Platform_GetLobbyInterface(self.platform), &options, EOSRetain(call), &onCreateLobby);
  });
}

/// 作った部屋に、探してもらうための属性を付ける
- (void)finishCreate:(NSString *)lobbyId call:(EOSCall *)call {
  EOSBridgeStringCompletion completion = call.completion;
  [self.owned addObject:lobbyId];
  EOS_HLobby lobby = EOS_Platform_GetLobbyInterface(self.platform);

  EOS_Lobby_UpdateLobbyModificationOptions modOptions = {0};
  modOptions.ApiVersion = EOS_LOBBY_UPDATELOBBYMODIFICATION_API_LATEST;
  modOptions.LocalUserId = self.localUser;
  modOptions.LobbyId = lobbyId.UTF8String;
  EOS_HLobbyModification modification = NULL;
  EOS_EResult result = EOS_Lobby_UpdateLobbyModification(lobby, &modOptions, &modification);
  if (result != EOS_Success) {
    [self leaveLobby:lobbyId completion:^(NSString *_Nullable error) {}];
    completion(nil, EOSResultString(result));
    return;
  }

  EOS_Lobby_AttributeData attribute = makeAttribute(call.key.UTF8String, call.value.UTF8String);
  EOS_LobbyModification_AddAttributeOptions addOptions = {0};
  addOptions.ApiVersion = EOS_LOBBYMODIFICATION_ADDATTRIBUTE_API_LATEST;
  addOptions.Attribute = &attribute;
  addOptions.Visibility = EOS_LAT_PUBLIC;
  result = EOS_LobbyModification_AddAttribute(modification, &addOptions);
  if (result == EOS_Success && call.rating >= 0) {
    // レートも付ける（探す側が、レートの近い部屋だけを探せるように）
    EOS_Lobby_AttributeData ratingAttr = {0};
    ratingAttr.ApiVersion = EOS_LOBBY_ATTRIBUTEDATA_API_LATEST;
    ratingAttr.Key = kRatingKey;
    ratingAttr.Value.AsInt64 = call.rating;
    ratingAttr.ValueType = EOS_AT_INT64;
    EOS_LobbyModification_AddAttributeOptions ratingOptions = {0};
    ratingOptions.ApiVersion = EOS_LOBBYMODIFICATION_ADDATTRIBUTE_API_LATEST;
    ratingOptions.Attribute = &ratingAttr;
    ratingOptions.Visibility = EOS_LAT_PUBLIC;
    result = EOS_LobbyModification_AddAttribute(modification, &ratingOptions);
  }
  if (result != EOS_Success) {
    EOS_LobbyModification_Release(modification);
    [self leaveLobby:lobbyId completion:^(NSString *_Nullable error) {}];
    completion(nil, EOSResultString(result));
    return;
  }

  EOS_Lobby_UpdateLobbyOptions updateOptions = {0};
  updateOptions.ApiVersion = EOS_LOBBY_UPDATELOBBY_API_LATEST;
  updateOptions.LobbyModificationHandle = modification;
  EOS_Lobby_UpdateLobby(lobby, &updateOptions, EOSRetain(call), &onUpdateLobby);
  EOS_LobbyModification_Release(modification);
}

#pragma mark ロビーに入る・出る

static void EOS_CALL onJoinLobby(const EOS_Lobby_JoinLobbyCallbackInfo *info) {
  if (!EOS_EResult_IsOperationComplete(info->ResultCode)) return;
  EOSCall *call = EOSTake(info->ClientData);
  EOSBridgeVoidCompletion completion = call.completion;
  completion(info->ResultCode == EOS_Success ? nil : EOSResultString(info->ResultCode));
}

- (void)joinLobby:(NSString *)lobbyId completion:(EOSBridgeVoidCompletion)completion {
  onMain(^{
    if (!self.localUser) { completion(@"not logged in"); return; }
    NSValue *value = self.found[lobbyId];
    if (!value) { completion(@"lobby not found in the last search"); return; }

    EOS_Lobby_JoinLobbyOptions options = {0};
    options.ApiVersion = EOS_LOBBY_JOINLOBBY_API_LATEST;
    options.LobbyDetailsHandle = (EOS_HLobbyDetails)value.pointerValue;
    options.LocalUserId = self.localUser;
    options.bPresenceEnabled = EOS_FALSE;

    EOSCall *call = [EOSCall new];
    call.completion = completion;
    EOS_Lobby_JoinLobby(EOS_Platform_GetLobbyInterface(self.platform), &options, EOSRetain(call), &onJoinLobby);
  });
}

static void EOS_CALL onLeaveLobby(const EOS_Lobby_LeaveLobbyCallbackInfo *info) {
  if (!EOS_EResult_IsOperationComplete(info->ResultCode)) return;
  EOSCall *call = EOSTake(info->ClientData);
  EOSBridgeVoidCompletion completion = call.completion;
  completion(info->ResultCode == EOS_Success ? nil : EOSResultString(info->ResultCode));
}

static void EOS_CALL onDestroyLobby(const EOS_Lobby_DestroyLobbyCallbackInfo *info) {
  if (!EOS_EResult_IsOperationComplete(info->ResultCode)) return;
  EOSCall *call = EOSTake(info->ClientData);
  EOSBridgeVoidCompletion completion = call.completion;
  completion(info->ResultCode == EOS_Success ? nil : EOSResultString(info->ResultCode));
}

- (void)leaveLobby:(NSString *)lobbyId completion:(EOSBridgeVoidCompletion)completion {
  onMain(^{
    if (!self.localUser) { completion(nil); return; }
    EOS_HLobby lobby = EOS_Platform_GetLobbyInterface(self.platform);
    EOSCall *call = [EOSCall new];
    call.completion = completion;

    if ([self.owned containsObject:lobbyId]) {
      // 部屋主が出るときは部屋ごと閉じる（残った人には CLOSED が届く）
      [self.owned removeObject:lobbyId];
      EOS_Lobby_DestroyLobbyOptions options = {0};
      options.ApiVersion = EOS_LOBBY_DESTROYLOBBY_API_LATEST;
      options.LocalUserId = self.localUser;
      options.LobbyId = lobbyId.UTF8String;
      EOS_Lobby_DestroyLobby(lobby, &options, EOSRetain(call), &onDestroyLobby);
    } else {
      EOS_Lobby_LeaveLobbyOptions options = {0};
      options.ApiVersion = EOS_LOBBY_LEAVELOBBY_API_LATEST;
      options.LocalUserId = self.localUser;
      options.LobbyId = lobbyId.UTF8String;
      EOS_Lobby_LeaveLobby(lobby, &options, EOSRetain(call), &onLeaveLobby);
    }
  });
}

#pragma mark P2P

- (void)sendTo:(NSString *)peerId data:(NSString *)data {
  NSData *bytes = [data dataUsingEncoding:NSUTF8StringEncoding];
  onMain(^{
    if (!self.localUser || bytes.length == 0 || bytes.length > EOS_P2P_MAX_PACKET_SIZE) return;
    EOS_ProductUserId remote = EOS_ProductUserId_FromString(peerId.UTF8String);
    if (!remote) return;

    EOS_P2P_SocketId socket = makeSocket();
    EOS_P2P_SendPacketOptions options = {0};
    options.ApiVersion = EOS_P2P_SENDPACKET_API_LATEST;
    options.LocalUserId = self.localUser;
    options.RemoteUserId = remote;
    options.SocketId = &socket;
    options.Channel = 0;
    options.DataLengthBytes = (uint32_t)bytes.length;
    options.Data = bytes.bytes;
    // つながる前に送ったものも、つながってから届ける（hello はつながる前に送ることが多い）
    options.bAllowDelayedDelivery = EOS_TRUE;
    options.Reliability = EOS_PR_ReliableOrdered;
    options.bDisableAutoAcceptConnection = EOS_FALSE;
    EOS_EResult result = EOS_P2P_SendPacket(EOS_Platform_GetP2PInterface(self.platform), &options);
    if (result != EOS_Success) NSLog(@"[EOS] SendPacket: %@", EOSResultString(result));
  });
}

/// 届かなくてもよい送り方。ReliableOrdered（チャンネル0）の後ろに並ばないよう、別のチャンネルで送る。
/// つながる前のものは捨てる（遅れて届いても古いので使わない）
- (void)sendUnreliableTo:(NSString *)peerId data:(NSString *)data {
  NSData *bytes = [data dataUsingEncoding:NSUTF8StringEncoding];
  onMain(^{
    if (!self.localUser || bytes.length == 0 || bytes.length > EOS_P2P_MAX_PACKET_SIZE) return;
    EOS_ProductUserId remote = EOS_ProductUserId_FromString(peerId.UTF8String);
    if (!remote) return;

    EOS_P2P_SocketId socket = makeSocket();
    EOS_P2P_SendPacketOptions options = {0};
    options.ApiVersion = EOS_P2P_SENDPACKET_API_LATEST;
    options.LocalUserId = self.localUser;
    options.RemoteUserId = remote;
    options.SocketId = &socket;
    options.Channel = 1;
    options.DataLengthBytes = (uint32_t)bytes.length;
    options.Data = bytes.bytes;
    options.bAllowDelayedDelivery = EOS_FALSE;
    options.Reliability = EOS_PR_UnreliableUnordered;
    options.bDisableAutoAcceptConnection = EOS_FALSE;
    EOS_EResult result = EOS_P2P_SendPacket(EOS_Platform_GetP2PInterface(self.platform), &options);
    if (result != EOS_Success && result != EOS_LimitExceeded) NSLog(@"[EOS] SendPacket(unreliable): %@", EOSResultString(result));
  });
}

/// 届いているものを取り出して JS に渡す。Tick ごとに呼ぶ
- (void)drainPackets {
  if (!self.localUser) return;
  EOS_HP2P p2p = EOS_Platform_GetP2PInterface(self.platform);

  for (int i = 0; i < 64; i++) {
    EOS_P2P_GetNextReceivedPacketSizeOptions sizeOptions = {0};
    sizeOptions.ApiVersion = EOS_P2P_GETNEXTRECEIVEDPACKETSIZE_API_LATEST;
    sizeOptions.LocalUserId = self.localUser;
    sizeOptions.RequestedChannel = NULL;
    uint32_t size = 0;
    if (EOS_P2P_GetNextReceivedPacketSize(p2p, &sizeOptions, &size) != EOS_Success) return;

    NSMutableData *buffer = [NSMutableData dataWithLength:MAX(size, 1)];
    EOS_P2P_ReceivePacketOptions receiveOptions = {0};
    receiveOptions.ApiVersion = EOS_P2P_RECEIVEPACKET_API_LATEST;
    receiveOptions.LocalUserId = self.localUser;
    receiveOptions.MaxDataSizeBytes = size;
    receiveOptions.RequestedChannel = NULL;

    EOS_ProductUserId peer = NULL;
    EOS_P2P_SocketId socket = {0};
    uint8_t channel = 0;
    uint32_t written = 0;
    if (EOS_P2P_ReceivePacket(p2p, &receiveOptions, &peer, &socket, &channel, buffer.mutableBytes, &written) != EOS_Success) {
      return;
    }
    if (strncmp(socket.SocketName, kSocketName, sizeof(socket.SocketName)) != 0) continue;

    NSString *peerId = EOSUserIdString(peer);
    NSString *text = [[NSString alloc] initWithBytes:buffer.bytes length:written encoding:NSUTF8StringEncoding];
    if (peerId && text && self.onPacket) self.onPacket(peerId, text);
  }
}

@end

#else  // BLOCKIO_HAS_EOS

// SDK を組み込まずにビルドしたとき。オンライン対戦は出ない（isConfigured が NO）
@implementation EOSBridge

+ (EOSBridge *)shared {
  static EOSBridge *instance;
  static dispatch_once_t once;
  dispatch_once(&once, ^{ instance = [EOSBridge new]; });
  return instance;
}

- (BOOL)isConfigured { return NO; }
- (void)loginWithCompletion:(EOSBridgeStringCompletion)completion { completion(nil, @"EOS SDK is not bundled"); }
- (void)searchLobbiesWithKey:(NSString *)key value:(NSString *)value maxResults:(uint32_t)maxResults completion:(EOSBridgeLobbiesCompletion)completion {
  completion(nil, @"EOS SDK is not bundled");
}
- (void)createLobbyWithKey:(NSString *)key value:(NSString *)value maxMembers:(uint32_t)maxMembers completion:(EOSBridgeStringCompletion)completion {
  completion(nil, @"EOS SDK is not bundled");
}
- (void)createLobbyWithKey:(NSString *)key value:(NSString *)value maxMembers:(uint32_t)maxMembers rating:(int64_t)rating completion:(EOSBridgeStringCompletion)completion {
  completion(nil, @"EOS SDK is not bundled");
}
- (void)searchLobbiesWithKey:(NSString *)key value:(NSString *)value maxResults:(uint32_t)maxResults minRating:(int64_t)minRating maxRating:(int64_t)maxRating completion:(EOSBridgeLobbiesCompletion)completion {
  completion(nil, @"EOS SDK is not bundled");
}
- (void)joinLobby:(NSString *)lobbyId completion:(EOSBridgeVoidCompletion)completion { completion(@"EOS SDK is not bundled"); }
- (void)leaveLobby:(NSString *)lobbyId completion:(EOSBridgeVoidCompletion)completion { completion(nil); }
- (void)sendTo:(NSString *)peerId data:(NSString *)data {}
- (void)sendUnreliableTo:(NSString *)peerId data:(NSString *)data {}

@end

#endif  // BLOCKIO_HAS_EOS

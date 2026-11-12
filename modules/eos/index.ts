/**
 * Epic Online Services（EOS）のネイティブモジュール（iOSのみ）。
 *
 * 中身は modules/eos/ios。EOS の C SDK を Objective-C で包み（EOSBridge.m）、
 * Expo Modules の Swift（EosModule.swift）から JS に出している。
 *
 * Expo Go・Android・Web にはこのモジュールが無いので null になる。
 * 呼び出し側（src/online/eosTransport.ts）は null のとき「オンライン対戦は使えない」として扱う。
 */
import { requireOptionalNativeModule, type NativeModule } from 'expo';

export interface EosLobby {
  id: string;
  ownerId: string;
}

type EosEvents = {
  /** P2P で相手から届いた */
  onPacket(event: { peerId: string; data: string }): void;
  /** 自分のいるロビーに誰かが入った */
  onMemberJoined(event: { lobbyId: string; userId: string }): void;
  /** 自分のいるロビーから誰かが抜けた・ロビーが閉じた */
  onMemberLeft(event: { lobbyId: string; userId: string }): void;
};

declare class EosModule extends NativeModule<EosEvents> {
  /** Info.plist に EOS の認証情報が入っているか（plugins/withEos.js が書き込む） */
  isConfigured(): boolean;
  /** 端末IDでログインする（アカウント登録なし）。ProductUserId を返す */
  login(): Promise<string>;
  /** 属性 key=value を持つ、空きのあるロビーを探す */
  searchLobbies(key: string, value: string, maxResults: number): Promise<EosLobby[]>;
  /** 属性 key=value を付けた、公開ロビーを作る。ロビーIDを返す */
  createLobby(key: string, value: string, maxMembers: number): Promise<string>;
  /**
   * レートの範囲（minRating 以上 maxRating 以下）も条件にして探す。
   * これを足す前のビルドには無い（JS だけ新しくなったとき）ので、呼ぶ前に有るか確かめる
   */
  searchLobbiesInRange?(key: string, value: string, maxResults: number, minRating: number, maxRating: number): Promise<EosLobby[]>;
  /** レートも属性として付けた部屋を作る。これも古いビルドには無い */
  createLobbyWithRating?(key: string, value: string, maxMembers: number, rating: number): Promise<string>;
  /** 直前の searchLobbies で見つけたロビーに入る */
  joinLobby(lobbyId: string): Promise<void>;
  /** ロビーを出る。自分が部屋主なら閉じる */
  leaveLobby(lobbyId: string): Promise<void>;
  /** P2P で送る（ReliableOrdered） */
  send(peerId: string, data: string): void;
  /**
   * P2P で送る（UnreliableUnordered・別のチャンネル）。届かなくても、順番が入れ替わってもよいもの（ドラッグ中の位置）。
   * これを足す前のビルドには無い（JS だけが新しくなったとき）ので、呼ぶ前に有るか確かめる
   */
  sendUnreliable?(peerId: string, data: string): void;
}

export default requireOptionalNativeModule<EosModule>('Eos');

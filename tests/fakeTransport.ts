/**
 * テスト用の偽の通信。EOS のロビーとP2Pを、メモリ上で真似る。
 *
 * 1つの FakeHub を、何人ぶんかの FakeTransport が共有する。
 * 呼び出しにはすべて少しの遅れ（latencyMs）をつけて、
 * 実際の通信のように「返事が来る前に別のことが起きる」状況を作る。
 */
import type { LobbyInfo, MatchTransport, RoomKind, Unsubscribe } from '../src/online/transport.ts';

interface Lobby {
  id: string;
  room: RoomKind;
  /** 部屋に付けたレート（付けなければ undefined。範囲で探すと見つからない。EOS と同じ） */
  rating?: number;
  owner: string;
  members: Set<string>;
}

type PacketCb = (peerId: string, data: string) => void;
type MemberCb = (lobbyId: string, userId: string) => void;

export class FakeHub {
  lobbies = new Map<string, Lobby>();
  clients = new Map<string, FakeTransport>();
  private nextLobby = 1;
  latencyMs: number;

  constructor(latencyMs = 5) {
    this.latencyMs = latencyMs;
  }

  newLobbyId(): string {
    // 辞書順で比べられるよう、桁をそろえる
    return `lobby-${String(this.nextLobby++).padStart(4, '0')}`;
  }

  delay<T>(fn: () => T): Promise<T> {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        try { resolve(fn()); } catch (e) { reject(e); }
      }, this.latencyMs);
    });
  }
}

export class FakeTransport implements MatchTransport {
  readonly id: string;
  private hub: FakeHub;
  packetCbs = new Set<PacketCb>();
  joinedCbs = new Set<MemberCb>();
  leftCbs = new Set<MemberCb>();
  /** 送ったもの（テストで中身を確かめる用） */
  sent: { to: string; data: string }[] = [];

  constructor(hub: FakeHub, id: string) {
    this.hub = hub;
    this.id = id;
    hub.clients.set(id, this);
  }

  login(): Promise<string> {
    return this.hub.delay(() => this.id);
  }

  /** 範囲で探した回数（テストで確かめる） */
  rangeSearches: { min: number; max: number }[] = [];
  searchLobbies(room: RoomKind, range?: { min: number; max: number }): Promise<LobbyInfo[]> {
    if (range) this.rangeSearches.push(range);
    return this.hub.delay(() =>
      [...this.hub.lobbies.values()]
        .filter((l) => l.members.size < 2 && l.room === room)
        .filter((l) => !range || (l.rating !== undefined && l.rating >= range.min && l.rating <= range.max))
        .map((l) => ({ id: l.id, ownerId: l.owner }))
    );
  }

  createLobby(room: RoomKind, rating?: number): Promise<string> {
    return this.hub.delay(() => {
      const id = this.hub.newLobbyId();
      this.hub.lobbies.set(id, { id, room, rating, owner: this.id, members: new Set([this.id]) });
      return id;
    });
  }

  joinLobby(lobbyId: string): Promise<void> {
    return this.hub.delay(() => {
      const lobby = this.hub.lobbies.get(lobbyId);
      if (!lobby) throw new Error('NotFound');
      if (lobby.members.size >= 2) throw new Error('LobbyIsFull');
      lobby.members.add(this.id);
      for (const m of lobby.members) {
        if (m === this.id) continue;
        this.hub.clients.get(m)?.joinedCbs.forEach((cb) => cb(lobbyId, this.id));
      }
    });
  }

  leaveLobby(lobbyId: string): Promise<void> {
    return this.hub.delay(() => {
      const lobby = this.hub.lobbies.get(lobbyId);
      if (!lobby || !lobby.members.has(this.id)) return;
      lobby.members.delete(this.id);
      // 部屋主が出たら部屋ごと閉じる（EOS の DestroyLobby と同じ扱い）
      if (lobby.owner === this.id) this.hub.lobbies.delete(lobbyId);
      for (const m of lobby.members) {
        this.hub.clients.get(m)?.leftCbs.forEach((cb) => cb(lobbyId, this.id));
      }
    });
  }

  send(peerId: string, data: string): void {
    this.sent.push({ to: peerId, data });
    void this.hub.delay(() => {
      this.hub.clients.get(peerId)?.packetCbs.forEach((cb) => cb(this.id, data));
    });
  }

  /**
   * 届かなくてもよい送り方の真似。届く時間をばらばらにして、順番が入れ替わるようにする。
   * dropEvery を決めると、その回数ごとに1つ落とす
   */
  dropEvery = 0;
  private unreliableCount = 0;
  sendUnreliable = (peerId: string, data: string): void => {
    this.unreliableCount += 1;
    if (this.dropEvery > 0 && this.unreliableCount % this.dropEvery === 0) return;
    const wait = Math.floor(Math.random() * this.hub.latencyMs * 4);
    setTimeout(() => {
      this.hub.clients.get(peerId)?.packetCbs.forEach((cb) => cb(this.id, data));
    }, wait);
  };

  onPacket(cb: PacketCb): Unsubscribe {
    this.packetCbs.add(cb);
    return () => this.packetCbs.delete(cb);
  }
  onMemberJoined(cb: MemberCb): Unsubscribe {
    this.joinedCbs.add(cb);
    return () => this.joinedCbs.delete(cb);
  }
  onMemberLeft(cb: MemberCb): Unsubscribe {
    this.leftCbs.add(cb);
    return () => this.leftCbs.delete(cb);
  }
}

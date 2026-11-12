/**
 * 2人対戦の盤面を、席0と席1を入れ替えて見せる。
 *
 * 画面（GameScreen）は「自分は席0・青緑」という前提で作ってある。
 * オンライン対戦では参加した側がエンジン上の席1になるので、
 * 画面に渡す直前に席を入れ替えた写しを作り、画面側には手を入れない。
 *
 * エンジンの状態そのもの（相手と一致させているもの）は書き換えない。
 * 手札（hand）は入れ替えの影響を受けないので、同じ配列をそのまま渡す
 * （画面は「置いた印」の変化を手札の配列から読んでいる）。
 *
 * React Native に依存しない。
 */
import type { GameState } from '../game/engine';

const flip = (seat: number) => (seat === 0 ? 1 : seat === 1 ? 0 : seat);

export function mirrorState(s: GameState): GameState {
  if (s.playerCount !== 2) return s;
  return {
    ...s,
    // マスの値は「席番号+1」
    board: s.board.map((v) => (v === 1 ? 2 : v === 2 ? 1 : v)),
    order: s.order.map(flip),
    current: flip(s.current),
    alive: [s.alive[1], s.alive[0]],
    eliminated: s.eliminated.map((e) => ({ ...e, seat: flip(e.seat) })),
    winner: s.winner === null ? null : flip(s.winner),
    loser: s.loser === null ? null : flip(s.loser),
  };
}

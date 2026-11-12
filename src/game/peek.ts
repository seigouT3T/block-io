/**
 * これから配られる手札を、対局を進めずに先読みする。
 * 対戦中に相手と自分の次の手札を見せるのに使う。
 *
 * 手札は種（seed）から決まる乱数で配られるので、同じ種から乱数を作り直し、
 * 最初の手番から配り方（engine の dealHand）をなぞれば、次に出てくるピースが分かる。
 * 2人対戦では後の人の手札が先の人に合わせて引き直されるため、
 * 乱数を何回使ったかは配った枚数からは分からない。だから毎回最初からなぞる。
 * 対局の状態には触らず、ここで外から計算している。
 * そのため engine.ts の乱数の使い方（手番の順番を混ぜる → 手番ごとに dealHand）に
 * 依存している。そこを変えたら tests/peek.test.ts が落ちる。
 */
import { dealHand, type GameState, type HandItem } from './engine';
import type { Piece } from './pieces';
import { createRng } from './rng';

export interface UpcomingHand {
  seat: number;
  hand: HandItem[];
}

/**
 * これから回ってくる手番を、近い順に turns 手番ぶん返す。決着していたら空。
 * 途中で誰かが脱落すると順番がずれるので、脱落は起きないものとして数える
 * （配られた瞬間に詰んで脱落した人がいても、手札の並びそのものは変わらない）。
 */
export function peekNextHands(state: GameState, turns: number): UpcomingHand[] {
  if (state.finished) return [];

  const rand = createRng(state.seed);
  // 手番の順番を混ぜるのに (人数 - 1) 回使っている
  for (let i = 0; i < state.playerCount - 1; i++) rand();

  // engine の startTurn と同じ配り方で、手番 turn の手札を引く
  let prev: Piece[] = [];
  const deal = (turn: number) => {
    const match = state.playerCount === 2 && turn % 2 === 0 ? prev.map((p) => p.size) : null;
    prev = dealHand(rand, state.handSize, match);
    return prev;
  };
  // ここまでに配られた分を読み飛ばす
  for (let turn = 1; turn <= state.turnNumber; turn++) deal(turn);

  const result: UpcomingHand[] = [];
  let turnIndex = state.turnIndex;
  for (let t = 0; t < turns; t++) {
    // 次に手番が回る人（engine の advanceTurn と同じ選び方）
    let next: number | null = null;
    for (let step = 1; step <= state.playerCount; step++) {
      const i = (turnIndex + step) % state.order.length;
      if (state.alive[state.order[i]]) { next = i; break; }
    }
    if (next === null) break;
    turnIndex = next;

    const hand: HandItem[] = deal(state.turnNumber + 1 + t).map((piece) => ({
      pieceId: piece.id,
      name: piece.name,
      cells: piece.cells,
      width: piece.width,
      height: piece.height,
      size: piece.size,
      used: false,
    }));
    result.push({ seat: state.order[turnIndex], hand });
  }
  return result;
}

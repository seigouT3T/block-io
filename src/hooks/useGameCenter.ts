/**
 * Game Center の状態を画面から読む（src/gamecenter/gameCenter.ts）。
 * 使い始めたとき（と、自分のレートが変わったとき）に、サインイン・レートの送信・ランキングの読み込みをする。
 */
import { useEffect, useState } from 'react';

import { getGameCenter, startGameCenter, subscribeGameCenter, type GameCenterState } from '../gamecenter/gameCenter';

export function useGameCenter(myRating: number | null): GameCenterState {
  const [state, setState] = useState(getGameCenter);
  useEffect(() => subscribeGameCenter(setState), []);
  useEffect(() => {
    if (myRating === null) return;
    void startGameCenter(myRating);
  }, [myRating]);
  return state;
}

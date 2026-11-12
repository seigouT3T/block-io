/**
 * ランク。レート500ごとに7段階（ブロンズ・シルバー・ゴールド・プラチナ・ダイヤモンド・マスター・レジェンド）。
 *
 *   0〜499 ブロンズ / 500〜 シルバー / 1000〜 ゴールド / 1500〜 プラチナ / 2000〜 ダイヤモンド / 2500〜 マスター / 3000〜 レジェンド
 *
 * レートは0から始まり、うまい人で3000くらい（rating.ts）。CPU の強さ（100・950・1700・2700）とも
 * おおよそ段が分かれるようにしている。
 * 今は下がったらすぐ下のランクに戻る（降格の猶予は無い）。
 * 名前は i18n（strings の rank.names）、印の見た目は src/ui/RankEmblem.tsx。
 *
 * React Native を import しない（サーバーでも同じ計算をするため）。
 */

/** 1つのランクの幅（レート） */
export const RANK_STEP = 500;
/** ランクの数 */
export const RANK_COUNT = 7;

/** レートからランクの番号（0 = ブロンズ 〜 6 = レジェンド）を出す */
export function rankOf(rating: number): number {
  if (!Number.isFinite(rating) || rating < 0) return 0;
  return Math.min(RANK_COUNT - 1, Math.floor(rating / RANK_STEP));
}

/** そのランクが始まるレート */
export function rankFloor(rank: number): number {
  return Math.max(0, Math.min(RANK_COUNT - 1, rank)) * RANK_STEP;
}

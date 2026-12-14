export function expected(player: number, opponent: number): number {
  return 1 / (1 + Math.pow(10, (opponent - player) / 400));
}

/** New puzzle rating after an attempt. Moves faster while the rating is still settling. */
export function updateRating(player: number, puzzle: number, success: boolean, attempts: number): number {
  const k = attempts < 20 ? 48 : attempts < 100 ? 28 : 16;
  return Math.round(player + k * ((success ? 1 : 0) - expected(player, puzzle)));
}

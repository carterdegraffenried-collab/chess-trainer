// Turning engine evaluations into "how bad was that move" judgements.
import type { Score } from './engine';

/** Lichess-style winning chances in [-1, 1] from White's point of view. */
export function winningChances(s: Score): number {
  if (s.mate !== undefined) return s.mate > 0 ? 1 : -1;
  const cp = Math.max(-1000, Math.min(1000, s.cp ?? 0));
  return 2 / (1 + Math.exp(-0.00368208 * cp)) - 1;
}

export type Judgement = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

/**
 * Judges a move by how much it dropped the mover's winning chances.
 * `before` is the eval of the position before the move, `after` the eval after it,
 * both from White's point of view.
 */
export function judge(before: Score, after: Score, moverIsWhite: boolean): { judgement: Judgement; loss: number } {
  const sign = moverIsWhite ? 1 : -1;
  const loss = Math.max(0, (winningChances(before) - winningChances(after)) * sign);
  // Same thresholds Lichess uses for its game reports.
  const judgement: Judgement =
    loss >= 0.3 ? 'blunder' : loss >= 0.2 ? 'mistake' : loss >= 0.1 ? 'inaccuracy' : loss >= 0.03 ? 'good' : 'best';
  return { judgement, loss };
}

/** Lichess-style per-move accuracy (0-100) from winning-percentage drop. */
export function moveAccuracy(before: Score, after: Score, moverIsWhite: boolean): number {
  const pct = (s: Score) => 50 + 50 * winningChances(s) * (moverIsWhite ? 1 : -1);
  const drop = Math.max(0, pct(before) - pct(after));
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669));
}

export function formatScore(s: Score): string {
  if (s.mate !== undefined) return `#${s.mate}`;
  const v = (s.cp ?? 0) / 100;
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
}

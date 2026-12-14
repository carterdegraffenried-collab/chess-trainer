// Critical moments: the turning points of a game where your move changed the result.
import type { Game } from './db';
import { winningChances } from './analysis';
import { positionsFromPgn } from './gameAnalysis';
import { pvToSan } from './chessutil';

export interface Moment {
  id: string;
  gameId: string;
  /** Index of the position where you were to move. */
  index: number;
  fen: string;
  userColor: 'white' | 'black';
  played: string;
  best: string;
  bestLine: string[];
  /** Drop in your winning chances (0..2). */
  loss: number;
  /** Your evaluation (centipawns, your point of view) before the move: the target to hold. */
  targetCp: number;
  kind: 'turningPoint' | 'missedPunish';
  moveNumber: number;
  opponent: string;
  date: number;
}

/** The 3-5 biggest swings caused by your moves in an analysed game, in game order. */
export function criticalMoments(game: Game, max = 5, minLoss = 0.15): Moment[] {
  const a = game.analysis;
  if (!a) return [];
  const positions = positionsFromPgn(game.pgn);
  const sign = game.userColor === 'white' ? 1 : -1;
  const wc = (i: number) => winningChances({ cp: (a.evals[i] ?? 0) * sign });
  const out: Moment[] = [];
  for (let i = 1; i < positions.length; i++) {
    const moverWhite = positions[i - 1].fen.split(' ')[1] === 'w';
    if (moverWhite !== (game.userColor === 'white')) continue;
    const loss = wc(i - 1) - wc(i);
    if (loss < minLoss || !a.best[i - 1]) continue;
    // Did the opponent just hand you a chance (their previous move gained you a lot)?
    const gained = i >= 2 ? wc(i - 1) - wc(i - 2) : 0;
    out.push({
      id: `${game.id}@${i - 1}`,
      gameId: game.id,
      index: i - 1,
      fen: positions[i - 1].fen,
      userColor: game.userColor,
      played: positions[i].san!,
      best: pvToSan(positions[i - 1].fen, [a.best[i - 1]])[0] ?? a.best[i - 1],
      bestLine: pvToSan(positions[i - 1].fen, a.pvs?.[i - 1] ?? [a.best[i - 1]], 6),
      loss,
      targetCp: (a.evals[i - 1] ?? 0) * sign,
      kind: gained >= 0.2 ? 'missedPunish' : 'turningPoint',
      moveNumber: Math.ceil(i / 2),
      opponent: game.userColor === 'white' ? game.black : game.white,
      date: game.date,
    });
  }
  return out
    .sort((x, y) => y.loss - x.loss)
    .slice(0, max)
    .sort((x, y) => x.index - y.index);
}

/** Replay succeeds if, after your moves, the engine rates your position about as well as the target. */
export function replaySucceeded(targetCp: number, finalCpYourView: number): boolean {
  const target = winningChances({ cp: targetCp });
  const now = winningChances({ cp: finalCpYourView });
  return now >= target - 0.12 || now >= 0.6;
}

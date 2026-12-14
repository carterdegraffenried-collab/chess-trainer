// How you use your clock, from the clock times in your games.
import type { Game } from './db';
import { moveTimes } from './clocks';
import { positionsFromPgn } from './gameAnalysis';
import { phaseOf } from './chessutil';

export interface TimeUse {
  games: number;
  moves: number;
  avgByPhase: Record<'opening' | 'middlegame' | 'endgame', number>;
  /** Share of your moves played in under 5 seconds. */
  fastShare: number;
  longThinks: number;
  /** Mistakes+blunders per 100 moves, by how long you took and how much time you had. */
  errorRateFast: number;
  errorRateNormal: number;
  errorRateLowClock: number;
  /** How many analysed moves each error rate is based on. */
  samples: { fast: number; normal: number; low: number };
  /** Share of games where your clock fell below 1 minute. */
  timeTroubleShare: number;
  /** Share of your clock used by move 10. */
  openingShare: number;
  lossesOnTime: number;
  losses: number;
  insights: string[];
}

export function endReasonOf(g: Game): string | undefined {
  if (g.endReason) return g.endReason;
  const term = /\[Termination "([^"]+)"\]/.exec(g.pgn)?.[1]?.toLowerCase() ?? '';
  if (term.includes('time')) return 'time';
  if (term.includes('checkmate')) return 'checkmate';
  if (term.includes('resign')) return 'resign';
  if (term.includes('abandon')) return 'abandon';
  if (term.includes('drawn') || term.includes('draw')) return 'draw';
  return undefined;
}

export function timeUse(games: Game[]): TimeUse | null {
  const phaseSum = { opening: 0, middlegame: 0, endgame: 0 };
  const phaseN = { opening: 0, middlegame: 0, endgame: 0 };
  let moves = 0, fast = 0, longThinks = 0, troubleGames = 0, used = 0;
  let fastErr = 0, fastN = 0, normErr = 0, normN = 0, lowErr = 0, lowN = 0;
  let openingShareSum = 0, openingShareN = 0;
  for (const g of games) {
    let positions;
    try {
      positions = positionsFromPgn(g.pgn);
    } catch {
      continue;
    }
    const times = moveTimes(g.pgn, g.timeControl, positions.length - 1);
    if (!times) continue;
    used++;
    const userWhite = g.userColor === 'white';
    const mine = times.filter((t) => t.white === userWhite);
    if (!mine.length) continue;
    const start = mine[0].left + mine[0].spent;
    let trouble = false;
    for (const t of mine) {
      moves++;
      const ph = phaseOf(positions[t.ply - 1].fen, t.ply - 1);
      phaseSum[ph] += t.spent;
      phaseN[ph]++;
      if (t.spent < 5) fast++;
      if (t.spent >= 60) longThinks++;
      if (t.left < 60) trouble = true;
      const j = g.analysis?.judgements[t.ply];
      if (g.analysis) {
        const err = j === 'mistake' || j === 'blunder' ? 1 : 0;
        if (t.left < 60) {
          lowN++;
          lowErr += err;
        } else if (t.spent < 5) {
          fastN++;
          fastErr += err;
        } else {
          normN++;
          normErr += err;
        }
      }
    }
    if (trouble) troubleGames++;
    const at10 = mine[Math.min(9, mine.length - 1)];
    if (start > 0 && mine.length >= 10) {
      openingShareSum += (start - at10.left) / start;
      openingShareN++;
    }
  }
  if (!used || !moves) return null;
  const losses = games.filter((g) => g.result === 'loss');
  const tu: TimeUse = {
    games: used,
    moves,
    avgByPhase: {
      opening: phaseN.opening ? phaseSum.opening / phaseN.opening : 0,
      middlegame: phaseN.middlegame ? phaseSum.middlegame / phaseN.middlegame : 0,
      endgame: phaseN.endgame ? phaseSum.endgame / phaseN.endgame : 0,
    },
    fastShare: fast / moves,
    longThinks,
    errorRateFast: fastN ? (100 * fastErr) / fastN : 0,
    errorRateNormal: normN ? (100 * normErr) / normN : 0,
    errorRateLowClock: lowN ? (100 * lowErr) / lowN : 0,
    samples: { fast: fastN, normal: normN, low: lowN },
    timeTroubleShare: troubleGames / used,
    openingShare: openingShareN ? openingShareSum / openingShareN : 0,
    lossesOnTime: losses.filter((g) => endReasonOf(g) === 'time').length,
    losses: losses.length,
    insights: [],
  };
  tu.insights = timeInsights(tu, fastN, lowN);
  return tu;
}

function timeInsights(t: TimeUse, fastN: number, lowN: number): string[] {
  const out: string[] = [];
  if (t.losses >= 3 && t.lossesOnTime / t.losses >= 0.2) {
    out.push(`${t.lossesOnTime} of your ${t.losses} losses were on time. Playing the opening faster would save points.`);
  }
  if (fastN >= 30 && t.errorRateNormal > 0 && t.errorRateFast >= 1.5 * t.errorRateNormal) {
    out.push(`You make ${(t.errorRateFast / t.errorRateNormal).toFixed(1)}× more mistakes on moves you play in under 5 seconds. Slow down on captures and checks.`);
  }
  if (lowN >= 20 && t.errorRateNormal > 0 && t.errorRateLowClock >= 1.5 * t.errorRateNormal) {
    out.push(`With under a minute left, your mistake rate jumps to ${t.errorRateLowClock.toFixed(0)} per 100 moves (vs ${t.errorRateNormal.toFixed(0)} normally).`);
  }
  if (t.openingShare >= 0.3) {
    out.push(`You use ${Math.round(t.openingShare * 100)}% of your clock in the first 10 moves. Aim for under 20% by knowing your openings.`);
  }
  if (t.timeTroubleShare >= 0.4) out.push(`You get into time trouble (under 1 minute) in ${Math.round(t.timeTroubleShare * 100)}% of games.`);
  if (t.fastShare >= 0.6) out.push(`${Math.round(t.fastShare * 100)}% of your moves take under 5 seconds. In 10-minute games you can afford to think more.`);
  if (!out.length) out.push('Your clock management looks healthy. Keep it up.');
  return out;
}

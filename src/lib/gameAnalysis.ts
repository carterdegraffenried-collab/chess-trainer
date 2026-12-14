// Engine review of a whole game: finds your inaccuracies, mistakes and blunders,
// tags what kind of error each was, and saves them as personal training positions.
import { Chess } from 'chess.js';
import type { Game, GameAnalysis, Mistake } from './db';
import type { Analysis, Score } from './engine';
import { judge, moveAccuracy } from './analysis';
import { moveToUci, phaseOf, uciToSan, pvToSan } from './chessutil';
import { newCard } from './srs';
import { explain, explanationText } from './explain';
import type { Judgement, SideStats } from './db';

export interface Position {
  fen: string;
  /** Move that led to this position (UCI), undefined for the start. */
  uci?: string;
  san?: string;
}

export function positionsFromPgn(pgn: string): Position[] {
  const c = new Chess();
  c.loadPgn(pgn);
  const history = c.history({ verbose: true });
  const replay = new Chess(history[0]?.before ?? c.fen());
  const out: Position[] = [{ fen: replay.fen() }];
  for (const m of history) {
    replay.move(m.san);
    out.push({ fen: replay.fen(), uci: moveToUci(m), san: m.san });
  }
  return out;
}

/** True when the game is already over in this position (engine has no move). */
export function isGameOver(fen: string): boolean {
  const c = new Chess(fen);
  return c.isCheckmate() || c.isStalemate() || c.isInsufficientMaterial();
}

const clampCp = (s: Score) => (s.mate !== undefined ? (s.mate > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, s.cp ?? 0)));

function isCapture(fen: string, uci?: string) {
  if (!uci) return false;
  const c = new Chess(fen);
  try {
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return m.isCapture() || m.isEnPassant();
  } catch {
    return false;
  }
}

function givesCheck(fen: string, uci?: string) {
  if (!uci) return false;
  const c = new Chess(fen);
  try {
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return c.inCheck();
  } catch {
    return false;
  }
}

/** Classifies the kind of error, given evals before/after and the engine's lines. */
export function motifsFor(
  fenBefore: string,
  before: Analysis,
  fenAfter: string,
  after: Analysis | null,
  moverIsWhite: boolean,
): string[] {
  const sign = moverIsWhite ? 1 : -1;
  const out: string[] = [];
  const hadMate = before.mate !== undefined && before.mate * sign > 0;
  const stillMate = after?.mate !== undefined && after.mate * sign > 0;
  if (hadMate && !stillMate) out.push('missedMate');
  if (after?.mate !== undefined && after.mate * sign < 0) out.push('allowedMate');
  else if (after && isCapture(fenAfter, after.bestmove)) out.push('hungMaterial');
  const bestIsForcing = isCapture(fenBefore, before.bestmove) || givesCheck(fenBefore, before.bestmove);
  if (!hadMate && bestIsForcing) out.push('missedTactic');
  const beforeCp = (before.cp ?? 0) * sign;
  if (!hadMate && beforeCp > 150 && out.length === 0) out.push('missedWin');
  if (out.length === 0) out.push('positional');
  return out;
}

export type Analyse = (fen: string) => Promise<Analysis>;

export async function analyseGame(
  game: Game,
  analyse: Analyse,
  depth: number,
  onProgress?: (done: number, total: number) => void,
): Promise<{ analysis: GameAnalysis; mistakes: Mistake[] }> {
  const positions = positionsFromPgn(game.pgn);
  const evals: Analysis[] = [];
  for (let i = 0; i < positions.length; i++) {
    if (isGameOver(positions[i].fen)) {
      const c = new Chess(positions[i].fen);
      const mated = c.isCheckmate();
      evals.push({ bestmove: '', pv: [], depth, ...(mated ? { mate: c.turn() === 'w' ? -1 : 1 } : { cp: 0 }) });
    } else {
      evals.push(await analyse(positions[i].fen));
    }
    onProgress?.(i + 1, positions.length);
  }

  const userIsWhite = game.userColor === 'white';
  const judgements: GameAnalysis['judgements'] = [null];
  const counts = { inaccuracy: 0, mistake: 0, blunder: 0 };
  const accs: number[] = [];
  const emptyCounts = (): Record<Judgement, number> => ({ best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 });
  const side = { white: { accs: [] as number[], counts: emptyCounts() }, black: { accs: [] as number[], counts: emptyCounts() } };
  const mistakes: Mistake[] = [];
  for (let ply = 1; ply < positions.length; ply++) {
    const moverIsWhite = positions[ply - 1].fen.split(' ')[1] === 'w';
    const before = evals[ply - 1];
    const after = evals[ply];
    const { judgement, loss } = judge(before, after, moverIsWhite);
    judgements.push(judgement);
    const sd = side[moverIsWhite ? 'white' : 'black'];
    sd.accs.push(moveAccuracy(before, after, moverIsWhite));
    sd.counts[judgement]++;
    if (moverIsWhite !== userIsWhite) continue;
    accs.push(moveAccuracy(before, after, moverIsWhite));
    if (judgement === 'inaccuracy' || judgement === 'mistake' || judgement === 'blunder') counts[judgement]++;
    if ((judgement === 'mistake' || judgement === 'blunder') && before.bestmove && before.bestmove !== positions[ply].uci) {
      const fen = positions[ply - 1].fen;
      const id = `${game.id}#${ply}`;
      mistakes.push({
        id,
        gameId: game.id,
        ply,
        fen,
        played: positions[ply].uci!,
        playedSan: positions[ply].san!,
        best: before.bestmove,
        bestSan: uciToSan(fen, before.bestmove),
        pv: pvToSan(fen, before.pv),
        loss,
        judgement,
        phase: phaseOf(fen, ply - 1),
        motifs: motifsFor(fen, before, positions[ply].fen, after.bestmove ? after : null, moverIsWhite),
        explanation: explanationText(
          explain({ fen, played: positions[ply].uci!, best: before.bestmove, bestPv: before.pv, replyPv: after.pv, before, after }),
        ),
        card: newCard(id),
      });
    }
  }
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 100);
  const accuracy = mean(accs);
  const round1 = (x: number) => Math.round(x * 10) / 10;
  const sides: { white: SideStats; black: SideStats } = {
    white: { accuracy: round1(mean(side.white.accs)), counts: side.white.counts },
    black: { accuracy: round1(mean(side.black.accs)), counts: side.black.counts },
  };
  return {
    analysis: {
      depth,
      accuracy: round1(accuracy),
      counts,
      sides,
      scores: evals.map((e) => (e.mate !== undefined ? { mate: e.mate } : { cp: e.cp ?? 0 })),
      pvs: evals.map((e) => e.pv.slice(0, 8)),
      evals: evals.map(clampCp),
      judgements,
      best: evals.map((e) => e.bestmove),
      analysedAt: Date.now(),
    },
    mistakes,
  };
}

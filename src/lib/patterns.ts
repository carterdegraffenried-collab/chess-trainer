// "Your blunder patterns": groups the mistakes from your games into recurring
// habits, and counts how often each one actually decided a game.
import type { Game, Mistake } from './db';
import { winningChances } from './analysis';
import { isBackRankMate, isForkMove, lostPieceType, winsFreePiece } from './explain';
import { moveTimes } from './clocks';
import { positionsFromPgn } from './gameAnalysis';

export interface PatternDef {
  id: string;
  name: string;
  advice: string;
  theme?: string;
}

export const PATTERNS: Record<string, PatternDef> = {
  hangQueen: { id: 'hangQueen', name: 'Hanging your queen', advice: 'Before every queen move, check every enemy piece that could attack the new square.', theme: 'hangingPiece' },
  hangRook: { id: 'hangRook', name: 'Losing a rook', advice: 'Rooks on open files and back ranks get skewered and forked. Check checks and forks before you move.', theme: 'hangingPiece' },
  hangMinor: { id: 'hangMinor', name: 'Leaving a piece undefended', advice: 'After choosing a move, ask: is every piece of mine still defended? Loose pieces drop off.', theme: 'hangingPiece' },
  hangPawn: { id: 'hangPawn', name: 'Dropping pawns', advice: 'Count attackers and defenders on your pawns before you move a defender away.', theme: 'hangingPiece' },
  backRank: { id: 'backRank', name: 'Back-rank weakness', advice: 'Make luft (h3/h6) once the position calms down, and keep a rook or the queen covering your back rank.', theme: 'backRankMate' },
  allowedMate: { id: 'allowedMate', name: 'Missing mating threats', advice: 'Every move, look at your king first: which enemy pieces are aimed at it, and what checks do they have?', theme: 'defensiveMove' },
  missedMate: { id: 'missedMate', name: 'Missing checkmates', advice: 'When the enemy king is short of squares, look at every check first, even sacrifices.', theme: 'mateIn2' },
  missedFork: { id: 'missedFork', name: 'Missing forks', advice: 'Look for squares where one piece (especially a knight) attacks two things at once.', theme: 'fork' },
  missedFreePiece: { id: 'missedFreePiece', name: 'Not taking free material', advice: 'When your opponent moves, ask what it left undefended. Free pieces are your easiest wins.', theme: 'hangingPiece' },
  missedTactic: { id: 'missedTactic', name: 'Missing tactics', advice: 'Scan checks, captures and threats on every move before choosing a quiet one.', theme: 'middlegame' },
  missedWin: { id: 'missedWin', name: 'Not converting a winning position', advice: 'When ahead, look for forcing moves first and trade pieces to simplify.', theme: 'crushing' },
  positional: { id: 'positional', name: 'Slow positional slips', advice: 'In quiet positions, improve your worst piece and ask what your opponent wants next.', theme: 'quietMove' },
  rushed: { id: 'rushed', name: 'Moving too fast', advice: 'These mistakes came on moves you played in under 5 seconds while you still had time. Take a breath on every capture and check.' },
  timeTrouble: { id: 'timeTrouble', name: 'Errors in time trouble', advice: 'You spend too long early and then blunder under a minute. Play your opening faster and keep 2+ minutes for the end.' },
  openingSlip: { id: 'openingSlip', name: 'Going wrong in the opening', advice: 'Learn the ideas of your main openings (see Learn → Your repertoire) so the first moves are automatic.', theme: 'opening' },
  endgameSlip: { id: 'endgameSlip', name: 'Endgame mistakes', advice: 'Activate your king in the endgame and learn the key positions in Learn → Endgames.', theme: 'endgame' },
};

export interface PatternStat {
  def: PatternDef;
  count: number;
  games: number;
  /** Games you lost where this mistake turned a playable position into a lost one. */
  decisive: number;
  lastSeen: number;
  mistakeIds: string[];
}

export interface Tagged {
  mistake: Mistake;
  tags: string[];
  decisive: boolean;
}

/** Tags one mistake with its pattern(s). `game` supplies the engine lines and clocks. */
export function tagMistake(m: Mistake, game?: Game, times?: ReturnType<typeof moveTimes>): Tagged {
  const tags: string[] = [];
  const a = game?.analysis;
  const replyPv = a?.pvs?.[m.ply] ?? [];
  // Primary (what kind of error)
  if (m.motifs.includes('allowedMate')) tags.push(isBackRankMate(m.fen, m.played, replyPv) ? 'backRank' : 'allowedMate');
  else if (m.motifs.includes('missedMate')) tags.push('missedMate');
  else {
    const lost = m.motifs.includes('hungMaterial') ? lostPieceType(m.fen, m.played, replyPv) : null;
    if (lost === 'q') tags.push('hangQueen');
    else if (lost === 'r') tags.push('hangRook');
    else if (lost === 'n' || lost === 'b') tags.push('hangMinor');
    else if (lost === 'p') tags.push('hangPawn');
    else if (isForkMove(m.fen, m.best)) tags.push('missedFork');
    else if (winsFreePiece(m.fen, m.best)) tags.push('missedFreePiece');
    else if (m.motifs.includes('missedTactic')) tags.push('missedTactic');
    else if (m.motifs.includes('missedWin')) tags.push('missedWin');
    else if (m.motifs.includes('hungMaterial')) tags.push('hangMinor');
    else tags.push('positional');
  }
  // Context
  if (m.phase === 'opening') tags.push('openingSlip');
  if (m.phase === 'endgame') tags.push('endgameSlip');
  const t = times?.[m.ply - 1];
  if (t) {
    if (t.left < 60) tags.push('timeTrouble');
    else if (t.spent < 5) tags.push('rushed');
  }
  // Decisive: you were fine before and clearly lost after, and lost the game.
  let decisive = false;
  if (a && game?.result === 'loss') {
    const sign = game.userColor === 'white' ? 1 : -1;
    const before = winningChances({ cp: (a.evals[m.ply - 1] ?? 0) * sign });
    const after = winningChances({ cp: (a.evals[m.ply] ?? 0) * sign });
    decisive = before > -0.3 && after < -0.5;
  }
  return { mistake: m, tags, decisive };
}

export function tagAll(games: Game[], mistakes: Mistake[]): Tagged[] {
  const byId = new Map(games.map((g) => [g.id, g]));
  const timesCache = new Map<string, ReturnType<typeof moveTimes>>();
  const out: Tagged[] = [];
  for (const m of mistakes) {
    const g = byId.get(m.gameId);
    if (!g) continue;
    if (!timesCache.has(g.id)) {
      let times: ReturnType<typeof moveTimes> = null;
      try {
        const plies = positionsFromPgn(g.pgn).length - 1;
        times = moveTimes(g.pgn, g.timeControl, plies);
      } catch {
        times = null;
      }
      timesCache.set(g.id, times);
    }
    out.push(tagMistake(m, g, timesCache.get(g.id)));
  }
  return out;
}

export function patternStats(games: Game[], mistakes: Mistake[]): PatternStat[] {
  const byGame = new Map(games.map((g) => [g.id, g]));
  const stats = new Map<string, PatternStat & { gameSet: Set<string>; lostSet: Set<string> }>();
  for (const t of tagAll(games, mistakes)) {
    for (const tag of t.tags) {
      const def = PATTERNS[tag];
      if (!def) continue;
      const s = stats.get(tag) ?? { def, count: 0, games: 0, decisive: 0, lastSeen: 0, mistakeIds: [], gameSet: new Set<string>(), lostSet: new Set<string>() };
      s.count++;
      s.gameSet.add(t.mistake.gameId);
      if (t.decisive) s.lostSet.add(t.mistake.gameId);
      s.lastSeen = Math.max(s.lastSeen, byGame.get(t.mistake.gameId)?.date ?? 0);
      s.mistakeIds.push(t.mistake.id);
      stats.set(tag, s);
    }
  }
  return [...stats.values()]
    .map(({ gameSet, lostSet, ...s }) => ({ ...s, games: gameSet.size, decisive: lostSet.size }))
    .sort((a, b) => b.decisive * 3 + b.count - (a.decisive * 3 + a.count));
}

/** Context tags (when it went wrong: phase or clock) rather than what went wrong. */
export const CONTEXT_PATTERNS = new Set(['openingSlip', 'endgameSlip', 'rushed', 'timeTrouble']);

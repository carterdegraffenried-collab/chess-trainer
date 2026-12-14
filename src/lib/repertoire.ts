// "Your repertoire": what you actually play in your games, where you leave
// known theory, and where you tend to lose the edge.
import type { Game } from './db';
import { theoryExit, type Book, type TheoryExit } from './book';
import { positionsFromPgn } from './gameAnalysis';
import { pvToSan } from './chessutil';
import { winningChances } from './analysis';

export interface Leak {
  ply: number;
  san: string;
  bestSan: string;
  /** Your moves leading up to (not including) the leak. */
  prefix: string[];
  count: number;
}

export interface ExitStat {
  ply: number;
  san: string;
  byUser: boolean;
  bookMoves: string[];
  count: number;
  prefix: string[];
}

export interface RepLine {
  key: string;
  side: 'white' | 'black';
  family: string;
  eco: string;
  games: number;
  score: number;
  mainLine: string[];
  exit: ExitStat | null;
  leak: Leak | null;
  /** Average of your winning chances (-1..1) after move 12, if reviewed. */
  afterOpening: number | null;
  gameIds: string[];
}

interface GameInfo {
  game: Game;
  sans: string[];
  exit: TheoryExit | null;
  family: string;
}

const top = <T>(m: Map<string, { n: number; v: T }>) => [...m.values()].sort((a, b) => b.n - a.n)[0];

export function buildRepertoire(games: Game[], book: Book): RepLine[] {
  const infos: GameInfo[] = [];
  for (const g of games) {
    let positions;
    try {
      positions = positionsFromPgn(g.pgn);
    } catch {
      continue;
    }
    if (positions.length < 4) continue;
    const fens = positions.map((p) => p.fen);
    const sans = positions.slice(1).map((p) => p.san!);
    const exit = theoryExit(book, fens, sans, g.userColor);
    const name = exit?.opening || g.opening || 'Unknown opening';
    infos.push({ game: g, sans, exit, family: name.split(':')[0].trim() });
  }

  const groups = new Map<string, GameInfo[]>();
  for (const i of infos) {
    const k = `${i.game.userColor}|${i.family}`;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }

  const lines: RepLine[] = [];
  for (const [key, gs] of groups) {
    const side = gs[0].game.userColor;
    const exits = new Map<string, { n: number; v: ExitStat }>();
    const leaks = new Map<string, { n: number; v: Leak }>();
    const prefixes = new Map<string, { n: number; v: string[] }>();
    let score = 0;
    let after = 0;
    let afterN = 0;
    for (const i of gs) {
      const g = i.game;
      score += g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0;
      if (i.exit) {
        const k = `${i.exit.ply}|${i.exit.san}`;
        const e = exits.get(k) ?? { n: 0, v: { ply: i.exit.ply, san: i.exit.san, byUser: i.exit.byUser, bookMoves: i.exit.bookMoves, count: 0, prefix: i.sans.slice(0, i.exit.ply - 1) } };
        e.n++;
        e.v.count = e.n;
        exits.set(k, e);
      }
      const a = g.analysis;
      if (a) {
        const positions = positionsFromPgn(g.pgn);
        for (let p = 1; p < Math.min(positions.length, 31); p++) {
          const moverWhite = positions[p - 1].fen.split(' ')[1] === 'w';
          if (moverWhite !== (side === 'white')) continue;
          const j = a.judgements[p];
          if (j !== 'inaccuracy' && j !== 'mistake' && j !== 'blunder') continue;
          const bestSan = pvToSan(positions[p - 1].fen, [a.best[p - 1]])[0];
          if (!bestSan) break;
          const k = `${p}|${i.sans[p - 1]}`;
          const l = leaks.get(k) ?? { n: 0, v: { ply: p, san: i.sans[p - 1], bestSan, prefix: i.sans.slice(0, p - 1), count: 0 } };
          l.n++;
          l.v.count = l.n;
          leaks.set(k, l);
          break; // only the first slip per game
        }
        if (a.evals.length > 24) {
          after += winningChances({ cp: a.evals[24] * (side === 'white' ? 1 : -1) });
          afterN++;
        }
      }
    }
    const exit = top(exits)?.v ?? null;
    // Main line: most common sequence up to the usual exit (or 12 plies), ending on your move.
    const len = Math.max(2, Math.min(exit ? exit.ply - 1 : 12, 16));
    for (const i of gs) {
      let seq = i.sans.slice(0, len);
      const userParity = side === 'white' ? 1 : 0;
      while (seq.length && seq.length % 2 !== userParity) seq = seq.slice(0, -1);
      const k = seq.join(' ');
      const e = prefixes.get(k) ?? { n: 0, v: seq };
      e.n++;
      prefixes.set(k, e);
    }
    lines.push({
      key,
      side,
      family: gs[0].family,
      eco: gs.find((i) => i.exit?.eco)?.exit?.eco ?? '',
      games: gs.length,
      score: score / gs.length,
      mainLine: top(prefixes)?.v ?? [],
      exit,
      leak: top(leaks)?.v ?? null,
      afterOpening: afterN ? after / afterN : null,
      gameIds: gs.map((i) => i.game.id),
    });
  }
  return lines.sort((a, b) => b.games - a.games);
}

/** Your first-move choices and replies, e.g. "1.e4 in 92% of White games". */
export function firstMoves(games: Game[]) {
  const white = new Map<string, number>();
  const blackVsE4 = new Map<string, number>();
  const blackVsD4 = new Map<string, number>();
  for (const g of games) {
    let w: string | undefined;
    let b: string | undefined;
    try {
      const ps = positionsFromPgn(g.pgn);
      [w, b] = [ps[1]?.san, ps[2]?.san];
    } catch {
      continue;
    }
    if (!w || !b) continue;
    if (g.userColor === 'white') white.set(w, (white.get(w) ?? 0) + 1);
    else if (w === 'e4') blackVsE4.set(b, (blackVsE4.get(b) ?? 0) + 1);
    else if (w === 'd4') blackVsD4.set(b, (blackVsD4.get(b) ?? 0) + 1);
  }
  const fmt = (m: Map<string, number>) => {
    const total = [...m.values()].reduce((a, b) => a + b, 0);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([move, n]) => ({ move, n, share: n / total }));
  };
  return { white: fmt(white), blackVsE4: fmt(blackVsE4), blackVsD4: fmt(blackVsD4) };
}

/** Drill line that replaces your usual slip with the engine's move. */
export const leakFixLine = (l: Leak) => [...l.prefix, l.bestSan];

// Plain-language explanations of why one move is better than another, built
// from the engine's lines: material won/lost, mates, forks, hanging pieces.
import { Chess, type Square } from 'chess.js';
import type { Score } from './engine';
import { playUci, pvToSan } from './chessutil';
import { formatScore } from './analysis';

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export function materialBalance(fen: string, color: 'w' | 'b'): number {
  let bal = 0;
  for (const ch of fen.split(' ')[0]) {
    const v = VALUE[ch.toLowerCase()];
    if (v === undefined) continue;
    const own = (ch === ch.toUpperCase()) === (color === 'w');
    bal += own ? v : -v;
  }
  return bal;
}

/**
 * Material change for `color` along a line, measured after an even number of
 * plies (both sides have moved) so a half-finished trade isn't counted.
 */
export function materialSwing(fen: string, line: string[], color: 'w' | 'b', maxPlies = 8): number {
  const start = materialBalance(fen, color);
  const c = new Chess(fen);
  let result = 0;
  const plies = Math.min(line.length, maxPlies);
  for (let i = 0; i < plies; i++) {
    if (!playUci(c, line[i])) break;
    if (i % 2 === 1 || plies === 1) result = materialBalance(c.fen(), color) - start;
  }
  return result;
}

function describeGain(points: number): string {
  if (points >= 8) return 'the queen';
  if (points >= 5) return 'a rook';
  if (points >= 2.5) return 'a piece';
  if (points >= 1.5) return 'two pawns';
  return 'a pawn';
}

/** Enemy pieces (worth 3+, or the king) attacked by the piece standing on `sq`. */
export function forkTargets(c: Chess, sq: Square): string[] {
  const me = c.get(sq);
  if (!me) return [];
  const targets: string[] = [];
  for (const row of c.board()) {
    for (const p of row) {
      if (!p || p.color === me.color) continue;
      if (p.type !== 'k' && VALUE[p.type] < 3) continue;
      if (c.attackers(p.square, me.color).includes(sq)) targets.push(p.type === 'k' ? 'king' : `${NAME[p.type]} on ${p.square}`);
    }
  }
  return targets;
}

export interface Explanation {
  /** Why your move was a problem. */
  yours: string[];
  /** Why the better move works. */
  better: string[];
  bestSan: string;
  bestLine: string[];
  theirLine: string[];
}

export interface ExplainInput {
  fen: string;
  played: string;
  best: string;
  bestPv: string[];
  /** Opponent's best line in the position after your move. */
  replyPv: string[];
  before: Score;
  after: Score;
}

export function explain(i: ExplainInput): Explanation {
  const color = i.fen.split(' ')[1] as 'w' | 'b';
  const sign = color === 'w' ? 1 : -1;
  const bestLine = pvToSan(i.fen, i.bestPv.length ? i.bestPv : [i.best], 6);
  const c0 = new Chess(i.fen);
  const playedMove = playUci(c0, i.played);
  const afterFen = c0.fen();
  const theirLine = pvToSan(afterFen, i.replyPv, 6);
  const playedSan = playedMove?.san ?? i.played;
  const bestSan = bestLine[0] ?? i.best;
  const yours: string[] = [];
  const better: string[] = [];

  // --- What went wrong with your move ---
  if (i.after.mate !== undefined && i.after.mate * sign < 0) {
    yours.push(`After ${playedSan}, your opponent has a forced mate in ${Math.abs(i.after.mate)}: ${theirLine.join(' ')}.`);
  } else {
    const lost = -materialSwing(i.fen, [i.played, ...i.replyPv], color);
    if (lost >= 1) {
      // Name the most valuable piece of yours they take along the line.
      const c = new Chess(afterFen);
      let what = '';
      let whatValue = 0;
      let firstTakesMoved = false;
      const movedTo = i.played.slice(2, 4);
      for (const [k, u] of i.replyPv.slice(0, 6).entries()) {
        const target = c.get(u.slice(2, 4) as Square);
        if (!playUci(c, u)) break;
        if (target && target.color === color && VALUE[target.type] > whatValue) {
          whatValue = VALUE[target.type];
          what = `${NAME[target.type]} on ${u.slice(2, 4)}`;
          if (k === 0 && u.slice(2, 4) === movedTo) firstTakesMoved = true;
        }
      }
      const line = theirLine.slice(0, 3).join(' ');
      if (firstTakesMoved && playedMove && what.endsWith(movedTo)) {
        yours.push(`${playedSan} puts your ${NAME[playedMove.piece]} on ${movedTo}, where it can just be taken: ${line}.`);
      } else if (what) {
        yours.push(`After ${playedSan}, your opponent wins your ${what} (${describeGain(lost)} overall): ${theirLine.slice(0, 4).join(' ')}.`);
      } else {
        yours.push(`${playedSan} loses ${describeGain(lost)} after ${theirLine.slice(0, 4).join(' ')}.`);
      }
    }
    const hadMate = i.before.mate !== undefined && i.before.mate * sign > 0;
    if (hadMate && !(i.after.mate !== undefined && i.after.mate * sign > 0)) {
      yours.push(`You had a forced checkmate here, and ${playedSan} lets it slip.`);
    }
  }

  // --- Why the better move works ---
  if (i.before.mate !== undefined && i.before.mate * sign > 0) {
    better.push(`${bestSan} forces checkmate in ${i.before.mate * sign}: ${bestLine.join(' ')}.`);
  } else {
    const c = new Chess(i.fen);
    const target = c.get(i.best.slice(2, 4) as Square);
    const bm = playUci(c, i.best);
    if (bm) {
      const gain = materialSwing(i.fen, i.bestPv.length ? i.bestPv : [i.best], color);
      const forks = forkTargets(c, bm.to);
      // Only a real fork if the forking piece can't simply be captured (or is cheap).
      const canTake = c.moves({ verbose: true }).some((m) => m.to === bm.to);
      if (forks.length >= 2 && (!canTake || VALUE[bm.piece] <= 1)) {
        better.push(`${bestSan} is a fork: your ${NAME[bm.piece]} attacks the ${forks.slice(0, 2).join(' and the ')} at the same time.`);
      }
      if (target && target.color !== color && c.attackers(bm.to, target.color).length === 0 && VALUE[target.type] >= 3) {
        better.push(`The ${NAME[target.type]} on ${bm.to} was undefended, so ${bestSan} simply wins it.`);
      } else if (gain >= 1) {
        better.push(`${bestSan} wins ${describeGain(gain)}: ${bestLine.join(' ')}.`);
      }
      if (bm.san.includes('+') && !better.length) better.push(`${bestSan} comes with check, so your opponent has no time for their own plans.`);
      if (bm.san === 'O-O' || bm.san === 'O-O-O') better.push(`${bestSan} gets your king to safety and brings the rook into play.`);
      if (!better.length && 'nb'.includes(bm.piece) && (bm.from[1] === '1' || bm.from[1] === '8')) {
        better.push(`${bestSan} develops a piece toward the centre, which is usually the priority early on.`);
      }
      if (!better.length && i.after && yours.length === 0) {
        // Positional: say what the evaluation did.
        // Shown from the mover's side, so + always means good for whoever moved.
        const white = i.fen.split(' ')[1] === 'w';
        const fmt = (s: Score) => formatScore(white ? s : { cp: s.cp === undefined ? undefined : -s.cp, mate: s.mate === undefined ? undefined : -s.mate });
        better.push(`No tactic here: ${bestSan} just keeps a better position. The engine’s plan is ${bestLine.join(' ')}. The move took ${white ? 'White' : 'Black'} from ${fmt(i.before)} to ${fmt(i.after)}.`);
      } else if (!better.length) {
        better.push(`${bestSan} avoids that problem. The engine’s line is ${bestLine.join(' ')}.`);
      }
    }
  }
  return { yours, better, bestSan, bestLine, theirLine };
}

/** One-paragraph version for lists and drills. */
export const explanationText = (e: Explanation) => [...e.yours, ...e.better].join(' ');

/** True if `uci` is a real fork: it attacks 2+ valuable targets and can't just be taken. */
export function isForkMove(fen: string, uci: string): boolean {
  const c = new Chess(fen);
  const m = playUci(c, uci);
  if (!m) return false;
  const canTake = c.moves({ verbose: true }).some((x) => x.to === m.to);
  return forkTargets(c, m.to).length >= 2 && (!canTake || VALUE[m.piece] <= 1);
}

/** True if `uci` captures an undefended enemy piece worth 3+. */
export function winsFreePiece(fen: string, uci: string): boolean {
  const c = new Chess(fen);
  const color = c.turn();
  const target = c.get(uci.slice(2, 4) as Square);
  if (!target || target.color === color || VALUE[target.type] < 3) return false;
  const m = playUci(c, uci);
  return !!m && c.attackers(m.to, target.color).length === 0;
}

/** The most valuable piece of the mover's that the opponent wins along `replyPv` (played after `played`). */
export function lostPieceType(fen: string, played: string, replyPv: string[]): string | null {
  const color = fen.split(' ')[1] as 'w' | 'b';
  if (materialSwing(fen, [played, ...replyPv], color) > -1) return null;
  const c = new Chess(fen);
  if (!playUci(c, played)) return null;
  let best: string | null = null;
  for (const u of replyPv.slice(0, 6)) {
    const t = c.get(u.slice(2, 4) as Square);
    if (!playUci(c, u)) break;
    if (t && t.color === color && (!best || VALUE[t.type] > VALUE[best])) best = t.type;
  }
  return best;
}

/** True if the reply line ends in a back-rank mate against the mover. */
export function isBackRankMate(fen: string, played: string, replyPv: string[]): boolean {
  const color = fen.split(' ')[1] as 'w' | 'b';
  const c = new Chess(fen);
  if (!playUci(c, played)) return false;
  for (const u of replyPv) if (!playUci(c, u)) return false;
  if (!c.isCheckmate()) return false;
  const rank = color === 'w' ? '1' : '8';
  const king = c.board().flat().find((p) => p && p.type === 'k' && p.color === color);
  return !!king && king.square[1] === rank;
}

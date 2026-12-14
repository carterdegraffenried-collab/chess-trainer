// Clock times from PGN comments like {[%clk 0:09:58.5]} (Chess.com and Lichess).
import { baseSeconds } from './db';

/** Remaining clock (seconds) after each ply, in move order. null when the PGN has no clocks. */
export function parseClocks(pgn: string): number[] | null {
  const body = pgn.replace(/^\[.*\]\s*$/gm, '');
  const re = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/g;
  const out: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) out.push(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]));
  return out.length ? out : null;
}

export function incrementOf(tc?: string): number {
  const inc = tc?.split('+')[1];
  return inc ? Number(inc) || 0 : 0;
}

export interface MoveTime {
  /** Ply number, 1-based (matches positions index of the position after the move). */
  ply: number;
  white: boolean;
  /** Seconds spent on this move. */
  spent: number;
  /** Seconds left on the mover's clock after the move. */
  left: number;
}

/** Time spent and left for every move. Needs one clock comment per move. */
export function moveTimes(pgn: string, timeControl: string | undefined, plies: number, whiteStarts = true): MoveTime[] | null {
  const clocks = parseClocks(pgn);
  if (!clocks || clocks.length < plies) return null;
  const base = baseSeconds(timeControl);
  const inc = incrementOf(timeControl);
  const out: MoveTime[] = [];
  for (let i = 0; i < plies; i++) {
    const white = whiteStarts ? i % 2 === 0 : i % 2 === 1;
    const prev = i >= 2 ? clocks[i - 2] : base ?? clocks[i];
    const spent = Math.max(0, prev - clocks[i] + (i >= 2 ? inc : 0));
    out.push({ ply: i + 1, white, spent: Math.round(spent * 10) / 10, left: clocks[i] });
  }
  return out;
}

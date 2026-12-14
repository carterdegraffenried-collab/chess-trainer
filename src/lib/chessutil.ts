import { Chess, SQUARES, type Move, type Square } from 'chess.js';
import type { Key } from '@lichess-org/chessground/types';

export type Color = 'white' | 'black';

export const toColor = (c: 'w' | 'b'): Color => (c === 'w' ? 'white' : 'black');
export const opposite = (c: Color): Color => (c === 'white' ? 'black' : 'white');

/** Legal destinations for chessground, from a chess.js position. */
export function toDests(chess: Chess): Map<Key, Key[]> {
  const dests = new Map<Key, Key[]>();
  for (const s of SQUARES) {
    const ms = chess.moves({ square: s, verbose: true });
    if (ms.length) dests.set(s as Key, ms.map((m) => m.to as Key));
  }
  return dests;
}

export const moveToUci = (m: Pick<Move, 'from' | 'to' | 'promotion'>) =>
  `${m.from}${m.to}${m.promotion ?? ''}`;

/** Plays a UCI move ("e2e4", "e7e8q") on the board; returns the move or null if illegal. */
export function playUci(chess: Chess, uci: string): Move | null {
  try {
    return chess.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: uci[4] });
  } catch {
    return null;
  }
}

/** Plays a SAN move; returns null if illegal. */
export function playSan(chess: Chess, san: string): Move | null {
  try {
    return chess.move(san);
  } catch {
    return null;
  }
}

export function isPromotion(chess: Chess, from: string, to: string): boolean {
  const p = chess.get(from as Square);
  return !!p && p.type === 'p' && (to[1] === '8' || to[1] === '1');
}

export function uciToSan(fen: string, uci: string): string {
  const c = new Chess(fen);
  return playUci(c, uci)?.san ?? uci;
}

/** Converts a UCI principal variation to SAN for display. */
export function pvToSan(fen: string, pv: string[], max = 6): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of pv.slice(0, max)) {
    const m = playUci(c, u);
    if (!m) break;
    out.push(m.san);
  }
  return out;
}

export function checkColor(chess: Chess): Color | false {
  return chess.inCheck() ? toColor(chess.turn()) : false;
}

/** Rough game phase from material and move number. */
export function phaseOf(fen: string, ply: number): 'opening' | 'middlegame' | 'endgame' {
  const board = fen.split(' ')[0];
  const values: Record<string, number> = { q: 9, r: 5, b: 3, n: 3 };
  let material = 0;
  for (const ch of board.toLowerCase()) material += values[ch] ?? 0;
  if (material <= 26) return 'endgame';
  if (ply < 24) return 'opening';
  return 'middlegame';
}

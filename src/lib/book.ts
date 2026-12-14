// Named-opening "book" (Lichess chess-openings, CC0): used to name openings and
// to spot the move where a game leaves known theory.
import { Chess } from 'chess.js';

/** Position key: board, side to move and castling rights (en passant ignored). */
export const bookKey = (fen: string) => fen.split(' ').slice(0, 3).join(' ');

export type Book = Record<string, [eco: string, name: string, plies: number]>;

let book: Promise<Book> | null = null;
let sync: Book | null = null;

export function loadBook(): Promise<Book> {
  book ??= fetch(`${import.meta.env.BASE_URL}book.json`)
    .then((r) => r.json() as Promise<Book>)
    .then((b) => (sync = b))
    .catch(() => (sync = {}));
  return book;
}

/** For tests and synchronous callers once loaded. */
export function setBook(b: Book) {
  sync = b;
  book = Promise.resolve(b);
}

export const inBook = (b: Book, fen: string) => !!b[bookKey(fen)];
export const bookEntry = (b: Book, fen: string) => b[bookKey(fen)];
export const bookNow = () => sync;

/** Book moves (SAN) from a position: legal moves that lead to a named position. */
export function bookMoves(b: Book, fen: string): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const m of c.moves({ verbose: true })) {
    const n = new Chess(fen);
    n.move(m.san);
    if (b[bookKey(n.fen())]) out.push(m.san);
  }
  return out;
}

export interface TheoryExit {
  /** Ply index (1-based, position after the move) of the first move out of book. */
  ply: number;
  san: string;
  byUser: boolean;
  /** Book alternatives at that point. */
  bookMoves: string[];
  /** Deepest named opening reached. */
  opening: string;
  eco: string;
}

/** Walks a game's positions and finds where it left named-opening theory. */
export function theoryExit(b: Book, fens: string[], sans: string[], userColor: 'white' | 'black'): TheoryExit | null {
  let opening = '';
  let eco = '';
  for (let i = 1; i < fens.length; i++) {
    const e = b[bookKey(fens[i])];
    if (e) {
      [eco, opening] = e;
      continue;
    }
    const moverWhite = fens[i - 1].split(' ')[1] === 'w';
    return {
      ply: i,
      san: sans[i - 1],
      byUser: moverWhite === (userColor === 'white'),
      bookMoves: bookMoves(b, fens[i - 1]),
      opening,
      eco,
    };
  }
  return null;
}

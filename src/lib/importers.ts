// Fetches your recent games from the public Chess.com and Lichess APIs.
// Both APIs are free, need no login and allow browser (CORS) requests.
import type { Game } from './db';

const DRAW_RESULTS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);

interface ChesscomPlayer {
  username: string;
  rating?: number;
  result: string;
}
interface ChesscomGame {
  url: string;
  pgn?: string;
  time_control?: string;
  end_time?: number;
  rules?: string;
  eco?: string;
  white: ChesscomPlayer;
  black: ChesscomPlayer;
}

export function chesscomToGame(g: ChesscomGame, user: string): Game | null {
  if (!g.pgn || (g.rules && g.rules !== 'chess')) return null;
  const u = user.toLowerCase();
  const userColor = g.white.username.toLowerCase() === u ? 'white' : g.black.username.toLowerCase() === u ? 'black' : null;
  if (!userColor) return null;
  const me = g[userColor];
  const result = me.result === 'win' ? 'win' : DRAW_RESULTS.has(me.result) ? 'draw' : 'loss';
  const ecoName = g.eco?.split('/openings/')[1]?.replace(/-/g, ' ');
  const header = /\[Opening "([^"]+)"\]/.exec(g.pgn)?.[1];
  return {
    id: `chesscom:${g.url.split('/').pop()}`,
    source: 'chesscom',
    url: g.url,
    pgn: g.pgn,
    white: g.white.username,
    black: g.black.username,
    userColor,
    result,
    date: (g.end_time ?? 0) * 1000,
    opening: header ?? ecoName,
    timeControl: g.time_control,
    userRating: me.rating,
  };
}

export async function fetchChesscom(user: string, max = 40): Promise<Game[]> {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}`;
  const res = await fetch(`${base}/games/archives`);
  if (res.status === 404) throw new Error(`Chess.com user "${user}" not found`);
  if (!res.ok) throw new Error(`Chess.com error ${res.status}`);
  const { archives } = (await res.json()) as { archives: string[] };
  const out: Game[] = [];
  for (const url of archives.slice().reverse().slice(0, 3)) {
    const r = await fetch(url);
    if (!r.ok) continue;
    const { games } = (await r.json()) as { games: ChesscomGame[] };
    for (const g of games.reverse()) {
      const game = chesscomToGame(g, user);
      if (game) out.push(game);
      if (out.length >= max) return out;
    }
  }
  return out;
}

interface LichessGame {
  id: string;
  variant: string;
  speed?: string;
  status: string;
  winner?: 'white' | 'black';
  createdAt: number;
  pgn?: string;
  opening?: { name: string };
  clock?: { initial: number; increment: number };
  players: Record<'white' | 'black', { user?: { name: string }; rating?: number }>;
}

export function lichessToGame(g: LichessGame, user: string): Game | null {
  if (g.variant !== 'standard' || !g.pgn) return null;
  const u = user.toLowerCase();
  const name = (c: 'white' | 'black') => g.players[c].user?.name ?? (c === 'white' ? 'White' : 'Black');
  const userColor = name('white').toLowerCase() === u ? 'white' : name('black').toLowerCase() === u ? 'black' : null;
  if (!userColor) return null;
  const result = !g.winner ? 'draw' : g.winner === userColor ? 'win' : 'loss';
  return {
    id: `lichess:${g.id}`,
    source: 'lichess',
    url: `https://lichess.org/${g.id}`,
    pgn: g.pgn,
    white: name('white'),
    black: name('black'),
    userColor,
    result,
    date: g.createdAt,
    opening: g.opening?.name,
    timeControl: g.clock ? `${g.clock.initial}+${g.clock.increment}` : g.speed,
    userRating: g.players[userColor].rating,
  };
}

export async function fetchLichess(user: string, max = 40): Promise<Game[]> {
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${max}&opening=true&pgnInJson=true&clocks=false&evals=false`;
  const res = await fetch(url, { headers: { Accept: 'application/x-ndjson' } });
  if (res.status === 404) throw new Error(`Lichess user "${user}" not found`);
  if (!res.ok) throw new Error(`Lichess error ${res.status}`);
  const text = await res.text();
  return text
    .split('\n')
    .filter(Boolean)
    .map((l) => lichessToGame(JSON.parse(l) as LichessGame, user))
    .filter((g): g is Game => !!g);
}

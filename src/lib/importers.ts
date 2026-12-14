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
  const opp = g[userColor === 'white' ? 'black' : 'white'];
  const reasonCode = result === 'win' ? opp.result : me.result;
  const endReason =
    reasonCode === 'checkmated' ? 'checkmate' : reasonCode === 'resigned' ? 'resign' : reasonCode === 'timeout' ? 'time'
    : reasonCode === 'abandoned' ? 'abandon' : DRAW_RESULTS.has(reasonCode) || result === 'draw' ? 'draw' : 'other';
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
    opponentRating: opp.rating,
    endReason,
  };
}

export type Progress = (msg: string) => void;

/**
 * Downloads your whole Chess.com history, newest month first. Months that were
 * fully imported before (any month except the current one) are skipped.
 */
export async function fetchChesscom(
  user: string,
  opts: { skipArchives?: Set<string>; onProgress?: Progress; onBatch?: (games: Game[], archive: string) => Promise<void> } = {},
): Promise<number> {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}`;
  const res = await fetch(`${base}/games/archives`);
  if (res.status === 404) throw new Error(`Chess.com user "${user}" not found`);
  if (!res.ok) throw new Error(`Chess.com error ${res.status}`);
  const { archives } = (await res.json()) as { archives: string[] };
  const todo = archives.slice().reverse().filter((a) => !opts.skipArchives?.has(a));
  let total = 0;
  for (let i = 0; i < todo.length; i++) {
    opts.onProgress?.(`Chess.com: month ${i + 1} of ${todo.length} (${total} games so far)`);
    const r = await fetch(todo[i]);
    if (!r.ok) continue;
    const { games } = (await r.json()) as { games: ChesscomGame[] };
    const batch = games.map((g) => chesscomToGame(g, user)).filter((g): g is Game => !!g);
    total += batch.length;
    await opts.onBatch?.(batch, todo[i]);
  }
  return total;
}

export interface Ratings {
  rapid?: number;
  blitz?: number;
  bullet?: number;
  daily?: number;
  puzzles?: number;
  fetchedAt: number;
}

/** The rating to train from: rapid if you play it, else blitz, else bullet. */
export const mainRating = (r?: Ratings) => r?.rapid ?? r?.blitz ?? r?.bullet ?? r?.daily;

export async function fetchChesscomRatings(user: string): Promise<Ratings> {
  const res = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/stats`);
  if (!res.ok) throw new Error(`Chess.com error ${res.status}`);
  const j = (await res.json()) as Record<string, { last?: { rating: number }; highest?: { rating: number } } | undefined>;
  return {
    rapid: j.chess_rapid?.last?.rating,
    blitz: j.chess_blitz?.last?.rating,
    bullet: j.chess_bullet?.last?.rating,
    daily: j.chess_daily?.last?.rating,
    puzzles: j.tactics?.highest?.rating,
    fetchedAt: Date.now(),
  };
}

export async function fetchLichessRatings(user: string): Promise<Ratings> {
  const res = await fetch(`https://lichess.org/api/user/${encodeURIComponent(user)}`);
  if (!res.ok) throw new Error(`Lichess error ${res.status}`);
  const j = (await res.json()) as { perfs?: Record<string, { rating: number; games: number } | undefined> };
  const r = (k: string) => (j.perfs?.[k]?.games ? j.perfs[k]!.rating : undefined);
  return { rapid: r('rapid') ?? r('classical'), blitz: r('blitz'), bullet: r('bullet'), daily: r('correspondence'), puzzles: r('puzzle'), fetchedAt: Date.now() };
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
    opponentRating: g.players[userColor === 'white' ? 'black' : 'white'].rating,
    endReason:
      g.status === 'mate' ? 'checkmate' : g.status === 'resign' ? 'resign' : g.status === 'outoftime' || g.status === 'timeout' ? 'time'
      : g.status === 'draw' || g.status === 'stalemate' || !g.winner ? 'draw' : 'other',
  };
}

/** Downloads all your Lichess games (or only those since `since`), streaming them in. */
export async function fetchLichess(
  user: string,
  opts: { since?: number; onProgress?: Progress; onBatch?: (games: Game[]) => Promise<void> } = {},
): Promise<number> {
  const since = opts.since ? `&since=${opts.since}` : '';
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(user)}?opening=true&pgnInJson=true&clocks=true&evals=false${since}`;
  const res = await fetch(url, { headers: { Accept: 'application/x-ndjson' } });
  if (res.status === 404) throw new Error(`Lichess user "${user}" not found`);
  if (!res.ok || !res.body) throw new Error(`Lichess error ${res.status}`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  let total = 0;
  let batch: Game[] = [];
  const flush = async () => {
    if (!batch.length) return;
    await opts.onBatch?.(batch);
    batch = [];
    opts.onProgress?.(`Lichess: ${total} games so far`);
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += value;
    const lines = buf.split('\n');
    buf = done ? '' : lines.pop()!;
    for (const l of lines) {
      if (!l.trim()) continue;
      const g = lichessToGame(JSON.parse(l) as LichessGame, user);
      if (g) {
        batch.push(g);
        total++;
      }
    }
    if (batch.length >= 100) await flush();
    if (done) break;
  }
  await flush();
  return total;
}

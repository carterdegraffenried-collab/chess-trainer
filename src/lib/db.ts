// Local, on-device storage (IndexedDB). Nothing leaves the phone unless the
// user exports a backup.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Card } from './srs';

export type AttemptKind = 'puzzle' | 'mistake' | 'opening' | 'endgame' | 'moment';

export interface Attempt {
  id?: number;
  kind: AttemptKind;
  ref: string;
  themes: string[];
  success: boolean;
  rating?: number;
  at: number;
}

export type Judgement = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export interface SideStats {
  accuracy: number;
  counts: Record<Judgement, number>;
}

export interface GameAnalysis {
  depth: number;
  /** Your accuracy (kept for older code paths). */
  accuracy: number;
  counts: { inaccuracy: number; mistake: number; blunder: number };
  /** Accuracy and move-quality counts for both players. */
  sides?: { white: SideStats; black: SideStats };
  /** Engine score of each position (White's view), keeping mate info. */
  scores?: { cp?: number; mate?: number }[];
  /** Engine principal variation (UCI, up to 8 plies) for each position. */
  pvs?: string[][];
  /** Eval after each ply, centipawns from White's view, clamped to ±1000. */
  evals: number[];
  judgements: (Judgement | null)[];
  best: string[];
  analysedAt: number;
}

export interface Game {
  id: string;
  source: 'chesscom' | 'lichess' | 'app';
  url?: string;
  pgn: string;
  white: string;
  black: string;
  userColor: 'white' | 'black';
  result: 'win' | 'loss' | 'draw';
  date: number;
  opening?: string;
  timeControl?: string;
  userRating?: number;
  opponentRating?: number;
  /** How the game ended: checkmate, resign, time, abandon, draw or other. */
  endReason?: string;
  analysis?: GameAnalysis;
}

export interface Mistake {
  id: string;
  gameId: string;
  ply: number;
  fen: string;
  played: string;
  playedSan: string;
  best: string;
  bestSan: string;
  pv: string[];
  loss: number;
  judgement: Judgement;
  phase: 'opening' | 'middlegame' | 'endgame';
  motifs: string[];
  /** Plain-language explanation of what went wrong and why the best move works. */
  explanation?: string;
  card: Card;
}

interface Schema extends DBSchema {
  kv: { key: string; value: unknown };
  attempts: { key: number; value: Attempt; indexes: { at: number; kind: string } };
  games: { key: string; value: Game; indexes: { date: number } };
  mistakes: { key: string; value: Mistake; indexes: { gameId: string } };
  cards: { key: string; value: Card };
}

export const STORES = ['kv', 'attempts', 'games', 'mistakes', 'cards'] as const;
export type StoreName = (typeof STORES)[number];

let dbp: Promise<IDBPDatabase<Schema>> | null = null;

export function db() {
  dbp ??= openDB<Schema>('chess-trainer', 1, {
    upgrade(d) {
      d.createObjectStore('kv');
      const a = d.createObjectStore('attempts', { keyPath: 'id', autoIncrement: true });
      a.createIndex('at', 'at');
      a.createIndex('kind', 'kind');
      const g = d.createObjectStore('games', { keyPath: 'id' });
      g.createIndex('date', 'date');
      const m = d.createObjectStore('mistakes', { keyPath: 'id' });
      m.createIndex('gameId', 'gameId');
      d.createObjectStore('cards', { keyPath: 'id' });
    },
  });
  return dbp;
}

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const v = await (await db()).get('kv', key);
  return v === undefined ? fallback : (v as T);
}

export async function kvSet(key: string, value: unknown) {
  await (await db()).put('kv', value, key);
}

export async function addAttempt(a: Attempt) {
  await (await db()).add('attempts', a);
}

export async function recentAttempts(limit = 1000): Promise<Attempt[]> {
  const d = await db();
  const out: Attempt[] = [];
  let cur = await d.transaction('attempts').store.index('at').openCursor(null, 'prev');
  while (cur && out.length < limit) {
    out.push(cur.value);
    cur = await cur.continue();
  }
  return out;
}

export async function allGames(): Promise<Game[]> {
  const g = await (await db()).getAllFromIndex('games', 'date');
  return g.reverse();
}

export const getGame = async (id: string) => (await db()).get('games', id);
export const putGame = async (g: Game) => (await db()).put('games', g);
export const allMistakes = async () => (await db()).getAll('mistakes');
export const putMistake = async (m: Mistake) => (await db()).put('mistakes', m);
export const getCard = async (id: string) => (await db()).get('cards', id);
export const putCard = async (c: Card) => (await db()).put('cards', c);
export const allCards = async () => (await db()).getAll('cards');

export async function deleteMistakesForGame(gameId: string) {
  const d = await db();
  const keys = await d.getAllKeysFromIndex('mistakes', 'gameId', gameId);
  const tx = d.transaction('mistakes', 'readwrite');
  await Promise.all([...keys.map((k) => tx.store.delete(k)), tx.done]);
}

// ---- Settings ----
export type GameFilter = '10min' | 'rapid' | 'all';

export const GAME_FILTERS: { id: GameFilter; label: string }[] = [
  { id: '10min', label: '10 min' },
  { id: 'rapid', label: 'All rapid' },
  { id: 'all', label: 'All games' },
];

/** Base time in seconds from "600", "600+5" or "10+0"-style strings; null if unknown. */
export function baseSeconds(tc?: string): number | null {
  if (!tc) return null;
  const n = Number(tc.split('+')[0]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function matchesFilter(g: Game, f: GameFilter): boolean {
  if (f === 'all') return true;
  const base = baseSeconds(g.timeControl);
  if (base === null) return false;
  if (f === '10min') return base === 600;
  return base >= 600 && base < 3600; // rapid: 10 to <60 minutes
}

/** Games that count for reviews, tips and the profile, newest first. */
export async function reviewGames(): Promise<Game[]> {
  const [games, s] = await Promise.all([allGames(), getSettings()]);
  return games.filter((g) => matchesFilter(g, s.gameFilter));
}

export interface Settings {
  chesscomUser: string;
  lichessUser: string;
  coordinates: boolean;
  engineLevel: number;
  dailyPuzzles: number;
  /** How many of your most recent games to keep reviewed. */
  reviewCount: number;
  /** Which games count for reviews, tips and your profile. */
  gameFilter: GameFilter;
}

export const DEFAULT_SETTINGS: Settings = {
  chesscomUser: '',
  lichessUser: '',
  coordinates: true,
  engineLevel: 4,
  dailyPuzzles: 10,
  reviewCount: 10,
  gameFilter: '10min',
};

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await kvGet<Partial<Settings>>('settings', {})) };
}

export const saveSettings = (s: Settings) => kvSet('settings', s);

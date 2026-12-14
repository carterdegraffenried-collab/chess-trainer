import type { Profile } from './profile';

export interface Puzzle {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  themes: string[];
}

export interface PuzzlePack {
  source: 'lichess' | 'seed';
  built: string;
  puzzles: Puzzle[];
}

let pack: Promise<PuzzlePack> | null = null;

export function loadPack(): Promise<PuzzlePack> {
  pack ??= fetch(`${import.meta.env.BASE_URL}puzzles.json`)
    .then((r) => r.json())
    .then((j: { source: 'lichess' | 'seed'; built: string; puzzles: [string, string, string, number, string][] }) => ({
      source: j.source,
      built: j.built,
      puzzles: j.puzzles.map(([id, fen, moves, rating, themes]) => ({
        id,
        fen,
        moves: moves.split(' '),
        rating,
        themes: themes.split(' '),
      })),
    }));
  return pack;
}

function weightedPick<T>(items: T[], weight: (t: T) => number, rnd: () => number): T {
  const total = items.reduce((s, i) => s + Math.max(0, weight(i)), 0);
  let r = rnd() * total;
  for (const i of items) {
    r -= Math.max(0, weight(i));
    if (r <= 0) return i;
  }
  return items[items.length - 1];
}

export interface PickOpts {
  theme?: string;
  exclude?: Set<string>;
  rnd?: () => number;
  /** Internal: don't bias toward weak themes. */
  skipWeak?: boolean;
}

/**
 * Chooses the next puzzle. In adaptive mode (no theme given), 60% of puzzles
 * target your weakest themes and the rest keep everything else sharp. Ratings
 * are kept close to your puzzle rating.
 */
export function pickPuzzle(puzzles: Puzzle[], profile: Pick<Profile, 'puzzleRating' | 'themes'>, opts: PickOpts = {}): Puzzle | null {
  const rnd = opts.rnd ?? Math.random;
  const exclude = opts.exclude ?? new Set<string>();
  let theme = opts.theme;
  if (!theme && !opts.skipWeak && rnd() < 0.6) {
    const candidates = profile.themes.slice(0, 8);
    if (candidates.length) theme = weightedPick(candidates, (t) => t.weakness, rnd).theme;
  }
  const target = profile.puzzleRating;
  for (const window of [150, 300, 600, 3000]) {
    const pool = puzzles.filter(
      (p) => !exclude.has(p.id) && Math.abs(p.rating - target) <= window && (!theme || p.themes.includes(theme)),
    );
    if (pool.length) return pool[Math.floor(rnd() * pool.length)];
  }
  if (theme && !opts.theme) return pickPuzzle(puzzles, profile, { ...opts, theme: undefined, skipWeak: true });
  const rest = puzzles.filter((p) => !exclude.has(p.id));
  return rest.length ? rest[Math.floor(rnd() * rest.length)] : null;
}

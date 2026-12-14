// Tiny app-wide helpers: routing and cached profile.
import { useEffect, useState } from 'preact/hooks';
import { allMistakes, kvGet, recentAttempts, reviewGames } from './db';
import { buildProfile, type Profile } from './profile';

export function useRoute(): string[] {
  const read = () => (location.hash.replace(/^#\/?/, '') || 'today').split('/').map(decodeURIComponent);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const go = (path: string) => {
  location.hash = `#/${path}`;
};

export async function loadProfile(): Promise<Profile> {
  const [attempts, games, mistakes, rating] = await Promise.all([
    recentAttempts(2000),
    reviewGames(),
    allMistakes(),
    kvGet<number>('puzzleRating', 1200),
  ]);
  // Your habits change: weigh mistakes from your 30 most recently reviewed games.
  const recentIds = new Set(games.filter((g) => g.analysis).slice(0, 30).map((g) => g.id));
  return buildProfile(attempts, games, mistakes.filter((m) => recentIds.has(m.gameId)), rating);
}

export async function reviewMistakes() {
  const ids = new Set((await reviewGames()).map((g) => g.id));
  return (await allMistakes()).filter((m) => ids.has(m.gameId));
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []): [T | undefined, () => void] {
  const [v, setV] = useState<T>();
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    fn().then((x) => alive && setV(x));
    return () => {
      alive = false;
    };
  }, [...deps, n]);
  return [v, () => setN((x) => x + 1)];
}

/** Days in a row with at least one training attempt. */
export function streak(days: number[]): number {
  const set = new Set(days);
  let d = Math.floor(Date.now() / 86400000);
  if (!set.has(d)) d--;
  let n = 0;
  while (set.has(d)) {
    n++;
    d--;
  }
  return n;
}

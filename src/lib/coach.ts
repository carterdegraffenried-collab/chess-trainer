// Phase 1 "your games" insights, loaded from the 10-minute (filtered) games.
import { kvGet, kvSet, reviewGames, type Game } from './db';
import { reviewMistakes } from './store';
import { CONTEXT_PATTERNS, patternStats, type PatternStat } from './patterns';
import { criticalMoments, type Moment } from './moments';
import { timeUse, type TimeUse } from './timeuse';
import { buildRepertoire, firstMoves, type RepLine } from './repertoire';
import { loadBook } from './book';

/** Recurring mistake types across your reviewed games, most costly first. */
export async function loadPatterns(): Promise<{ stats: PatternStat[]; analysed: number }> {
  const [games, mistakes] = await Promise.all([reviewGames(), reviewMistakes()]);
  const analysed = games.filter((g) => g.analysis);
  return { stats: patternStats(analysed, mistakes), analysed: analysed.length };
}

/** The headline habits: patterns that say what went wrong, not just when. */
export const headlinePatterns = (stats: PatternStat[], n = 3) => stats.filter((s) => !CONTEXT_PATTERNS.has(s.def.id)).slice(0, n);

export interface GameMoments {
  game: Game;
  moments: Moment[];
}

/** Turning points from your most recent analysed games. */
export async function loadMoments(maxGames = 20): Promise<{ list: GameMoments[]; done: string[] }> {
  const [games, done] = await Promise.all([reviewGames(), kvGet<string[]>('momentsDone', [])]);
  const list: GameMoments[] = [];
  for (const g of games) {
    if (!g.analysis) continue;
    let moments: Moment[] = [];
    try {
      moments = criticalMoments(g);
    } catch {
      continue;
    }
    if (moments.length) list.push({ game: g, moments });
    if (list.length >= maxGames) break;
  }
  return { list, done };
}

export async function markMomentDone(id: string) {
  const done = await kvGet<string[]>('momentsDone', []);
  if (!done.includes(id)) await kvSet('momentsDone', [...done, id]);
}

export async function loadTimeUse(): Promise<TimeUse | null> {
  return timeUse(await reviewGames());
}

export async function loadRepertoire(): Promise<{ lines: RepLine[]; first: ReturnType<typeof firstMoves>; games: number }> {
  const [games, book] = await Promise.all([reviewGames(), loadBook()]);
  return { lines: buildRepertoire(games, book), first: firstMoves(games), games: games.length };
}

/** Custom drill lines built from your own games ("Practice main line", "Drill the fix"). */
export interface MyLine {
  id: string;
  name: string;
  side: 'white' | 'black';
  moves: string;
  note: string;
}

export const getMyLines = () => kvGet<MyLine[]>('myLines', []);

export async function addMyLine(l: Omit<MyLine, 'id'>): Promise<MyLine> {
  const lines = await getMyLines();
  const existing = lines.find((x) => x.moves === l.moves && x.side === l.side);
  if (existing) return existing;
  const line = { ...l, id: `my-${Date.now().toString(36)}` };
  await kvSet('myLines', [...lines, line]);
  return line;
}

export async function removeMyLine(id: string) {
  await kvSet('myLines', (await getMyLines()).filter((l) => l.id !== id));
}

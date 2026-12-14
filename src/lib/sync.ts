// Keeps your games and rating in step with Chess.com / Lichess.
import { db, getSettings, kvGet, kvSet, putGame, recentAttempts, saveSettings, type Game } from './db';
import { fetchChesscom, fetchChesscomRatings, fetchLichess, fetchLichessRatings, mainRating, type Ratings } from './importers';
import { LEVELS } from './engine';

export interface AccountRatings {
  chesscom?: Ratings;
  lichess?: Ratings;
}

export const getRatings = () => kvGet<AccountRatings>('ratings', {});

/** Your headline rating: Chess.com first, then Lichess. */
export function headlineRating(r: AccountRatings): { value: number; site: string; kind: string } | null {
  for (const [site, rs] of [['Chess.com', r.chesscom], ['Lichess', r.lichess]] as const) {
    if (!rs) continue;
    for (const kind of ['rapid', 'blitz', 'bullet', 'daily'] as const) {
      if (rs[kind]) return { value: rs[kind]!, site, kind };
    }
  }
  return null;
}

/** Engine level that plays a bit above your rating. */
export function levelForRating(rating: number): number {
  const target = rating + 150;
  for (const l of LEVELS) {
    const elo = Number(l.elo.replace('~', ''));
    if (!Number.isNaN(elo) && elo >= target) return l.level;
  }
  return LEVELS.length;
}

/** Fetches ratings. The first time, it also sets your starting puzzle rating and engine level. */
export async function syncRatings(): Promise<AccountRatings> {
  const s = await getSettings();
  const r: AccountRatings = await getRatings();
  if (s.chesscomUser) r.chesscom = await fetchChesscomRatings(s.chesscomUser);
  if (s.lichessUser) r.lichess = await fetchLichessRatings(s.lichessUser);
  await kvSet('ratings', r);
  const main = mainRating(r.chesscom) ?? mainRating(r.lichess);
  if (main && !(await kvGet<boolean>('calibratedFromRating', false))) {
    const puzzles = (await recentAttempts(50)).filter((a) => a.kind === 'puzzle').length;
    if (puzzles < 20) await kvSet('puzzleRating', main);
    await saveSettings({ ...s, engineLevel: levelForRating(main) });
    await kvSet('calibratedFromRating', true);
  }
  return r;
}

/** Imports every game you have played (only new ones after the first run). Returns the number added. */
export async function importAllGames(onProgress: (msg: string) => void): Promise<number> {
  const s = await getSettings();
  const existing = new Set((await (await db()).getAllKeys('games')) as string[]);
  let added = 0;
  const save = async (games: Game[]) => {
    for (const g of games) {
      if (existing.has(g.id)) continue;
      existing.add(g.id);
      await putGame(g);
      added++;
    }
  };
  if (s.chesscomUser) {
    const key = `chesscomArchivesDone:${s.chesscomUser.toLowerCase()}`;
    const done = new Set(await kvGet<string[]>(key, []));
    const now = new Date();
    const thisMonth = `/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    await fetchChesscom(s.chesscomUser, {
      skipArchives: done,
      onProgress: (m) => onProgress(`${m} · ${added} new`),
      onBatch: async (games, archive) => {
        await save(games);
        if (!archive.endsWith(thisMonth)) {
          done.add(archive);
          await kvSet(key, [...done]);
        }
      },
    });
  }
  if (s.lichessUser) {
    const key = `lichessSince:${s.lichessUser.toLowerCase()}`;
    const since = await kvGet<number>(key, 0);
    const started = Date.now();
    await fetchLichess(s.lichessUser, { since: since || undefined, onProgress: (m) => onProgress(`${m} · ${added} new`), onBatch: save });
    await kvSet(key, started);
  }
  await kvSet('lastSync', Date.now());
  return added;
}

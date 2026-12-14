// Builds the player profile ("how you play") from puzzle attempts and analysed games.
import type { Attempt, Game, Mistake } from './db';
import { MOTIF_THEMES, CORE_THEMES } from './themes';

export interface ThemeStat {
  theme: string;
  attempts: number;
  wins: number;
  /** Smoothed success rate in [0, 1]. */
  rate: number;
  /** Extra weight from mistakes in your own games. */
  gameSignal: number;
  weakness: number;
}

export interface PhaseStat {
  games: number;
  mistakes: number;
  blunders: number;
  perGame: number;
}

export interface OpeningStat {
  name: string;
  games: number;
  score: number; // points per game, 0..1
}

export interface Profile {
  puzzleRating: number;
  puzzleAttempts: number;
  puzzleSuccess: number;
  themes: ThemeStat[];
  weakThemes: string[];
  phases: Record<'opening' | 'middlegame' | 'endgame', PhaseStat>;
  motifs: Record<string, number>;
  openings: OpeningStat[];
  analysedGames: number;
  avgAccuracy: number | null;
  insights: string[];
}

export function themeStats(attempts: Attempt[], motifs: Record<string, number>): ThemeStat[] {
  const map = new Map<string, { a: number; w: number }>();
  for (const at of attempts) {
    if (at.kind !== 'puzzle') continue;
    for (const t of at.themes) {
      const s = map.get(t) ?? { a: 0, w: 0 };
      s.a++;
      if (at.success) s.w++;
      map.set(t, s);
    }
  }
  const signal = new Map<string, number>();
  for (const [motif, n] of Object.entries(motifs)) {
    for (const t of MOTIF_THEMES[motif] ?? []) signal.set(t, (signal.get(t) ?? 0) + n);
  }
  const themes = new Set([...map.keys(), ...signal.keys(), ...CORE_THEMES]);
  return [...themes].map((theme) => {
    const s = map.get(theme) ?? { a: 0, w: 0 };
    // Beta(2,1)-ish prior: unseen themes look "probably fine" (0.67) but not proven.
    const rate = (s.w + 2) / (s.a + 3);
    const gameSignal = Math.min(0.3, 0.04 * (signal.get(theme) ?? 0));
    return { theme, attempts: s.a, wins: s.w, rate, gameSignal, weakness: 1 - rate + gameSignal };
  });
}

export function buildProfile(
  attempts: Attempt[],
  games: Game[],
  mistakes: Mistake[],
  puzzleRating: number,
): Profile {
  const motifs: Record<string, number> = {};
  for (const m of mistakes) for (const mo of m.motifs) motifs[mo] = (motifs[mo] ?? 0) + 1;

  const themes = themeStats(attempts, motifs).sort((a, b) => b.weakness - a.weakness);
  const weakThemes = themes
    .filter((t) => t.attempts >= 3 || t.gameSignal > 0)
    .slice(0, 5)
    .map((t) => t.theme);

  const analysed = games.filter((g) => g.analysis);
  const phases = {
    opening: { games: 0, mistakes: 0, blunders: 0, perGame: 0 },
    middlegame: { games: 0, mistakes: 0, blunders: 0, perGame: 0 },
    endgame: { games: 0, mistakes: 0, blunders: 0, perGame: 0 },
  };
  for (const p of Object.values(phases)) p.games = analysed.length;
  for (const m of mistakes) {
    const p = phases[m.phase];
    if (m.judgement === 'blunder') p.blunders++;
    else p.mistakes++;
  }
  for (const p of Object.values(phases)) p.perGame = p.games ? (p.mistakes + p.blunders) / p.games : 0;

  const byOpening = new Map<string, { g: number; pts: number }>();
  for (const g of games) {
    if (!g.opening) continue;
    const name = g.opening.split(':')[0].trim();
    const s = byOpening.get(name) ?? { g: 0, pts: 0 };
    s.g++;
    s.pts += g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0;
    byOpening.set(name, s);
  }
  const openings = [...byOpening.entries()]
    .map(([name, s]) => ({ name, games: s.g, score: s.pts / s.g }))
    .sort((a, b) => b.games - a.games);

  const puzzles = attempts.filter((a) => a.kind === 'puzzle');
  const avgAccuracy = analysed.length
    ? analysed.reduce((s, g) => s + (g.analysis?.accuracy ?? 0), 0) / analysed.length
    : null;

  const profile: Profile = {
    puzzleRating,
    puzzleAttempts: puzzles.length,
    puzzleSuccess: puzzles.length ? puzzles.filter((p) => p.success).length / puzzles.length : 0,
    themes,
    weakThemes,
    phases,
    motifs,
    openings,
    analysedGames: analysed.length,
    avgAccuracy,
    insights: [],
  };
  profile.insights = insights(profile);
  return profile;
}

export function insights(p: Profile): string[] {
  const out: string[] = [];
  if (p.analysedGames >= 3) {
    const worst = (Object.entries(p.phases) as [string, PhaseStat][]).sort((a, b) => b[1].perGame - a[1].perGame)[0];
    if (worst[1].perGame > 0) {
      out.push(`Most of your mistakes happen in the ${worst[0]} (${worst[1].perGame.toFixed(1)} per game).`);
    }
    const topMotif = Object.entries(p.motifs).sort((a, b) => b[1] - a[1])[0];
    if (topMotif) {
      const label: Record<string, string> = {
        hungMaterial: 'leaving pieces undefended',
        missedTactic: 'missing tactics your opponent left on the board',
        missedMate: 'missing checkmates',
        allowedMate: 'overlooking mating threats against your king',
        missedWin: 'missing the winning continuation',
        positional: 'slow positional slips',
      };
      out.push(`Your most common error type is ${label[topMotif[0]] ?? topMotif[0]} (${topMotif[1]} times).`);
    }
    const bad = p.openings.filter((o) => o.games >= 3).sort((a, b) => a.score - b.score)[0];
    if (bad && bad.score < 0.4) {
      out.push(`You score ${Math.round(bad.score * 100)}% in the ${bad.name}. It's worth studying.`);
    }
  } else {
    out.push('Import and analyse a few of your games so the trainer can learn your weak spots.');
  }
  if (p.puzzleAttempts < 20) out.push('Solve 20+ puzzles to calibrate your tactics rating.');
  return out;
}

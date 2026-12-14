// Coaching tips from your most recent analysed games.
import type { Game, Mistake } from './db';

export interface Tip {
  title: string;
  detail: string;
  action?: { label: string; route: string };
}

const MOTIF_TIPS: Record<string, (n: number, games: number) => Tip> = {
  hungMaterial: (n, g) => ({
    title: `You left pieces hanging ${n} times in your last ${g} games`,
    detail:
      'Before every move, run a 3-second blunder check: what does my opponent’s last move attack, and after my move, is every piece of mine still defended?',
    action: { label: 'Drill hanging pieces', route: 'tactics/theme/hangingPiece' },
  }),
  missedTactic: (n, g) => ({
    title: `You missed ${n} tactics in your last ${g} games`,
    detail: 'On every move, scan checks, captures and threats first, for both sides. Most missed wins start with a forcing move.',
    action: { label: 'Drill forks & pins', route: 'tactics/theme/fork' },
  }),
  allowedMate: (n, g) => ({
    title: `You allowed checkmate threats ${n} times in ${g} games`,
    detail: 'Keep an eye on your king: watch the back rank, and don’t push the pawns in front of your castled king without a reason.',
    action: { label: 'Drill defence', route: 'tactics/theme/defensiveMove' },
  }),
  missedMate: (n, g) => ({
    title: `You missed ${n} checkmates in ${g} games`,
    detail: 'When the enemy king is exposed, look at every check before anything else, even the ones that sacrifice material.',
    action: { label: 'Drill mates', route: 'tactics/theme/mateIn2' },
  }),
  missedWin: (n, g) => ({
    title: `You let ${n} winning positions slip in ${g} games`,
    detail: 'When you’re ahead, look for forcing moves that cash in, and trade pieces (not pawns) to head for an easy endgame.',
    action: { label: 'Crushing-blow puzzles', route: 'tactics/theme/crushing' },
  }),
  positional: (n, g) => ({
    title: `${n} slow, positional slips in ${g} games`,
    detail: 'When nothing tactical is happening, find your worst-placed piece and improve it, and ask what your opponent wants to do next.',
  }),
};

export function recentTips(games: Game[], mistakes: Mistake[], window = 10): Tip[] {
  const analysed = games.filter((g) => g.analysis).sort((a, b) => b.date - a.date);
  const recent = analysed.slice(0, window);
  if (recent.length < 3) {
    return [
      {
        title: 'Analyse a few recent games',
        detail: 'Import your games and analyse at least 3 so the coach can see your recent habits.',
        action: { label: 'Go to Review', route: 'games' },
      },
    ];
  }
  const ids = new Set(recent.map((g) => g.id));
  const mine = mistakes.filter((m) => ids.has(m.gameId));
  const tips: Tip[] = [];

  const motifs: Record<string, number> = {};
  for (const m of mine) for (const mo of m.motifs) motifs[mo] = (motifs[mo] ?? 0) + 1;
  for (const [mo, n] of Object.entries(motifs).sort((a, b) => b[1] - a[1]).slice(0, 2)) {
    if (n >= 2 && MOTIF_TIPS[mo]) tips.push(MOTIF_TIPS[mo](n, recent.length));
  }

  const phases = { opening: 0, middlegame: 0, endgame: 0 };
  for (const m of mine) phases[m.phase]++;
  const [worstPhase, worstN] = Object.entries(phases).sort((a, b) => b[1] - a[1])[0];
  if (worstN >= 3) {
    const advice: Record<string, Tip> = {
      opening: { title: 'Most of your recent mistakes come in the opening', detail: 'Pick one opening for each colour and drill it, so the first 10 moves are on autopilot.', action: { label: 'Openings', route: 'openings' } },
      middlegame: { title: 'Your recent games are decided in the middlegame', detail: 'Slow down at the moment the position opens up (after trades or pawn breaks); that is where your errors cluster.', action: { label: 'Middlegame puzzles', route: 'tactics/theme/middlegame' } },
      endgame: { title: 'You’re losing points in the endgame', detail: 'A few basic endgames (king activity, opposition, rook endings) are worth a lot of rating.', action: { label: 'Endgame drills', route: 'learn' } },
    };
    tips.push(advice[worstPhase]);
  }

  const acc = (gs: Game[]) => gs.reduce((s, g) => s + (g.analysis?.accuracy ?? 0), 0) / gs.length;
  const older = analysed.slice(window, window * 2);
  if (older.length >= 3) {
    const d = acc(recent) - acc(older);
    if (Math.abs(d) >= 3) {
      tips.push({
        title: d > 0 ? `Your accuracy is up ${d.toFixed(0)} points recently` : `Your accuracy has dropped ${(-d).toFixed(0)} points recently`,
        detail: d > 0 ? 'Whatever you’re doing is working. Keep the daily routine going.' : 'Tired or rushing? Try fewer, longer games and do a blunder check on every move.',
      });
    }
  }

  const score = (gs: Game[]) => gs.reduce((s, g) => s + (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0), 0) / gs.length;
  const recentAll = games.slice().sort((a, b) => b.date - a.date).slice(0, 30);
  const w = recentAll.filter((g) => g.userColor === 'white');
  const b = recentAll.filter((g) => g.userColor === 'black');
  if (w.length >= 5 && b.length >= 5 && Math.abs(score(w) - score(b)) >= 0.2) {
    const weak = score(w) < score(b) ? 'White' : 'Black';
    tips.push({
      title: `You score much worse with ${weak} lately`,
      detail: `${Math.round(score(w) * 100)}% with White vs ${Math.round(score(b) * 100)}% with Black in your last ${recentAll.length} games. Review your ${weak} openings.`,
      action: { label: 'Openings', route: 'openings' },
    });
  }

  const byOpening = new Map<string, Game[]>();
  for (const g of recentAll) {
    if (!g.opening) continue;
    const k = g.opening.split(':')[0].trim();
    byOpening.set(k, [...(byOpening.get(k) ?? []), g]);
  }
  const badOpening = [...byOpening.entries()].filter(([, gs]) => gs.length >= 3).sort((x, y) => score(x[1]) - score(y[1]))[0];
  if (badOpening && score(badOpening[1]) < 0.35) {
    tips.push({
      title: `The ${badOpening[0]} is costing you`,
      detail: `${Math.round(score(badOpening[1]) * 100)}% score in ${badOpening[1].length} recent games. Learn its main ideas or switch to a line from the Openings tab.`,
      action: { label: 'Openings', route: 'openings' },
    });
  }
  if (!tips.length) tips.push({ title: 'Solid recent games', detail: 'No clear pattern in your recent mistakes. Keep up the daily puzzles and opening reviews.' });
  return tips;
}

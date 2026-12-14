import { describe, expect, it } from 'vitest';
import { judge, winningChances, moveAccuracy } from '../src/lib/analysis';
import { review, newCard, qualityFromErrors } from '../src/lib/srs';
import { updateRating } from '../src/lib/elo';
import { parseInfo } from '../src/lib/engine';
import { pickPuzzle, type Puzzle } from '../src/lib/puzzles';
import { buildProfile, themeStats } from '../src/lib/profile';
import { phaseOf } from '../src/lib/chessutil';
import type { Attempt } from '../src/lib/db';

describe('move judgement', () => {
  it('flags a blunder that throws away a won position', () => {
    expect(judge({ cp: 300 }, { cp: -300 }, true).judgement).toBe('blunder');
  });
  it('treats tiny eval changes as best/good', () => {
    expect(judge({ cp: 20 }, { cp: 10 }, true).judgement).toBe('best');
  });
  it('judges from the mover’s side', () => {
    expect(judge({ cp: -300 }, { cp: 300 }, false).judgement).toBe('blunder');
    expect(judge({ cp: -300 }, { cp: -350 }, false).judgement).toBe('best');
  });
  it('handles mates', () => {
    expect(winningChances({ mate: 3 })).toBe(1);
    expect(judge({ mate: 2 }, { cp: 0 }, true).judgement).toBe('blunder');
  });
  it('accuracy is 100 for a perfect move', () => {
    expect(moveAccuracy({ cp: 50 }, { cp: 50 }, true)).toBeCloseTo(100, 0);
  });
});

describe('spaced repetition', () => {
  it('grows intervals on success and resets on failure', () => {
    const now = 0;
    let c = review(newCard('x', now), 5, now);
    expect(c.interval).toBe(1);
    c = review(c, 5, now);
    expect(c.interval).toBe(3);
    c = review(c, 5, now);
    expect(c.interval).toBeGreaterThan(3);
    c = review(c, qualityFromErrors(3), now);
    expect(c.interval).toBe(0);
    expect(c.lapses).toBe(1);
  });
});

describe('puzzle rating', () => {
  it('goes up on success and down on failure', () => {
    expect(updateRating(1200, 1200, true, 50)).toBeGreaterThan(1200);
    expect(updateRating(1200, 1200, false, 50)).toBeLessThan(1200);
  });
});

describe('engine output parsing', () => {
  it('flips the score to White’s view when Black is to move', () => {
    const info = parseInfo('info depth 12 seldepth 18 multipv 1 score cp 35 nodes 1 pv e7e5 g1f3', false);
    expect(info?.cp).toBe(-35);
    expect(info?.pv).toEqual(['e7e5', 'g1f3']);
  });
  it('reads mate scores', () => {
    expect(parseInfo('info depth 5 score mate 2 pv d1d8', true)?.mate).toBe(2);
  });
});

describe('puzzle picking', () => {
  const mk = (id: string, rating: number, themes: string[]): Puzzle => ({ id, fen: '', moves: [], rating, themes });
  const pool = [mk('a', 1000, ['fork']), mk('b', 1500, ['pin']), mk('c', 2400, ['fork']), mk('d', 1050, ['pin'])];
  it('stays near the player rating', () => {
    const p = pickPuzzle(pool, { puzzleRating: 1000, themes: [] }, { rnd: () => 0.9 });
    expect(['a', 'd']).toContain(p?.id);
  });
  it('respects an explicit theme and exclusions', () => {
    const p = pickPuzzle(pool, { puzzleRating: 1000, themes: [] }, { theme: 'fork', exclude: new Set(['a']) });
    expect(p?.id).toBe('c');
  });
});

describe('profile', () => {
  const at = (theme: string, success: boolean): Attempt => ({ kind: 'puzzle', ref: 'x', themes: [theme], success, at: 0 });
  it('ranks failed themes as weaknesses', () => {
    const attempts = [...Array(5)].map(() => at('pin', false)).concat([...Array(5)].map(() => at('fork', true)));
    const p = buildProfile(attempts, [], [], 1200);
    expect(p.weakThemes[0]).toBe('pin');
    expect(p.puzzleSuccess).toBe(0.5);
  });
  it('mistakes in games raise matching themes', () => {
    const t = themeStats([], { hungMaterial: 5 });
    const hanging = t.find((x) => x.theme === 'hangingPiece')!;
    const fork = t.find((x) => x.theme === 'fork')!;
    expect(hanging.weakness).toBeGreaterThan(fork.weakness);
  });
});

describe('phase detection', () => {
  it('start position is the opening', () => {
    expect(phaseOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 0)).toBe('opening');
  });
  it('rook endgame is an endgame', () => {
    expect(phaseOf('3k4/7R/8/3PK3/8/8/8/r7 b - - 0 1', 80)).toBe('endgame');
  });
});

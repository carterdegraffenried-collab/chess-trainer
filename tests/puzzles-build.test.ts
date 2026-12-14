import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS build script
import { parseLine, makeSampler } from '../scripts/build-puzzles.mjs';
// @ts-expect-error plain JS data
import { SEED_PUZZLES } from '../scripts/seed-puzzles.mjs';
import { Chess } from 'chess.js';

describe('puzzle pack builder', () => {
  const row = (id: string, rating: number, themes: string) =>
    `${id},r5k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1,a8a7 d1d8,${rating},75,95,1000,${themes},https://lichess.org/x,`;
  it('parses CSV rows', () => {
    const p = parseLine(row('00001', 1500, 'mateIn1 backRankMate'));
    expect(p.themes).toEqual(['mateIn1', 'backRankMate']);
    expect(p.rating).toBe(1500);
    expect(parseLine('PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags')).toBeNull();
  });
  it('caps each theme/rating bucket', () => {
    const s = makeSampler(2);
    for (let i = 0; i < 10; i++) s.offer(parseLine(row(`p${i}`, 1500, 'fork')));
    s.offer(parseLine(row('q', 1500, 'pin')));
    expect(s.result().map((r: unknown[]) => r[0])).toEqual(['p0', 'p1', 'q']);
  });
  it('seed puzzles are legal and end in checkmate', () => {
    for (const [, fen, moves] of SEED_PUZZLES as [string, string, string][]) {
      const c = new Chess(fen);
      for (const m of moves.split(' ')) c.move({ from: m.slice(0, 2), to: m.slice(2, 4) });
      expect(c.isCheckmate()).toBe(true);
    }
  });
});

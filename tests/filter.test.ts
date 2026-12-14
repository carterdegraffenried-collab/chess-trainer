import { describe, expect, it } from 'vitest';
import { matchesFilter, type Game } from '../src/lib/db';

const g = (timeControl?: string): Game => ({ id: 'x', source: 'chesscom', pgn: '', white: '', black: '', userColor: 'white', result: 'win', date: 0, timeControl });

describe('game filter', () => {
  it('10 min keeps only 10-minute games (Chess.com and Lichess formats)', () => {
    expect(matchesFilter(g('600'), '10min')).toBe(true);
    expect(matchesFilter(g('600+0'), '10min')).toBe(true);
    expect(matchesFilter(g('600+5'), '10min')).toBe(true);
    expect(matchesFilter(g('180+2'), '10min')).toBe(false);
    expect(matchesFilter(g('1800'), '10min')).toBe(false);
    expect(matchesFilter(g('untimed'), '10min')).toBe(false);
    expect(matchesFilter(g('1/86400'), '10min')).toBe(false);
  });
  it('rapid keeps 10 to 59 minute games', () => {
    expect(matchesFilter(g('1800'), 'rapid')).toBe(true);
    expect(matchesFilter(g('300'), 'rapid')).toBe(false);
  });
  it('all keeps everything', () => {
    expect(matchesFilter(g(undefined), 'all')).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { parseClocks, moveTimes } from '../src/lib/clocks';

const PGN = `[Event "Live Chess"]
[TimeControl "600"]

1. e4 {[%clk 0:09:58.5]} 1... e5 {[%clk 0:09:59]} 2. Nf3 {[%clk 0:09:50.5]} 2... Nc6 {[%clk 0:09:30]} 3. Bc4 {[%clk 0:08:50.5]} 1-0`;

describe('clocks', () => {
  it('parses Chess.com clock comments', () => {
    expect(parseClocks(PGN)).toEqual([598.5, 599, 590.5, 570, 530.5]);
  });
  it('computes time spent per move', () => {
    const t = moveTimes(PGN, '600', 5)!;
    expect(t.map((x) => x.spent)).toEqual([1.5, 1, 8, 29, 60]);
    expect(t[4]).toMatchObject({ white: true, left: 530.5 });
  });
  it('adds the increment back', () => {
    const t = moveTimes(PGN, '600+5', 5)!;
    expect(t[2].spent).toBe(13);
  });
  it('returns null without clocks', () => {
    expect(moveTimes('1. e4 e5', '600', 2)).toBeNull();
  });
});

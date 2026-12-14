import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { OPENINGS } from '../src/data/openings';
import { ENDGAMES } from '../src/data/endgames';

describe('opening repertoire', () => {
  for (const o of OPENINGS) {
    for (const l of o.lines) {
      it(`${o.name}: ${l.name} is legal`, () => {
        const c = new Chess();
        for (const san of l.moves.split(' ')) expect(() => c.move(san), `${l.id} ${san}`).not.toThrow();
      });
    }
  }
  it('has unique line ids', () => {
    const ids = OPENINGS.flatMap((o) => o.lines.map((l) => l.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('lines end on a move by the repertoire side', () => {
    for (const o of OPENINGS)
      for (const l of o.lines) {
        const n = l.moves.split(' ').length;
        expect(n % 2 === 1 ? 'white' : 'black', l.id).toBe(o.side);
      }
  });
});

describe('endgame drills', () => {
  for (const e of ENDGAMES) {
    it(`${e.name} has a valid position`, () => {
      expect(() => new Chess(e.fen)).not.toThrow();
    });
  }
});
